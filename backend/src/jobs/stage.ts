// Libellé court d'un tournoi (fonction pure) : ce qui reste de son nom une
// fois retirés la compétition, l'année et les mots génériques.
//   ('LEC Summer 2025', 'LEC')                          → 'Summer'
//   ('European Masters Spring 2022 Play-Ins', 'EMEA Masters') → 'Spring Play-Ins'
//   ('game_changers_emea_split_2_2025', 'GC EMEA')      → 'Split 2'
//   ('vct_masters_madrid_2024', 'VCT Masters')          → 'Madrid'
//   ('MSI 2026', 'MSI')                                 → ''

const GENERIC = new Set([
  'lol',
  'val',
  'vct',
  'european',
  'emea',
  'challengers',
  'fr',
  'game',
  'changers',
]);

const WORDS: Record<string, string> = { kickoff: 'Kickoff', ko: 'KO' };

export function stageLabel(name: string, competition: string): string {
  const drop = new Set(competition.toLowerCase().split(/\s+/));
  return name
    .split(/[\s_]+/)
    .filter((w) => {
      const lower = w.toLowerCase();
      return w && !/^\d{4}$/.test(w) && !drop.has(lower) && !GENERIC.has(lower);
    })
    .map((w) => WORDS[w.toLowerCase()] ?? w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}
