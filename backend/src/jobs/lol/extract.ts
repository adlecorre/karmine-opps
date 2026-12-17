// Fonctions pures (sans réseau ni base) : faciles à tester.
import type {
  ApiTeam,
  LivestatsFrame,
  LivestatsParticipant,
  LivestatsTeamFrame,
  LivestatsResponse,
  StandingsResponse,
} from './api.ts';

export const KC_CODES = ['KC', 'KCB'];
// Équipe pas encore connue dans un arbre de playoffs
const PLACEHOLDER_CODES = ['TBD', 'TBA'];

export interface ExtractedMatch {
  id: string;
  competition: string;
  tournamentId: string;
  result: 'win' | 'loss' | null;
  scoreKC: number;
  scoreOpps: number;
  opps: string;
  kc_team: string;
  /** Nom complet de l'adversaire, ex. 'Vitality.Bee' */
  oppName: string | null;
  /** Ids LoL Esports des deux équipes : ceux du flux livestats */
  kcTeamId: string | null;
  oppTeamId: string | null;
}

const isKC = (t: ApiTeam) => KC_CODES.includes(t.code ?? '');

/** Matchs de KC (KC ou KCB) d'un tournoi, à partir de getStandings */
export function extractMatchesKC(
  data: StandingsResponse,
  tournament: { id: string; competition_code: string },
): ExtractedMatch[] {
  const matches = new Map<string, ExtractedMatch>();

  for (const standing of data.data?.standings ?? []) {
    for (const stage of standing.stages) {
      for (const section of stage.sections) {
        for (const match of section.matches) {
          if (match.teams.length !== 2) continue;
          const kcTeam = match.teams.find(isKC);
          const opponent = match.teams.find((t) => !isKC(t));
          if (!kcTeam?.code || !opponent?.code) continue;
          if (PLACEHOLDER_CODES.includes(opponent.code)) continue;

          // Un même match peut apparaître dans plusieurs sections
          matches.set(match.id, {
            id: match.id,
            competition: tournament.competition_code,
            tournamentId: tournament.id,
            result: kcTeam.result?.outcome ?? null,
            scoreKC: kcTeam.result?.gameWins ?? 0,
            scoreOpps: opponent.result?.gameWins ?? 0,
            opps: opponent.code,
            kc_team: kcTeam.code,
            oppName: opponent.name ?? null,
            kcTeamId: kcTeam.id ?? null,
            oppTeamId: opponent.id ?? null,
          });
        }
      }
    }
  }

  return [...matches.values()];
}

/**
 * Une game du flux livestats appartient au match si ses deux équipes sont
 * exactement celles du match (les tags des joueurs ne suivent pas toujours
 * le code de l'équipe, et les ids voisins mènent à d'autres matchs).
 */
export function isGameOfMatch(
  window: LivestatsResponse | null,
  match: { kcTeamId: string | null; oppTeamId: string | null },
): boolean {
  const meta = window?.gameMetadata;
  if (!meta || !match.kcTeamId || !match.oppTeamId) return false;
  const ids = [
    meta.blueTeamMetadata?.esportsTeamId,
    meta.redTeamMetadata?.esportsTeamId,
  ];
  return ids.includes(match.kcTeamId) && ids.includes(match.oppTeamId);
}

/** 'lfl_summer_2025' + 'LFL' → 'LFL Summer 2025' */
export function tournamentName(slug: string, competition: string): string {
  const words = slug
    .split('_')
    .filter((w) => !competition.toLowerCase().split(' ').includes(w));
  const rest = words
    .map((w) => (/^\d/.test(w) ? w : w[0]!.toUpperCase() + w.slice(1)))
    .join(' ');
  return rest ? `${competition} ${rest}` : competition;
}

export interface GameParticipant {
  side: 'blue' | 'red';
  role: string;
  champion: string;
  player: string | null;
}

/** Participants d'une game à partir du flux livestats (vide si absent). */
export function extractParticipants(
  window: LivestatsResponse | null,
): GameParticipant[] {
  const meta = window?.gameMetadata;
  const side = (s: 'blue' | 'red', list: LivestatsParticipant[] = []) =>
    list.map((p) => ({
      side: s,
      role: p.role,
      champion: p.championId,
      player: p.summonerName ?? null,
    }));
  return [
    ...side('blue', meta?.blueTeamMetadata?.participantMetadata),
    ...side('red', meta?.redTeamMetadata?.participantMetadata),
  ];
}

/** « 16.20.826.3891 » → « 16.20 » */
export function shortPatch(version: string | undefined): string | null {
  const m = version?.match(/^(\d+)\.(\d+)/);
  return m ? `${m[1]}.${m[2]}` : null;
}

export interface SideStats {
  kills: number;
  towers: number;
  inhibitors: number;
  gold: number;
  barons: number;
  dragons: number;
}

export interface GameEnd {
  winnerSide: 'blue' | 'red' | null;
  durationS: number | null;
  stats: { blue: SideStats; red: SideStats };
}

const sideStats = (t: LivestatsTeamFrame | undefined): SideStats => ({
  kills: t?.totalKills ?? 0,
  towers: t?.towers ?? 0,
  inhibitors: t?.inhibitors ?? 0,
  gold: t?.totalGold ?? 0,
  barons: t?.barons ?? 0,
  dragons: t?.dragons?.length ?? 0,
});

/**
 * Fin d'une game à partir de sa dernière frame (état « finished »).
 * Le flux ne dit pas qui a détruit le Nexus : le vainqueur est déduit
 * (plus de tours, puis d'inhibiteurs, puis d'or). null si la game n'est
 * pas finie dans le flux.
 */
export function gameEnd(
  first: LivestatsFrame | undefined,
  last: LivestatsFrame | undefined,
): GameEnd | null {
  if (last?.gameState !== 'finished') return null;
  const blue = sideStats(last.blueTeam);
  const red = sideStats(last.redTeam);
  const diff =
    blue.towers - red.towers ||
    blue.inhibitors - red.inhibitors ||
    blue.gold - red.gold;
  const start = first?.rfc460Timestamp
    ? Date.parse(first.rfc460Timestamp)
    : NaN;
  const end = last.rfc460Timestamp ? Date.parse(last.rfc460Timestamp) : NaN;
  return {
    winnerSide: diff > 0 ? 'blue' : diff < 0 ? 'red' : null,
    durationS: end > start ? Math.round((end - start) / 1000) : null,
    stats: { blue, red },
  };
}

/** Côté de l'équipe `teamId` d'après les métadonnées livestats. */
export function sideOf(
  window: LivestatsResponse | null,
  teamId: string | null,
): 'blue' | 'red' | null {
  const meta = window?.gameMetadata;
  if (!teamId || !meta) return null;
  if (meta.blueTeamMetadata?.esportsTeamId === teamId) return 'blue';
  if (meta.redTeamMetadata?.esportsTeamId === teamId) return 'red';
  return null;
}
