@echo off
setlocal
set "COMPOSE_FILE=%~dp0..\compose.yaml"

where docker >nul 2>nul
if errorlevel 1 (
    echo Docker is required. Install and start Docker Desktop, then retry.
    exit /b 1
)

docker compose -f "%COMPOSE_FILE%" up --build -d --wait --wait-timeout 45
if errorlevel 1 exit /b 1
echo Project Management app is available at http://localhost:8000
