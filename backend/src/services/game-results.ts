// Résultat de KC game par game.
//
// Le flux livestats ne dit pas qui a détruit le Nexus : pour chaque game,
// on a seulement un vainqueur déduit de la dernière frame (plus de tours,
// puis d'inhibiteurs, puis d'or) et l'écart qui l'a désigné.
// Le score de la série, lui, est sûr : KC gagne exactement `scoreKc` games
// et la dernière game revient au vainqueur de la série. On retient donc,
// parmi les répartitions compatibles avec ce score, celle qui s'accorde le
// mieux avec les déductions (pondérées par leur netteté). Une game n'est
// laissée inconnue (null) que si plusieurs répartitions restent à égalité
// et ne s'accordent pas sur elle.

import type { Side } from '@karmine/shared';

interface SideStats {
  towers: number;
  inhibitors: number;
  gold: number;
}

export interface GameForResult {
  kc_side: Side | null;
  winner_side: Side | null;
  final_stats: { blue: SideStats; red: SideStats } | null;
}

/** Netteté de la déduction : 0 si on ne sait rien. */
function confidence(g: GameForResult): number {
  const s = g.final_stats;
  if (!g.winner_side || !g.kc_side) return 0;
  // Vainqueur sans stats de fin : game complétée à la main depuis une source
  // qui donne le résultat officiel (missing-games.ts), donc sûr
  if (!s) return 100;
  return (
    Math.abs(s.blue.towers - s.red.towers) +
    2 * Math.abs(s.blue.inhibitors - s.red.inhibitors) +
    Math.abs(s.blue.gold - s.red.gold) / 5000 +
    0.1 // une déduction, même serrée, vaut mieux que rien
  );
}

export function gameResults(
  games: GameForResult[],
  matchResult: 'win' | 'loss' | null,
  scoreKc: number,
): (boolean | null)[] {
  const n = games.length;
  if (!matchResult || n === 0 || n > 7) return games.map(() => null);
  const kcWonSeries = matchResult === 'win';

  const guesses = games.map((g) => ({
    kcWon: g.winner_side === g.kc_side,
    weight: confidence(g),
  }));

  // Toutes les répartitions possibles (au plus 2^7), filtrées par le score
  let best = -Infinity;
  let bestAssignments: boolean[][] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const won = Array.from({ length: n }, (_, i) => Boolean(mask & (1 << i)));
    if (won.filter(Boolean).length !== scoreKc) continue;
    if (won[n - 1] !== kcWonSeries) continue;
    const score = won.reduce(
      (sum, w, i) =>
        sum + (w === guesses[i]!.kcWon ? 1 : -1) * guesses[i]!.weight,
      0,
    );
    if (score > best + 1e-9) {
      best = score;
      bestAssignments = [won];
    } else if (Math.abs(score - best) <= 1e-9) {
      bestAssignments.push(won);
    }
  }
  if (bestAssignments.length === 0) return games.map(() => null);

  return games.map((_, i) => {
    const values = new Set(bestAssignments.map((a) => a[i]));
    return values.size === 1 ? bestAssignments[0]![i]! : null;
  });
}
