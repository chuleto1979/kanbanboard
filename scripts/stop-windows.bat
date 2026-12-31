@echo off
setlocal
set "COMPOSE_FILE=%~dp0..\compose.yaml"

where docker >nul 2>nul
if errorlevel 1 (
    echo Docker is required to stop the Project Management app.
    exit /b 1
)

docker compose -f "%COMPOSE_FILE%" stop app
