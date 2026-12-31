from contextlib import closing
from pathlib import Path
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app.database import connect
from app.main import create_app
from app.openrouter import OpenRouterConfigurationError, OpenRouterRequestError


@pytest.fixture
def client(tmp_path: Path):
    with TestClient(
        create_app(database_path=tmp_path / "pm.sqlite3")
    ) as test_client:
        yield test_client


def test_root_serves_static_frontend(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<main>Kanban board</main>")
    with TestClient(
        create_app(static_dir=tmp_path, database_path=tmp_path / "pm.sqlite3")
    ) as client:
        response = client.get("/")

        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/html")
        assert "<main>Kanban board</main>" in response.text


def test_health_returns_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_static_frontend_does_not_capture_api_routes(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<main>Kanban board</main>")
    with TestClient(
        create_app(static_dir=tmp_path, database_path=tmp_path / "pm.sqlite3")
    ) as client:
        response = client.get("/api/health")

        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


@pytest.mark.parametrize(
    ("username", "password"),
    [("user", "wrong"), ("not-user", "password")],
)
def test_login_rejects_invalid_credentials(
    client: TestClient, username: str, password: str
) -> None:

    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"
    assert client.get("/api/auth/session").json() == {"authenticated": False}


def test_login_session_and_logout(client: TestClient) -> None:
    app = client.app
    other_client = TestClient(app)

    response = client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    assert response.status_code == 200
    assert response.json() == {"authenticated": True}
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/session").json() == {"authenticated": True}
    assert other_client.get("/api/auth/session").json() == {"authenticated": False}

    response = client.post("/api/auth/logout")

    assert response.status_code == 200
    assert response.json() == {"authenticated": False}
    assert client.get("/api/auth/session").json() == {"authenticated": False}


def test_board_routes_require_authentication(client: TestClient) -> None:
    assert client.get("/api/board").status_code == 401
    assert client.put(
        "/api/board",
        json={"columns": [], "cards": {}},
    ).status_code == 401
    assert client.post("/api/ai/smoke-test").status_code == 401


def test_ai_smoke_test_returns_answer_from_openrouter(client: TestClient) -> None:
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    complete = Mock(return_value="4")
    client.app.state.openrouter_client.complete = complete

    response = client.post("/api/ai/smoke-test")

    assert response.status_code == 200
    assert response.json() == {"answer": "4"}
    complete.assert_called_once_with(
        [
            {
                "role": "user",
                "content": "What is 2 + 2? Reply with only the number.",
            }
        ]
    )


@pytest.mark.parametrize(
    ("error", "status_code", "detail"),
    [
        (
            OpenRouterConfigurationError("OPENROUTER_API_KEY is not configured"),
            503,
            "OPENROUTER_API_KEY is not configured",
        ),
        (
            OpenRouterRequestError("OpenRouter returned HTTP 401"),
            502,
            "OpenRouter returned HTTP 401",
        ),
    ],
)
def test_ai_smoke_test_reports_configuration_and_provider_errors(
    client: TestClient,
    error: Exception,
    status_code: int,
    detail: str,
) -> None:
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    client.app.state.openrouter_client.complete = Mock(side_effect=error)

    response = client.post("/api/ai/smoke-test")

    assert response.status_code == status_code
    assert response.json() == {"detail": detail}


def test_board_can_be_read_and_updated(client: TestClient) -> None:
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )

    response = client.get("/api/board")
    assert response.status_code == 200
    board = response.json()
    assert len(board["columns"]) == 5
    assert len(board["cards"]) == 8

    board["columns"][0]["title"] = "Ideas"
    board["columns"][0]["cardIds"].remove("card-2")
    board["columns"][3]["cardIds"].append("card-2")
    response = client.put("/api/board", json=board)

    assert response.status_code == 200
    assert response.json()["columns"][0]["title"] == "Ideas"
    assert response.json()["columns"][3]["cardIds"] == ["card-6", "card-2"]
    assert client.get("/api/board").json() == response.json()


def test_invalid_board_update_is_rejected_without_partial_changes(
    client: TestClient,
) -> None:
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    original = client.get("/api/board").json()
    invalid = {
        **original,
        "columns": [
            {"id": "new-column", "title": "New", "cardIds": []},
            *original["columns"][1:],
        ],
    }

    response = client.put("/api/board", json=invalid)

    assert response.status_code == 422
    assert client.get("/api/board").json() == original

    duplicate_card = {
        "columns": [
            {**column, "cardIds": list(column["cardIds"])}
            for column in original["columns"]
        ],
        "cards": original["cards"],
    }
    duplicate_card["columns"][1]["cardIds"].append("card-1")

    response = client.put("/api/board", json=duplicate_card)

    assert response.status_code == 422
    assert client.get("/api/board").json() == original


def test_board_routes_report_missing_board(client: TestClient) -> None:
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    board = client.get("/api/board").json()
    with closing(connect(client.app.state.database_path)) as connection:
        with connection:
            connection.execute("DELETE FROM boards WHERE user_id = 'user'")

    assert client.get("/api/board").status_code == 404
    assert client.put("/api/board", json=board).status_code == 404


def test_database_errors_are_reported_without_false_success(
    client: TestClient,
) -> None:
    client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    with closing(connect(client.app.state.database_path)) as connection:
        with connection:
            connection.execute("DROP TABLE cards")

    response = client.get("/api/board")

    assert response.status_code == 500
    assert response.json() == {"detail": "Database operation failed"}
