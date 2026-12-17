// Import des matchs Valorant de KC (VCT, Blue Stars, Game Changers) depuis
// l'API Valorant Esports (lancé par import.ts). Historique depuis début 2024.
//
// 1. Lit le calendrier de chaque ligue suivie (table leagues, jeu 'val'),
//    en remontant jusqu'à 14 jours avant le passage précédent (--all : tout)
// 2. Enregistre les matchs de KC, KCBS et KCGC
// 3. Lit le détail (tournoi, maps, côtés, VODs) d'un match terminé une seule
//    fois, puis seulement s'il est récent (VODs publiées après coup) ou si sa
//    VOD a disparu : l'appel coûte une requête par match. Le nom d'un
//    tournoi n'est demandé qu'une fois (getStandings)
// 4. VOD officielle de chaque map, vérifiée en ligne
// 5. Affiche un bilan et renvoie le nombre d'erreurs
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';
import { createValApi, FatalApiError } from './lol/api.ts';
import { mapLimit } from './pool-limit.ts';
import { stageLabel } from './stage.ts';
import {
  extractValMatches,
  kcTeamOf,
  mapDuration,
  type ValMatch,
} from './val/extract.ts';
import { officialCandidates, type OfficialVod } from './vods/matching.ts';
import { applyOfficialVods, checkOnline } from './vods/official.ts';

const RECENT_DAYS = 14;
const DAY_MS = 86_400_000;
const CONCURRENCY = 4;

// La présence de la clé (la même que pour LoL) est vérifiée par import.ts
const api = createValApi(config.LOL_API_KEY ?? '');
const importAll = process.argv.includes('--all');

interface LeagueRow {
  id: string;
  slug: string;
  competition_code: string;
  schedule_imported_at: Date | null;
}

export async function importVal(): Promise<number> {
  const started = Date.now();
  const stats = {
    inserted: 0,
    updated: 0,
    details: 0,
    maps: 0,
    officialVods: 0,
    officialVodsDead: 0,
    errors: 0,
  };
  const logError = (context: string, error: unknown) => {
    if (error instanceof FatalApiError) throw error;
    stats.errors++;
    console.error(`❌ ${context} :`, (error as Error).message);
  };

  // 1. Calendriers
  const { rows: leagues } = await pool.query<LeagueRow>(
    `SELECT l.id, l.slug, l.competition_code, l.schedule_imported_at
     FROM leagues l JOIN competitions c ON c.code = l.competition_code
     WHERE c.game = 'val'`,
  );
  const found = new Map<string, ValMatch>();
  const read: string[] = [];
  await mapLimit(leagues, CONCURRENCY, async (league) => {
    const since =
      importAll || !league.schedule_imported_at
        ? new Date(0)
        : new Date(
            league.schedule_imported_at.getTime() - RECENT_DAYS * DAY_MS,
          );
    try {
      const events = await api.schedule(league.id, since);
      const matches = extractValMatches(events, league.competition_code);
      for (const m of matches) found.set(m.id, m);
      read.push(league.id);
      if (matches.length > 0) {
        console.log(`  ${league.slug} : ${matches.length} match(s) KC`);
      }
    } catch (error) {
      logError(`ligue ${league.slug}`, error);
    }
  });

  // 2. Matchs
  for (const m of found.values()) {
    try {
      const { rows } = await pool.query<{ inserted: boolean }>(
        `INSERT INTO matches (id, competition, game, date, result, opps, nbgames,
                              best_of, score_kc, score_opps, kc_team, opps_name,
                              block)
         VALUES ($1, $2, 'val', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (id) DO UPDATE SET
           competition = EXCLUDED.competition,
           date = EXCLUDED.date,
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
          m.id,
          m.competition,
          m.date,
          m.result,
          m.opps,
          m.result ? m.scoreKC + m.scoreOpps : null,
          m.bestOf,
          m.scoreKC,
          m.scoreOpps,
          m.kcTeam,
          m.oppName,
          m.block,
        ],
      );
      if (rows[0]?.inserted) stats.inserted++;
      else stats.updated++;
    } catch (error) {
      logError(`match ${m.id}`, error);
    }
  }
  if (read.length > 0) {
    await pool.query(
      'UPDATE leagues SET schedule_imported_at = now() WHERE id = ANY($1)',
      [read],
    );
  }

  // 3. Détail des matchs qui en ont besoin. Une VOD enregistrée hors ligne
  // fait relire le détail pour en retenir une autre.
  const { rows: stored } = await pool.query<{
    match_id: string;
    vod_youtube_id: string;
  }>(
    `SELECT g.match_id, g.vod_youtube_id
     FROM games g JOIN matches m ON m.id = g.match_id
     WHERE m.game = 'val' AND g.vod_youtube_id IS NOT NULL`,
  );
  const offline = new Set<string>();
  await mapLimit(stored, 8, async (g) => {
    if ((await checkOnline(g.vod_youtube_id)) === false)
      offline.add(g.match_id);
  });

  const { rows: toDetail } = await pool.query<{
    id: string;
    competition: string;
  }>(
    `SELECT m.id, m.competition FROM matches m
     WHERE game = 'val' AND result IS NOT NULL
       AND ($1 OR details_fetched_at IS NULL OR tournament_id IS NULL
               OR date > now() - make_interval(days => $2)
               OR id = ANY($3))`,
    [importAll, RECENT_DAYS, [...offline]],
  );
  // Tournois : un appel par tournoi encore inconnu, partagé entre ses matchs
  const { rows: known } = await pool.query<{ id: string }>(
    `SELECT t.id FROM tournaments t
     JOIN competitions c ON c.code = t.competition_code WHERE c.game = 'val'`,
  );
  const tournaments = new Map<string, Promise<boolean>>(
    known.map((t) => [t.id, Promise.resolve(true)]),
  );
  const ensureTournament = (tournamentId: string, competition: string) => {
    let saved = tournaments.get(tournamentId);
    if (!saved) {
      saved = (async () => {
        const t = await api.tournament(tournamentId);
        if (!t) return false;
        // Le slug est plus régulier que le nom traduit (« Segment 2 de 2025 »)
        const label =
          stageLabel(t.slug, competition) || stageLabel(t.name, competition);
        await pool.query(
          `INSERT INTO tournaments (id, slug, name, competition_code, league_id,
                                   start_date, end_date, label)
           VALUES ($1, $2, $3, $4,
                   (SELECT id FROM leagues WHERE competition_code = $4 LIMIT 1),
                   $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [
            tournamentId,
            t.slug,
            t.name,
            competition,
            t.startTime?.slice(0, 10) ?? null,
            t.endTime?.slice(0, 10) ?? null,
            label,
          ],
        );
        return true;
      })();
      tournaments.set(tournamentId, saved);
    }
    return saved;
  };

  const candidates = new Map<string, OfficialVod[]>();
  await mapLimit(toDetail, CONCURRENCY, async ({ id, competition }) => {
    try {
      const details = await api.eventDetails(id);
      const tournamentId = details.data.event?.tournament?.id;
      if (tournamentId && (await ensureTournament(tournamentId, competition))) {
        await pool.query(
          'UPDATE matches SET tournament_id = $2 WHERE id = $1',
          [id, tournamentId],
        );
      }
      const match = details.data.event?.match;
      const games = (match?.games ?? []).filter((g) => g.state === 'completed');
      const kcTeamId = match?.teams?.find((t) => kcTeamOf(t))?.id ?? null;
      if (match) {
        await pool.query(
          'DELETE FROM games WHERE match_id = $1 AND NOT (id = ANY($2))',
          [id, games.map((g) => g.id)],
        );
      }
      for (const game of games) {
        const kcSide = game.teams?.find((t) => t.id === kcTeamId)?.side ?? null;
        await pool.query(
          `INSERT INTO games (id, match_id, number, kc_team_id, kc_side,
                              duration_s, details_fetched_at)
           VALUES ($1, $2, $3, $4, $5, $6, now())
           ON CONFLICT (id) DO UPDATE SET
             number = EXCLUDED.number,
             kc_team_id = EXCLUDED.kc_team_id,
             kc_side = EXCLUDED.kc_side,
             duration_s = COALESCE(EXCLUDED.duration_s, games.duration_s)`,
          [game.id, id, game.number, kcTeamId, kcSide, mapDuration(game.vods)],
        );
        candidates.set(game.id, officialCandidates(game.vods));
        stats.maps++;
      }
      await pool.query(
        'UPDATE matches SET details_fetched_at = now() WHERE id = $1',
        [id],
      );
      stats.details++;
    } catch (error) {
      logError(`détail du match ${id}`, error);
    }
  });

  // 4. VOD officielle des maps relues
  if (candidates.size > 0) {
    const { rows } = await pool.query<{
      id: string;
      vod_youtube_id: string | null;
      vod_start_s: number | null;
    }>('SELECT id, vod_youtube_id, vod_start_s FROM games WHERE id = ANY($1)', [
      [...candidates.keys()],
    ]);
    const { online, dead } = await applyOfficialVods(rows, candidates);
    stats.officialVods = online;
    stats.officialVodsDead = dead;
  }

  const s = stats;
  console.log(`
Bilan Valorant (${((Date.now() - started) / 1000).toFixed(1)} s)
  ligues       ${read.length}/${leagues.length} lue(s)
  matchs       ${s.inserted} ajouté(s), ${s.updated} mis à jour
  détail       ${s.details} match(s) relu(s), ${s.maps} map(s)
  VODs         ${s.officialVods} map(s) avec VOD officielle (${s.officialVodsDead} sans vidéo en ligne)
  erreurs      ${s.errors}`);
  return s.errors;
}
