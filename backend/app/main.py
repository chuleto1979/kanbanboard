import hmac
import logging
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.ai import (
    AIChatRequest,
    AIChatResponse,
    InvalidAIResponseError,
    build_ai_messages,
    parse_ai_response,
)
from app.database import (
    MVP_USER_ID,
    BoardNotFoundError,
    InvalidBoardError,
    initialize_database,
    load_board,
    save_board,
)
from app.models import BoardData
from app.openrouter import (
    OpenRouterClient,
    OpenRouterConfigurationError,
    OpenRouterRequestError,
)

logger = logging.getLogger(__name__)


class LoginRequest(BaseModel):
    username: str
    password: str


class AuthStatus(BaseModel):
    authenticated: bool


class SmokeTestResponse(BaseModel):
    answer: str


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database(app.state.database_path)
    yield


def create_app(
    static_dir: Path | None = None,
    database_path: Path | None = None,
) -> FastAPI:
    app = FastAPI(title="Project Management API", lifespan=lifespan)
    app.state.sessions = set()
    app.state.openrouter_client = OpenRouterClient()
    app.state.database_path = database_path or Path(
        os.environ.get(
            "DATABASE_PATH",
            Path(__file__).resolve().parents[2] / "data" / "pm.sqlite3",
        )
    )

    @app.exception_handler(sqlite3.Error)
    async def handle_database_error(
        request: Request, error: sqlite3.Error
    ) -> JSONResponse:
        logger.error(
            "SQLite operation failed",
            exc_info=(type(error), error, error.__traceback__),
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Database operation failed"},
        )

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    def require_authenticated_user(
        pm_session: Annotated[str | None, Cookie()] = None,
    ) -> str:
        if pm_session not in app.state.sessions:
            raise HTTPException(status_code=401, detail="Authentication required")
        return MVP_USER_ID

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

    @app.get("/api/board", response_model=BoardData)
    def get_board(
        user_id: Annotated[str, Depends(require_authenticated_user)],
    ) -> BoardData:
        try:
            return load_board(app.state.database_path, user_id)
        except BoardNotFoundError as error:
            raise HTTPException(status_code=404, detail="Board not found") from error

    @app.put("/api/board", response_model=BoardData)
    def put_board(
        board: BoardData,
        user_id: Annotated[str, Depends(require_authenticated_user)],
    ) -> BoardData:
        try:
            save_board(app.state.database_path, user_id, board)
            return load_board(app.state.database_path, user_id)
        except BoardNotFoundError as error:
            raise HTTPException(status_code=404, detail="Board not found") from error
        except InvalidBoardError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error

    @app.post(
        "/api/ai/smoke-test",
        response_model=SmokeTestResponse,
        dependencies=[Depends(require_authenticated_user)],
    )
    def ai_smoke_test() -> SmokeTestResponse:
        try:
            answer = app.state.openrouter_client.complete(
                [
                    {
                        "role": "user",
                        "content": "What is 2 + 2? Reply with only the number.",
                    }
                ]
            )
        except OpenRouterConfigurationError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        except OpenRouterRequestError as error:
            raise HTTPException(status_code=502, detail=str(error)) from error

        return SmokeTestResponse(answer=answer)

    @app.post(
        "/api/ai/chat",
        response_model=AIChatResponse,
    )
    def ai_chat(
        chat_request: AIChatRequest,
        user_id: Annotated[str, Depends(require_authenticated_user)],
    ) -> AIChatResponse:
        try:
            board = load_board(app.state.database_path, user_id)
        except BoardNotFoundError as error:
            raise HTTPException(status_code=404, detail="Board not found") from error

        try:
            content = app.state.openrouter_client.complete(
                build_ai_messages(board, chat_request),
                json_mode=True,
            )
        except OpenRouterConfigurationError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        except OpenRouterRequestError as error:
            raise HTTPException(status_code=502, detail=str(error)) from error

        try:
            ai_response = parse_ai_response(content)
        except InvalidAIResponseError as error:
            raise HTTPException(
                status_code=502, detail="AI returned an invalid response"
            ) from error

        if ai_response.board_update is not None:
            try:
                save_board(
                    app.state.database_path,
                    user_id,
                    ai_response.board_update,
                )
                updated_board = load_board(app.state.database_path, user_id)
            except InvalidBoardError as error:
                raise HTTPException(
                    status_code=502, detail="AI returned an invalid board update"
                ) from error
            except BoardNotFoundError as error:
                raise HTTPException(
                    status_code=404, detail="Board not found"
                ) from error

            return AIChatResponse(
                reply=ai_response.reply,
                board_update=updated_board,
            )

        return ai_response

    frontend_dir = static_dir or Path(__file__).parent / "static"
    if frontend_dir.is_dir():
        app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")

    return app


app = create_app()
