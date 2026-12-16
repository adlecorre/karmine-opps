-- Référentiels : rivaux, compétitions, tournois, cache des VODs.
-- Remplace frontend/src/config/opps.config.ts, gameMapping.ts et
-- backend/scripts/tournamentsLoLConfig.js.

-- Rivaux (« opps ») et codes d'équipe qui leur sont rattachés.
-- Correspondance exacte sur le code : 'GL' ne capture plus 'GL1'.
CREATE TABLE opps (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo TEXT NOT NULL            -- fichier dans frontend/src/assets/img/
);

CREATE TABLE opp_codes (
  code     TEXT PRIMARY KEY,    -- code d'équipe LoL Esports, ex. 'VITB'
  opp_slug TEXT NOT NULL REFERENCES opps (slug) ON DELETE CASCADE
);

-- Disciplines où le rival est suivi (ordre d'affichage conservé)
CREATE TABLE opp_disciplines (
  opp_slug TEXT NOT NULL REFERENCES opps (slug) ON DELETE CASCADE,
  label    TEXT NOT NULL,       -- ex. 'League of Legends (LFL)'
  position INTEGER NOT NULL,
  PRIMARY KEY (opp_slug, label)
);

-- Compétitions : le code reprend les valeurs déjà présentes dans matches
CREATE TABLE competitions (
  code TEXT PRIMARY KEY,        -- ex. 'LFL', 'EMEA Masters'
  name TEXT NOT NULL,
  game TEXT NOT NULL            -- 'lol' (valorant, rocketleague : étape 5)
);

CREATE TABLE tournaments (
  id               TEXT PRIMARY KEY,   -- id LoL Esports
  slug             TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  competition_code TEXT NOT NULL REFERENCES competitions (code)
);

-- Cache des recherches de VOD (url NULL = cherchée, rien trouvé)
CREATE TABLE vods (
  match_id   TEXT PRIMARY KEY REFERENCES matches (id) ON DELETE CASCADE,
  provider   TEXT NOT NULL,
  url        TEXT,
  title      TEXT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Données initiales (reprises de la config du front)
INSERT INTO opps (slug, name, logo) VALUES
  ('gentlemates', 'GentleMates', 'GentleMates.png'),
  ('solary', 'Solary', 'Solary.png'),
  ('vitality', 'Vitality', 'Vitality.png');

INSERT INTO opp_codes (code, opp_slug) VALUES
  ('M8', 'gentlemates'),
  ('SLY', 'solary'),
  ('VIT', 'vitality'),
  ('VITB', 'vitality');

INSERT INTO opp_disciplines (opp_slug, label, position) VALUES
  ('gentlemates', 'Rocket League', 1),
  ('gentlemates', 'Valorant (VCT)', 2),
  ('gentlemates', 'League of Legends (LFL)', 3),
  ('solary', 'League of Legends (LFL)', 1),
  ('vitality', 'Rocket League', 1),
  ('vitality', 'Valorant (VCT)', 2),
  ('vitality', 'League of Legends (LEC)', 3),
  ('vitality', 'League of Legends (LFL)', 4),
  ('vitality', 'EMEA Masters', 5);

INSERT INTO competitions (code, name, game) VALUES
  ('LFL', 'Ligue Française de League of Legends', 'lol'),
  ('LEC', 'League of Legends EMEA Championship', 'lol'),
  ('EMEA Masters', 'EMEA Masters', 'lol'),
  ('First Stand', 'First Stand', 'lol');

INSERT INTO tournaments (id, slug, name, competition_code) VALUES
  ('114188277808117678', 'lfl_spring_2025', 'LFL Spring 2025', 'LFL'),
  ('113662954820773942', 'lfl_ko_2025', 'LFL Flash In 2025', 'LFL'),
  ('112445505684034122', 'lfl_summer_2024', 'LFL Summer 2024', 'LFL'),
  ('111561126754061496', 'lfl_spring_2024', 'LFL Spring 2024', 'LFL'),
  ('110424922266960422', 'lfl_summer_2023', 'LFL Summer 2023', 'LFL'),
  ('109467129925344897', 'lfl_spring_2023', 'LFL Spring 2023', 'LFL'),
  ('108158179538212767', 'lfl_2022_summer', 'LFL Summer 2022', 'LFL'),
  ('107468370558963709', 'lfl_2022_spring', 'LFL Spring 2022', 'LFL'),
  ('106313258182079617', 'lfl_2021_summer', 'LFL Summer 2021', 'LFL'),
  ('105568157420311272', 'lfl_2021_spring', 'LFL Spring 2021', 'LFL'),
  ('113990292491935482', 'emea_masters_winter_2025', 'EMEA Masters Winter 2025', 'EMEA Masters'),
  ('112800626303511505', 'emea_masters_summer_2024', 'EMEA Masters Summer 2024', 'EMEA Masters'),
  ('112009683822726475', 'emea_masters_spring_2024', 'EMEA Masters Spring 2024', 'EMEA Masters'),
  ('110535609415063567', 'emea_masters_summer_2023', 'EMEA Masters Summer 2023', 'EMEA Masters'),
  ('107893386210553711', 'european_masters_spring_2022_main_event', 'European Masters Spring 2022 Main Event', 'EMEA Masters'),
  ('107893136888836553', 'european_masters_spring_2022_play_ins', 'European Masters Spring 2022 Play-Ins', 'EMEA Masters'),
  ('106748850929174796', 'european_masters_summer_2021_main_event', 'European Masters Summer 2021 Main Event', 'EMEA Masters'),
  ('105990084003609117', 'european_masters_spring_2021_main_event', 'European Masters Spring 2021 Main Event', 'EMEA Masters'),
  ('113487526512660769', 'lec_summer_2025', 'LEC Summer 2025', 'LEC'),
  ('113487400974323999', 'lec_spring_2025', 'LEC Spring 2025', 'LEC'),
  ('113475994398658012', 'lec_winter_2025', 'LEC Winter 2025', 'LEC'),
  ('112352881163915249', 'lec_summer_2024', 'LEC Summer 2024', 'LEC'),
  ('111997906550466231', 'lec_spring_2024', 'LEC Spring 2024', 'LEC'),
  ('111560983131400452', 'lec_winter_2024', 'LEC Winter 2024', 'LEC'),
  ('113470740394381750', 'first_stand', 'First Stand 2025', 'First Stand')
;

-- Matchs : rattachement au tournoi et au jeu
ALTER TABLE matches ADD COLUMN tournament_id TEXT REFERENCES tournaments (id);
ALTER TABLE matches ADD COLUMN game TEXT NOT NULL DEFAULT 'lol';
ALTER TABLE matches
  ADD CONSTRAINT matches_competition_fkey
  FOREIGN KEY (competition) REFERENCES competitions (code);
CREATE INDEX matches_date_idx ON matches (date DESC NULLS LAST);
