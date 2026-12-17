-- Étape de chaque match, pour tous les jeux : libellé court du tournoi
-- (« Summer », « Split 2 », « Stage 1 », « Madrid ») et phase dans le
-- tournoi (« Semaine 3 », « Play-offs », donnée par le calendrier depuis 2024).
-- Remplis par l'import (jobs/stage.ts).
ALTER TABLE tournaments ADD COLUMN label TEXT;
ALTER TABLE matches ADD COLUMN block TEXT;
