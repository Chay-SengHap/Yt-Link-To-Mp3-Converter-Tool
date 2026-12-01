import asyncio
import os
from contextlib import asynccontextmanager
from typing import Any

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .batch import (
    cleanup_expired_batches,
    create_batch_job,
    delete_batch_job,
    get_batch_job,
    run_batch_job,
)
from .config import DOWNLOADS_DIR, MAX_BATCH_SIZE, get_ffmpeg_path
from .services import download_audio_as_mp3, get_video_info
from .youtube_utils import extract_video_id, parse_batch

VALID_QUALITIES = {"128", "192", "256", "320"}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async def _periodic_cleanup():
        while True:
            await asyncio.sleep(600)
            cleanup_expired_batches()

    task = asyncio.create_task(_periodic_cleanup())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(title="YouTube to MP3 Converter API", version="1.1.0", lifespan=lifespan)

default_origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
extra_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys([*default_origins, *extra_origins])),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class UrlRequest(BaseModel):
    url: str


class ConvertRequest(BaseModel):
    url: str
    quality: str = "192"


class BatchRequest(BaseModel):
    urls: list[Any]
    quality: str = "192"


@app.get("/api/health")
def health_check():
    ffmpeg_path = get_ffmpeg_path()
    return {
        "status": "ok",
        "ffmpeg_available": ffmpeg_path is not None,
        "ffmpeg_path": ffmpeg_path,
    }


@app.post("/api/info")
def fetch_info(req: UrlRequest):
    if not extract_video_id(req.url):
        raise HTTPException(status_code=400, detail="Invalid YouTube URL")
    try:
        return get_video_info(req.url)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/convert")
def convert_to_mp3(req: ConvertRequest):
    if not extract_video_id(req.url):
        raise HTTPException(status_code=400, detail="Invalid YouTube URL")
    quality = req.quality if req.quality in VALID_QUALITIES else "192"
    try:
        result = download_audio_as_mp3(req.url, quality=quality)
        return {
            "success": True,
            "file_id": result["file_id"],
            "title": result["title"],
            "display_name": result["display_name"],
            "download_url": f"/api/download/{result['file_id']}?filename={result['display_name']}",
            "stream_url": f"/api/stream/{result['file_id']}",
        }
    except RuntimeError as re_err:
        raise HTTPException(status_code=503, detail=str(re_err))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/download/{file_id}")
def download_file(file_id: str, filename: str = Query("audio.mp3")):
    file_path = DOWNLOADS_DIR / f"{file_id}.mp3"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found or expired")

    return FileResponse(
        path=file_path,
        media_type="audio/mpeg",
        filename=filename,
    )


@app.get("/api/stream/{file_id}")
def stream_audio(file_id: str):
    file_path = DOWNLOADS_DIR / f"{file_id}.mp3"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Audio file not found")

    return FileResponse(
        path=file_path,
        media_type="audio/mpeg",
    )


@app.post("/api/batch/validate")
def validate_batch(req: BatchRequest):
    return parse_batch(req.urls, max_unique=MAX_BATCH_SIZE)


@app.post("/api/batch")
def start_batch(req: BatchRequest, background_tasks: BackgroundTasks):
    if not get_ffmpeg_path():
        raise HTTPException(
            status_code=503,
            detail="FFmpeg not found. Place ffmpeg.exe into backend/bin/.",
        )

    parsed = parse_batch(req.urls, max_unique=MAX_BATCH_SIZE)
    if not parsed["valid"]:
        raise HTTPException(
            status_code=400,
            detail="No valid YouTube video URLs found in batch.",
        )

    quality = req.quality if req.quality in VALID_QUALITIES else "192"
    job = create_batch_job(parsed["valid"], quality=quality)
    background_tasks.add_task(run_batch_job, job.id)
    return job.to_dict()


@app.get("/api/batch/{job_id}")
def get_batch_status(job_id: str):
    job = get_batch_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Batch job not found or expired")
    return job.to_dict()


@app.get("/api/batch/{job_id}/zip")
def download_batch_zip(job_id: str):
    job = get_batch_job(job_id)
    if not job or not job.zip_path:
        raise HTTPException(status_code=404, detail="Batch ZIP not ready or expired")
    from pathlib import Path

    zip_file = Path(job.zip_path)
    if not zip_file.exists():
        raise HTTPException(status_code=404, detail="Batch ZIP file missing")

    return FileResponse(
        path=zip_file,
        media_type="application/zip",
        filename=f"yt2mp3-batch-{job_id[:8]}.zip",
    )


@app.get("/api/batch/{job_id}/manifest")
def download_batch_manifest(job_id: str):
    job = get_batch_job(job_id)
    if not job or not job.manifest_path:
        raise HTTPException(status_code=404, detail="Batch manifest not ready or expired")
    from pathlib import Path

    manifest_file = Path(job.manifest_path)
    if not manifest_file.exists():
        raise HTTPException(status_code=404, detail="Batch manifest file missing")

    return FileResponse(
        path=manifest_file,
        media_type="application/json",
        filename=f"yt2mp3-manifest-{job_id[:8]}.json",
    )


@app.delete("/api/batch/{job_id}")
def remove_batch(job_id: str):
    deleted = delete_batch_job(job_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Batch job not found")
    return {"deleted": True}
