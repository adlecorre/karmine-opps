-- Nouvel Opp : T1 (rencontré en compétitions internationales).
-- Les matchs contre T1 sont déjà en base : ils lui sont rattachés par le code.

INSERT INTO opps (slug, name, logo) VALUES ('t1', 'T1', 'T1.png');

INSERT INTO opp_codes (code, opp_slug) VALUES ('T1', 't1');

INSERT INTO opp_disciplines (opp_slug, label, position) VALUES
  ('t1', 'League of Legends (MSI, Worlds)', 1);
