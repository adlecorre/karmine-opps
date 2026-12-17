// Extraction des matchs Valorant de KC depuis le calendrier (fonctions pures).
import type { ApiTeam, ScheduleEvent } from '../lol/api.ts';

/** Équipes Valorant de KC : VCT, Blue Stars (VCL / Challengers), Game Changers */
export type ValKcTeam = 'KC' | 'KCBS' | 'KCGC';

/** 'Karmine Corp' → KC, 'KC Blue Stars' → KCBS, 'Karmine Corp GC' → KCGC */
export function kcTeamOf(team: {
  code?: string;
  name?: string;
}): ValKcTeam | null {
  const name = (team.name ?? '').toLowerCase();
  if (team.code === 'KCBS' || name.includes('blue stars')) return 'KCBS';
  if (!name.startsWith('karmine corp')) return null;
  return /\bgc\b/.test(name) ? 'KCGC' : 'KC';
}

export interface ValMatch {
  id: string;
  date: Date;
  competition: string;
  kcTeam: ValKcTeam;
  opps: string;
  oppName: string | null;
  /** null tant que le match n'est pas terminé */
  result: 'win' | 'loss' | null;
  scoreKC: number;
  scoreOpps: number;
  bestOf: number | null;
  /** Phase dans le tournoi, ex. 'Semaine 3', 'Play-offs' */
  block: string | null;
}

export function extractValMatches(
  events: ScheduleEvent[],
  competition: string,
): ValMatch[] {
  const matches: ValMatch[] = [];
  for (const e of events) {
    const teams = e.match?.teams;
    if (e.type !== 'match' || !e.match || teams?.length !== 2) continue;
    const kcIndex = teams.findIndex((t) => kcTeamOf(t));
    if (kcIndex === -1) continue;
    const kc = teams[kcIndex] as ApiTeam;
    const opp = teams[1 - kcIndex] as ApiTeam;
    if (!opp.code || opp.code === 'TBD') continue;
    const done = e.state === 'completed';
    const outcome = kc.result?.outcome;
    matches.push({
      id: e.match.id,
      date: new Date(e.startTime),
      competition,
      kcTeam: kcTeamOf(kc)!,
      opps: opp.code,
      oppName: opp.name ?? null,
      result:
        done && (outcome === 'win' || outcome === 'loss') ? outcome : null,
      scoreKC: done ? (kc.result?.gameWins ?? 0) : 0,
      scoreOpps: done ? (opp.result?.gameWins ?? 0) : 0,
      bestOf: e.match.strategy?.count ?? null,
      block: e.blockName?.trim() || null,
    });
  }
  return matches;
}
