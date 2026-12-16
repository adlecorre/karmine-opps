// Client minimal de l'API LoL Esports (non officielle : celle qu'utilise
// lolesports.com). Chaque réponse est vérifiée ; les erreurs passagères
// (réseau, 429, 5xx) sont réessayées avec un délai croissant.

const API = 'https://esports-api.lolesports.com/persisted/gw';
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
  code?: string;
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
  match?: { id: string; strategy?: { count?: number } };
}

interface ScheduleResponse {
  data: {
    schedule: { pages: { older: string | null }; events: ScheduleEvent[] };
  };
}

export interface EventDetailsResponse {
  data: {
    event: {
      match?: {
        strategy?: { count?: number };
        games?: { id: string; number: number; state: string }[];
      };
    } | null;
  };
}

interface LivestatsResponse {
  frames?: { rfc460Timestamp?: string }[];
}

// --- Appels ---

export function createLolApi(apiKey: string) {
  const headers = { 'x-api-key': apiKey };
  const get = <T>(path: string, params: Record<string, string>) =>
    fetchJson<T>(
      `${API}/${path}?${new URLSearchParams({ hl: 'fr-FR', ...params })}`,
      headers,
    );

  return {
    async tournamentsForLeague(leagueId: string): Promise<ApiTournament[]> {
      const r = await get<TournamentsResponse>('getTournamentsForLeague', {
        leagueId,
      });
      return r.data.leagues.flatMap((l) => l.tournaments);
    },

    standings(tournamentId: string) {
      return get<StandingsResponse>('getStandings', { tournamentId });
    },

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

    /** Horodatage de la première frame d'une game (null si inconnue) */
    async gameStart(gameId: string): Promise<Date | null> {
      try {
        const r = await fetchJson<LivestatsResponse>(`${LIVESTATS}/${gameId}`);
        const ts = r.frames?.[0]?.rfc460Timestamp;
        return ts ? new Date(ts) : null;
      } catch (error) {
        // 204/403/404 : pas de stats pour cette game, ce n'est pas une erreur
        if (
          error instanceof HttpError ||
          error instanceof FatalApiError ||
          error instanceof SyntaxError
        ) {
          return null;
        }
        throw error;
      }
    },
  };
}

export type LolApi = ReturnType<typeof createLolApi>;
