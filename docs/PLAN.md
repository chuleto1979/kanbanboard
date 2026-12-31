# Project plan

## Product and technical scope

- Build a local project-management MVP with a Kanban board, a hardcoded `user` / `password` sign-in, and an AI chat that can propose or make board changes.
- Keep support for multiple users in the database model, while exposing one board per user in the MVP.
- Use a Next.js frontend, a Python FastAPI backend, SQLite, and OpenRouter with `openai/gpt-oss-120b`.
- Package the app in Docker. FastAPI serves the static frontend at `/` and provides the API.
- Use `uv` to manage Python dependencies in the container. Keep the OpenRouter key in the root `.env`; do not commit it or expose it to the frontend.
- Provide start and stop scripts for macOS, Windows, and Linux in `scripts/`.
- Preserve the existing frontend demo's board behavior and color scheme while connecting it to the backend.

## Testing and quality rules

- Add tests for meaningful behavior, error cases, and important integration boundaries. Prefer existing test frameworks and patterns.
- Target at least 80% unit-test line coverage for frontend and backend production code, reporting each separately (and branch/function coverage when available).
- Do not add redundant or low-value tests solely to reach 80%. If either target is not reached with necessary tests, record the actual coverage and the untested areas; lower coverage is acceptable in that case.
- Keep unit tests isolated from external services. Mock OpenRouter and other network boundaries; use a live OpenRouter smoke test only when explicitly run with a configured key.
- Run the smallest relevant test set during each phase, then the full applicable test suites and production build before declaring the MVP complete.
- Keep documentation concise and consistent with the implemented behavior.

## Decisions in effect

- FastAPI serves the static Next.js export and API from one origin. The frontend uses relative `/api/...` paths and the same-origin session cookie; no CORS or frontend API URL configuration is needed for the Docker app.
- SQLite at `data/pm.sqlite3` is the persistent source of truth. The schema supports multiple users but enforces one board per user. Each board has five fixed, ordered columns that can be renamed but not added, removed, or reordered.
- `GET /api/board` returns the signed-in user's board in the frontend's `{ columns, cards }` shape. `PUT /api/board` accepts the full board and returns the canonical persisted board after a transaction. The API validates that every card belongs to exactly one column.
- The frontend does not show a fallback sample board at runtime. It waits for the initial GET, then sends full-board PUTs for edits and uses the server's response as state. It does not optimistically present edits as saved; controls are disabled while a save is pending.
- Column renames commit on blur or Enter rather than on each keystroke. Failed saves keep the last persisted board visible; card-entry text is retained for retry. Failed loads show a retry action, and API failures are surfaced to the user.
- Authentication is the MVP hardcoded credential check with an in-memory `HttpOnly` session cookie; sessions reset when the app process restarts. OpenRouter credentials and calls remain backend-only and are not implemented until Parts 8–10.

## Part 1: Plan and frontend documentation

- [x] Expand this plan into phases with implementation checklists, tests, and success criteria.
- [x] Document the existing frontend structure and behavior in `frontend/AGENTS.md`.
- [x] Have the user review and approve this plan before starting Part 2.

**Tests:** Documentation review only; no code tests are needed.

**Success criteria:** The plan describes the work and phase gates, the frontend guidance accurately reflects the current demo, and the user approves before implementation begins.

## Part 2: Docker and backend scaffold

- [x] Add a minimal FastAPI application under `backend/`, using `uv` for dependency management.
- [x] Add a health/example API route and a minimal example HTML response for the initial container smoke test.
- [x] Add a Dockerfile and any required Docker configuration to build and run the app locally.
- [x] Add start and stop scripts for macOS, Windows, and Linux under `scripts/`; make startup report failures clearly and stopping target only the app's container.
- [x] Document the minimum local prerequisites and commands needed to start and stop the app.

**Tests:**
- Unit-test the health/example API route and its response.
- Build and start the container, then smoke-test the example HTML at `/` and the API route over HTTP.
- Exercise the start/stop scripts on their supported platforms where available; document platform-specific checks that cannot run in the current environment.

**Success criteria:** A fresh local Docker build starts reliably, serves the example page and API response, and can be stopped with the platform-appropriate script.

## Part 3: Serve the existing frontend

- [x] Configure the Next.js app for a static production export compatible with the FastAPI static-file serving approach.
- [x] Integrate the static build into the Docker image and serve it at `/` without replacing or breaking API routes.
- [x] Preserve the existing five-column demo board, styling, add/remove/rename behavior, and drag-and-drop behavior.
- [x] Keep the frontend build and container build reproducible from documented commands.

**Tests:**
- [x] Run frontend lint, unit tests, and production build.
- [x] Run the existing Playwright checks against the production/container-served site, including board rendering, adding a card, and moving a card.
- [x] Smoke-test both the frontend route and API route in the running container.

**Success criteria:**
- [x] The container serves the static Kanban demo at `/`, API endpoints remain reachable, and the existing user-visible board behaviors pass.

## Part 4: Hardcoded sign-in experience

- [x] Add a sign-in screen that accepts only the MVP credentials `user` / `password`.
- [x] Keep the board hidden until sign-in succeeds and provide a logout action.
- [x] Treat this as a local MVP experience, not production-grade authentication; keep credential checking on the backend once the API is introduced.
- [x] Ensure the chosen sign-in state works with the static frontend and the FastAPI deployment model.

**Tests:**
- [x] Unit-test form validation and sign-in state transitions, including incorrect credentials.
- [x] Add browser tests for initial signed-out state, successful sign-in, rejected credentials, and logout.
- [x] Confirm protected board content is not visible while signed out.

**Success criteria:**
- [x] The user must sign in with the specified credentials to view the board, invalid credentials do not grant access, and logout returns to the signed-out experience.

## Part 5: Database model proposal and approval

- [x] Propose a JSON schema for users, a user's single board, columns, cards, and ordering/relationships needed to reconstruct the board.
- [x] Save the schema as JSON under `docs/` and document the SQLite persistence approach, initialization behavior, and relevant constraints.
- [x] Confirm the proposal supports multiple users in the data model while limiting the MVP to one board per user.
- [x] Obtain user sign-off on the schema and documented database approach before implementing persistence.

**Tests:**
- [x] Validate the JSON schema proposal parses as JSON and matches the documented relational model.

**Success criteria:**
- [x] The schema and database approach are documented and internally consistent with the MVP.
- [x] The user approves the proposal before Part 6 begins.

## Part 6: Persistent backend API

- [x] Implement SQLite initialization so a missing database is created with the required schema.
- [x] Add backend models and routes to read and update the signed-in user's board.
- [x] Enforce the one-board-per-user constraint and keep board, column, card, and ordering data consistent when saving updates.
- [x] Return clear, appropriate API errors for invalid input, missing data, and database failures; do not silently report failed writes as successful.
- [x] Keep the API contract documented for frontend integration.

**Tests:**
- [x] Unit-test database initialization against a new temporary database and verify the schema.
- [x] Test successful board reads and updates, isolation between users, and the one-board-per-user constraint.
- [x] Test invalid payloads, relevant missing-resource cases, and persistence across separate database connections or app lifecycles.

**Success criteria:**
- [x] The backend creates its database when absent and reliably reads/writes each user's board without cross-user leakage or loss of board structure.

## Part 7: Connect the frontend to the backend

- [x] Replace the frontend's in-memory-only board source with the backend API while preserving its existing interactions.
- [x] Load the signed-in user's board and persist board edits, including card creation, removal, movement, and column renaming.
- [x] Provide clear loading and error feedback for API operations; do not present unsaved changes as persisted.
- [x] Configure the static frontend to call the API through the same local origin in the Docker deployment.

**Tests:**
- [x] Unit-test API client behavior for successful responses and meaningful error responses.
- [x] Test frontend loading, editing, and error states with the API boundary controlled in tests.
- [x] Add an integration/browser test that edits the board, reloads the app, and verifies the changes persisted.

**Success criteria:** Board changes survive reloads via SQLite, the frontend reflects backend state, and API failures are visible and recoverable. **Met:** 18 frontend unit tests and 6 Docker browser tests pass. Browser tests verify rename/create/move persistence across reloads; mocked failed-save coverage confirms changes are not shown as saved and can be retried. Frontend line coverage is 85.07% and branch coverage is 80.24%; lint and the production build pass.

## Part 8: OpenRouter connectivity

- [x] Add a backend OpenRouter client configured from `OPENROUTER_API_KEY` and the model `openai/gpt-oss-120b`.
- [x] Keep the API key server-side and out of logs, API responses, static assets, and browser code.
- [x] Add an authenticated backend AI route for a simple `2+2` prompt.
- [x] Document how to configure the key locally without including or printing its value.

**Tests:**
- [x] Unit-test request construction, successful response handling, and relevant provider error handling with the network mocked.
- [x] Provide a manually invoked live smoke test for `2+2` that requires a configured key; do not make standard tests depend on OpenRouter availability.

**Success criteria:** With a valid key, the backend can receive a response from the configured model; without a key or with provider errors, failure is reported clearly and no secret is exposed. **Met:** The authenticated smoke-test route uses the configured model; mocked unit tests cover request construction, successful responses, missing configuration, and provider errors. The live smoke test is documented and was not run because it is an external API call.

## Part 9: Structured AI board operations

- [x] Extend the AI backend flow to provide the current board JSON, the user's question, and conversation history to the model.
- [x] Define and validate a structured response containing a user-facing reply and an optional board update.
- [x] Apply permitted board changes through the same validation and persistence rules as normal API updates.
- [x] Keep conversation history scoped to the current interaction/user as designed, and avoid treating model output as trusted input.
- [x] Document the request/response contract and behavior when the model returns no board update.

**Tests:**
- [x] Unit-test prompt/request assembly, valid structured responses, responses without updates, malformed or invalid updates, and provider failures with mocked model responses.
- [x] Verify accepted updates are persisted and invalid updates leave the board unchanged.
- [x] Test that user-facing replies and board changes are returned in the documented response shape.

**Success criteria:** The backend consistently returns a validated structured response, persists only valid optional board updates, and handles provider/model errors without corrupting board state. **Met:** 36 backend tests pass, including mocked prompt/provider behavior, persisted updates, and invalid-update rollback. Backend line coverage is 95%; no live provider call is part of the test suite.

## Part 10: AI chat sidebar and end-to-end MVP

- [x] Add a sidebar chat interface to the board with message history, input, and clear pending/error states.
- [x] Connect chat requests to the structured AI backend flow and display the assistant's response.
- [x] Refresh or update the visible board when the backend reports an accepted board change.
- [x] Ensure sign-in, board persistence, and chat work together in the Docker-hosted app.
- [x] Update concise project run and test documentation for the completed MVP.

**Tests:**
- [x] Unit-test chat interaction states and rendering of assistant replies and errors.
- [x] Add browser tests for sending a chat message, displaying the response, and reflecting an AI-driven board update.
- [x] Run the frontend unit and browser tests, backend unit/integration tests, lint/type checks, and production/container smoke tests.
- [x] Review final frontend and backend unit coverage against the 80% target; report any necessary-test coverage shortfall and untested areas.

**Success criteria:** The app runs locally in Docker; a user can sign in, use and persist their Kanban board, chat with the configured AI, and see accepted AI changes appear without a manual page refresh. Tests pass, and coverage is reported honestly without adding filler tests. **Met for the tested application flow:** 26 frontend unit tests, 7 Docker browser tests, and 36 backend tests pass; frontend line coverage is 86.85% and backend line coverage is 95%. The Playwright chat test stubs the AI response; live OpenRouter connectivity was not exercised.
