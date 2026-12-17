// Import des matchs LoL de KC depuis l'API LoL Esports (lancé par import.ts).
//   tournois jamais importés, en cours ou récents ; --all : tous
//
// 1. Découvre les tournois des ligues suivies (table leagues)
// 2. Récupère les matchs de KC de chaque tournoi à importer (getStandings)
// 3. Les complète : date officielle (getSchedule), format BO et games
//    (getEventDetails), date de la 1re game en secours (livestats)
// 4. Enregistre le tout
//    Matchs ≤ 2023 : leurs games sont retrouvées dans le flux livestats
// 5. Complète une seule fois chaque game terminée : patch et champions
//    (livestats), y compris celles importées lors des passages précédents ;
//    ajoute les games absentes de l'API (missing-games.ts)
// 6. VOD officielle LoL Esports de chaque game, vérifiée en ligne à chaque
//    passage (getEventDetails / getGames)
// 7. Affiche un bilan et renvoie le nombre d'erreurs
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';
import { createLolApi, FatalApiError, type ScheduleEvent } from './lol/api.ts';
import {
  extractMatchesKC,
  extractParticipants,
  gameEnd,
  isGameOfMatch,
  sideOf,
  KC_CODES,
  shortPatch,
  tournamentName,
  type ExtractedMatch,
} from './lol/extract.ts';
import { MISSING_GAMES } from './lol/missing-games.ts';
import { mapLimit } from './pool-limit.ts';
import { stageLabel } from './stage.ts';
import { officialCandidates, type OfficialVod } from './vods/matching.ts';
import { applyOfficialVods } from './vods/official.ts';

const RECENT_DAYS = 14; // un tournoi fini depuis moins longtemps est réimporté
const CONCURRENCY = 4;
// La présence de la clé est vérifiée par import.ts
const api = createLolApi(config.LOL_API_KEY ?? '');
const importAll = process.argv.includes('--all');

const stats = {
  tournamentsDiscovered: 0,
  tournamentsImported: 0,
  inserted: 0,
  updated: 0,
  games: 0,
  oldGames: 0,
  missingGames: 0,
  gameDetails: 0,
  gameDetailsMissing: 0,
  datesFromSchedule: 0,
  datesFromLivestats: 0,
  datesGuessed: 0,
  officialVods: 0,
  officialVodsDead: 0,
  errors: 0,
};

function logError(context: string, error: unknown) {
  if (error instanceof FatalApiError) throw error;
  stats.errors++;
  console.error(`❌ ${context} :`, (error as Error).message);
}

interface League {
  id: string;
  competition_code: string;
}
interface TournamentRow {
  id: string;
  slug: string;
  league_id: string;
  competition_code: string;
  start_date: Date | null;
}

// --- 1. Découverte des tournois ---------------------------------------------
/** Libellé court des tournois qui n'en ont pas encore (tous jeux) */
async function fillStageLabels() {
  const { rows } = await pool.query<{
    id: string;
    name: string;
    competition_code: string;
  }>('SELECT id, name, competition_code FROM tournaments WHERE label IS NULL');
  for (const t of rows) {
    await pool.query('UPDATE tournaments SET label = $2 WHERE id = $1', [
      t.id,
      stageLabel(t.name, t.competition_code),
    ]);
  }
}

async function discoverTournaments(leagues: League[]) {
  await mapLimit(leagues, CONCURRENCY, async (league) => {
    try {
      const tournaments = await api.tournamentsForLeague(league.id);
      for (const t of tournaments) {
        const { rows } = await pool.query<{ inserted: boolean }>(
          `INSERT INTO tournaments (id, slug, name, competition_code, league_id, start_date, end_date)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO UPDATE SET
             slug = EXCLUDED.slug,
             league_id = EXCLUDED.league_id,
             start_date = EXCLUDED.start_date,
             end_date = EXCLUDED.end_date
           RETURNING (xmax = 0) AS inserted`,
          [
            t.id,
            t.slug,
            tournamentName(t.slug, league.competition_code),
            league.competition_code,
            league.id,
            t.startDate,
            t.endDate,
          ],
        );
        if (rows[0]?.inserted) stats.tournamentsDiscovered++;
      }
    } catch (error) {
      logError(`découverte des tournois de la ligue ${league.id}`, error);
    }
  });
}

// --- 3. Calendrier : date officielle et format de chaque match ---------------
async function loadSchedule(tournaments: TournamentRow[]) {
  const byMatch = new Map<string, ScheduleEvent>();
  const sinceByLeague = new Map<string, Date>();
  for (const t of tournaments) {
    const start = t.start_date ?? new Date('2024-01-01');
    const current = sinceByLeague.get(t.league_id);
    if (!current || start < current) sinceByLeague.set(t.league_id, start);
  }
  await mapLimit([...sinceByLeague], CONCURRENCY, async ([leagueId, since]) => {
    try {
      for (const event of await api.schedule(leagueId, since)) {
        if (event.match) byMatch.set(event.match.id, event);
      }
    } catch (error) {
      logError(`calendrier de la ligue ${leagueId}`, error);
    }
  });
  return byMatch;
}

// VODs officielles vues dans getEventDetails, par game (utilisées à l'étape 6)
const officialFromDetails = new Map<string, OfficialVod[]>();

// --- 3-4. Détails et enregistrement d'un match --------------------------------
async function saveMatch(
  match: ExtractedMatch,
  scheduled: ScheduleEvent | undefined,
  knownDate: Date | null,
) {
  const details = await api.eventDetails(match.id);
  const event = details.data.event;
  const games = (event?.match?.games ?? []).filter(
    (g) => g.state === 'completed',
  );
  const bestOf =
    event?.match?.strategy?.count ?? scheduled?.match?.strategy?.count ?? null;

  // Date : calendrier officiel > date déjà connue > 1re game > id + 1
  let date: Date | null = scheduled ? new Date(scheduled.startTime) : null;
  if (date) stats.datesFromSchedule++;
  if (!date && !knownDate) {
    const firstGame = games.sort((a, b) => a.number - b.number)[0];
    if (firstGame) {
      date = await api.gameStart(firstGame.id);
      if (date) stats.datesFromLivestats++;
    }
    if (!date) {
      // Dernier recours (matchs ≤ 2023, que l'API n'a plus en détail) :
      // la 1re game porte souvent l'id du match + 1. Non garanti.
      date = await api.gameStart((BigInt(match.id) + 1n).toString());
      if (date) stats.datesGuessed++;
    }
  }

  const nbGames = match.result ? match.scoreKC + match.scoreOpps : null;
  const { rows } = await pool.query<{ inserted: boolean }>(
    `INSERT INTO matches (id, competition, tournament_id, game, date, result, opps,
                          nbgames, best_of, score_kc, score_opps, kc_team, opps_name,
                          block)
     VALUES ($1, $2, $3, 'lol', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (id) DO UPDATE SET
       competition = EXCLUDED.competition,
       tournament_id = EXCLUDED.tournament_id,
       date = COALESCE(EXCLUDED.date, matches.date),
       result = EXCLUDED.result,
       opps = EXCLUDED.opps,
       nbgames = EXCLUDED.nbgames,
       best_of = COALESCE(EXCLUDED.best_of, matches.best_of),
       score_kc = EXCLUDED.score_kc,
       score_opps = EXCLUDED.score_opps,
       kc_team = EXCLUDED.kc_team,
       opps_name = COALESCE(EXCLUDED.opps_name, matches.opps_name),
       block = COALESCE(EXCLUDED.block, matches.block)
     RETURNING (xmax = 0) AS inserted`,
    [
      match.id,
      match.competition,
      match.tournamentId,
      date,
      match.result,
      match.opps,
      nbGames,
      bestOf,
      match.scoreKC,
      match.scoreOpps,
      match.kc_team,
      match.oppName,
      scheduled?.blockName?.trim() || null,
    ],
  );
  if (rows[0]?.inserted) stats.inserted++;
  else stats.updated++;

  // Games non jouées (fin de série anticipée) laissées par d'anciens imports
  if (event?.match) {
    await pool.query(
      'DELETE FROM games WHERE match_id = $1 AND NOT (id = ANY($2))',
      [match.id, games.map((g) => g.id)],
    );
  }

  const kcTeamId = event?.match?.teams?.find((t) =>
    KC_CODES.includes(t.code ?? ''),
  )?.id;
  // Le côté de KC est lu plus tard dans le flux livestats (étape 5) :
  // celui de getEventDetails est souvent inversé.
  for (const game of games) {
    // Seul getEventDetails donne le début de la game dans la vidéo
    officialFromDetails.set(game.id, officialCandidates(game.vods));
    await pool.query(
      `INSERT INTO games (id, match_id, number, kc_team_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET
         match_id = EXCLUDED.match_id,
         number = EXCLUDED.number,
         kc_team_id = COALESCE(EXCLUDED.kc_team_id, games.kc_team_id)`,
      [game.id, match.id, game.number, kcTeamId ?? null],
    );
    stats.games++;
  }

  if (!event?.match && nbGames) await findOldGames(match, nbGames);
}

// Matchs ≤ 2023 : getEventDetails ne les connaît plus, mais leurs games ont
// les ids qui suivent celui du match (id + 1, + 2…) et sont encore dans le flux
// livestats. Une game est retenue si ses deux équipes sont celles du match.
// Mesuré sur 2021-2023 : toutes trouvées entre id + 1 et id + nbgames + 2.
async function findOldGames(match: ExtractedMatch, nbGames: number) {
  const { rows } = await pool.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM games WHERE match_id = $1',
    [match.id],
  );
  if ((rows[0]?.n ?? 0) >= nbGames) return; // déjà retrouvées
  let number = 0;
  for (let k = 1n; k <= BigInt(nbGames + 2) && number < nbGames; k++) {
    const id = (BigInt(match.id) + k).toString();
    if (!isGameOfMatch(await api.gameWindow(id), match)) continue;
    number++;
    await pool.query(
      `INSERT INTO games (id, match_id, number, kc_team_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET
         match_id = EXCLUDED.match_id,
         number = EXCLUDED.number,
         kc_team_id = EXCLUDED.kc_team_id`,
      [id, match.id, number, match.kcTeamId],
    );
    stats.games++;
    stats.oldGames++;
  }
}

// Games absentes de l'API LoL Esports, complétées depuis une autre source
// (voir missing-games.ts). Ajoutées seulement si leur match est en base.
async function addMissingGames() {
  for (const g of MISSING_GAMES) {
    const { rowCount } = await pool.query(
      `INSERT INTO games (id, match_id, number, kc_team_id, kc_side, patch,
                          participants, winner_side, duration_s, details_fetched_at)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, now()
       WHERE EXISTS (SELECT 1 FROM matches WHERE id = $2)
       ON CONFLICT (id) DO NOTHING`,
      [
        g.id,
        g.matchId,
        g.number,
        g.kcTeamId,
        g.kcSide,
        g.patch,
        JSON.stringify(g.participants),
        g.winnerSide,
        g.durationS,
      ],
    );
    stats.missingGames += rowCount ?? 0;
  }
}

// --- 5. Détail des games (une seule fois par game) -------------------------------
async function fetchGameDetails() {
  const { rows } = await pool.query<{ id: string; kc_team_id: string | null }>(
    `SELECT g.id, g.kc_team_id FROM games g JOIN matches m ON m.id = g.match_id
     WHERE g.details_fetched_at IS NULL AND m.game = 'lol'`,
  );
  if (rows.length > 0) console.log(`${rows.length} game(s) à compléter`);
  await mapLimit(rows, CONCURRENCY, async ({ id, kc_team_id }) => {
    try {
      const window = await api.gameWindow(id);
      const participants = extractParticipants(window);
      // Dernières frames : on demande un instant bien après le début
      const first = window?.frames?.[0];
      const startTs = first?.rfc460Timestamp;
      const endWindow = startTs
        ? await api.gameWindow(id, new Date(Date.parse(startTs) + 3 * 3600_000))
        : null;
      const end = gameEnd(first, endWindow?.frames?.at(-1));
      // Marquée même sans données : une game finie n'en aura pas plus tard
      await pool.query(
        `UPDATE games SET participants = $2, patch = $3, winner_side = $4,
                          duration_s = $5, final_stats = $6, kc_side = $7,
                          details_fetched_at = now()
         WHERE id = $1`,
        [
          id,
          participants.length ? JSON.stringify(participants) : null,
          shortPatch(window?.gameMetadata?.patchVersion),
          end?.winnerSide ?? null,
          end?.durationS ?? null,
          end ? JSON.stringify(end.stats) : null,
          sideOf(window, kc_team_id),
        ],
      );
      if (participants.length) stats.gameDetails++;
      else stats.gameDetailsMissing++;
    } catch (error) {
      logError(`détail de la game ${id}`, error);
    }
  });
}

// --- 6. VOD officielle de chaque game -------------------------------------------
async function updateOfficialVods() {
  const { rows } = await pool.query<{
    id: string;
    vod_youtube_id: string | null;
    vod_start_s: number | null;
  }>(
    `SELECT g.id, g.vod_youtube_id, g.vod_start_s
     FROM games g JOIN matches m ON m.id = g.match_id
     WHERE m.game = 'lol' AND g.id NOT LIKE 'leaguepedia:%'`,
  );
  const candidates = new Map(officialFromDetails);
  const toFetch = rows.map((r) => r.id).filter((id) => !candidates.has(id));
  const batches: string[][] = [];
  for (let i = 0; i < toFetch.length; i += 50) {
    batches.push(toFetch.slice(i, i + 50));
  }
  await mapLimit(batches, CONCURRENCY, async (ids) => {
    try {
      for (const g of await api.games(ids)) {
        candidates.set(g.id, officialCandidates(g.vods));
      }
    } catch (error) {
      logError('VODs officielles (getGames)', error);
    }
  });

  const { online, dead } = await applyOfficialVods(rows, candidates);
  stats.officialVods = online;
  stats.officialVodsDead = dead;
}

// --- Programme principal ---------------------------------------------------------
export async function importLol(): Promise<number> {
  const started = Date.now();
  const { rows: leagues } = await pool.query<League>(
    `SELECT l.id, l.competition_code
     FROM leagues l JOIN competitions c ON c.code = l.competition_code
     WHERE c.game = 'lol'`,
  );
  await discoverTournaments(leagues);
  await fillStageLabels();

  // 2. Tournois à importer
  const { rows: tournaments } = await pool.query<TournamentRow>(
    `SELECT t.id, t.slug, t.league_id, t.competition_code, t.start_date
     FROM tournaments t
     JOIN competitions c ON c.code = t.competition_code AND c.game = 'lol'
     WHERE t.league_id IS NOT NULL
       AND (t.start_date IS NULL OR t.start_date <= current_date + 7)
       AND ($1 OR t.last_imported_at IS NULL
                OR t.end_date IS NULL
                OR t.end_date >= current_date - $2::int)
     ORDER BY t.start_date`,
    [importAll, RECENT_DAYS],
  );
  console.log(
    `${tournaments.length} tournoi(s) à importer${importAll ? ' (--all)' : ''}`,
  );

  const matchesByTournament = new Map<string, ExtractedMatch[]>();
  await mapLimit(tournaments, CONCURRENCY, async (t) => {
    try {
      const matches = extractMatchesKC(await api.standings(t.id), t);
      matchesByTournament.set(t.id, matches);
      if (matches.length > 0) {
        console.log(`  ${t.slug} : ${matches.length} match(s) KC`);
      }
    } catch (error) {
      logError(`tournoi ${t.slug}`, error);
    }
  });

  const allMatches = [...matchesByTournament.values()].flat();
  const withMatches = tournaments.filter(
    (t) => (matchesByTournament.get(t.id)?.length ?? 0) > 0,
  );
  const schedule = await loadSchedule(withMatches);

  const { rows: known } = await pool.query<{ id: string; date: Date | null }>(
    'SELECT id, date FROM matches WHERE id = ANY($1)',
    [allMatches.map((m) => m.id)],
  );
  const knownDates = new Map(known.map((r) => [r.id, r.date]));

  const failedTournaments = new Set<string>();
  await mapLimit(allMatches, CONCURRENCY, async (match) => {
    try {
      await saveMatch(
        match,
        schedule.get(match.id),
        knownDates.get(match.id) ?? null,
      );
    } catch (error) {
      failedTournaments.add(match.tournamentId);
      logError(`match ${match.id}`, error);
    }
  });

  // Un tournoi n'est marqué importé que si tous ses matchs l'ont été
  const done = [...matchesByTournament.keys()].filter(
    (id) => !failedTournaments.has(id),
  );
  await pool.query(
    'UPDATE tournaments SET last_imported_at = now() WHERE id = ANY($1)',
    [done],
  );
  stats.tournamentsImported = done.length;

  await addMissingGames();
  await fetchGameDetails();
  await updateOfficialVods();

  const s = stats;
  console.log(`
Bilan LoL (${((Date.now() - started) / 1000).toFixed(1)} s)
  tournois     ${s.tournamentsImported} importé(s), ${s.tournamentsDiscovered} nouveau(x) découvert(s)
  matchs       ${s.inserted} ajouté(s), ${s.updated} mis à jour
  games        ${s.games} (dont ${s.oldGames} retrouvée(s) avant 2024, ${s.missingGames} complétée(s) à la main) ; détail : ${s.gameDetails} complétée(s), ${s.gameDetailsMissing} sans données
  VODs         ${s.officialVods} game(s) avec VOD officielle (${s.officialVodsDead} sans vidéo en ligne)
  dates        ${s.datesFromSchedule} calendrier, ${s.datesFromLivestats} 1re game, ${s.datesGuessed} déduite(s) (id + 1)
  erreurs      ${s.errors}`);
  return s.errors;
}
