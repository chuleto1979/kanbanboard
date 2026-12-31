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

## OpenRouter smoke test

Create a root `.env` file and set `OPENROUTER_API_KEY` to your OpenRouter key. The file is ignored by Git; keep the key private. Restart the app so Compose passes the key to the backend container. The key is never sent to the frontend.

After signing in, manually invoke `POST /api/ai/smoke-test` at `http://localhost:8000`. For example, run this in the browser console:

```js
fetch("/api/ai/smoke-test", { method: "POST" }).then((response) => response.json())
```

The response contains the model's answer. The request requires the signed-in session cookie.

## AI chat API

Click the AI icon at the top right of the board to open the chat popup. Close it with its Close button or Escape; the conversation remains available when reopened. `POST /api/ai/chat` requires the signed-in session cookie. The request includes the current question and prior user/assistant messages; omit `history` when there are no prior messages:

```json
{
  "question": "Move the roadmap card to In Progress",
  "history": [
    { "role": "user", "content": "Which cards are in Backlog?" },
    { "role": "assistant", "content": "There are two cards in Backlog." }
  ]
}
```

The backend loads the signed-in user's current board; clients must not send a board snapshot. History is supplied by the client for each request and is not stored by the backend. It accepts up to 20 prior messages, with `user` or `assistant` roles. The question and each history message are limited to 4,000 characters.

The response has `reply` and `board_update` fields. `board_update` is `null` when no change was made; otherwise it contains the canonical full board after the update was validated and persisted. Malformed AI output or a rejected board update returns an error and does not change the board.

Stop only this app's container with the matching `stop-macos.sh`, `stop-linux.sh`, or `stop-windows.bat` script. The scripts use the repository's Compose file, so they can also be run from another working directory.

## Tests

From `frontend/`, run unit tests, coverage, and lint checks with `npm run test:unit`, `npm run test:unit:coverage`, and `npm run lint`. To run browser tests against the production container, start the app using the platform script above, then run `npm run test:e2e`. AI chat tests mock the model response and do not call OpenRouter. Stop the app with the matching stop script when finished.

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
