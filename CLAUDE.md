# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Karmine Versus Opps lists Karmine Corp's rivals ("opps") and the matches KC played against each one. UI text, comments and commit messages are in French.

The repo is an npm workspaces monorepo with a single root lockfile. Its workspaces are:
- `shared/`: TypeScript types only (`Match`, `OppSummary`, `OppDetail`, `Vod`…). They form the API contract between the backend and the frontend. Always import them with `import type` from `@karmine/shared`.
- `backend/`: Express 5 + PostgreSQL (`pg`) in TypeScript, ESM. **There is no build step: Node runs the `.ts` files directly by stripping the types.** As a consequence:
  - relative imports must include the `.ts` extension;
  - only erasable syntax is allowed (`erasableSyntaxOnly`): no `enum`, no `namespace`, no constructor parameter properties;
  - `tsc` is only used for type-checking (`npm run typecheck`).
- `frontend/`: Angular 22 + Angular Material, TypeScript 6, built with `@angular/build:application` (esbuild). It is still NgModule-based: components are declared in `AppModule` with `standalone: false` and `ChangeDetectionStrategy.Eager`, which keeps the pre-v22 behavior. Templates use the `@if` / `@for` control flow.

Branches: `main` is the current line of work. `v1` is the original front-only version, which called the LoL Esports API from the browser. Its history is unrelated to `main`. A staged modernization is in progress: next come making the import reliable, then features (front on the new API, multi-game), tests and deployment.

## Commands

Node version: see `.nvmrc`. Run `npm install` once at the repo root; never install inside a workspace, since that would create a second lockfile.

From the repo root:
- `npm run db:migrate`: applies, in order, the not-yet-applied files of `backend/src/db/migrations/` (tracked in `schema_migrations`).
- `npm run import`: imports KC matches from the LoL Esports API into Postgres. Rows are upserted, so it is safe to re-run.
- `npm run start:api`: REST API on `PORT` (default 3000). Use `npm run dev:api` to restart it on file changes.
- `npm run start:front`: dev server on http://localhost:4200. It expects the API at `http://localhost:3000` (hardcoded in `match.service.ts`).
- `npm run build`: builds the frontend. The static files to deploy end up in `frontend/dist/karmine-versus-opps/browser`.
- `npm run typecheck`: `tsc --noEmit` on the backend and `shared`.
- `npm run lint`: ESLint with typescript-eslint, backend only for now. The frontend has no linter yet.
- `npm run format` / `npm run format:check`: Prettier. CI fails on unformatted files.
- Frontend tests: `npm test -w frontend -- --watch=false` runs Vitest with jsdom; add `--include <spec path>` for a single spec. The specs are CLI-generated stubs and most of them fail, because providers (router, HttpClient) are missing, so tests are not in CI yet.

The backend reads `backend/.env` itself (`process.loadEnvFile`), whatever the current directory. Copy `backend/.env.example` to create it. `src/config.ts` validates the variables with zod and stops the process if one is invalid. `DATABASE_URL` points to a Neon Postgres database. `.env` files are gitignored.

CI (`.github/workflows/ci.yml`) runs `npm ci`, then `format:check`, `typecheck`, `lint` and `build`.

## Architecture

The data flows in one direction: LoL Esports API → import job → Postgres → Express API → Angular.

- **Schema:** `backend/src/db/migrations/` holds numbered SQL files. To change the schema, add a new file; never edit an applied one.
  - `matches` (with `tournament_id`, `game`, and an FK `competition` → `competitions.code`), `games` and `vods` (YouTube cache; `url` NULL means "searched, nothing found").
  - Reference tables: `opps`, `opp_codes`, `opp_disciplines`, `competitions` and `tournaments`. **Adding a rival, team code or tournament is a data change (a new migration), not a code change.**
  - LoL Esports IDs are stored as `TEXT`, because they are too big for JS numbers.
- **Rival matching:** a match belongs to an opp through an exact join `matches.opps = opp_codes.code`. For example, Vitality is `VIT` + `VITB`.
- **`backend/src/jobs/import-lol.ts`:**
  - For each LoL tournament in the database, it calls `getStandings` and keeps the two-team matches that include `KC` or `KCB`, then upserts them.
  - It then calls `getEventDetails` for the games of each match, and takes the match date from the livestats feed of the first game.
  - It does not check HTTP statuses yet. When a match has no games, it guesses the first game ID as `id + 1`. Both are known weaknesses.
- **API** (`app.ts` builds the app, `server.ts` listens):
  - Middleware: helmet, CORS restricted to `CORS_ORIGIN`, a rate limit of 120 requests per minute per IP on `/api`.
  - Errors: a zod `parse` failure becomes a 400. Any other error is a 500, logged by the central error handler.
  - Routes:
    - `GET /api/health`;
    - `GET /api/opps` and `GET /api/opps/:slug`, which return win/loss records, globally and per competition;
    - `GET /api/opps/:slug/matches?game=&competition=`;
    - `GET /api/matches/:id/games`;
    - `GET /api/matches/:id/vod`: a YouTube search on the KC replay channels, limited to videos published around the match date, then cached in `vods`;
    - `GET /api/matches`: a legacy route, still the only one the frontend calls.
- **Frontend (not yet switched to the new API):**
  - `frontend/src/config/opps.config.ts` and `gameMapping.ts` still define the rivals and labels on the client side. They duplicate the reference tables.
  - `OppsPageComponent` loads every match and filters them with a substring match on the aliases.
  - Image paths are built from names: `assets/img/<OppKey>.png`, `assets/img/games/<game>.png` and `assets/img/games/icon/<COMPETITION>.png`.
  - Frontend data is still typed as `any`.
