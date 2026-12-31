# Kanban Studio

## Run

```bash
npm install
npm run dev
```

`npm run build` exports the static site to `out/`. For production, the Dockerized FastAPI backend serves that export at `/`.
The development server runs only the frontend; sign-in requires the FastAPI backend, so use the Docker start script for the complete app.
The board loads and saves through the same-origin API; successful edits persist in SQLite and remain after a reload.

## Tests

```bash
npm run test:unit
npm run test:unit:coverage
npm run test:e2e
```

Start the Docker app from the repository root before running `npm run test:e2e`.

For browser tests, start the app from the repository root and run `npm run test:e2e` from `frontend/`.
