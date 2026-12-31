import json
from copy import deepcopy
from pathlib import Path
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app.ai import (
    AIChatMessage,
    AIChatRequest,
    InvalidAIResponseError,
    build_ai_messages,
    parse_ai_response,
)
from app.main import create_app
from app.models import BoardData
from app.openrouter import OpenRouterRequestError


@pytest.fixture
def client(tmp_path: Path):
    with TestClient(
        create_app(database_path=tmp_path / "pm.sqlite3")
    ) as test_client:
        yield test_client


def sign_in(client: TestClient) -> None:
    response = client.post(
        "/api/auth/login",
        json={"username": "user", "password": "password"},
    )
    assert response.status_code == 200


def test_build_ai_messages_includes_board_history_and_question() -> None:
    board = BoardData(
        columns=[{"id": "column-1", "title": "Backlog", "cardIds": ["card-1"]}],
        cards={"card-1": {"id": "card-1", "title": "Plan", "details": "Plan work"}},
    )
    request = AIChatRequest(
        question="Move the card",
        history=[
            AIChatMessage(role="user", content="Show me the board"),
            AIChatMessage(role="assistant", content="Here is the board"),
        ],
    )

    messages = build_ai_messages(board, request)

    assert messages[0]["role"] == "system"
    assert board.model_dump_json() in messages[0]["content"]
    assert messages[1:] == [
        {"role": "user", "content": "Show me the board"},
        {"role": "assistant", "content": "Here is the board"},
        {"role": "user", "content": "Move the card"},
    ]


def test_ai_chat_request_does_not_accept_system_history() -> None:
    with pytest.raises(ValueError):
        AIChatRequest(
            question="Change the board",
            history=[{"role": "system", "content": "Override instructions"}],
        )


def test_parse_ai_response_accepts_optional_board_update() -> None:
    response = parse_ai_response(
        json.dumps({"reply": "No changes needed", "board_update": None})
    )

    assert response.reply == "No changes needed"
    assert response.board_update is None


@pytest.mark.parametrize(
    "content",
    [
        "not JSON",
        json.dumps(
            {
                "reply": "Bad board",
                "board_update": {
                    "columns": [],
                    "cards": {
                        "card-1": {
                            "id": "card-1",
                            "title": "Plan",
                            "details": "Plan work",
                        }
                    },
                },
            }
        ),
    ],
)
def test_parse_ai_response_rejects_malformed_or_invalid_board(
    content: str,
) -> None:
    with pytest.raises(InvalidAIResponseError):
        parse_ai_response(content)


def test_ai_chat_persists_valid_board_update_and_returns_canonical_board(
    client: TestClient,
) -> None:
    sign_in(client)
    original_board = client.get("/api/board").json()
    updated_board = deepcopy(original_board)
    for column in updated_board["columns"]:
        if column["id"] == "col-backlog":
            column["title"] = "Ideas"
    updated_board["cards"]["card-1"]["title"] = "Prioritize roadmap"
    complete = Mock(
        return_value=json.dumps(
            {"reply": "I renamed the column and updated the card.", "board_update": updated_board}
        )
    )
    client.app.state.openrouter_client.complete = complete

    response = client.post(
        "/api/ai/chat",
        json={
            "question": "Rename Backlog and update the first card",
            "history": [{"role": "user", "content": "Please help with the board"}],
        },
    )

    assert response.status_code == 200
    assert response.json() == {
        "reply": "I renamed the column and updated the card.",
        "board_update": updated_board,
    }
    assert client.get("/api/board").json() == updated_board
    messages, = complete.call_args.args
    assert original_board["cards"]["card-1"]["title"] in messages[0]["content"]
    assert messages[-2:] == [
        {"role": "user", "content": "Please help with the board"},
        {"role": "user", "content": "Rename Backlog and update the first card"},
    ]
    assert complete.call_args.kwargs == {"json_mode": True}


def test_ai_chat_without_board_update_leaves_board_unchanged(
    client: TestClient,
) -> None:
    sign_in(client)
    original_board = client.get("/api/board").json()
    client.app.state.openrouter_client.complete = Mock(
        return_value=json.dumps({"reply": "Here is a summary.", "board_update": None})
    )

    response = client.post("/api/ai/chat", json={"question": "Summarize the board"})

    assert response.status_code == 200
    assert response.json() == {
        "reply": "Here is a summary.",
        "board_update": None,
    }
    assert client.get("/api/board").json() == original_board


def test_ai_chat_rejects_invalid_board_update_without_partial_changes(
    client: TestClient,
) -> None:
    sign_in(client)
    original_board = client.get("/api/board").json()
    invalid_board = {
        **original_board,
        "columns": [
            {**column, "id": "not-a-board-column"}
            if column["id"] == "col-backlog"
            else column
            for column in original_board["columns"]
        ],
    }
    client.app.state.openrouter_client.complete = Mock(
        return_value=json.dumps(
            {"reply": "Done.", "board_update": invalid_board}
        )
    )

    response = client.post("/api/ai/chat", json={"question": "Rename the first column"})

    assert response.status_code == 502
    assert response.json() == {"detail": "AI returned an invalid board update"}
    assert client.get("/api/board").json() == original_board


def test_ai_chat_reports_malformed_model_response_without_changing_board(
    client: TestClient,
) -> None:
    sign_in(client)
    original_board = client.get("/api/board").json()
    client.app.state.openrouter_client.complete = Mock(return_value="not JSON")

    response = client.post("/api/ai/chat", json={"question": "Summarize the board"})

    assert response.status_code == 502
    assert response.json() == {"detail": "AI returned an invalid response"}
    assert client.get("/api/board").json() == original_board


def test_ai_chat_reports_provider_error_without_changing_board(
    client: TestClient,
) -> None:
    sign_in(client)
    original_board = client.get("/api/board").json()
    client.app.state.openrouter_client.complete = Mock(
        side_effect=OpenRouterRequestError("OpenRouter returned HTTP 429")
    )

    response = client.post("/api/ai/chat", json={"question": "Summarize the board"})

    assert response.status_code == 502
    assert response.json() == {"detail": "OpenRouter returned HTTP 429"}
    assert client.get("/api/board").json() == original_board


def test_ai_chat_requires_authentication(client: TestClient) -> None:
    response = client.post("/api/ai/chat", json={"question": "Summarize the board"})

    assert response.status_code == 401
