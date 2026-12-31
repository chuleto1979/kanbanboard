import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from app.models import BoardData

MVP_USER_ID = "user"
MVP_BOARD_ID = "board-user"

INITIAL_COLUMNS = [
    ("col-backlog", "Backlog"),
    ("col-discovery", "Discovery"),
    ("col-progress", "In Progress"),
    ("col-review", "Review"),
    ("col-done", "Done"),
]

INITIAL_CARDS = [
    (
        "card-1",
        "col-backlog",
        0,
        "Align roadmap themes",
        "Draft quarterly themes with impact statements and metrics.",
    ),
    (
        "card-2",
        "col-backlog",
        1,
        "Gather customer signals",
        "Review support tags, sales notes, and churn feedback.",
    ),
    (
        "card-3",
        "col-discovery",
        0,
        "Prototype analytics view",
        "Sketch initial dashboard layout and key drill-downs.",
    ),
    (
        "card-4",
        "col-progress",
        0,
        "Refine status language",
        "Standardize column labels and tone across the board.",
    ),
    (
        "card-5",
        "col-progress",
        1,
        "Design card layout",
        "Add hierarchy and spacing for scanning dense lists.",
    ),
    (
        "card-6",
        "col-review",
        0,
        "QA micro-interactions",
        "Verify hover, focus, and loading states.",
    ),
    (
        "card-7",
        "col-done",
        0,
        "Ship marketing page",
        "Final copy approved and asset pack delivered.",
    ),
    (
        "card-8",
        "col-done",
        1,
        "Close onboarding sprint",
        "Document release notes and share internally.",
    ),
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS boards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'Kanban Studio',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_columns (
    id TEXT PRIMARY KEY,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    position INTEGER NOT NULL CHECK (position >= 0),
    UNIQUE (board_id, position)
);

CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    column_id TEXT NOT NULL REFERENCES board_columns(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    details TEXT NOT NULL,
    position INTEGER NOT NULL CHECK (position >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (column_id, position)
);
"""


class BoardNotFoundError(Exception):
    pass


class InvalidBoardError(Exception):
    pass


def connect(database_path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace(
        "+00:00", "Z"
    )


def initialize_database(database_path: Path) -> None:
    database_path.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(database_path)) as connection:
        connection.executescript(SCHEMA)
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            now = timestamp()
            user = connection.execute(
                "SELECT id FROM users WHERE id = ?", (MVP_USER_ID,)
            ).fetchone()
            if user is None:
                connection.execute(
                    "INSERT INTO users (id, username, created_at) VALUES (?, ?, ?)",
                    (MVP_USER_ID, "user", now),
                )

            board = connection.execute(
                "SELECT id FROM boards WHERE user_id = ?", (MVP_USER_ID,)
            ).fetchone()
            if board is None:
                connection.execute(
                    """INSERT INTO boards
                       (id, user_id, title, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?)""",
                    (MVP_BOARD_ID, MVP_USER_ID, "Kanban Studio", now, now),
                )
                connection.executemany(
                    """INSERT INTO board_columns
                       (id, board_id, title, position)
                       VALUES (?, ?, ?, ?)""",
                    [
                        (column_id, MVP_BOARD_ID, title, position)
                        for position, (column_id, title) in enumerate(INITIAL_COLUMNS)
                    ],
                )
                connection.executemany(
                    """INSERT INTO cards
                       (id, column_id, title, details, position, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    [
                        (card_id, column_id, title, details, position, now, now)
                        for card_id, column_id, position, title, details in INITIAL_CARDS
                    ],
                )


def load_board(database_path: Path, user_id: str) -> BoardData:
    with closing(connect(database_path)) as connection:
        board = connection.execute(
            "SELECT id FROM boards WHERE user_id = ?", (user_id,)
        ).fetchone()
        if board is None:
            raise BoardNotFoundError

        column_rows = connection.execute(
            """SELECT id, title FROM board_columns
               WHERE board_id = ? ORDER BY position""",
            (board["id"],),
        ).fetchall()
        card_rows = connection.execute(
            """SELECT cards.id, cards.title, cards.details, cards.column_id
               FROM cards
               JOIN board_columns ON board_columns.id = cards.column_id
               WHERE board_columns.board_id = ?
               ORDER BY board_columns.position, cards.position""",
            (board["id"],),
        ).fetchall()

    columns = [
        {"id": row["id"], "title": row["title"], "cardIds": []}
        for row in column_rows
    ]
    columns_by_id = {column["id"]: column for column in columns}
    cards: dict[str, dict[str, str]] = {}
    for row in card_rows:
        columns_by_id[row["column_id"]]["cardIds"].append(row["id"])
        cards[row["id"]] = {
            "id": row["id"],
            "title": row["title"],
            "details": row["details"],
        }

    return BoardData(columns=columns, cards=cards)


def save_board(database_path: Path, user_id: str, board_data: BoardData) -> None:
    with closing(connect(database_path)) as connection:
        with connection:
            connection.execute("BEGIN IMMEDIATE")
            board = connection.execute(
                "SELECT id FROM boards WHERE user_id = ?", (user_id,)
            ).fetchone()
            if board is None:
                raise BoardNotFoundError

            board_id = board["id"]
            column_rows = connection.execute(
                """SELECT id FROM board_columns
                   WHERE board_id = ? ORDER BY position""",
                (board_id,),
            ).fetchall()
            existing_column_ids = [row["id"] for row in column_rows]
            submitted_column_ids = [column.id for column in board_data.columns]
            if submitted_column_ids != existing_column_ids:
                raise InvalidBoardError(
                    "The board's fixed columns cannot be added, removed, or reordered."
                )

            existing_rows = connection.execute(
                """SELECT cards.id FROM cards
                   JOIN board_columns ON board_columns.id = cards.column_id
                   WHERE board_columns.board_id = ?""",
                (board_id,),
            ).fetchall()
            existing_card_ids = {row["id"] for row in existing_rows}
            submitted_card_ids = set(board_data.cards)

            for card_id in submitted_card_ids - existing_card_ids:
                existing = connection.execute(
                    "SELECT 1 FROM cards WHERE id = ?", (card_id,)
                ).fetchone()
                if existing is not None:
                    raise InvalidBoardError("A card ID is already in use.")

            max_position_row = connection.execute(
                """SELECT COALESCE(MAX(cards.position), -1) AS max_position
                   FROM cards
                   JOIN board_columns ON board_columns.id = cards.column_id
                   WHERE board_columns.board_id = ?""",
                (board_id,),
            ).fetchone()
            max_new_position = max(
                (len(column.cardIds) - 1 for column in board_data.columns),
                default=-1,
            )
            offset = (
                max(max_position_row["max_position"], max_new_position)
                + len(board_data.cards)
                + 1
            )
            if existing_card_ids:
                connection.execute(
                    """UPDATE cards SET position = position + ?
                       WHERE column_id IN (
                           SELECT id FROM board_columns WHERE board_id = ?
                       )""",
                    (offset, board_id),
                )

            for card_id in existing_card_ids - submitted_card_ids:
                connection.execute("DELETE FROM cards WHERE id = ?", (card_id,))

            now = timestamp()
            for column in board_data.columns:
                connection.execute(
                    "UPDATE board_columns SET title = ? WHERE id = ?",
                    (column.title, column.id),
                )
                for position, card_id in enumerate(column.cardIds):
                    card = board_data.cards[card_id]
                    if card_id in existing_card_ids:
                        connection.execute(
                            """UPDATE cards
                               SET column_id = ?, title = ?, details = ?,
                                   position = ?, updated_at = ?
                               WHERE id = ?""",
                            (
                                column.id,
                                card.title,
                                card.details,
                                position,
                                now,
                                card_id,
                            ),
                        )
                    else:
                        connection.execute(
                            """INSERT INTO cards
                               (id, column_id, title, details, position, created_at, updated_at)
                               VALUES (?, ?, ?, ?, ?, ?, ?)""",
                            (
                                card_id,
                                column.id,
                                card.title,
                                card.details,
                                position,
                                now,
                                now,
                            ),
                        )

            connection.execute(
                "UPDATE boards SET updated_at = ? WHERE id = ?", (now, board_id)
            )
