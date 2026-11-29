import uuid
from typing import Dict, Any
from pathlib import Path
import yt_dlp
from .config import DOWNLOADS_DIR, get_ffmpeg_path

def get_video_info(url: str) -> Dict[str, Any]:
    """
    Extracts metadata from YouTube URL without downloading media.
    """
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
        'skip_download': True,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        return {
            "id": info.get("id"),
            "title": info.get("title"),
            "channel": info.get("uploader") or info.get("channel"),
            "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail"),
            "views": info.get("view_count"),
        }

def download_audio_as_mp3(url: str, quality: str = "192") -> Dict[str, Any]:
    """
    Downloads the audio stream and converts it into MP3 format.
    """
    ffmpeg_location = get_ffmpeg_path()
    if not ffmpeg_location:
        raise RuntimeError(
            "FFmpeg not found. FFmpeg is required to extract and convert audio to MP3. "
            "Please install FFmpeg or place ffmpeg.exe into backend/bin/."
        )

    file_id = str(uuid.uuid4())
    output_template = str(DOWNLOADS_DIR / f"{file_id}.%(ext)s")

    ydl_opts = {
        'format': 'bestaudio/best',
        'outtmpl': output_template,
        'quiet': True,
        'no_warnings': True,
        'ffmpeg_location': ffmpeg_location,
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': quality,
        }],
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        raw_title = info.get("title", "audio")
        # Sanitize filename for HTTP header
        safe_title = "".join(c for c in raw_title if c.isalnum() or c in " ._-()[]").strip() or "audio"
        final_filename = f"{file_id}.mp3"
        final_filepath = DOWNLOADS_DIR / final_filename

        return {
            "file_id": file_id,
            "title": raw_title,
            "display_name": f"{safe_title}.mp3",
            "file_path": str(final_filepath),
        }
