import type { Match, MatchGame } from '@karmine/shared';
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.ts';
import { findVod, VodUnavailableError } from '../services/vods.ts';

const idParams = z.object({ id: z.string().regex(/^\d{1,25}$/) });

export const matchesRouter = Router();

// Route historique utilisée par le front actuel (remplacée à l'étape 5
// par /api/opps/:slug/matches)
matchesRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query<Match>(
    'SELECT * FROM matches ORDER BY date DESC NULLS LAST',
  );
  res.json(rows);
});

matchesRouter.get('/:id/games', async (req, res) => {
  const { id } = idParams.parse(req.params);
  const { rows } = await pool.query<MatchGame>(
    'SELECT * FROM games WHERE match_id = $1 ORDER BY id',
    [id],
  );
  res.json(rows);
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
