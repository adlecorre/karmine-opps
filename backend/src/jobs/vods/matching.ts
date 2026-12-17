// Choix des VODs (fonctions pures, sans réseau ni base).
import type { ApiVod } from '../lol/api.ts';

export interface OfficialVod {
  youtubeId: string;
  locale: string;
  /** Début de la game dans la vidéo, en secondes (null si inconnu) */
  startS: number | null;
}

const localeRank = (locale: string) =>
  locale.startsWith('fr') ? 0 : locale.startsWith('en') ? 1 : 2;

/** VODs YouTube d'une game, de la plus souhaitable à la moins (fr > en > autres) */
export function officialCandidates(vods: ApiVod[] | undefined): OfficialVod[] {
  return (vods ?? [])
    .filter((v) => v.provider === 'youtube' && v.parameter)
    .sort((a, b) => localeRank(a.locale) - localeRank(b.locale))
    .map((v) => ({
      youtubeId: v.parameter,
      locale: v.locale,
      startS:
        v.startMillis != null
          ? Math.round(v.startMillis / 1000)
          : v.offset
            ? Math.round(v.offset)
            : null,
    }));
}

// --- Replays de la chaîne Karmine Corp Replay -----------------------------------

export interface ChannelVideo {
  id: string;
  title: string;
  publishedAt: Date;
}

export interface MatchForReplay {
  id: string;
  /** 'lol' ou 'val' */
  game: string;
  date: Date;
  /** LoL : 'KC' | 'KCB' ; Valorant : 'KC' | 'KCBS' | 'KCGC' */
  kc_team: string;
  /** Code de la compétition, ex. 'LEC', 'LFL' */
  competition: string;
  opps: string;
  opps_name: string | null;
}

/** 'VITALITY.BEE - Ça part !' → ' vitality bee ca part ' (mots entourés d'espaces) */
export function normalize(text: string): string {
  const words = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${words} `;
}

// La chaîne publie tous les jeux de KC : on écarte ce qui n'est pas du LoL
const OTHER_GAMES = [
  'rlcs',
  'rocket',
  'valorant',
  'vct',
  'vcl',
  'game changers',
  'tft',
  'teamfight',
  'trackmania',
  'fortnite',
  'flip spin',
  'nexus league',
  'kcbs',
  'blue stars',
  'challengers',
  // LoL, mais pas des équipes suivies ici (ou pas des matchs entiers)
  'div2',
  'div2lol',
  'highlights',
  // Contenus autour d'un match, pas le match
  'debrief',
  'showmatch',
  'react',
];

// Anciens noms et surnoms que l'API ne connaît pas
const ALIASES: Record<string, string[]> = {
  SHFT: ['bds', 'team bds'],
  MKOI: ['mad lions', 'mad lions koi'],
  BGT: ['boost gate'],
  BAR: ['fcbesports', 'fcb'],
  AGAL: ['anyone s legend', 'anyones legend'],
  GX: ['giant x'],
  GL: ['gamersorigin', 'gamers origin'],
  // Valorant
  TWIS: ['twisminds', 'twisted minds'],
  ATN: ['attax', 'atnattax'],
  KRUB: ['kru'],
};

// Mots trop courants pour désigner une équipe à eux seuls
const GENERIC = new Set([
  'team',
  'esports',
  'esport',
  'gaming',
  'academy',
  'club',
  'sports',
  'corp',
  'the',
  'los',
  'of',
  'de',
  'edition',
  'sexy',
  'kia',
  'alienware',
]);

/**
 * Façons dont l'adversaire peut être écrit dans un titre : code, nom complet,
 * mots significatifs du nom ('Movistar KOI' → 'koi'), formes collées
 * ('Unicorns of Love' → 'unicornsoflove', 'Gen.G' → 'geng').
 */
export function oppVariants(code: string, name: string | null): string[] {
  const variants = new Set([normalize(code)]);
  if (name) {
    const words = normalize(name).trim().split(' ');
    variants.add(` ${words.join(' ')} `);
    for (const w of words) {
      if (w.length >= 3 && !GENERIC.has(w)) variants.add(` ${w} `);
    }
    for (let n = 2; n <= words.length; n++) {
      variants.add(` ${words.slice(0, n).join('')} `);
    }
  }
  return [...variants];
}

/** Noms assez longs pour être cherchés dans le titre collé ('TeamHeretics') */
function compactVariants(name: string | null): string[] {
  if (!name) return [];
  return normalize(name)
    .trim()
    .split(' ')
    .filter((w) => w.length >= 5 && !GENERIC.has(w));
}

function namesOpponent(t: string, m: MatchForReplay): boolean {
  const variants = [
    ...oppVariants(m.opps, m.opps_name),
    ...(ALIASES[m.opps] ?? []).map((a) => ` ${a} `),
  ];
  if (variants.some((v) => t.includes(v))) return true;
  const compact = t.replaceAll(' ', '');
  return compactVariants(m.opps_name).some((w) => compact.includes(w));
}

// Valorant : le titre doit dire Valorant et pas un autre jeu
const VAL_MARKERS = [
  'valorant',
  'vct',
  'vctemea',
  'vcl',
  'game changers',
  'gc',
  'challengers',
  'champions',
];
const NOT_VAL = [
  'rlcs',
  'rocket',
  'tft',
  'teamfight',
  'trackmania',
  'fortnite',
  'nexus league',
  'lec',
  'lfl',
  'emea masters',
  'emeamasters',
  'eu masters',
  'league of legends',
  'multiplex',
  'showmatch',
  'highlights',
  'debrief',
  'react',
];

function isValReplayOf(t: string, m: MatchForReplay): boolean {
  if (NOT_VAL.some((w) => t.includes(` ${w} `))) return false;
  if (!VAL_MARKERS.some((w) => t.includes(` ${w} `))) return false;
  if (!t.includes(' karmine ') && !t.includes(' kc ') && !t.includes(' kcbs '))
    return false;
  // Équipe : GC et Blue Stars sont toujours nommées ; sans mention, c'est KC
  // ou KCBS (titres « Karmine Corp » pour les Blue Stars en Challengers)
  const gc = t.includes(' gc ') || t.includes(' game changers ');
  const blue = t.includes(' blue stars ') || t.includes(' kcbs ');
  if (gc !== (m.kc_team === 'KCGC')) return false;
  if (blue && m.kc_team !== 'KCBS') return false;
  return namesOpponent(t, m);
}

function isReplayOf(title: string, m: MatchForReplay): boolean {
  const t = normalize(title);
  if (m.game === 'val') return isValReplayOf(t, m);
  if (OTHER_GAMES.some((w) => t.includes(` ${w} `))) return false;
  const blue = t.includes(' karmine corp blue ') || t.includes(' kcb ');
  if (!blue && !t.includes(' karmine ') && !t.includes(' kc ')) return false;
  // Les titres disent souvent « Karmine Corp » même pour KCB ; « Blue » en
  // revanche ne désigne que KCB
  if (blue && m.kc_team !== 'KCB') return false;
  // La compétition du titre doit coller à celle du match : LEC d'un côté,
  // LFL / Masters de l'autre (KC jouait en LFL en 2021, KCB depuis)
  const academy = /\b(lfl|masters|emeamasters|eumasters)\b/.test(t);
  const lec = t.includes(' lec ');
  if (m.competition === 'LEC' ? academy : lec) return false;
  return namesOpponent(t, m);
}

const HOUR = 3_600_000;

/**
 * Associe chaque match à un replay de la chaîne : titre qui nomme KC (ou KCB)
 * et l'adversaire, sans mot-clé d'un autre jeu, publié entre 12 h avant le
 * match et 10 jours après. Une vidéo ne sert qu'une fois : les matchs sont
 * traités dans l'ordre, chacun prend la vidéo la plus proche après lui.
 */
export function findKcReplays(
  matches: MatchForReplay[],
  videos: ChannelVideo[],
): Map<string, ChannelVideo> {
  const used = new Set<string>();
  const found = new Map<string, ChannelVideo>();
  const sorted = [...matches].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  );
  for (const m of sorted) {
    const from = m.date.getTime() - 12 * HOUR;
    const to = m.date.getTime() + 240 * HOUR;
    const best = videos
      .filter((v) => !used.has(v.id))
      .filter((v) => {
        const t = v.publishedAt.getTime();
        return t >= from && t <= to;
      })
      .filter((v) => isReplayOf(v.title, m))
      .sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime())[0];
    if (best) {
      used.add(best.id);
      found.set(m.id, best);
    }
  }
  return found;
}
