-- Valorant (phase 1) : compétitions et ligues suivies via l'API Valorant
-- Esports (même passerelle et même clé que LoL Esports). Historique depuis
-- début 2024 ; équipes : KC (VCT), KCBS (KC Blue Stars), KCGC (Game Changers).
--
-- Un match garde comme id celui de la source qui l'a créé (id Riot ici) ;
-- une autre source (Liquipedia…) le complétera plus tard sans le recréer.

INSERT INTO competitions (code, name, game) VALUES
  ('VCT EMEA', 'VCT EMEA', 'val'),
  ('VCT Masters', 'VCT Masters', 'val'),
  ('VCT Champions', 'VCT Champions', 'val'),
  ('EWC Valorant', 'Esports World Cup (Valorant)', 'val'),
  ('EMEA Clash', 'EMEA Clash', 'val'),
  ('VCL France', 'Challengers France (VCL / VRL France)', 'val'),
  ('Challengers EMEA', 'Challengers EMEA', 'val'),
  ('GC EMEA', 'Game Changers EMEA', 'val'),
  ('GC Championship', 'Game Changers Championship', 'val');

INSERT INTO leagues (id, slug, competition_code) VALUES
  ('106109559530232966', 'vct_emea', 'VCT EMEA'),
  ('109940824119741550', 'vct_masters', 'VCT Masters'),
  ('107254585505459304', 'champions', 'VCT Champions'),
  ('115490778365723324', 'ewc_val', 'EWC Valorant'),
  ('115977629571890787', 'emeaclash', 'EMEA Clash'),
  ('107566807613828723', 'vrl_france', 'VCL France'),
  ('113991317635212236', 'challengers_emea', 'Challengers EMEA'),
  ('107019646737643925', 'game_changers_emea', 'GC EMEA'),
  ('109222784797127274', 'game_changers_championship', 'GC Championship');

-- L'API Valorant ne liste pas les tournois : l'import lit le calendrier de
-- chaque ligue, jusqu'à 14 jours avant le passage précédent.
ALTER TABLE leagues ADD COLUMN schedule_imported_at TIMESTAMPTZ;

-- Détail (maps, VODs) lu une fois par match terminé, puis seulement s'il est
-- récent ou si sa VOD a disparu (sert à Valorant ; LoL a son propre suivi)
ALTER TABLE matches ADD COLUMN details_fetched_at TIMESTAMPTZ;

CREATE INDEX matches_game_idx ON matches (game);
