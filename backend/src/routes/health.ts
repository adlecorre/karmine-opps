import { Router } from 'express';
import { pool } from '../db/pool.ts';

export const healthRouter = Router();

// Utilisée par l'hébergeur pour vérifier que l'API et la base répondent
healthRouter.get('/', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok' });
  } catch {
    res.status(503).json({ status: 'degraded', db: 'unreachable' });
  }
});
