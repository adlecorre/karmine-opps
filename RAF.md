# RAF — Reste à faire

## Fonctionnalités

- [ ] **Détail des games** : la série se déplie déjà avec les champions de
      chaque game. Reste à choisir les données à afficher en priorité
      (vainqueur de chaque game, durée, joueurs, stats…).
- [ ] **VODs par game** : `getEventDetails` donne pour chaque game ses VODs
      YouTube officielles avec l'horodatage de début et de fin, et `getGames`
      (par ids de game) en donne aussi pour 2021-2023. De quoi ouvrir la vidéo
      au bon moment et se passer de la recherche YouTube (quota).
- [ ] **Multi-jeux (étape 5b)** : Valorant et Rocket League. Choisir d'abord la
      source de données (Liquipedia, PandaScore, vlr.gg…).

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
