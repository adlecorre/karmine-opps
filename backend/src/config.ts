// Configuration lue depuis l'environnement et validée au démarrage :
// une variable manquante ou invalide arrête le process avec un message clair.
import { existsSync } from 'node:fs';
import { z } from 'zod';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const schema = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: z.string().default('http://localhost:4200'),
  // Facultatives côté API : seuls l'import et les VODs en ont besoin
  LOL_API_KEY: z.string().min(1).optional(),
  YOUTUBE_API_KEY: z.string().min(1).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Configuration invalide (voir backend/.env.example) :');
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = parsed.data;
