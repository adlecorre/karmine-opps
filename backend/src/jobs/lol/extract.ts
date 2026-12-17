// Fonctions pures (sans réseau ni base) : faciles à tester.
import type {
  ApiTeam,
  LivestatsParticipant,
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
          });
        }
      }
    }
  }

  return [...matches.values()];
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
