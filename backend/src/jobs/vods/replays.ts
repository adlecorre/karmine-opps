// Replay KC de chaque match, tous jeux confondus : les chaînes sont lues une
// seule fois par passage (environ 140 unités de quota YouTube), puis les
// titres sont associés aux matchs (matching.ts). Nécessite YOUTUBE_API_KEY.
import { config } from '../../config.ts';
import { pool } from '../../db/pool.ts';
import {
  findKcReplays,
  type ChannelVideo,
  type MatchForReplay,
} from './matching.ts';
import { listUploads, youtubeUrl } from './youtube.ts';

// De la plus fiable à la moins : Karmine Corp Replay (depuis février 2023,
// tous les jeux de KC), puis Kameto pour les matchs LoL d'avant (2021 : LFL)
const REPLAY_CHANNELS = [
  { id: 'UCApmTE4So9oX7sPkDGgSpFQ', name: 'Karmine Corp Replay' }, // @KarmineCorpVOD
  {
    id: 'UCiRDO4sVx9dsyMm9F7eWMvw', // @KametoYTB : surtout autre chose
    name: 'Kameto - Replays et VODs',
    game: 'lol',
    before: new Date('2023-01-01'),
  },
];

/** Réécrit la table vods ; renvoie le nombre d'erreurs */
export async function updateKcReplays(): Promise<number> {
  if (!config.YOUTUBE_API_KEY) {
    console.log('YOUTUBE_API_KEY absente : replays KC non mis à jour');
    return 0;
  }
  const { rows: matches } = await pool.query<MatchForReplay>(
    `SELECT id, game, date, kc_team, competition, opps, opps_name FROM matches
     WHERE result IS NOT NULL AND date IS NOT NULL`,
  );
  const replays = new Map<string, ChannelVideo>();
  for (const channel of REPLAY_CHANNELS) {
    let videos;
    try {
      videos = await listUploads(channel.id, config.YOUTUBE_API_KEY);
    } catch (error) {
      // Une chaîne illisible : on garde les replays déjà enregistrés
      console.error(`❌ chaîne ${channel.name} :`, (error as Error).message);
      return 1;
    }
    const todo = matches.filter(
      (m) =>
        !replays.has(m.id) &&
        (!channel.game || m.game === channel.game) &&
        (!channel.before || m.date < channel.before),
    );
    for (const [id, video] of findKcReplays(todo, videos)) {
      replays.set(id, video);
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM vods');
    for (const [matchId, video] of replays) {
      await client.query(
        `INSERT INTO vods (match_id, provider, url, title, fetched_at)
         VALUES ($1, 'youtube', $2, $3, now())`,
        [matchId, youtubeUrl(video.id), video.title],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ replays KC :', (error as Error).message);
    return 1;
  } finally {
    client.release();
  }

  const byGame = new Map<string, number>();
  const gameOf = new Map(matches.map((m) => [m.id, m.game]));
  for (const id of replays.keys()) {
    const game = gameOf.get(id) ?? '?';
    byGame.set(game, (byGame.get(game) ?? 0) + 1);
  }
  console.log(
    `Replays KC : ${[...byGame].map(([g, n]) => `${n} match(s) ${g}`).join(', ') || 'aucun'}`,
  );
  return 0;
}
