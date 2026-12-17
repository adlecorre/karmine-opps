// Import de tous les matchs de KC, jeu par jeu, puis des replays KC.
//   npm run import            incrémental : tournois et calendriers récents
//   npm run import -- --all   tout l'historique disponible
// Chaque jeu a son import (une source = un module) ; un match garde l'id de
// la source qui l'a créé, une autre source pourra le compléter.
// Code de sortie 1 si une étape a rencontré une erreur.
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';
import { importLol } from './import-lol.ts';
import { importVal } from './import-val.ts';
import { updateKcReplays } from './vods/replays.ts';

if (!config.LOL_API_KEY) {
  console.error('❌ LOL_API_KEY manquante (voir backend/.env.example)');
  process.exit(1);
}

try {
  let errors = await importLol();
  errors += await importVal();
  errors += await updateKcReplays();
  if (errors > 0) process.exitCode = 1;
} catch (error) {
  console.error(`❌ Import interrompu : ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
