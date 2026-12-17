import type { GamePick, MatchGame, Side } from '@karmine/shared';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.ts';
import { gameResults, type GameForResult } from '../services/game-results.ts';
import { VOD_URL } from '../services/opps.ts';

const idParams = z.object({ id: z.string().regex(/^\d{1,25}$/) });

export const matchesRouter = Router();

const ROLE_ORDER = ['top', 'jungle', 'mid', 'bottom', 'support'];

interface GameRow {
  result: string | null;
  score_kc: number;
  winner_side: Side | null;
  final_stats: GameForResult['final_stats'];
  duration_s: number | null;
  id: string | null;
  number: number | null;
  kc_side: Side | null;
  patch: string | null;
  participants: (GamePick & { side: Side })[] | null;
  details_fetched_at: Date | null;
  vod: string | null;
}

function picks(
  participants: GameRow['participants'],
  side: Side | null,
): GamePick[] | null {
  if (!participants || !side) return null;
  return participants
    .filter((p) => p.side === side)
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role))
    .map(({ role, champion, player }) => ({ role, champion, player }));
}

matchesRouter.get('/:id/games', async (req, res) => {
  const { id } = idParams.parse(req.params);
  // Une seule requête : le match (pour savoir s'il existe et s'il est fini)
  // et ses games
  const { rows } = await pool.query<GameRow>(
    `SELECT m.result, m.score_kc, g.id, g.number, g.kc_side, g.patch,
            g.participants, g.winner_side, g.final_stats, g.duration_s,
            g.details_fetched_at,
            CASE WHEN g.vod_youtube_id IS NOT NULL THEN ${VOD_URL} END AS vod
     FROM matches m LEFT JOIN games g ON g.match_id = m.id
     WHERE m.id = $1
     ORDER BY g.number NULLS LAST, g.id`,
    [id],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: `Match inconnu : ${id}` });
    return;
  }
  const played = rows.filter((r) => r.id !== null);
  const match = rows[0]!;
  const results = gameResults(
    played,
    match.result as 'win' | 'loss' | null,
    match.score_kc,
  );
  const games: MatchGame[] = played.map((r, i) => ({
    id: r.id!,
    number: r.number,
    kc_side: r.kc_side,
    patch: r.patch,
    kc_won: results[i] ?? null,
    duration_s: r.duration_s,
    kc: picks(r.participants, r.kc_side),
    opp: picks(
      r.participants,
      r.kc_side && (r.kc_side === 'blue' ? 'red' : 'blue'),
    ),
    vod: r.vod,
  }));
  // Match terminé et games toutes complétées : la réponse ne bouge plus, sauf
  // correction des données ; une heure de cache, puis revalidation (ETag)
  const final =
    match.result !== null && rows.every((r) => r.details_fetched_at);
  res.set('Cache-Control', final ? 'public, max-age=3600' : 'no-cache');
  res.json(games);
});
