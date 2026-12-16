# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Karmine Versus Opps lists Karmine Corp's rivals ("opps") and the matches KC played against each one. UI text, comments and commit messages are in French.

The repo has two independent npm projects, each with its own `package.json` and lockfile (no workspaces yet):
- `backend/`: Node + Express 5 + PostgreSQL (`pg`), CommonJS, no build step
- `frontend/`: Angular 16 (NgModule-based) + Angular Material

Branches: `main` is the current line of work. `v1` is the original front-only version, which called the LoL Esports API from the browser. Its history is unrelated to `main`. A staged modernization is in progress: tooling, an Angular upgrade, backend cleanup, multi-game support, then deployment.

## Commands

Node version: see `.nvmrc`. Angular 16 itself only supports Node 16/18, so the frontend will not run on the pinned Node until the Angular upgrade is done.

Backend (from `backend/`, after `npm install`). There are no npm scripts yet:
- `node scripts/app.js`: REST API on `PORT` (default 3000)
- `node scripts/fetch-kc-matchs.js`: imports KC matches from the LoL Esports API into Postgres (upserts, safe to re-run)
- Config comes from a `.env` file, loaded by `dotenv` from the directory you run the command in. Copy `backend/.env.example` to create it. `.env` files are gitignored.

Frontend (from `frontend/`):
- `npm start`: dev server on http://localhost:4200. It expects the API at `http://localhost:3000` (hardcoded in `match.service.ts`).
- `npm run build`: build into `frontend/dist/karmine-versus-opps`
- `npm test`: Karma/Jasmine tests; `ng test --include <spec path>` runs a single spec. The specs are CLI-generated stubs and most of them fail, because providers are missing.

There is no linter and no CI yet.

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
- The SQL schema is not in the repo. The tables were created by hand. The columns used are:
  - `matches`: `id`, `competition`, `date`, `result`, `opps`, `nbgames`, `score_kc`, `score_opps`, `kc_team`;
  - `games`: `id`, `match_id`, `result`.
- Frontend:
  - `frontend/src/config/opps.config.ts` (opp name → `{ aliases, games }`) decides which rivals exist. The home page and the `/opps/:oppsName` routes are generated from it.
  - `OppsPageComponent` gets every match from `MatchService` and keeps the ones whose `opps` code contains one of the opp's aliases. Clicking a competition icon toggles its matches on and off.
  - `gameMapping.ts` maps competition names to display labels.
  - Image paths are built from names: `assets/img/<OppKey>.png`, `assets/img/games/<game>.png` and `assets/img/games/icon/<COMPETITION>.png`. A new opp or competition therefore needs matching asset files.

API data is typed as `any` throughout, on both sides.
