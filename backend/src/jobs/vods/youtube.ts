// Accès YouTube de l'import : liste des vidéos d'une chaîne et vérification
// qu'une vidéo est en ligne.
import type { ChannelVideo } from './matching.ts';

interface PlaylistPage {
  nextPageToken?: string;
  items?: {
    snippet: {
      title: string;
      publishedAt: string;
      resourceId: { videoId: string };
    };
    status?: { privacyStatus?: string };
  }[];
}

/**
 * Vidéos publiques d'une chaîne, via sa playlist « uploads » ('UC…' → 'UU…').
 * 1 unité de quota par page de 50, contre 100 pour une recherche.
 */
export async function listUploads(
  channelId: string,
  key: string,
): Promise<ChannelVideo[]> {
  const playlistId = `UU${channelId.slice(2)}`;
  const videos: ChannelVideo[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    url.search = new URLSearchParams({
      part: 'snippet,status',
      maxResults: '50',
      playlistId,
      key,
      ...(pageToken ? { pageToken } : {}),
    }).toString();
    const res = await fetch(url);
    if (!res.ok) throw new Error(`YouTube a répondu ${res.status}`);
    const page = (await res.json()) as PlaylistPage;
    for (const item of page.items ?? []) {
      if (item.status?.privacyStatus !== 'public') continue;
      videos.push({
        id: item.snippet.resourceId.videoId,
        title: item.snippet.title,
        publishedAt: new Date(item.snippet.publishedAt),
      });
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return videos;
}

/**
 * La vidéo est-elle visible ? oEmbed (sans clé ni quota) répond 200, ou 401
 * si seule l'intégration est désactivée ; 400/403/404 si elle est privée ou
 * supprimée. null : pas de réponse exploitable, on ne conclut rien.
 */
export async function isVideoOnline(videoId: string): Promise<boolean | null> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${videoId}`,
  )}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (res.status === 200 || res.status === 401) return true;
      if ([400, 403, 404].includes(res.status)) return false;
    } catch {
      // réseau : on réessaie
    }
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
  return null;
}

export const youtubeUrl = (videoId: string, startS?: number | null) =>
  `https://www.youtube.com/watch?v=${videoId}${startS ? `&t=${startS}s` : ''}`;
