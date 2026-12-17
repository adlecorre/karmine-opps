// Types partagés entre le backend et le frontend (contrat de l'API).
// Uniquement des types : à importer avec `import type`.

export type MatchResult = 'win' | 'loss';

export interface Match {
  id: string;
  competition: string;
  /** Étape : tournoi et phase, ex. 'Summer · Play-offs', 'Split 2 · Semaine 3' */
  stage: string | null;
  /** Date ISO 8601, null si inconnue */
  date: string | null;
  result: MatchResult | null;
  /** Code de l'équipe adverse, ex. 'VITB' */
  opps: string | null;
  /** Nombre de games jouées (somme des scores) */
  nbgames: number | null;
  /** Format de la série (1, 3 ou 5), null avant 2024 */
  best_of: number | null;
  score_kc: number;
  score_opps: number;
  /** LoL : 'KC' | 'KCB' ; Valorant : 'KC' | 'KCBS' | 'KCGC' */
  kc_team: string | null;
  /** 'lol' | 'val' */
  game: string;
  /** Détail game par game disponible (GET /api/matches/:id/games) */
  has_games?: boolean;
  /** Replay de la chaîne Karmine Corp Replay (URL YouTube vérifiée en ligne) */
  vod_kc?: string | null;
  /** VOD officielle LoL Esports, au début de la 1re game qui en a une */
  vod_official?: string | null;
}

export type Side = 'blue' | 'red';

export interface GamePick {
  /** 'top' | 'jungle' | 'mid' | 'bottom' | 'support' */
  role: string;
  /** Identifiant Data Dragon du champion, ex. 'LeeSin' */
  champion: string;
  player: string | null;
}

/** Une game d'une série (GET /api/matches/:id/games) */
export interface MatchGame {
  id: string;
  number: number | null;
  kc_side: Side | null;
  /** Patch court, ex. '16.20' */
  patch: string | null;
  /** Game gagnée par KC ; null si on ne peut pas le dire avec certitude */
  kc_won: boolean | null;
  /** Durée approximative en secondes */
  duration_s: number | null;
  /** Champions de KC, du top au support ; null si inconnus */
  kc: GamePick[] | null;
  /** Champions de l'adversaire, du top au support ; null si inconnus */
  opp: GamePick[] | null;
  /** VOD officielle LoL Esports, au début de la game si on le connaît */
  vod: string | null;
}

export interface Opp {
  slug: string;
  name: string;
  logo: string;
  /** Codes d'équipe rattachés à ce rival, ex. ['VIT', 'VITB'] */
  codes: string[];
  /** Disciplines où il est un rival, ex. 'League of Legends (LFL)' */
  disciplines: string[];
  /** Rang de son niveau de profondeur (DepthLevel.rank), 0 = surface */
  depth: number;
}

/** Niveau de l'accueil, de la surface (rang 0) aux abysses (dernier rang). */
export interface DepthLevel {
  rank: number;
  name: string;
  tagline: string;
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

/** Réponse de GET /api/opps : les niveaux et les Opps, en une requête. */
export interface OppsOverview {
  levels: DepthLevel[];
  opps: OppSummary[];
}

export interface CompetitionRecord extends WinLoss {
  competition: string;
  /** 'lol' | 'val' */
  game: string;
}

export interface OppDetail extends OppSummary {
  byCompetition: CompetitionRecord[];
}

export interface ApiError {
  error: string;
}
