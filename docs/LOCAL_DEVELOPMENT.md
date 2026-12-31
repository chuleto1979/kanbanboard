# Local development

## Prerequisites

- Docker Desktop on macOS or Windows, or Docker Engine with the Compose plugin on Linux.
- Docker must be running before using the scripts.

## Start and stop

Run the matching start script from the project root:

- macOS: `./scripts/start-macos.sh`
- Linux: `./scripts/start-linux.sh`
- Windows: `scripts\start-windows.bat`

The app is available at `http://localhost:8000`; its API health route is `http://localhost:8000/api/health`. SQLite data is stored in `data/pm.sqlite3` and survives container rebuilds and restarts.
Sign-in sessions are held in memory for this MVP and are cleared when the app container restarts.

Stop only this app's container with the matching `stop-macos.sh`, `stop-linux.sh`, or `stop-windows.bat` script. The scripts use the repository's Compose file, so they can also be run from another working directory.

## Tests

From `frontend/`, run the unit tests and lint checks with `npm run test:unit` and `npm run lint`. To run the browser tests against the production container, start the app using the platform script above, then run `npm run test:e2e`. Stop the app with the matching stop script when finished.

Backend unit tests can be run from the repository root with:

```bash
docker run --rm --entrypoint uv -v "$PWD/backend:/app" -w /app ghcr.io/astral-sh/uv:python3.13-bookworm-slim run --frozen --group dev pytest
```

Measure backend coverage from the repository root with:

```bash
docker run --rm --entrypoint sh -v "$PWD/backend:/app" -w /app ghcr.io/astral-sh/uv:python3.13-bookworm-slim -c 'uv run --frozen --group dev coverage run --branch --source=app -m pytest && uv run --frozen --group dev coverage report --fail-under=80'
```

## Platform validation

The macOS start/stop scripts were exercised with Docker, including route smoke tests. The Linux shell scripts were syntax-checked and exercised from a macOS shell, but not on a Linux host. The Windows batch scripts were not executed because a Windows host was unavailable.
