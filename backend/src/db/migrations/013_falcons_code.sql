-- Team Falcons : le code d'équipe est FLC (Team Falcons Vega en Game
-- Changers, getSchedule Valorant), pas FAL (une autre équipe LoL de 2022).
UPDATE opp_codes SET code = 'FLC' WHERE code = 'FAL' AND opp_slug = 'falcons';
