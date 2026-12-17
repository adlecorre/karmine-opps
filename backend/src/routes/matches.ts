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

matchesRouter.get('/:id/games', async (req, res) => {
  const { id } = idParams.parse(req.params);
  // Une seule requête : le match (pour savoir s'il existe et s'il est fini)
  // et ses games
  const { rows } = await pool.query<GameRow>(
    `SELECT m.result, g.id, g.number, g.kc_side, g.patch, g.participants,
            g.details_fetched_at
     FROM matches m LEFT JOIN games g ON g.match_id = m.id
     WHERE m.id = $1
     ORDER BY g.number NULLS LAST, g.id`,
    [id],
  );
  if (rows.length === 0) {
    res.status(404).json({ error: `Match inconnu : ${id}` });
    return;
  }
  const games: MatchGame[] = rows
    .filter((r) => r.id !== null)
    .map((r) => ({
      id: r.id!,
      number: r.number,
      kc_side: r.kc_side,
      patch: r.patch,
      kc: picks(r.participants, r.kc_side),
      opp: picks(
        r.participants,
        r.kc_side && (r.kc_side === 'blue' ? 'red' : 'blue'),
      ),
    }));
  // Match terminé et games toutes complétées : la réponse ne changera plus
  const final =
    rows[0]!.result !== null && rows.every((r) => r.details_fetched_at);
  res.set(
    'Cache-Control',
    final ? 'public, max-age=86400, stale-while-revalidate=604800' : 'no-cache',
  );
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
