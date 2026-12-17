// Application Express, séparée du démarrage (server.ts) pour pouvoir être
// testée sans ouvrir de port.
import compression from 'compression';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { config } from './config.ts';
import { healthRouter } from './routes/health.ts';
import { matchesRouter } from './routes/matches.ts';
import { oppsRouter } from './routes/opps.ts';

export const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(compression());
app.use(cors({ origin: config.CORS_ORIGIN }));
app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 120, // requêtes par minute et par IP
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }),
);

app.use('/api/health', healthRouter);
// Les bilans ne changent qu'à l'import : quelques minutes de cache suffisent
app.use(
  '/api/opps',
  (_req, res, next) => {
    res.set('Cache-Control', 'public, max-age=300');
    next();
  },
  oppsRouter,
);
app.use('/api/matches', matchesRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Route inconnue' });
});

// Express 5 transmet ici les erreurs des handlers async
const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Paramètres invalides' });
    return;
  }
  console.error(`❌ ${req.method} ${req.originalUrl}`, error);
  res.status(500).json({ error: 'Erreur serveur' });
};
app.use(errorHandler);
