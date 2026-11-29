import os
import sys
import zipfile
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
BIN_DIR = BASE_DIR / "bin"
BIN_DIR.mkdir(parents=True, exist_ok=True)

FFMPEG_URL = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip"

def download_and_extract_ffmpeg():
    target_ffmpeg = BIN_DIR / "ffmpeg.exe"
    target_ffprobe = BIN_DIR / "ffprobe.exe"

    if target_ffmpeg.exists() and target_ffprobe.exists():
        print(f"FFmpeg is already installed in: {BIN_DIR}")
        return

    print("Downloading FFmpeg essentials for Windows from gyan.dev...")
    zip_path = BIN_DIR / "ffmpeg.zip"

    def progress_bar(blocks, block_size, total_size):
        if total_size > 0:
            percent = min(100, int((blocks * block_size / total_size) * 100))
            sys.stdout.write(f"\rDownloading: {percent}% ({blocks * block_size // (1024 * 1024)}MB / {total_size // (1024 * 1024)}MB)")
            sys.stdout.flush()

    try:
        urllib.request.urlretrieve(FFMPEG_URL, zip_path, reporthook=progress_bar)
        print("\nDownload complete. Extracting ffmpeg.exe and ffprobe.exe...")

        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            for member in zip_ref.namelist():
                if member.endswith("ffmpeg.exe") or member.endswith("ffprobe.exe"):
                    filename = Path(member).name
                    extracted_path = BIN_DIR / filename
                    with zip_ref.open(member) as source, open(extracted_path, "wb") as target:
                        target.write(source.read())
                    print(f"Extracted: {extracted_path}")

        print(f"Success! FFmpeg is installed in: {BIN_DIR}")
    finally:
        if zip_path.exists():
            zip_path.unlink()

if __name__ == "__main__":
    download_and_extract_ffmpeg()
