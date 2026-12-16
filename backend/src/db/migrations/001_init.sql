-- Schéma de la base Karmine Versus Opps.
-- Migration initiale : tables créées à la main avant le suivi des migrations,
-- d'où les IF NOT EXISTS.
-- Les identifiants LoL Esports sont de grands entiers : stockés en TEXT
-- pour éviter toute perte de précision côté JavaScript.

CREATE TABLE IF NOT EXISTS matches (
  id          TEXT PRIMARY KEY,
  competition TEXT NOT NULL,
  date        TIMESTAMPTZ,
  result      TEXT,               -- 'win' | 'loss' | null (à venir)
  opps        TEXT,               -- code de l'équipe adverse (ex. 'VIT')
  nbgames     INTEGER,
  score_kc    INTEGER NOT NULL DEFAULT 0,
  score_opps  INTEGER NOT NULL DEFAULT 0,
  kc_team     TEXT                -- 'KC' ou 'KCB'
);

CREATE INDEX IF NOT EXISTS matches_opps_idx ON matches (opps);

CREATE TABLE IF NOT EXISTS games (
  id       TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  result   TEXT
);

CREATE INDEX IF NOT EXISTS games_match_id_idx ON games (match_id);
