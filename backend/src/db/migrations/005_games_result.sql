-- Fin de chaque game, lue dans la dernière frame du flux livestats :
-- côté vainqueur (déduit : plus de tours détruites, puis d'inhibiteurs,
-- puis d'or), durée et statistiques finales par côté.

ALTER TABLE games
  ADD COLUMN winner_side TEXT CHECK (winner_side IN ('blue', 'red')),
  ADD COLUMN duration_s INTEGER,
  -- { "blue": { "kills": 23, "towers": 11, "inhibitors": 4, "gold": 78836, "barons": 1, "dragons": 3 }, "red": { … } }
  ADD COLUMN final_stats JSONB;

-- Les games déjà complétées sont relues une fois pour récupérer leur fin
UPDATE games SET details_fetched_at = NULL;
