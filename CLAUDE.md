# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Karmine Versus Opps lists Karmine Corp's rivals ("opps") and the matches KC played against each one. UI text, comments and commit messages are in French.

The repo is an npm workspaces monorepo with a single root lockfile. Its workspaces are:
- `backend/`: Node + Express 5 + PostgreSQL (`pg`), CommonJS, no build step
- `frontend/`: Angular 22 + Angular Material, TypeScript 6, built with `@angular/build:application` (esbuild). It is still NgModule-based: components are declared in `AppModule` with `standalone: false` and `ChangeDetectionStrategy.Eager`, which keeps the pre-v22 behavior. Templates use the `@if` / `@for` control flow.

Branches: `main` is the current line of work. `v1` is the original front-only version, which called the LoL Esports API from the browser. Its history is unrelated to `main`. A staged modernization is in progress: tooling, an Angular upgrade, backend cleanup, multi-game support, then deployment.

## Commands

Node version: see `.nvmrc`. Run `npm install` once at the repo root; never install inside a workspace, since that would create a second lockfile.

From the repo root:
- `npm run db:init`: applies `backend/db/schema.sql`. It is idempotent.
- `npm run import`: imports KC matches from the LoL Esports API into Postgres. Rows are upserted, so it is safe to re-run.
- `npm run start:api`: REST API on `PORT` (default 3000)
- `npm run start:front`: dev server on http://localhost:4200. It expects the API at `http://localhost:3000` (hardcoded in `match.service.ts`).
- `npm run build`: builds the frontend. The static files to deploy end up in `frontend/dist/karmine-versus-opps/browser`.
- `npm run lint`: ESLint, backend only for now. The frontend has no linter yet.
- `npm run format` / `npm run format:check`: Prettier. CI fails on unformatted files.
- Frontend tests: `npm test -w frontend -- --watch=false` runs Vitest with jsdom; add `--include <spec path>` for a single spec. The specs are CLI-generated stubs and most of them fail, because providers (router, HttpClient) are missing, so tests are not in CI yet.

The backend always reads its config from `backend/.env`, whatever the current directory. Copy `backend/.env.example` to create it. `DATABASE_URL` points to a Neon Postgres database. `.env` files are gitignored.

CI (`.github/workflows/ci.yml`) runs `npm ci`, then `format:check`, `lint` and `build`.

## Architecture

The data flows in one direction: LoL Esports API → import script → Postgres → Express API → Angular.

- `backend/scripts/tournamentsLoLConfig.js` maps LoL Esports tournament IDs to `{ slug_name, name, competition }`. To cover a new split, add its tournament ID here.
- `backend/scripts/fetch-kc-matchs.js`:
  - For each configured tournament, it calls `getStandings` and keeps the two-team matches that include `KC` or `KCB` (`extractMatchesKC`).
  - It upserts those matches into `matches`, then calls `getEventDetails` for each match and upserts its rows into `games`.
  - It takes the match date from the livestats feed of the match's first game.
- `backend/scripts/app.js`:
  - `GET /api/matches` returns all rows, newest first.
  - `GET /api/matches/:id/games` returns the games of one match.
  - CORS only accepts `CORS_ORIGIN`.
- The schema is in `backend/db/schema.sql`, with two tables: `matches` and `games` (FK `match_id`). LoL Esports IDs are stored as `TEXT`, because they are too big for JS numbers.
- Frontend:
  - `frontend/src/config/opps.config.ts` (opp name → `{ aliases, games }`) decides which rivals exist. The home page and the `/opps/:oppsName` routes are generated from it.
  - `OppsPageComponent` gets every match from `MatchService` and keeps the ones whose `opps` code contains one of the opp's aliases. Clicking a competition icon toggles its matches on and off.
  - `gameMapping.ts` maps competition names to display labels.
  - Image paths are built from names: `assets/img/<OppKey>.png`, `assets/img/games/<game>.png` and `assets/img/games/icon/<COMPETITION>.png`. A new opp or competition therefore needs matching asset files.

API data is typed as `any` throughout, on both sides.
