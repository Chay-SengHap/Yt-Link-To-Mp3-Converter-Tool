@echo off
echo ========================================================
echo Starting FastAPI Backend Server on http://127.0.0.1:8000
echo ========================================================
cd backend
venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
pause
