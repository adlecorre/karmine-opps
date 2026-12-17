// Calculs purs de l'accueil en profondeur : couleurs de l'eau, profondeurs en
// mètres et position des cartes en suspension. Tout dépend du nombre de
// niveaux, pour qu'en ajouter un ne demande aucun changement de code.

/** Bleus de l'eau, de la surface au fond juste avant les abysses, par thème :
 * en thème Nuit, la surface est déjà sombre (ciel de nuit, eau sans soleil). */
const WATER = {
  light: ['#a9e0ef', '#4ba3c7', '#1d608e', '#0c3157', '#071c34'],
  dark: ['#2a7896', '#1c5c84', '#123f68', '#0a2848', '#071c34'],
};

export type WaterTheme = keyof typeof WATER;

/** Limites des zones océaniques (m) : épi-, méso-, bathy-, abysso-, hadopélagique. */
const OCEAN = [0, 200, 1000, 4000, 6000, 11000];

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: number[]): string {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Couleur de l'eau à la fraction t (0 = surface, 1 = seuil des abysses). */
export function waterAt(t: number, theme: WaterTheme = 'light'): string {
  const stops = WATER[theme];
  const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const a = hexToRgb(stops[i]);
  const b = hexToRgb(stops[i + 1]);
  const f = x - i;
  return rgbToHex(a.map((v, k) => Math.round(v + (b[k] - v) * f)));
}

/** Luminance relative WCAG d'une couleur hexadécimale. */
function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export type Tone = 'light' | 'deep' | 'abyss';

export interface LevelStyle {
  top: string;
  bottom: string;
  tone: Tone;
  /** Profondeur du haut et du bas du niveau, en mètres */
  from: number;
  to: number;
}

/**
 * Style de chaque niveau : le dernier est toujours les abysses ; les autres se
 * partagent le dégradé bleu. Le texte est sombre tant que l'eau est claire.
 */
export function levelStyles(
  count: number,
  theme: WaterTheme = 'light',
): LevelStyle[] {
  const water = Math.max(count - 1, 1);
  const bounds = depthBounds(count);
  return Array.from({ length: count }, (_, i) => {
    const from = bounds[i];
    const to = bounds[i + 1];
    if (i === count - 1 && count > 1) {
      return {
        top: waterAt(1, theme),
        bottom: '#080203',
        tone: 'abyss',
        from,
        to,
      };
    }
    const top = waterAt(i / water, theme);
    const bottom = waterAt((i + 1) / water, theme);
    const tone: Tone = luminance(top) > 0.4 ? 'light' : 'deep';
    return { top, bottom, tone, from, to };
  });
}

/** Limites en mètres des niveaux : zones océaniques, puis extrapolation. */
export function depthBounds(count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) =>
    i < OCEAN.length ? OCEAN[i] : OCEAN.at(-1)! + (i - OCEAN.length + 1) * 5000,
  );
}

/** Hachage stable d'un texte en [0, 1) : même slug, même place à chaque visite. */
export function hash01(text: string): number {
  let h = 2166136261;
  for (const ch of text) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

/** « 4 000 m » avec espace insécable fine comme séparateur des milliers. */
export function formatDepth(m: number): string {
  return `${Math.round(m).toLocaleString('fr-FR')} m`;
}

export type Decor = 'surface' | 'kelp' | 'wreck' | 'abyss';

/** Décor du niveau i sur n : surface en haut, abysses en bas, entre les deux
 * les forêts de kelp puis les épaves, selon la profondeur relative. */
export function decorOf(i: number, count: number): Decor {
  if (i === 0) return 'surface';
  if (i === count - 1) return 'abyss';
  return (i - 1) / Math.max(1, count - 3) < 0.5 ? 'kelp' : 'wreck';
}
