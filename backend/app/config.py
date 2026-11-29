import os
import shutil
from pathlib import Path

# Base directories
BASE_DIR = Path(__file__).resolve().parent.parent
DOWNLOADS_DIR = BASE_DIR / "downloads"
BATCH_DIR = DOWNLOADS_DIR / "batch"
BIN_DIR = BASE_DIR / "bin"

DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
BATCH_DIR.mkdir(parents=True, exist_ok=True)

# Batch limits
MAX_BATCH_SIZE = 50
MAX_VIDEO_DURATION_SECONDS = 15 * 60  # 15 minutes
BATCH_TTL_SECONDS = 30 * 60  # 30 minutes


def get_ffmpeg_path() -> str | None:
    """
    Check if ffmpeg is available in:
    1. Local backend/bin directory
    2. System PATH
    """
    local_ffmpeg = BIN_DIR / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg")
    if local_ffmpeg.exists():
        return str(local_ffmpeg)

    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg

    return None
