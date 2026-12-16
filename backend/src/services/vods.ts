// Recherche de la VOD d'un match sur YouTube, avec cache en base.
// Une recherche coûte 100 unités sur un quota de 10 000/jour : on ne
// cherche jamais deux fois le même match (sauf échec de plus de 7 jours).
import type { Vod } from '@karmine/shared';
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';

// Chaînes de replays, par ordre de priorité (identifiants YouTube)
const CHANNELS = [
  'UCApmTE4So9oX7sPkDGgSpFQ', // Karmine Corp Replay (@KarmineCorpVOD)
  'UCiRDO4sVx9dsyMm9F7eWMvw', // Kameto - Replays et VODs (@KametoYTB)
];
const RETRY_AFTER_DAYS = 7;

export class VodUnavailableError extends Error {}

interface MatchInfo {
  id: string;
  kc_team: string | null;
  opps: string | null;
  competition: string;
  date: Date | null;
}

const DAY_MS = 86_400_000;

async function searchYouTube(
  query: string,
  channelId: string,
  date: Date | null,
) {
  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    maxResults: '1',
    q: query,
    channelId,
    key: config.YOUTUBE_API_KEY ?? '',
  });
  // YouTube ignore quasiment l'année tapée dans la recherche : on limite aux
  // vidéos publiées entre la veille du match et les 3 semaines suivantes.
  if (date) {
    params.set(
      'publishedAfter',
      new Date(date.getTime() - DAY_MS).toISOString(),
    );
    params.set(
      'publishedBefore',
      new Date(date.getTime() + 21 * DAY_MS).toISOString(),
    );
  }
  url.search = params.toString();
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`YouTube a répondu ${res.status}`);
  }
  const json = (await res.json()) as {
    items?: { id: { videoId: string }; snippet: { title: string } }[];
  };
  const item = json.items?.[0];
  return item
    ? {
        url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
        title: item.snippet.title,
      }
    : null;
}

/**
 * Renvoie la VOD du match, null si aucune n'a été trouvée, ou undefined si
 * le match n'existe pas.
 */
export async function findVod(
  matchId: string,
): Promise<Vod | null | undefined> {
  const { rows } = await pool.query<MatchInfo>(
    'SELECT id, kc_team, opps, competition, date FROM matches WHERE id = $1',
    [matchId],
  );
  const match = rows[0];
  if (!match) return undefined;

  const cached = await pool.query<{ url: string | null; title: string | null }>(
    `SELECT url, title FROM vods
     WHERE match_id = $1
       AND (url IS NOT NULL OR fetched_at > now() - make_interval(days => $2))`,
    [matchId, RETRY_AFTER_DAYS],
  );
  const hit = cached.rows[0];
  if (hit) {
    return hit.url
      ? { provider: 'youtube', url: hit.url, title: hit.title ?? '' }
      : null;
  }

  if (!config.YOUTUBE_API_KEY) {
    throw new VodUnavailableError('YOUTUBE_API_KEY non configurée');
  }

  const year = match.date ? match.date.getFullYear() : '';
  const query = `${match.kc_team ?? 'KC'} vs ${match.opps ?? ''} ${match.competition} ${year}`;
  let found: { url: string; title: string } | null = null;
  for (const channel of CHANNELS) {
    found = await searchYouTube(query, channel, match.date);
    if (found) break;
  }

  await pool.query(
    `INSERT INTO vods (match_id, provider, url, title, fetched_at)
     VALUES ($1, 'youtube', $2, $3, now())
     ON CONFLICT (match_id) DO UPDATE
       SET url = EXCLUDED.url, title = EXCLUDED.title, fetched_at = now()`,
    [matchId, found?.url ?? null, found?.title ?? null],
  );
  return found ? { provider: 'youtube', ...found } : null;
}
