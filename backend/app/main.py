import hmac
import secrets
from pathlib import Path
from typing import Annotated

from fastapi import Cookie, FastAPI, HTTPException, Response
from pydantic import BaseModel
from fastapi.staticfiles import StaticFiles


class LoginRequest(BaseModel):
    username: str
    password: str


class AuthStatus(BaseModel):
    authenticated: bool


def create_app(static_dir: Path | None = None) -> FastAPI:
    app = FastAPI(title="Project Management API")
    app.state.sessions = set()

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/api/auth/login", response_model=AuthStatus)
    def login(credentials: LoginRequest, response: Response) -> AuthStatus:
        if not (
            hmac.compare_digest(credentials.username, "user")
            and hmac.compare_digest(credentials.password, "password")
        ):
            raise HTTPException(status_code=401, detail="Invalid username or password")

        session_id = secrets.token_urlsafe(32)
        app.state.sessions.add(session_id)
        response.set_cookie(
            key="pm_session",
            value=session_id,
            httponly=True,
            samesite="lax",
            path="/",
        )
        return AuthStatus(authenticated=True)

    @app.get("/api/auth/session", response_model=AuthStatus)
    def session(
        pm_session: Annotated[str | None, Cookie()] = None,
    ) -> AuthStatus:
        return AuthStatus(authenticated=pm_session in app.state.sessions)

    @app.post("/api/auth/logout", response_model=AuthStatus)
    def logout(
        response: Response,
        pm_session: Annotated[str | None, Cookie()] = None,
    ) -> AuthStatus:
        if pm_session is not None:
            app.state.sessions.discard(pm_session)
        response.delete_cookie(
            key="pm_session",
            httponly=True,
            samesite="lax",
            path="/",
        )
        return AuthStatus(authenticated=False)

    frontend_dir = static_dir or Path(__file__).parent / "static"
    if frontend_dir.is_dir():
        app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")

    return app


app = create_app()
