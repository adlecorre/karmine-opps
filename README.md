# KC vs Opps

Le tableau de chasse de la Karmine Corp : tous les matchs de KC contre ses
rivaux, avec bilans, scores et VODs.

> Site de fan **non officiel**, sans lien avec Karmine Corp ni avec les équipes
> citées.

![Page d'accueil de KC vs Opps](docs/apercu.png)

## Fonctionnalités

- **Bilans** face à chaque Opp, globaux et par compétition.
- **VODs** : le replay de la chaîne Karmine Corp Replay et la VOD officielle
  LoL Esports de chaque game, vérifiés en ligne à chaque import.
- **Thèmes** clair et sombre, qui suivent le réglage du système.
- **Import automatique** des matchs depuis l'API LoL Esports.

## Stack

Angular (front), Express + PostgreSQL (API et import), le tout en TypeScript
dans un monorepo npm.

## Lancer en local

Prérequis : Node.js (version dans `.nvmrc`) et une base PostgreSQL.

```bash
npm install
cp backend/.env.example backend/.env   # puis remplir les valeurs
npm run db:migrate && npm run import
npm run start:api                      # puis, dans un autre terminal :
npm run start:front                    # http://localhost:4200
```

## Feuille de route

Voir [RAF.md](RAF.md).

## Crédits

- Données : API LoL Esports (non officielle) et YouTube. Deux games absentes
  de l'API (EMEA Masters 2022) viennent de [Leaguepedia](https://lol.fandom.com),
  sous licence [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- <a target="_blank" href="https://icons8.com/icon/Vg63URCXiYXv/rocket-league">Rocket League</a>
  icône par <a target="_blank" href="https://icons8.com">Icons8</a>.
- Les logos et noms d'équipes appartiennent à leurs propriétaires respectifs.
