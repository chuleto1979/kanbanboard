# Backend guidance

## Current app

The backend is a FastAPI application in `app/main.py`. It serves the exported frontend at `/`, provides `/api/health`, and checks the MVP `user` / `password` credentials at `/api/auth/login`. Authentication uses an HttpOnly session cookie held in the backend process's in-memory session set; sessions are lost when the process restarts. SQLite initialization, authenticated board read/update routes, and transactional board persistence are implemented. AI integration remains planned in `docs/PLAN.md`.

## Dependencies and tests

Use `uv` with `pyproject.toml` and the checked-in `uv.lock` to manage dependencies. Application dependencies are kept separate from the `dev` dependency group.

Run backend tests from `backend/` with `uv run pytest`. Measure line coverage with `uv run coverage run --branch --source=app -m pytest` followed by `uv run coverage report --fail-under=80`. Tests use FastAPI's `TestClient` and should cover meaningful route behavior without depending on external services.

## Conventions

- Keep route handlers and related code small and use FastAPI/Pydantic types for API contracts.
- Return explicit errors for failed operations; do not silently substitute success-shaped results.
- Keep SQLite access in `app/database.py`; initialize the database through the FastAPI lifespan and enable foreign keys for every connection.
- Board updates preserve the fixed ordered columns and transactionally persist card content and ordering.
- Keep secrets server-side and out of responses and logs.
- Use temporary databases and mocked external calls in tests when those features are added.
- Follow the root `AGENTS.md` and `docs/PLAN.md` for product requirements and phase approval gates.