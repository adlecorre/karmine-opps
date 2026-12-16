-- Import fiabilisé : ligues suivies (découverte automatique des tournois),
-- dates des tournois pour l'import incrémental, format des matchs (BO).

-- Ligues LoL Esports dont on découvre les tournois automatiquement
CREATE TABLE leagues (
  id               TEXT PRIMARY KEY,   -- id LoL Esports
  slug             TEXT NOT NULL UNIQUE,
  competition_code TEXT NOT NULL REFERENCES competitions (code)
);

INSERT INTO competitions (code, name, game) VALUES
  ('Worlds', 'Championnat du monde', 'lol'),
  ('MSI', 'Mid-Season Invitational', 'lol');

INSERT INTO leagues (id, slug, competition_code) VALUES
  ('105266103462388553', 'lfl', 'LFL'),
  ('98767991302996019', 'lec', 'LEC'),
  ('100695891328981122', 'emea_masters', 'EMEA Masters'),
  ('113464388705111224', 'first_stand', 'First Stand'),
  ('98767975604431411', 'worlds', 'Worlds'),
  ('98767991325878492', 'msi', 'MSI');

ALTER TABLE tournaments ADD COLUMN league_id TEXT REFERENCES leagues (id);
ALTER TABLE tournaments ADD COLUMN start_date DATE;
ALTER TABLE tournaments ADD COLUMN end_date DATE;
-- NULL = jamais importé ; sert à ne réimporter que les tournois récents
ALTER TABLE tournaments ADD COLUMN last_imported_at TIMESTAMPTZ;

UPDATE tournaments t SET league_id = l.id
FROM leagues l WHERE l.competition_code = t.competition_code;

-- Format du match : 1, 3 ou 5 (BO1, BO3, BO5)
ALTER TABLE matches ADD COLUMN best_of INTEGER;

-- nbgames = nombre de games réellement jouées
UPDATE matches SET nbgames = score_kc + score_opps
WHERE result IS NOT NULL AND nbgames IS NULL;
