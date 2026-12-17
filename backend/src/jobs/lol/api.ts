// Client minimal des API LoL Esports et Valorant Esports (non officielles :
// celles qu'utilisent lolesports.com et valorantesports.com, même clé). Chaque réponse est vérifiée ; les erreurs passagères
// (réseau, 429, 5xx) sont réessayées avec un délai croissant.

const API = 'https://esports-api.lolesports.com/persisted/gw';
const VAL_API = 'https://esports-api.service.valorantesports.com/persisted/val';
const LIVESTATS = 'https://feed.lolesports.com/livestats/v1/window';

/** Erreur qui doit interrompre tout l'import (clé refusée, etc.) */
export class FatalApiError extends Error {}

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} sur ${url}`);
    this.status = status;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson<T>(
  url: string,
  headers: Record<string, string> = {},
  attempts = 3,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
    } catch (error) {
      if (attempt >= attempts) throw error;
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (res.ok) return (await res.json()) as T;
    if (res.status === 401 || res.status === 403) {
      throw new FatalApiError(
        `Accès refusé (HTTP ${res.status}) : vérifie LOL_API_KEY dans backend/.env`,
      );
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= attempts) throw new HttpError(res.status, url);
    await sleep(500 * 2 ** attempt);
  }
}

// --- Types des réponses (seulement les champs utilisés) ---

export interface ApiTeam {
  id?: string;
  code?: string;
  name?: string;
  result?: { outcome?: 'win' | 'loss' | null; gameWins?: number };
}

export interface StandingsResponse {
  data?: {
    standings?: {
      stages: {
        sections: { matches: { id: string; teams: ApiTeam[] }[] }[];
      }[];
    }[];
  };
}

export interface ApiTournament {
  id: string;
  slug: string;
  startDate: string;
  endDate: string;
}

interface TournamentsResponse {
  data: { leagues: { tournaments: ApiTournament[] }[] };
}

export interface ScheduleEvent {
  startTime: string;
  state: string;
  type?: string;
  /** Phase dans le tournoi, ex. 'Semaine 3', 'Play-offs' */
  blockName?: string;
  match?: { id: string; strategy?: { count?: number }; teams?: ApiTeam[] };
}

interface ScheduleResponse {
  data: {
    schedule: { pages: { older: string | null }; events: ScheduleEvent[] };
  };
}

export interface EventDetailsResponse {
  data: {
    event: {
      tournament?: { id: string };
      match?: {
        strategy?: { count?: number };
        teams?: { id: string; code?: string; name?: string }[];
        games?: {
          id: string;
          number: number;
          state: string;
          teams?: { id: string; side?: 'blue' | 'red' }[];
          vods?: ApiVod[];
        }[];
      };
    } | null;
  };
}

/** VOD officielle d'une game ; startMillis = début de la game dans la vidéo (2024+) */
export interface ApiVod {
  parameter: string;
  locale: string;
  provider: string;
  offset?: number;
  startMillis?: number;
  endMillis?: number;
}

export interface GamesResponse {
  data: { games: { id: string; vods?: ApiVod[] }[] };
}

export interface LivestatsParticipant {
  championId: string;
  role: string;
  summonerName?: string;
}

interface LivestatsTeam {
  esportsTeamId?: string;
  participantMetadata?: LivestatsParticipant[];
}

export interface LivestatsResponse {
  gameMetadata?: {
    patchVersion?: string;
    blueTeamMetadata?: LivestatsTeam;
    redTeamMetadata?: LivestatsTeam;
  };
  frames?: LivestatsFrame[];
}

export interface LivestatsTeamFrame {
  totalKills?: number;
  towers?: number;
  inhibitors?: number;
  totalGold?: number;
  barons?: number;
  dragons?: string[];
}

export interface LivestatsFrame {
  rfc460Timestamp?: string;
  gameState?: string;
  blueTeam?: LivestatsTeamFrame;
  redTeam?: LivestatsTeamFrame;
}

// --- Appels ---

/** Appels communs aux deux passerelles */
function createEsportsClient(
  base: string,
  apiKey: string,
  extra: Record<string, string> = {},
) {
  const headers = { 'x-api-key': apiKey };
  const get = <T>(path: string, params: Record<string, string>) =>
    fetchJson<T>(
      `${base}/${path}?${new URLSearchParams({ hl: 'fr-FR', ...extra, ...params })}`,
      headers,
    );

  return {
    get,

    eventDetails(matchId: string) {
      return get<EventDetailsResponse>('getEventDetails', { id: matchId });
    },

    /**
     * Calendrier d'une ligue, en remontant le temps jusqu'à `since`.
     * L'API ne conserve l'historique que depuis début 2024.
     */
    async schedule(leagueId: string, since: Date): Promise<ScheduleEvent[]> {
      const events: ScheduleEvent[] = [];
      const seen = new Set<string>();
      let pageToken: string | null = null;
      for (let page = 0; page < 50; page++) {
        const params: Record<string, string> = { leagueId };
        if (pageToken) params['pageToken'] = pageToken;
        const r = await get<ScheduleResponse>('getSchedule', params);
        const { events: pageEvents, pages } = r.data.schedule;
        events.push(...pageEvents);
        const oldest = pageEvents[0]?.startTime;
        // Le jeton « older » boucle sur la première page une fois
        // l'historique épuisé : on s'arrête dès qu'il se répète.
        if (!pages.older || seen.has(pages.older)) break;
        if (!oldest || new Date(oldest) < since) break;
        seen.add(pages.older);
        pageToken = pages.older;
      }
      return events;
    },
  };
}

/**
 * API Valorant Esports : ni getTournamentsForLeague, ni getStandings (502),
 * ni getGames ; le calendrier et le détail des matchs suffisent.
 */
export function createValApi(apiKey: string) {
  const { get, eventDetails, schedule } = createEsportsClient(VAL_API, apiKey, {
    sport: 'val',
  });
  return {
    eventDetails,
    schedule,
    /** Nom et dates d'un tournoi (getStandings accepte tournamentId) */
    async tournament(tournamentId: string) {
      const r = await get<{
        data?: {
          standings?: {
            name: string;
            slug: string;
            startTime?: string;
            endTime?: string;
          }[];
        };
      }>('getStandings', { tournamentId });
      return r.data?.standings?.[0] ?? null;
    },
  };
}

export function createLolApi(apiKey: string) {
  const { get, eventDetails, schedule } = createEsportsClient(API, apiKey);

  return {
    eventDetails,
    schedule,

    async tournamentsForLeague(leagueId: string): Promise<ApiTournament[]> {
      const r = await get<TournamentsResponse>('getTournamentsForLeague', {
        leagueId,
      });
      return r.data.leagues.flatMap((l) => l.tournaments);
    },

    standings(tournamentId: string) {
      return get<StandingsResponse>('getStandings', { tournamentId });
    },

    /** VODs officielles de plusieurs games (jusqu'à 50 ids par appel) */
    async games(ids: string[]) {
      const r = await get<GamesResponse>('getGames', { id: ids.join(',') });
      return r.data.games;
    },

    /** Horodatage de la première frame d'une game (null si inconnue) */
    async gameStart(gameId: string): Promise<Date | null> {
      try {
        const window = await this.gameWindow(gameId);
        const ts = window?.frames?.[0]?.rfc460Timestamp;
        return ts ? new Date(ts) : null;
      } catch {
        return null; // simple secours pour la date : on n'insiste pas
      }
    },

    /**
     * Début du flux livestats d'une game : métadonnées (patch, champions)
     * et premières frames. null si l'API n'a rien pour cette game ;
     * les erreurs passagères (429, 5xx, réseau) sont propagées.
     */
    async gameWindow(
      gameId: string,
      startingTime?: Date,
    ): Promise<LivestatsResponse | null> {
      // L'API attend un horodatage arrondi à 10 s ; au-delà de la fin de la
      // game, elle renvoie les dernières frames.
      const query = startingTime
        ? `?startingTime=${new Date(Math.floor(startingTime.getTime() / 10_000) * 10_000).toISOString()}`
        : '';
      try {
        return await fetchJson<LivestatsResponse>(
          `${LIVESTATS}/${gameId}${query}`,
        );
      } catch (error) {
        // 204 (corps vide → SyntaxError), 403, 404 : pas de stats
        if (error instanceof SyntaxError || error instanceof FatalApiError) {
          return null;
        }
        if (
          error instanceof HttpError &&
          error.status !== 429 &&
          error.status < 500
        ) {
          return null;
        }
        throw error;
      }
    },
  };
}

export type LolApi = ReturnType<typeof createLolApi>;
