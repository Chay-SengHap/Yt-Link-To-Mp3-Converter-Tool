import uuid
from pathlib import Path
from typing import Any, Dict

import yt_dlp

from .config import DOWNLOADS_DIR, get_ffmpeg_path
from .youtube_utils import sanitize_filename


def get_video_info(url: str) -> Dict[str, Any]:
    """Extracts metadata from a YouTube URL without downloading media."""
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        return {
            "id": info.get("id"),
            "title": info.get("title"),
            "channel": info.get("uploader") or info.get("channel"),
            "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail"),
        }


def download_audio_as_mp3(
    url: str,
    quality: str = "192",
    output_dir: Path | None = None,
    max_duration: int | None = None,
) -> Dict[str, Any]:
    """Downloads the audio stream and converts it into MP3 format."""
    ffmpeg_location = get_ffmpeg_path()
    if not ffmpeg_location:
        raise RuntimeError(
            "FFmpeg not found. FFmpeg is required to extract and convert audio to MP3. "
            "Please install FFmpeg or place ffmpeg.exe into backend/bin/."
        )

    target_dir = output_dir or DOWNLOADS_DIR
    target_dir.mkdir(parents=True, exist_ok=True)

    file_id = str(uuid.uuid4())
    output_template = str(target_dir / f"{file_id}.%(ext)s")

    ydl_opts: Dict[str, Any] = {
        "format": "bestaudio/best",
        "outtmpl": output_template,
        "quiet": True,
        "no_warnings": True,
        "ffmpeg_location": ffmpeg_location,
        "postprocessors": [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": quality,
            },
            {
                "key": "FFmpegMetadata",
                "add_metadata": True,
            },
        ],
    }

    if max_duration is not None:
        def _duration_filter(info: Dict[str, Any], *, incomplete: bool = False):
            duration = info.get("duration")
            if duration and duration > max_duration:
                mins = max_duration // 60
                return f"Video exceeds {mins}-minute limit"
            return None

        ydl_opts["match_filter"] = _duration_filter

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        raw_title = info.get("track") or info.get("title") or "audio"
        artist = (
            info.get("artist")
            or info.get("creator")
            or info.get("uploader")
            or info.get("channel")
            or "Unknown Artist"
        )
        raw_duration = info.get("duration")
        duration = int(raw_duration) if raw_duration is not None else None
        safe_title = sanitize_filename(raw_title)
        final_filepath = target_dir / f"{file_id}.mp3"

        if not final_filepath.exists():
            raise RuntimeError("Video skipped by duration filter or failed to convert")

        return {
            "file_id": file_id,
            "title": raw_title,
            "artist": artist,
            "duration": duration,
            "display_name": f"{safe_title}.mp3",
            "file_path": str(final_filepath),
        }
