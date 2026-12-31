# Frontend guidance

## Current app

The frontend is a Next.js App Router application written in TypeScript with strict type checking. `AuthGate` checks the FastAPI session and only reveals the board after sign-in. `KanbanBoard` loads the signed-in user's board from the same-origin `/api/board` endpoint and persists changes through `PUT /api/board`. It waits for a successful save before reflecting changes, shows loading and error feedback, and leaves the last saved board intact on failure. The top-right AI button opens a floating chat panel. `AIChatSidebar` sends the current question and recent conversation to the authenticated `/api/ai/chat` endpoint. It shows pending and error states, and applies the returned canonical board only after the backend reports a persisted update.

The board supports five fixed columns, renaming on blur or Enter, drag-and-drop card movement, and adding/removing cards. While a save is in progress, board controls are disabled. The board and cards use the project's accent colors and CSS variables defined in `src/app/globals.css`.

## Source layout

- `src/app/`: App Router entry page, root layout, and global styles.
- `src/components/`: Kanban board, columns, cards, drag preview, and new-card form.
- `src/components/AIChatSidebar.tsx`: popup chat history, message entry, pending/error feedback, and AI board updates.
- `src/lib/kanban.ts`: board/card/column types, test fixture data, card movement, and ID creation.
- `src/lib/board-api.ts`: same-origin board loading and saving with user-facing API errors.
- `src/lib/ai-chat-api.ts`: same-origin AI chat requests and user-facing API errors.
- `src/test/`: Vitest setup and test type declarations.
- `src/**/*.test.ts(x)`: Vitest unit/component tests.
- `tests/`: Playwright browser tests.

## Existing tooling

Run commands from `frontend/`:

- `npm run dev`: start the Next.js development server.
- `npm run build`: create the production build.
- `npm run lint`: run ESLint.
- `npm run test:unit`: run Vitest tests.
- `npm run test:unit:coverage`: run Vitest with V8 coverage for `src/` and an 80% line threshold.
- `npm run test:e2e`: run Playwright browser tests.
- `npm run test:all`: run unit and browser tests.

Vitest uses jsdom and includes tests under `src/`, excluding `tests/`. Playwright runs Chromium browser tests against the Docker-served app at `http://127.0.0.1:8000`; start the app before running browser tests. `@vitest/coverage-v8` is installed; consult the package scripts and Vitest configuration before assuming a coverage command or threshold is configured.

## Working conventions

- Follow the existing Next.js, React, TypeScript, and Tailwind patterns; keep components focused and preserve strict type safety.
- Keep board and chat API boundaries testable. Mock external AI requests in unit and browser tests; verify board persistence against the Docker app in browser tests.
- Do not show an edit as saved until the API confirms it; retain drafts when saves fail so users can retry.
- Disable board controls while an AI request is pending to prevent overlapping edits; apply only the board returned by the backend.
- Use accessible labels and roles when adding interactive UI, and prefer those in tests over implementation-specific selectors.
- Use the root `AGENTS.md` and `docs/PLAN.md` as the source of product, architecture, and phase-approval requirements.
- Do not put backend secrets, including `OPENROUTER_API_KEY`, in frontend code or static assets.
- Keep documentation concise and do not add emojis.
