# RAF — Reste à faire

## Fonctionnalités

- [ ] **Détail des games** : la série se déplie déjà avec les champions de
      chaque game. Reste à choisir les données à afficher en priorité
      (vainqueur de chaque game, durée, joueurs, stats…).
- [ ] **Affichage LoL des games** : côté bleu à gauche, côté rouge à droite
      (comme sur la map et les retransmissions), au lieu de KC toujours à
      gauche.
- [ ] **Valorant phase 2** (branche `valorant`) : maps, rounds, agents et
      matchs 2022-2023 (dont KC en VRL France 2022), absents de l'API Riot.
      Source envisagée : LiquipediaDB (clé demandée). Icônes d'agents et de
      maps : valorant-api.com téléchargé au build, comme les champions.
- [ ] **Accueil multi-jeux** : les cartes des rivaux cumulent LoL et Valorant ;
      voir s'il faut un bilan par jeu.
- [ ] **Rocket League** : choisir la source de données.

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
