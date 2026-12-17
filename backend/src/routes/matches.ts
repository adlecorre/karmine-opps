import type { GamePick, MatchGame, Side } from '@karmine/shared';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.ts';
import { findVod, VodUnavailableError } from '../services/vods.ts';

const idParams = z.object({ id: z.string().regex(/^\d{1,25}$/) });

export const matchesRouter = Router();

const ROLE_ORDER = ['top', 'jungle', 'mid', 'bottom', 'support'];

interface GameRow {
  result: string | null;
  score_kc: number;
  winner_side: Side | null;
  duration_s: number | null;
  id: string | null;
  number: number | null;
  kc_side: Side | null;
  patch: string | null;
  participants: (GamePick & { side: Side })[] | null;
  details_fetched_at: Date | null;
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

/**
 * Résultat de KC game par game. Le vainqueur de chaque game est déduit du
 * flux livestats : on ne le garde que s'il est cohérent avec le score de
 * la série (nombre de games gagnées, dernière game au vainqueur).
 * Une série d'une seule game a le résultat du match.
 */
function gameResults(games: GameRow[]): (boolean | null)[] {
  const match = games[0];
  if (!match?.result) return games.map(() => null);
  if (games.length === 1) return [match.result === 'win'];
  const won = games.map((g) =>
    g.winner_side && g.kc_side ? g.winner_side === g.kc_side : null,
  );
  const consistent =
    won.every((w) => w !== null) &&
    won.filter(Boolean).length === match.score_kc &&
    won.at(-1) === (match.result === 'win');
  return consistent ? won : games.map(() => null);
}

matchesRouter.get('/:id/games', async (req, res) => {
  const { id } = idParams.parse(req.params);
  // Une seule requête : le match (pour savoir s'il existe et s'il est fini)
  // et ses games
  const { rows } = await pool.query<GameRow>(
    `SELECT m.result, m.score_kc, g.id, g.number, g.kc_side, g.patch,
            g.participants, g.winner_side, g.duration_s, g.details_fetched_at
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
  const results = gameResults(played);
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
  }));
  // Match terminé et games toutes complétées : la réponse ne bouge plus, sauf
  // correction des données ; une heure de cache, puis revalidation (ETag)
  const final =
    rows[0]!.result !== null && rows.every((r) => r.details_fetched_at);
  res.set('Cache-Control', final ? 'public, max-age=3600' : 'no-cache');
  res.json(games);
});

matchesRouter.get('/:id/vod', async (req, res) => {
  const { id } = idParams.parse(req.params);
  try {
    const vod = await findVod(id);
    if (vod === undefined) {
      res.status(404).json({ error: `Match inconnu : ${id}` });
    } else if (vod === null) {
      res.status(404).json({ error: 'Aucune VOD trouvée pour ce match' });
    } else {
      res.json(vod);
    }
  } catch (error) {
    if (error instanceof VodUnavailableError) {
      res.status(503).json({ error: error.message });
      return;
    }
    throw error;
  }
});
