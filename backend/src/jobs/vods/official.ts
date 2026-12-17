// VOD officielle de chaque game (LoL et Valorant) : la première candidate
// qu'YouTube montre en ligne. Une réponse douteuse (réseau) ne change rien
// à ce qui est enregistré.
import { pool } from '../../db/pool.ts';
import { mapLimit } from '../pool-limit.ts';
import type { OfficialVod } from './matching.ts';
import { isVideoOnline } from './youtube.ts';

// Une vérification par vidéo et par passage : plusieurs games partagent
// souvent la même vidéo (diffusion d'une journée entière)
const onlineChecks = new Map<string, Promise<boolean | null>>();
export function checkOnline(videoId: string): Promise<boolean | null> {
  let check = onlineChecks.get(videoId);
  if (!check) {
    check = isVideoOnline(videoId);
    onlineChecks.set(videoId, check);
  }
  return check;
}

export interface GameVodRow {
  id: string;
  vod_youtube_id: string | null;
  vod_start_s: number | null;
}

/**
 * Enregistre la VOD retenue pour chaque game qui a des candidates ; les
 * autres gardent l'existant. Renvoie le nombre de games avec une VOD en
 * ligne et le nombre de games dont aucune candidate n'est en ligne.
 */
export async function applyOfficialVods(
  rows: GameVodRow[],
  candidates: Map<string, OfficialVod[]>,
): Promise<{ online: number; dead: number }> {
  const result = { online: 0, dead: 0 };
  await mapLimit(rows, 8, async (game) => {
    const list = candidates.get(game.id);
    if (!list) return;
    let chosen: OfficialVod | null = null;
    let doubt = false;
    for (const vod of list) {
      const online = await checkOnline(vod.youtubeId);
      if (online) {
        chosen = vod;
        break;
      }
      if (online === null) doubt = true;
    }
    if (!chosen && doubt) return;
    if (!chosen && list.length > 0) result.dead++;
    if (chosen) result.online++;
    // La source ne donne pas toujours le début : on garde celui déjà connu
    const startS =
      chosen?.startS ??
      (chosen?.youtubeId === game.vod_youtube_id ? game.vod_start_s : null);
    await pool.query(
      `UPDATE games SET vod_youtube_id = $2, vod_start_s = $3, vod_locale = $4
       WHERE id = $1
         AND (vod_youtube_id, vod_start_s, vod_locale)
             IS DISTINCT FROM ($2, $3, $4)`,
      [game.id, chosen?.youtubeId ?? null, startS, chosen?.locale ?? null],
    );
  });
  return result;
}
