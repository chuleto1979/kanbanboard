# Frontend guidance

## Current app

The frontend is a Next.js App Router application written in TypeScript with strict type checking. It currently provides a client-side Kanban demo; board state is initialized in the frontend and is not persisted or connected to an API. There is no sign-in or AI chat yet.

The current board supports five columns, in-place column renaming, drag-and-drop card movement, and adding/removing cards. `src/components/AuthGate.tsx` checks the FastAPI session endpoint and only renders the board after sign-in. The board and cards use the project's accent colors and CSS variables defined in `src/app/globals.css`.

## Source layout

- `src/app/`: App Router entry page, root layout, and global styles.
- `src/components/`: Kanban board, columns, cards, drag preview, and new-card form.
- `src/lib/kanban.ts`: board/card/column types, initial sample board, card movement, and ID creation.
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
- Keep board behavior and API boundaries testable. Add focused tests for meaningful user behavior, important edge cases, and failures rather than duplicating assertions to inflate coverage.
- Use accessible labels and roles when adding interactive UI, and prefer those in tests over implementation-specific selectors.
- Use the root `AGENTS.md` and `docs/PLAN.md` as the source of product, architecture, and phase-approval requirements.
- Do not put backend secrets, including `OPENROUTER_API_KEY`, in frontend code or static assets.
- Keep documentation concise and do not add emojis.
