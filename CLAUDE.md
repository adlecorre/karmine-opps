# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Karmine Versus Opps lists Karmine Corp's rivals ("opps") and the matches KC played against each one. UI text, comments and commit messages are in French.

The repo is an npm workspaces monorepo with a single root lockfile. Its workspaces are:
- `shared/`: TypeScript types only (`Match`, `MatchGame`, `OppSummary`, `OppDetail`…). They form the API contract between the backend and the frontend. Always import them with `import type` from `@karmine/shared`.
- `backend/`: Express 5 + PostgreSQL (`pg`) in TypeScript, ESM. **There is no build step: Node runs the `.ts` files directly by stripping the types.** As a consequence:
  - relative imports must include the `.ts` extension;
  - only erasable syntax is allowed (`erasableSyntaxOnly`): no `enum`, no `namespace`, no constructor parameter properties;
  - `tsc` is only used for type-checking (`npm run typecheck`).
- `frontend/`: Angular 22, TypeScript 6, built with `@angular/build:application` (esbuild). Standalone components bootstrapped with `bootstrapApplication` (`app.config.ts`), **zoneless** (no zone.js): state lives in signals, data is loaded with `httpResource`, and route params arrive as component inputs (`withComponentInputBinding`). No Angular Material.

Branches: `main` is the current line of work. `v1` is the original front-only version, which called the LoL Esports API from the browser. Its history is unrelated to `main`. A staged modernization is in progress: next come multi-game support, then tests and deployment.

## Commands

Node version: see `.nvmrc`. Run `npm install` once at the repo root; never install inside a workspace, since that would create a second lockfile.

From the repo root:
- `npm run db:migrate`: applies, in order, the not-yet-applied files of `backend/src/db/migrations/` (tracked in `schema_migrations`).
- `npm run import`: incremental import of KC matches, LoL then Valorant, then the KC replays (`-- --all` re-imports everything). Rows are upserted, so it is safe to re-run.
- `npm run start:api`: REST API on `PORT` (default 3000). Use `npm run dev:api` to restart it on file changes.
- `npm run start:front`: dev server on http://localhost:4200. It proxies `/api` to `http://localhost:3000` (`frontend/proxy.conf.json`), so start the API too.
- `npm run build`: builds the frontend. The static files to deploy end up in `frontend/dist/karmine-versus-opps/browser`.
- `npm run typecheck`: `tsc --noEmit` on the backend and `shared`.
- `npm run lint`: ESLint with typescript-eslint, backend only for now. The frontend has no linter yet.
- `npm run format` / `npm run format:check`: Prettier. CI fails on unformatted files.
- Frontend tests: `npm test -w frontend -- --watch=false` runs Vitest with jsdom; add `--include <spec path>` for a single spec. There are no specs yet (step 6).

The backend reads `backend/.env` itself (`process.loadEnvFile`), whatever the current directory. Copy `backend/.env.example` to create it. `src/config.ts` validates the variables with zod and stops the process if one is invalid. `DATABASE_URL` points to a Neon Postgres database. `.env` files are gitignored.

CI (`.github/workflows/ci.yml`) runs `npm ci`, then `format:check`, `typecheck`, `lint` and `build`.

## Architecture

The data flows in one direction: LoL Esports API → import job → Postgres → Express API → Angular.

- **Schema:** `backend/src/db/migrations/` holds numbered SQL files. To change the schema, add a new file; never edit an applied one.
  - `matches` (with `tournament_id`, `game`, and an FK `competition` → `competitions.code`), `games` (with the official VOD: `vod_youtube_id`, `vod_start_s`, `vod_locale`) and `vods` (the KC replay of a match). Both are rewritten by every import.
  - Reference tables: `opps` (with `depth`, its home-page level), `opp_codes`, `opp_disciplines`, `depth_levels`, `competitions` and `tournaments`. **Adding a rival, team code or tournament is a data change (a new migration), not a code change.**
  - LoL Esports IDs are stored as `TEXT`, because they are too big for JS numbers.
- **Rival matching:** a match belongs to an opp through an exact join `matches.opps = opp_codes.code`. For example, Vitality is `VIT` + `VITB`.
- **Import orchestration** (`backend/src/jobs/import.ts`): one module per source, run in turn (`importLol`, `importVal`, then `vods/replays.ts`), each printing its own summary. A match keeps the id of the source that created it (LoL / Valorant Esports ids); a later source (Liquipedia…) completes existing matches instead of recreating them. Shared helpers: `pool-limit.ts`, `vods/` (title matching, oEmbed checks, official VOD choice).
- **Valorant import** (`jobs/import-val.ts`, `jobs/val/extract.ts`): the Valorant Esports gateway (`createValApi`, same key) has no tournament list, no standings and no `getGames`, so the import reads each followed league's `getSchedule` (leagues with a `val` competition), back to 14 days before `leagues.schedule_imported_at`. KC teams are `KC` (VCT), `KCBS` (Blue Stars), `KCGC` (Game Changers), recognised by team name. History starts early 2024. `getEventDetails` (maps, sides, VODs with start times) is read once per finished match (`matches.details_fetched_at`), then again only if the match is recent or a stored VOD went offline. No map names, rounds, agents or per-map winner: `kc_won` per map is only known when the score decides it. Tournament names come from `getStandings` (it accepts a `tournamentId`), once per tournament.
- **Stage of a match** (all games): `tournaments.label` is the tournament name stripped of competition, year and generic words (`jobs/stage.ts`; Valorant uses the slug, more regular than the translated name), `matches.block` is the phase from the schedule (« Semaine 3 », « Play-offs », 2024+). The API sends them joined as `stage`.
- **LoL import** (`backend/src/jobs/import-lol.ts`, with helpers in `jobs/lol/`):
  - **`npm run import` is incremental.** It only processes tournaments never imported, still running, or finished less than 14 days ago (`tournaments.last_imported_at`). Add `-- --all` to re-import everything.
  - **Steps:**
    1. Discover the tournaments of every league in the `leagues` table (`getTournamentsForLeague`). New splits appear on their own; following a new league means inserting a row in `leagues` through a migration.
    2. For each tournament to import, call `getStandings` and keep KC/KCB matches (`extract.ts`, pure functions).
    3. Complete each match: date from `getSchedule`, which only keeps history since early 2024; BO format and completed games from `getEventDetails`, which returns `event: null` for matches from 2023 and earlier.
  - **Date priority:** schedule start time > date already stored > first-game livestats > `id + 1` guess. The guess is a last resort, used only when the date is still null.
  - **Error handling:**
    - Every HTTP response is checked (`jobs/lol/api.ts`). Network errors, 429 and 5xx are retried. A 401/403 aborts the whole run (`FatalApiError`).
    - Calls run at most 4 at a time (`mapLimit`).
    - A tournament is marked imported only if all of its matches succeeded. The run ends with a summary and exits with code 1 if anything failed.
  - **VODs** (`jobs/vods/`: `matching.ts` pure matching, `youtube.ts`, `official.ts`, `replays.ts`). Every link is checked online through YouTube oEmbed (no key, no quota); a doubtful answer (network) leaves the stored value alone.
    - Official, per game: YouTube VODs from `getEventDetails` (with the start time in the video) or `getGames` (2021-2023, often no start time), French first, then English. The first one online is kept.
    - KC replay, per match: needs `YOUTUBE_API_KEY`. The import lists the public uploads of the Karmine Corp Replay channel (playlist `UU…`, ~20 quota units) and matches titles: no keyword of another game (RLCS, Valorant, Div2…), a KC marker, the opponent (code, name words, glued names, `ALIASES` for old names such as BDS → SHFT), the competition (a title naming LEC only fits an LEC match, LFL/Masters only a non-LEC one; titles often say "Karmine Corp" for KCB, but "Blue" only means KCB), published 12 h before to 10 days after the match. Each video serves once. That channel starts in Feb 2023; for older matches the import then reads Kameto's channel (@KametoYTB, mostly other content, so only for matches before 2023), which has the 2021 LFL Spring replays. Nothing exists for summer 2021 and 2022. Valorant titles follow their own rule (`isValReplayOf`): a Valorant marker (VCT, VCL, Game Changers, Challengers…), no LoL or other-game keyword, "GC" / "Game Changers" if and only if the match is KCGC, "Blue Stars" only for KCBS.
  - **Columns:** `nbgames` is the number of games actually played (the sum of the scores). `best_of` is the series format; it is null before 2024.
  - **Game details:** each game gets its number and the LoL Esports id of the KC team (`kc_team_id`) from `getEventDetails`. Then, once only (`games.details_fetched_at`, set even when the feed has nothing), the livestats feed gives: KC's side (by matching `kc_team_id` with each side's `esportsTeamId`; the sides in `getEventDetails` are often swapped, never use them), the patch, the 10 participants (`participants` JSONB), and from the last frame (requested with a `startingTime` far past the start) the duration, end-of-game stats per side (`final_stats`) and a deduced `winner_side` (more towers, then inhibitors, then gold: the feed does not say who destroyed the Nexus). Every run completes the games still missing details.
  - **Games of matches from 2023 and earlier** (`findOldGames`): `getEventDetails` no longer knows them, but their game ids follow the match id (id + 1, + 2…, all found within id + nbgames + 2) and the livestats feed still has them. A game is kept only if its two `esportsTeamId` are exactly the two team ids of the match from `getStandings` (`isGameOfMatch`); player tags are unreliable and neighbouring ids belong to other matches. Then the details step above completes them.
  - **Games missing from the API altogether** are typed in `jobs/lol/missing-games.ts` (from Leaguepedia, CC BY-SA, credited in the README) and upserted by each run if their match exists. They carry `winner_side` without `final_stats`, which `game-results.ts` treats as a certain result. Coverage: every game since 2021.
- **API** (`app.ts` builds the app, `server.ts` listens):
  - Middleware: helmet, gzip compression, CORS restricted to `CORS_ORIGIN`, a rate limit of 120 requests per minute per IP on `/api`.
  - Errors: a zod `parse` failure becomes a 400. Any other error is a 500, logged by the central error handler.
  - Routes:
    - `GET /api/health`;
    - `GET /api/opps` (`{ levels, opps }`: the depth levels and every opp with its record, in one request) and `GET /api/opps/:slug` (record per competition);
    - `GET /api/opps/:slug/matches?game=&competition=`, each match with `vod_kc` and `vod_official` (YouTube URLs, the official one at the start of its first game; per-game `vod` is in the games route);
    - `GET /api/matches/:id/games`: the series game by game, KC's and the opponent's champions ordered top → support, and `kc_won` per game, computed by `services/game-results.ts`: among the win/loss assignments that fit the series score (KC wins exactly `score_kc` games, the last game goes to the series winner), it keeps the one that best agrees with the deduced winners, weighted by how clear-cut each game's end stats are; a game is `null` only if tied assignments disagree on it. A finished match with all its games completed is sent with `Cache-Control: max-age=3600` (then ETag revalidation);
- **Frontend:**
  - It only talks to the API, through the relative base `/api` (`API_URL` token in `app/api.ts`); types come from `@karmine/shared`. In production the host must forward `/api` to the backend, or override `API_URL`.
  - Routes: `/` (« en profondeur »: a water column, one section per `depth_levels` row from the surface, friendly clubs, down to the abyss, the last level; see below) and `/opps/:slug` (record in the header, per-competition win/loss bars, year grid, filterable match list with VOD links: KC replay first, official VOD beside it, and a per-game official VOD in the series). When a rival was met in several games, a game filter applies to the whole page (record computed client-side from `byCompetition`, which carries `game`). A series unfolds only when it adds something: LoL compositions, or per-map VODs of a multi-map Valorant series (`has_games`). The slug is lowercased, so old `/opps/Vitality` URLs still work.
  - Rival logos come from `opps.logo` in the database: `assets/img/<logo>`.
  - Home page (`home/`): colours, depths in metres (ocean zones) and card offsets are computed from the number of levels in `depth.ts`, so adding a level or moving an opp is a migration only. Appear-on-scroll animations are CSS scroll-driven (`animation-timeline: view()`, skipped where unsupported); JS only tracks the current level with an IntersectionObserver (abyss mode: red page, quake on entry, then rumbles). The fixed parts (depth sounder, red screen edges) live in `DepthHudComponent`, which writes the depth at most once per frame. Water effects per level are in `WaterFxComponent`; the scenery behind them is in `WaterDecorComponent`: SVG plates (line art and silhouettes, round joins, no text labels) in `assets/decor/` (surface, kelp, wreck, abyss seabed, chosen by `decorOf` from the level's position), generated by `node frontend/scripts/decor.mjs frontend/src/assets/decor` (deterministic; edit the script, not the SVGs), with scroll-driven parallax. The surface fish are not in the SVG: `FishSchoolComponent` simulates a school (boids on a canvas: cohesion, alignment, separation, a slowly drifting goal, flight from the pointer), running only while the level is on screen and drawn once, frozen, under reduced motion. Plates overflow 14rem into the level above (levels only clip horizontally) so transitions blend. The abyss plate is only the seabed, pinned to the bottom of the page under the footer; above it, a drifting fog that starts in the level above, and a few pairs of eyes seeded at random that open and close on their own cycle once you are there. Angular renames a component's `@keyframes`, so an animation name cannot come from a CSS variable: use a class. Opps are frameless objects: the bare logo (drop-shadow rim per tone so dark logos stay readable in deep water), sized by matches played, with a stable pseudo-random distance (blur, scale, opacity; the abyss opp is always sharp). Hover/focus brings one into focus, fades the others and draws a leader line with its winrate (stats under the name on touch screens). Everything stops under `prefers-reduced-motion`.
  - Series: a played match with `has_games` unfolds into `SeriesComponent`. `GamesService` keeps each series in memory, so reopening it makes no request.
  - Champion icons: `frontend/scripts/champion-icons.mts` (run by `prestart` / `prebuild`, or `npm run icons -w frontend`) downloads the latest Data Dragon icons and converts them to 64 px WebP in `src/assets/champions/<id lowercased>.webp` (gitignored, ~1.5 KB each). It skips work when the version is unchanged and never fails the build; `ChampionIconComponent` falls back to the Data Dragon PNG, then to initials.
  - Art direction "cutting mat": design tokens and the grid background are CSS custom properties in `src/styles.css`. `ThemeService` sets `<html data-theme="light|dark">` ("Hybride": KC blue band + ivory page; "Nuit": navy). An inline script in `index.html` applies the saved or system theme before boot to avoid a flash. Results are colour-coded everywhere: KC win = `--win` (KC blue, lightened to #8A8EFF in the dark theme), loss = `--lose` (red #FF3B30, shapes only; text uses the darker `--lose-text` for contrast). Lavender `--tint` / `--tag` is for light backgrounds (hover, expanded row, tags). The map side in a series is a neutral label, never red, so it is not mistaken for a loss.
