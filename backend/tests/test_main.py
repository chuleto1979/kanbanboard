from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.main import create_app


def test_root_serves_static_frontend(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<main>Kanban board</main>")
    client = TestClient(create_app(tmp_path))

    response = client.get("/")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "<main>Kanban board</main>" in response.text


def test_health_returns_ok() -> None:
    client = TestClient(create_app())

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_static_frontend_does_not_capture_api_routes(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<main>Kanban board</main>")
    client = TestClient(create_app(tmp_path))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize(
    ("username", "password"),
    [("user", "wrong"), ("not-user", "password")],
)
def test_login_rejects_invalid_credentials(username: str, password: str) -> None:
    client = TestClient(create_app())

    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid username or password"
    assert client.get("/api/auth/session").json() == {"authenticated": False}


def test_login_session_and_logout() -> None:
    app = create_app()
    client = TestClient(app)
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
