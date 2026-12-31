import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

from app.database import (
    BoardNotFoundError,
    connect,
    initialize_database,
    load_board,
    save_board,
)
from app.models import BoardData, Card


def test_initialize_creates_and_seeds_database(tmp_path: Path) -> None:
    database_path = tmp_path / "data" / "pm.sqlite3"

    initialize_database(database_path)

    assert database_path.is_file()
    board = load_board(database_path, "user")
    assert [column.title for column in board.columns] == [
        "Backlog",
        "Discovery",
        "In Progress",
        "Review",
        "Done",
    ]
    assert len(board.cards) == 8

    with closing(connect(database_path)) as connection:
        assert connection.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        tables = {
            row["name"]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }
    assert tables == {"users", "boards", "board_columns", "cards"}


def test_initialize_is_idempotent_and_preserves_board_changes(
    tmp_path: Path,
) -> None:
    database_path = tmp_path / "pm.sqlite3"
    initialize_database(database_path)
    board = load_board(database_path, "user")
    board.columns[0].title = "Ideas"
    save_board(database_path, "user", board)

    initialize_database(database_path)

    assert load_board(database_path, "user").columns[0].title == "Ideas"


def test_save_board_persists_renames_moves_additions_and_removals(
    tmp_path: Path,
) -> None:
    database_path = tmp_path / "pm.sqlite3"
    initialize_database(database_path)
    board = load_board(database_path, "user")
    board.columns[0].title = "Ideas"
    board.columns[0].cardIds.remove("card-2")
    board.columns[3].cardIds.insert(0, "card-1")
    board.columns[4].cardIds.append("card-new")
    board.cards.pop("card-2")
    board.cards["card-1"].title = "Roadmap themes"
    board.cards["card-new"] = Card(
        id="card-new",
        title="New task",
        details="Created through board update.",
    )

    save_board(database_path, "user", board)
    persisted = load_board(database_path, "user")

    assert persisted.columns[0].title == "Ideas"
    assert persisted.columns[0].cardIds == []
    assert persisted.columns[3].cardIds == ["card-1", "card-6"]
    assert persisted.columns[4].cardIds == ["card-7", "card-8", "card-new"]
    assert "card-2" not in persisted.cards
    assert persisted.cards["card-1"].title == "Roadmap themes"
    assert persisted.cards["card-new"].details == "Created through board update."


def test_user_boards_are_isolated_and_one_board_per_user_is_enforced(
    tmp_path: Path,
) -> None:
    database_path = tmp_path / "pm.sqlite3"
    initialize_database(database_path)
    with closing(connect(database_path)) as connection:
        with connection:
            connection.execute(
                "INSERT INTO users (id, username, created_at) VALUES (?, ?, ?)",
                ("other", "other", "2026-01-01T00:00:00Z"),
            )
            connection.execute(
                """INSERT INTO boards
                   (id, user_id, title, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?)""",
                (
                    "board-other",
                    "other",
                    "Other Board",
                    "2026-01-01T00:00:00Z",
                    "2026-01-01T00:00:00Z",
                ),
            )
            connection.execute(
                """INSERT INTO board_columns (id, board_id, title, position)
                   VALUES (?, ?, ?, ?)""",
                ("other-backlog", "board-other", "Other backlog", 0),
            )

    assert load_board(database_path, "user").columns[0].title == "Backlog"
    assert load_board(database_path, "other").columns[0].title == "Other backlog"
    with closing(connect(database_path)) as connection:
        with pytest.raises(sqlite3.IntegrityError):
            with connection:
                connection.execute(
                    """INSERT INTO boards
                       (id, user_id, title, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?)""",
                    (
                        "second-board",
                        "other",
                        "Second board",
                        "2026-01-01T00:00:00Z",
                        "2026-01-01T00:00:00Z",
                    ),
                )


def test_load_board_reports_missing_user_board(tmp_path: Path) -> None:
    database_path = tmp_path / "pm.sqlite3"
    initialize_database(database_path)

    with pytest.raises(BoardNotFoundError):
        load_board(database_path, "missing-user")
