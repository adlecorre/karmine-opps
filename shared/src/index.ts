// Types partagés entre le backend et le frontend (contrat de l'API).
// Uniquement des types : à importer avec `import type`.

export type MatchResult = 'win' | 'loss';

export interface Match {
  id: string;
  competition: string;
  /** Date ISO 8601, null si inconnue */
  date: string | null;
  result: MatchResult | null;
  /** Code de l'équipe adverse, ex. 'VITB' */
  opps: string | null;
  nbgames: number | null;
  score_kc: number;
  score_opps: number;
  /** 'KC' ou 'KCB' */
  kc_team: string | null;
  tournament_id: string | null;
  game: string;
}

export interface MatchGame {
  id: string;
  match_id: string;
  result: string | null;
}

export interface Opp {
  slug: string;
  name: string;
  logo: string;
  /** Codes d'équipe rattachés à ce rival, ex. ['VIT', 'VITB'] */
  codes: string[];
  /** Disciplines où il est un rival, ex. 'League of Legends (LFL)' */
  disciplines: string[];
}

export interface WinLoss {
  played: number;
  wins: number;
  losses: number;
  /** Pourcentage de victoires de KC (0-100), null si aucun match joué */
  winrate: number | null;
}

export interface OppSummary extends Opp {
  record: WinLoss;
}

export interface CompetitionRecord extends WinLoss {
  competition: string;
}

export interface OppDetail extends OppSummary {
  byCompetition: CompetitionRecord[];
}

export interface Vod {
  provider: 'youtube';
  url: string;
  title: string;
}

export interface ApiError {
  error: string;
}
