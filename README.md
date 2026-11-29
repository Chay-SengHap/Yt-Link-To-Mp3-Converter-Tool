# YouTube to MP3 Converter 🎵

A fast, modern YouTube to MP3 audio converter built with **Next.js 16** (App Router, Tailwind CSS, Lucide icons) and **FastAPI** (Python 3.13, `yt-dlp`, FFmpeg).

---

## 🚀 Features

- **Instant Metadata Extraction:** Fetches video thumbnail, title, channel, and duration without downloading.
- **Batch JSON → ZIP:** Drag & drop a `.json` file of YouTube links, validate & deduplicate by video ID, track live conversion progress, and download all MP3s in one `.zip` archive (with `_report.txt`).
- **High-Quality MP3 Audio:** Supports 128 kbps, 192 kbps, 256 kbps, and 320 kbps.
- **Embedded In-App Player:** Preview the converted audio directly in your browser before or after downloading.
- **Stateless & Clean:** Temporary audio files are managed automatically.
- **Client-Side History:** Recent conversions are saved locally in the browser (`localStorage`) — no database required!
- **Portable FFmpeg:** Bundled or system-level FFmpeg support.

---

## 📁 Project Structure

```
Yt_Link_to_MP3/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py          # FastAPI server & endpoints
│   │   ├── services.py      # yt-dlp & FFmpeg conversion logic
│   │   └── config.py        # Path & FFmpeg detection configuration
│   ├── bin/                 # Local ffmpeg.exe & ffprobe.exe
│   ├── downloads/           # Temporary converted MP3 files
│   ├── venv/                # Python virtual environment
│   ├── setup_ffmpeg.py      # Automated FFmpeg installer script
│   └── requirements.txt     # Python dependencies
├── frontend/
│   ├── src/
│   │   └── app/
│   │       ├── globals.css  # Tailwind styling
│   │       ├── layout.tsx   # Root layout
│   │       └── page.tsx     # Converter UI & player
│   └── package.json
├── run_backend.bat          # 1-click backend launcher (Windows)
├── run_frontend.bat         # 1-click frontend launcher (Windows)
└── README.md
```

---

## ⚡ Quick Start

### 1. Start the Backend
Open a terminal in the root directory (or double-click `run_backend.bat`):
```bash
cd backend
venv\Scripts\activate
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
FastAPI will start at **http://127.0.0.1:8000** (Interactive API docs at http://127.0.0.1:8000/docs).

### 2. Start the Frontend
In another terminal (or double-click `run_frontend.bat`):
```bash
cd frontend
npm run dev
```
Open **http://localhost:3000** in your browser.

---

## 🛠️ Tech Stack

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend:** FastAPI, Python 3.13, `yt-dlp`, Uvicorn
- **Audio Processing:** FFmpeg
