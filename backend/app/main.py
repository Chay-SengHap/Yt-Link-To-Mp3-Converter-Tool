from pathlib import Path
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .config import DOWNLOADS_DIR, get_ffmpeg_path
from .services import get_video_info, download_audio_as_mp3

app = FastAPI(title="YouTube to MP3 Converter API", version="1.0.0")

# CORS setup for Next.js frontend (default port 3000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class UrlRequest(BaseModel):
    url: str

class ConvertRequest(BaseModel):
    url: str
    quality: str = "192"  # 128, 192, 256, 320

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
    if not req.url or "youtube.com" not in req.url and "youtu.be" not in req.url:
        raise HTTPException(status_code=400, detail="Invalid YouTube URL")
    try:
        info = get_video_info(req.url)
        return info
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/convert")
def convert_to_mp3(req: ConvertRequest):
    if not req.url or "youtube.com" not in req.url and "youtu.be" not in req.url:
        raise HTTPException(status_code=400, detail="Invalid YouTube URL")
    try:
        result = download_audio_as_mp3(req.url, quality=req.quality)
        return {
            "success": True,
            "file_id": result["file_id"],
            "title": result["title"],
            "display_name": result["display_name"],
            "download_url": f"/api/download/{result['file_id']}?filename={result['display_name']}",
            "stream_url": f"/api/stream/{result['file_id']}",
        }
    except RuntimeError as re:
        raise HTTPException(status_code=503, detail=str(re))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/download/{file_id}")
def download_file(file_id: str, filename: str = Query("audio.mp3")):
    file_path = DOWNLOADS_DIR / f"{file_id}.mp3"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found or expired")
    
    # Return file for download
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
