// Games qui manquent dans l'API LoL Esports (ni id, ni flux livestats), saisies
// une fois pour toutes depuis Leaguepedia (https://lol.fandom.com), sous licence
// CC BY-SA 3.0. L'import les ajoute si leur match est en base.
import type { GameParticipant } from './extract.ts';

export interface MissingGame {
  /** Id fictif, préfixé pour ne jamais croiser un id LoL Esports */
  id: string;
  matchId: string;
  number: number;
  kcTeamId: string;
  kcSide: 'blue' | 'red';
  winnerSide: 'blue' | 'red';
  patch: string;
  durationS: number;
  participants: GameParticipant[];
}

const team = (
  side: 'blue' | 'red',
  tag: string,
  picks: [player: string, champion: string][],
): GameParticipant[] =>
  picks.map(([player, champion], i) => ({
    side,
    role: ['top', 'jungle', 'mid', 'bottom', 'support'][i]!,
    champion,
    player: `${tag} ${player}`,
  }));

// EMEA Masters printemps 2022, demi-finale KCB 3-2 VITB (04/05/2022) :
// l'API n'a enregistré que les games 1 à 3.
// Source : lol.fandom.com/wiki/European_Masters/2022_Season/Spring_Main_Event
const KCB_VITB = '107893386212454389';
const KCB_ID = '105515219038427019';

export const MISSING_GAMES: MissingGame[] = [
  {
    id: `leaguepedia:${KCB_VITB}:4`,
    matchId: KCB_VITB,
    number: 4,
    kcTeamId: KCB_ID,
    kcSide: 'blue',
    winnerSide: 'blue',
    patch: '12.6',
    durationS: 28 * 60 + 1,
    participants: [
      ...team('blue', 'KC', [
        ['Cabochard', 'Renekton'],
        ['113', 'Volibear'],
        ['SAKEN', 'Viktor'],
        ['Rekkles', 'Ezreal'],
        ['Hantera', 'Rakan'],
      ]),
      ...team('red', 'VITB', [
        ['Szygenda', 'Gwen'],
        ['Skeanz', 'Nocturne'],
        ['Diplex', 'Sylas'],
        ['Jeskla', 'Varus'],
        ['Jactroll', 'Leona'],
      ]),
    ],
  },
  {
    id: `leaguepedia:${KCB_VITB}:5`,
    matchId: KCB_VITB,
    number: 5,
    kcTeamId: KCB_ID,
    kcSide: 'blue',
    winnerSide: 'blue',
    patch: '12.6',
    durationS: 36 * 60 + 42,
    participants: [
      ...team('blue', 'KC', [
        ['Cabochard', 'Renekton'],
        ['113', 'Volibear'],
        ['SAKEN', 'Azir'],
        ['Rekkles', 'MissFortune'],
        ['Hantera', 'Rakan'],
      ]),
      ...team('red', 'VITB', [
        ['Szygenda', 'Sion'],
        ['Skeanz', 'JarvanIV'],
        ['Diplex', 'TwistedFate'],
        ['Jeskla', 'Ezreal'],
        ['Jactroll', 'Karma'],
      ]),
    ],
  },
];
