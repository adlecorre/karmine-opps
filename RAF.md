# RAF — Reste à faire

## Fonctionnalités

- [ ] **Séries et games individuelles** : sur la page d'un rival, pouvoir déplier
      un match pour voir le détail de la série, game par game (vainqueur, durée,
      side, et si possible compositions et stats). Aujourd'hui la table `games`
      ne contient que `id`, `match_id` et `result` : il faudra enrichir l'import
      (flux livestats `window` / `details` de LoL Esports) et ajouter une
      migration, puis afficher le détail via `GET /api/matches/:id/games`.
- [ ] **Multi-jeux (étape 5b)** : Valorant et Rocket League. Choisir d'abord la
      source de données (Liquipedia, PandaScore, vlr.gg…).
- [ ] **Nom du site** : trouver mieux que « Karmine vs Opps ».

## Données

- [ ] Vérifier le match LEC du 19/01/2026 enregistré en « KCB vs VIT » (KC
      attendu en LEC).
- [ ] Un match sans date : 108177573235307752 (X7, 2022).

## Qualité et mise en ligne

- [ ] Tests (étape 6) : extraction de l'import, routes de l'API, composants,
      parcours de bout en bout.
- [ ] Déploiement et import planifié (étape 7), nouveau README.
- [ ] Supprimer les images devenues inutiles (`assets/img/games/`,
      `assets/img/misc/`) si on ne les réutilise pas.
