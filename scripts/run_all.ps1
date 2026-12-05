# Launch Policy Specialist (:9001) and FastAPI Backend (:8000) in separate PowerShell windows.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Py = Join-Path $Root ".venv\Scripts\python.exe"

if (-not (Test-Path $Py)) {
    Write-Error "Virtualenv Python not found at $Py. Run: uv venv --python 3.11 .venv"
    exit 1
}

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$Root'; Write-Host 'Starting GIT Policy Specialist on :9001...' -ForegroundColor Cyan; & '$Py' -m specialist.server"
)

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$Root'; Write-Host 'Starting GIT Helpdesk Backend on :8000...' -ForegroundColor Green; & '$Py' -m uvicorn app.api.main:app --host 0.0.0.0 --port 8000"
)

Write-Host "Opened Specialist (:9001) and Backend (:8000) windows."
Write-Host "Start n8n in Terminal 3 if not already running: docker compose --env-file .env -f n8n/docker-compose.yml up -d"
