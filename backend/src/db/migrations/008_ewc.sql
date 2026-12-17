-- Nouvelle compétition suivie : Esports World Cup (ligue « ewc_lol » de l'API
-- LoL Esports). Seule l'édition 2026 y figure ; ses tournois sont découverts
-- et importés automatiquement au prochain `npm run import`.

INSERT INTO competitions (code, name, game) VALUES
  ('EWC', 'Esports World Cup', 'lol');

INSERT INTO leagues (id, slug, competition_code) VALUES
  ('116838530616006090', 'ewc_lol', 'EWC');

-- KC a rencontré T1 à l'EWC 2026
UPDATE opp_disciplines SET label = 'League of Legends (MSI, Worlds, EWC)'
WHERE opp_slug = 't1' AND label = 'League of Legends (MSI, Worlds)';
