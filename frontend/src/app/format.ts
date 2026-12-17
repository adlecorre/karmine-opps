/** 63.9 → « 63,9 % » ; null → « — ». */
export function formatWinrate(winrate: number | null): string {
  if (winrate === null) return '—';
  return `${winrate.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}

/** Winrate en pourcentage arrondi à une décimale, null si rien de joué. */
export function winrate(wins: number, losses: number): number | null {
  const decided = wins + losses;
  return decided > 0 ? Math.round((wins / decided) * 1000) / 10 : null;
}
