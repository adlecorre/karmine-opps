// Accès aux rivaux et calcul de leurs bilans face à KC.
import type {
  CompetitionRecord,
  DepthLevel,
  Match,
  Opp,
  OppDetail,
  OppSummary,
  OppsOverview,
  WinLoss,
} from '@karmine/shared';
import { pool } from '../db/pool.ts';

interface WinLossRow {
  played: number;
  wins: number;
  losses: number;
}

export function toWinLoss(row: WinLossRow | undefined): WinLoss {
  const played = row?.played ?? 0;
  const wins = row?.wins ?? 0;
  const losses = row?.losses ?? 0;
  const decided = wins + losses;
  return {
    played,
    wins,
    losses,
    winrate: decided > 0 ? Math.round((wins / decided) * 1000) / 10 : null,
  };
}

// Colonnes de comptage communes (count renvoie un bigint : cast en int).
// Un match sans résultat (à venir) n'est pas compté comme joué.
const WIN_LOSS = `
  (count(*) FILTER (WHERE m.result IS NOT NULL))::int AS played,
  (count(*) FILTER (WHERE m.result = 'win'))::int AS wins,
  (count(*) FILTER (WHERE m.result = 'loss'))::int AS losses`;

async function listOpps(slug?: string): Promise<Opp[]> {
  const { rows } = await pool.query<Opp>(
    `SELECT o.slug, o.name, o.logo, o.depth,
            coalesce((SELECT array_agg(c.code ORDER BY c.code)
                      FROM opp_codes c WHERE c.opp_slug = o.slug), '{}') AS codes,
            coalesce((SELECT array_agg(d.label ORDER BY d.position)
                      FROM opp_disciplines d WHERE d.opp_slug = o.slug), '{}') AS disciplines
     FROM opps o
     WHERE $1::text IS NULL OR o.slug = $1
     ORDER BY o.name`,
    [slug ?? null],
  );
  return rows;
}

export async function getOppsOverview(): Promise<OppsOverview> {
  const [opps, { rows: records }, { rows: levels }] = await Promise.all([
    listOpps(),
    pool.query<WinLossRow & { opp_slug: string }>(
      `SELECT c.opp_slug, ${WIN_LOSS}
       FROM matches m JOIN opp_codes c ON c.code = m.opps
       GROUP BY c.opp_slug`,
    ),
    pool.query<DepthLevel>(
      'SELECT rank, name, tagline FROM depth_levels ORDER BY rank',
    ),
  ]);
  const bySlug = new Map(records.map((r) => [r.opp_slug, r]));
  const summaries: OppSummary[] = opps.map((opp) => ({
    ...opp,
    record: toWinLoss(bySlug.get(opp.slug)),
  }));
  return { levels, opps: summaries };
}

export async function getOppDetail(slug: string): Promise<OppDetail | null> {
  const [opp] = await listOpps(slug);
  if (!opp) return null;

  const { rows } = await pool.query<
    WinLossRow & { competition: string; game: string }
  >(
    `SELECT m.competition, m.game, ${WIN_LOSS}
     FROM matches m JOIN opp_codes c ON c.code = m.opps
     WHERE c.opp_slug = $1
     GROUP BY m.competition, m.game
     ORDER BY played DESC`,
    [slug],
  );
  const byCompetition: CompetitionRecord[] = rows.map((r) => ({
    competition: r.competition,
    game: r.game,
    ...toWinLoss(r),
  }));
  const total = rows.reduce(
    (acc, r) => ({
      played: acc.played + r.played,
      wins: acc.wins + r.wins,
      losses: acc.losses + r.losses,
    }),
    { played: 0, wins: 0, losses: 0 },
  );
  return { ...opp, record: toWinLoss(total), byCompetition };
}

export async function oppExists(slug: string): Promise<boolean> {
  const { rowCount } = await pool.query('SELECT 1 FROM opps WHERE slug = $1', [
    slug,
  ]);
  return rowCount === 1;
}

/** URL YouTube de la VOD officielle d'une game `g`, calée sur son début */
export const VOD_URL = `'https://www.youtube.com/watch?v=' || g.vod_youtube_id
  || COALESCE('&t=' || g.vod_start_s || 's', '')`;

export async function getOppMatches(
  slug: string,
  filters: { game?: string; competition?: string },
): Promise<Match[]> {
  const { rows } = await pool.query<Match>(
    // Colonnes utiles au front seulement ; le détail game par game ne vaut
    // d'être déplié que s'il apporte plus que la ligne du match (compositions
    // LoL, ou VOD de chaque map d'une série Valorant)
    `SELECT m.id, m.competition, m.game, m.date, m.result, m.opps, m.nbgames,
            m.best_of, m.score_kc, m.score_opps, m.kc_team,
            NULLIF(concat_ws(' · ', NULLIF(t.label, ''), m.block), '') AS stage,
            EXISTS (SELECT 1 FROM games g
                    WHERE g.match_id = m.id
                      AND (g.participants IS NOT NULL
                           OR (m.nbgames > 1 AND g.vod_youtube_id IS NOT NULL))
            ) AS has_games,
            (SELECT v.url FROM vods v WHERE v.match_id = m.id) AS vod_kc,
            (SELECT ${VOD_URL} FROM games g
             WHERE g.match_id = m.id AND g.vod_youtube_id IS NOT NULL
             ORDER BY g.number NULLS LAST, g.id LIMIT 1) AS vod_official
     FROM matches m JOIN opp_codes c ON c.code = m.opps
     LEFT JOIN tournaments t ON t.id = m.tournament_id
     WHERE c.opp_slug = $1
       AND ($2::text IS NULL OR m.game = $2)
       AND ($3::text IS NULL OR m.competition = $3)
     ORDER BY m.date DESC NULLS LAST`,
    [slug, filters.game ?? null, filters.competition ?? null],
  );
  return rows;
}
