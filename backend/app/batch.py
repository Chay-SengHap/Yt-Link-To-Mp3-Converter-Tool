import json
import shutil
import threading
import time
import uuid
import zipfile
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import BATCH_DIR, BATCH_TTL_SECONDS, MAX_VIDEO_DURATION_SECONDS
from .services import download_audio_as_mp3
from .youtube_utils import sanitize_filename


@dataclass
class BatchItem:
    video_id: str
    url: str
    status: str = "pending"  # pending | downloading | done | error
    title: str | None = None
    artist: str | None = None
    duration: int | None = None
    display_name: str | None = None
    archive_name: str | None = None
    file_path: str | None = None
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "video_id": self.video_id,
            "url": self.url,
            "status": self.status,
            "title": self.title,
            "artist": self.artist,
            "duration": self.duration,
            "display_name": self.display_name,
            "archive_name": self.archive_name,
            "error": self.error,
        }


@dataclass
class BatchJob:
    id: str
    quality: str
    items: list[BatchItem]
    status: str = "queued"  # queued | running | zipping | done | failed | cancelled
    created_at: float = field(default_factory=time.time)
    zip_path: str | None = None
    manifest_path: str | None = None
    error: str | None = None
    cancelled: bool = False

    def to_dict(self) -> dict[str, Any]:
        done_count = sum(1 for it in self.items if it.status == "done")
        error_count = sum(1 for it in self.items if it.status == "error")
        return {
            "job_id": self.id,
            "status": self.status,
            "quality": self.quality,
            "total": len(self.items),
            "done": done_count,
            "failed": error_count,
            "zip_ready": self.zip_path is not None and Path(self.zip_path).exists(),
            "manifest_ready": self.manifest_path is not None and Path(self.manifest_path).exists(),
            "error": self.error,
            "items": [it.to_dict() for it in self.items],
        }


JOBS: dict[str, BatchJob] = {}
JOBS_LOCK = threading.Lock()


def create_batch_job(valid_entries: list[dict[str, Any]], quality: str = "192") -> BatchJob:
    job_id = str(uuid.uuid4())
    items = [
        BatchItem(video_id=entry["video_id"], url=entry["url"])
        for entry in valid_entries
    ]
    job = BatchJob(id=job_id, quality=quality, items=items)
    with JOBS_LOCK:
        JOBS[job_id] = job
    return job


def get_batch_job(job_id: str) -> BatchJob | None:
    with JOBS_LOCK:
        return JOBS.get(job_id)


def _unique_archive_name(stem: str, used_names: set[str]) -> str:
    candidate = f"{stem}.mp3"
    if candidate.lower() not in used_names:
        used_names.add(candidate.lower())
        return candidate
    counter = 2
    while True:
        candidate = f"{stem} ({counter}).mp3"
        if candidate.lower() not in used_names:
            used_names.add(candidate.lower())
            return candidate
        counter += 1


def format_duration_text(seconds: int | None) -> str:
    if not seconds or seconds <= 0:
        return "0:00"
    hrs, rem = divmod(seconds, 3600)
    mins, secs = divmod(rem, 60)
    if hrs > 0:
        return f"{hrs}:{mins:02d}:{secs:02d}"
    return f"{mins}:{secs:02d}"


def build_zip(job: BatchJob, job_dir: Path) -> tuple[Path, Path]:
    zip_path = job_dir / f"yt2mp3-batch-{job.id[:8]}.zip"
    manifest_path = job_dir / "manifest.json"
    used_names: set[str] = set()
    tracks: list[dict[str, Any]] = []
    report_lines = [
        f"YT2MP3 Batch Report ({job.quality} kbps)",
        "=" * 40,
        "",
    ]

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_STORED) as zf:
        for item in job.items:
            if item.status == "done" and item.file_path and Path(item.file_path).exists():
                stem = sanitize_filename(item.title or item.video_id)
                arc_name = _unique_archive_name(stem, used_names)
                item.archive_name = arc_name
                zf.write(item.file_path, arcname=arc_name)
                report_lines.append(f"[OK]   {arc_name}  ({item.url})")
                tracks.append(
                    {
                        "video_id": item.video_id,
                        "title": item.title or stem,
                        "artist": item.artist or "Unknown Artist",
                        "duration": item.duration,
                        "duration_text": format_duration_text(item.duration),
                        "file_name": arc_name,
                        "path": arc_name,
                        "url": item.url,
                    }
                )
            else:
                reason = item.error or "Skipped"
                report_lines.append(f"[FAIL] {item.url}  -> {reason}")

        manifest_payload = {
            "job_id": job.id,
            "quality_kbps": job.quality,
            "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "tracks": tracks,
        }
        manifest_json = json.dumps(manifest_payload, indent=2, ensure_ascii=False)
        manifest_path.write_text(manifest_json, encoding="utf-8")

        zf.writestr("manifest.json", manifest_json)
        zf.writestr("_report.txt", "\n".join(report_lines) + "\n")

    return zip_path, manifest_path


def run_batch_job(job_id: str) -> None:
    job = get_batch_job(job_id)
    if not job:
        return

    job_dir = BATCH_DIR / job_id
    job_dir.mkdir(parents=True, exist_ok=True)

    with JOBS_LOCK:
        job.status = "running"

    for idx, item in enumerate(job.items):
        if job.cancelled:
            with JOBS_LOCK:
                job.status = "cancelled"
            return

        with JOBS_LOCK:
            item.status = "downloading"

        try:
            res = download_audio_as_mp3(
                item.url,
                quality=job.quality,
                output_dir=job_dir,
                max_duration=MAX_VIDEO_DURATION_SECONDS,
            )
            with JOBS_LOCK:
                item.status = "done"
                item.title = res["title"]
                item.artist = res.get("artist")
                item.duration = res.get("duration")
                item.display_name = res["display_name"]
                item.file_path = res["file_path"]
        except Exception as exc:
            with JOBS_LOCK:
                item.status = "error"
                item.error = str(exc)

        if idx < len(job.items) - 1 and not job.cancelled:
            time.sleep(1.0)

    if job.cancelled:
        with JOBS_LOCK:
            job.status = "cancelled"
        return

    succeeded = sum(1 for it in job.items if it.status == "done")
    if succeeded == 0:
        with JOBS_LOCK:
            job.status = "failed"
            job.error = "All videos in this batch failed to convert."
        return

    with JOBS_LOCK:
        job.status = "zipping"

    try:
        zip_path, manifest_path = build_zip(job, job_dir)
        with JOBS_LOCK:
            job.zip_path = str(zip_path)
            job.manifest_path = str(manifest_path)
            job.status = "done"
    except Exception as exc:
        with JOBS_LOCK:
            job.status = "failed"
            job.error = f"Failed to build ZIP: {exc}"


def delete_batch_job(job_id: str) -> bool:
    with JOBS_LOCK:
        job = JOBS.pop(job_id, None)
    if job:
        job.cancelled = True
    job_dir = BATCH_DIR / job_id
    if job_dir.exists():
        shutil.rmtree(job_dir, ignore_errors=True)
    return job is not None


def cleanup_expired_batches() -> int:
    now = time.time()
    expired_ids: list[str] = []
    with JOBS_LOCK:
        for job_id, job in JOBS.items():
            if now - job.created_at > BATCH_TTL_SECONDS and job.status in ("done", "failed", "cancelled"):
                expired_ids.append(job_id)

    for job_id in expired_ids:
        delete_batch_job(job_id)

    # Also sweep orphaned directories older than TTL
    if BATCH_DIR.exists():
        for folder in BATCH_DIR.iterdir():
            if folder.is_dir() and folder.name not in JOBS:
                try:
                    if now - folder.stat().st_mtime > BATCH_TTL_SECONDS:
                        shutil.rmtree(folder, ignore_errors=True)
                except OSError:
                    pass
    return len(expired_ids)
