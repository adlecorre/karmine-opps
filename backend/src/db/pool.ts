import pg from 'pg';
import { config } from '../config.ts';

// pg traite déjà sslmode=require comme verify-full (et le signale par un
// avertissement à chaque connexion) : on le rend explicite.
const connectionString = config.DATABASE_URL.replace(
  /sslmode=require\b/,
  'sslmode=verify-full',
);

export const pool = new pg.Pool({ connectionString });
