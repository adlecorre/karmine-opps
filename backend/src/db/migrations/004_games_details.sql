-- Détail des games d'une série : numéro, side de KC, patch et participants.
-- Une game terminée ne change plus : ses données livestats sont récupérées
-- une seule fois (details_fetched_at), même quand le flux n'a rien renvoyé.

ALTER TABLE games
  ADD COLUMN number INTEGER,
  ADD COLUMN kc_side TEXT CHECK (kc_side IN ('blue', 'red')),
  ADD COLUMN patch TEXT,
  -- [{ "side": "blue", "role": "top", "champion": "Ornn", "player": "T1 Doran" }, …]
  ADD COLUMN participants JSONB,
  ADD COLUMN details_fetched_at TIMESTAMPTZ;

-- Colonne jamais renseignée par l'import
ALTER TABLE games DROP COLUMN result;

-- Games restant à compléter
CREATE INDEX games_details_todo_idx ON games (id) WHERE details_fetched_at IS NULL;
