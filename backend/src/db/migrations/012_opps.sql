-- Nouveaux Opps : Galions, KOI, G2, Fnatic, Dplus KIA (ex-DAMWON), CFO,
-- LOUD et Team Falcons. Les matchs déjà en base leur sont rattachés par le code.
-- Logos : images d'équipe de LoL Esports, réduites en WebP 192 px ; les logos
-- blancs (Galions, G2, Dplus KIA, Falcons) sont recolorés en encre pour rester
-- lisibles sur les cartes ivoire.
-- LOUD et Falcons n'ont encore aucun match en base (Falcons GC 2024 absent de
-- l'API Valorant) : leurs codes rattacheront les matchs des imports à venir.

INSERT INTO opps (slug, name, logo) VALUES
  ('galions', 'Galions', 'Galions.webp'),
  ('koi', 'KOI', 'KOI.webp'),
  ('g2', 'G2 Esports', 'G2.webp'),
  ('fnatic', 'Fnatic', 'Fnatic.webp'),
  ('dplus-kia', 'Dplus KIA', 'DplusKIA.webp'),
  ('cfo', 'CTBC Flying Oyster', 'CFO.webp'),
  ('loud', 'LOUD', 'LOUD.webp'),
  ('falcons', 'Team Falcons', 'Falcons.webp');

-- Codes LoL et Valorant confondus (G2 : G2 Esports et G2 Gozen en GC).
INSERT INTO opp_codes (code, opp_slug) VALUES
  ('GL', 'galions'),
  ('MKOI', 'koi'),
  ('MKF', 'koi'),          -- Movistar KOI Fénix (académie)
  ('G2', 'g2'),
  ('FNC', 'fnatic'),
  ('FNCR', 'fnatic'),      -- Fnatic Rising (académie)
  ('DK', 'dplus-kia'),
  ('CFO', 'cfo'),
  ('LOUD', 'loud'),
  ('FAL', 'falcons');

INSERT INTO opp_disciplines (opp_slug, label, position) VALUES
  ('galions', 'League of Legends (LFL)', 1),
  ('galions', 'EMEA Masters', 2),
  ('koi', 'League of Legends (LEC)', 1),
  ('koi', 'Valorant (VCT)', 2),
  ('koi', 'EMEA Masters', 3),
  ('g2', 'League of Legends (LEC)', 1),
  ('g2', 'Valorant (Game Changers)', 2),
  ('fnatic', 'League of Legends (LEC)', 1),
  ('fnatic', 'Valorant (VCT)', 2),
  ('fnatic', 'EMEA Masters', 3),
  ('dplus-kia', 'League of Legends (EWC)', 1),
  ('cfo', 'League of Legends (First Stand, Worlds)', 1),
  ('loud', 'Valorant (VCT)', 1),
  ('falcons', 'Valorant (Game Changers)', 1);
