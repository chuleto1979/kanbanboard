# SQLite database approach

This document and [database-schema.json](./database-schema.json) record the approved Part 5 proposal. The SQLite schema and persistence are implemented in Part 6.

## Relational model

- `users` stores stable user IDs and unique usernames. The MVP login remains hardcoded in the backend, so the password is not stored in SQLite.
- `boards.user_id` is unique, enforcing at most one board per user while allowing multiple users.
- `board_columns` belong to a board and have a `position` for board order. The MVP seeds the current five columns and allows renaming only; the API will not add or delete columns.
- `cards` belong to one `board_columns` row and have a `position` for ordering within that column. Card content matches the current frontend model: title and details.
- Foreign keys cascade from users to boards, boards to columns, and columns to cards. Enable SQLite foreign-key enforcement on every connection.

IDs are text so the existing board, column, and card IDs can be retained. Timestamps are stored as UTC ISO 8601 text. Position values start at zero and are unique within their board or column.

## Initialization and persistence

The database file is `data/pm.sqlite3`, selected through `DATABASE_PATH` and bind-mounted to `/app/data/pm.sqlite3` in the container so data survives image rebuilds and container restarts. The `data/` directory and database files are ignored by Git and excluded from the Docker build context.

On first initialization, the backend creates tables if absent and seeds the `user` record, its single `Kanban Studio` board, the current five ordered columns, and the existing sample cards from `frontend/src/lib/kanban.ts`. Seeding occurs once in a transaction. Subsequent starts preserve user data rather than reseeding it. The implementation uses Python's standard `sqlite3` module and transactions; no ORM is used.

The current in-memory sign-in session is not persisted. Once authenticated, the MVP backend maps the session to the seeded user ID `user`. A full-board update writes columns and cards atomically so a failed update cannot leave partial ordering or content changes.

## Board API

Both board routes require the `pm_session` cookie issued by `/api/auth/login`.

- `GET /api/board` returns the signed-in user's board using the frontend shape: `{ "columns": [{ "id", "title", "cardIds" }], "cards": { "<id>": { "id", "title", "details" } } }`.
- `PUT /api/board` accepts and returns that same shape. It supports renaming the fixed columns and adding, editing, removing, moving, and ordering cards. Column IDs and order must remain the seeded five columns; each card must be listed in exactly one column.
- Missing authentication returns `401`; malformed or disallowed board changes return `422`; a user without a board returns `404`.
- A valid update is written transactionally. Card/column ordering and board data are returned from SQLite after saving.

The approved MVP user is mapped to the seeded user ID `user`. Authentication still uses the in-memory session behavior described in [LOCAL_DEVELOPMENT.md](./LOCAL_DEVELOPMENT.md).

## Frontend integration

The static frontend uses relative `/api/board` requests, so the browser sends the session cookie to FastAPI on the same origin without CORS configuration. The board is displayed only after the initial GET succeeds. Each rename, card creation/removal, or card move is saved with PUT; the frontend applies the returned board only after the save succeeds. While a save is pending, board controls are disabled. Failed loads can be retried, and failed saves leave the last persisted board visible and retain card-entry drafts for retry.
