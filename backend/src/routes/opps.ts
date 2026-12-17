import { Router } from 'express';
import { z } from 'zod';
import {
  getOppDetail,
  getOppMatches,
  getOppsOverview,
  oppExists,
} from '../services/opps.ts';

const slugParams = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,40}$/) });
const matchFilters = z.object({
  game: z.string().max(30).optional(),
  competition: z.string().max(50).optional(),
});

export const oppsRouter = Router();

oppsRouter.get('/', async (_req, res) => {
  res.json(await getOppsOverview());
});

oppsRouter.get('/:slug', async (req, res) => {
  const { slug } = slugParams.parse(req.params);
  const detail = await getOppDetail(slug);
  if (!detail) {
    res.status(404).json({ error: `Rival inconnu : ${slug}` });
    return;
  }
  res.json(detail);
});

oppsRouter.get('/:slug/matches', async (req, res) => {
  const { slug } = slugParams.parse(req.params);
  const filters = matchFilters.parse(req.query);
  if (!(await oppExists(slug))) {
    res.status(404).json({ error: `Rival inconnu : ${slug}` });
    return;
  }
  res.json(await getOppMatches(slug, filters));
});
