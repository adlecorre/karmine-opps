-- Le côté donné par getEventDetails est souvent inversé : le côté de KC est
-- désormais lu dans le flux livestats (identifiant d'équipe de chaque côté).
-- On garde l'identifiant LoL Esports de l'équipe KC (KC ou KCB) de la game.

ALTER TABLE games ADD COLUMN kc_team_id TEXT;

-- Relecture des games une fois kc_team_id renseigné (npm run import -- --all)
UPDATE games SET details_fetched_at = NULL, kc_side = NULL;
