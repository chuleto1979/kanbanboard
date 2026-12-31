# Server scripts

This directory contains start and stop scripts for the local Docker Compose app:

- `start-macos.sh` / `stop-macos.sh` for macOS
- `start-linux.sh` / `stop-linux.sh` for Linux
- `start-windows.bat` / `stop-windows.bat` for Windows

The scripts resolve `compose.yaml` relative to their own location and only start or stop this project's `app` service. Keep errors from Docker visible and do not stop unrelated containers.