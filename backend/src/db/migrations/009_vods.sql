-- VODs remplies par l'import, vérifiées auprès de YouTube à chaque passage :
-- - vods : replay Karmine Corp du match (chaîne Karmine Corp Replay) ;
-- - games.vod_* : VOD officielle LoL Esports de chaque game.
-- Les anciennes lignes de vods venaient d'une recherche YouTube au clic qui
-- prenait le premier résultat, parfois un match d'un autre jeu : on repart de zéro.
DELETE FROM vods;
ALTER TABLE vods ALTER COLUMN url SET NOT NULL;

ALTER TABLE games
  ADD COLUMN vod_youtube_id TEXT,
  ADD COLUMN vod_start_s INTEGER, -- début de la game dans la vidéo
  ADD COLUMN vod_locale TEXT;

-- Nom complet de l'adversaire (getStandings), pour reconnaître les titres des replays
ALTER TABLE matches ADD COLUMN opps_name TEXT;
