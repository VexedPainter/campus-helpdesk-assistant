@echo off
setlocal
set "ROOT=%~dp0.."
set "PY=%ROOT%\.venv\Scripts\python.exe"

if not exist "%PY%" (
    echo Virtualenv Python not found at "%PY%". Run: uv venv --python 3.11 .venv
    exit /b 1
)

start "GIT Policy Specialist (:9001)" cmd /k "cd /d "%ROOT%" && "%PY%" -m specialist.server"
start "GIT Helpdesk Backend (:8000)" cmd /k "cd /d "%ROOT%" && "%PY%" -m uvicorn app.api.main:app --host 0.0.0.0 --port 8000"

echo Opened Specialist (:9001) and Backend (:8000) windows.
echo Start n8n in Terminal 3 if not already running: docker compose --env-file .env -f n8n/docker-compose.yml up -d
