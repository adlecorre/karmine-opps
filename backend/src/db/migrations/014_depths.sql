-- Accueil en profondeur : chaque Opp est rangé dans un niveau, de la surface
-- (clubs amis) aux abysses. Les niveaux sont des données : en ajouter un ou
-- déplacer une équipe se fait par migration, sans toucher au code.
-- Le dernier niveau (rang le plus grand) est toujours rendu comme les abysses.

CREATE TABLE depth_levels (
  rank    INTEGER PRIMARY KEY,   -- 0 = surface, croissant vers le fond
  name    TEXT NOT NULL,
  tagline TEXT NOT NULL
);

INSERT INTO depth_levels (rank, name, tagline) VALUES
  (0, 'Surface', 'Les clubs amis'),
  (1, 'Sous la surface', 'Ni amis, ni ennemis'),
  (2, 'Eaux troubles', 'Les rivaux'),
  (3, 'Abysses', 'L''ennemi');

ALTER TABLE opps
  ADD COLUMN depth INTEGER NOT NULL DEFAULT 1 REFERENCES depth_levels (rank);

-- Nouvel Opp : Macko Esports (EMEA Masters 2021-2023)
INSERT INTO opps (slug, name, logo) VALUES ('macko', 'Macko Esports', 'Macko.webp');
INSERT INTO opp_codes (code, opp_slug) VALUES ('MCK', 'macko');
INSERT INTO opp_disciplines (opp_slug, label, position) VALUES
  ('macko', 'EMEA Masters', 1);

UPDATE opps SET depth = 0 WHERE slug IN ('loud', 'cfo', 'dplus-kia', 'macko');
UPDATE opps SET depth = 1 WHERE slug IN ('falcons', 't1', 'solary', 'galions');
UPDATE opps SET depth = 2 WHERE slug IN ('koi', 'vitality', 'fnatic', 'g2');
UPDATE opps SET depth = 3 WHERE slug IN ('gentlemates');
