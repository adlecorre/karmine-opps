// Import des matchs de KC depuis l'API LoL Esports (npm run import).
// Logique reprise de fetch-kc-matchs.js ; sa fiabilisation (vérification des
// réponses, appels en parallèle, heuristique id + 1) est l'objet de l'étape 4.
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';

const API_KEY = config.LOL_API_KEY;
if (!API_KEY) {
  console.error('❌ LOL_API_KEY manquante (voir backend/.env.example)');
  process.exit(1);
}
const headers = { 'x-api-key': API_KEY };

const STANDINGS_URL =
  'https://esports-api.lolesports.com/persisted/gw/getStandings';
const EVENT_DETAILS_URL =
  'https://esports-api.lolesports.com/persisted/gw/getEventDetails';
const GAME_DETAILS_URL = 'https://feed.lolesports.com/livestats/v1/window/';

const KC_CODES = ['KC', 'KCB'];

interface ApiTeam {
  code?: string;
  result?: { outcome?: string; gameWins?: number };
}
interface StandingsResponse {
  data?: {
    standings?: {
      stages: { sections: { matches: { id: string; teams: ApiTeam[] }[] }[] }[];
    }[];
  };
}
interface Tournament {
  id: string;
  competition_code: string;
}
interface ExtractedMatch {
  id: string;
  competition: string;
  tournamentId: string;
  result: string | null;
  scoreKC: number;
  scoreOpps: number;
  opps: string | null;
  kc_team: string | null;
}

function extractMatchesKC(
  data: StandingsResponse,
  tournament: Tournament,
): ExtractedMatch[] {
  const matches: ExtractedMatch[] = [];

  data.data?.standings?.forEach((standing) => {
    standing.stages.forEach((stage) => {
      stage.sections.forEach((section) => {
        section.matches.forEach((match) => {
          if (match.teams.length === 2) {
            const kcTeam = match.teams.find((t) =>
              KC_CODES.includes(t.code ?? ''),
            );
            const opponent = match.teams.find(
              (t) => !KC_CODES.includes(t.code ?? ''),
            );

            if (kcTeam && opponent) {
              matches.push({
                id: match.id,
                competition: tournament.competition_code,
                tournamentId: tournament.id,
                result: kcTeam.result?.outcome || null,
                scoreKC: kcTeam.result?.gameWins || 0,
                scoreOpps: opponent.result?.gameWins || 0,
                opps: opponent.code || null,
                kc_team: kcTeam.code || null,
              });
            }
          }
        });
      });
    });
  });

  return matches;
}

try {
  const allMatches: ExtractedMatch[] = [];

  const { rows: tournaments } = await pool.query<Tournament>(
    `SELECT t.id, t.competition_code
     FROM tournaments t JOIN competitions c ON c.code = t.competition_code
     WHERE c.game = 'lol'`,
  );
  if (tournaments.length === 0) {
    console.warn('⚠️ Aucun tournoi trouvé en base (npm run db:migrate ?)');
  }

  for (const tournament of tournaments) {
    const url = `${STANDINGS_URL}?hl=fr-FR&tournamentId=${tournament.id}`;
    const res = await fetch(url, { headers });
    const json = (await res.json()) as StandingsResponse;

    const matches = extractMatchesKC(json, tournament);
    console.log(`Tournoi ${tournament.id} => ${matches.length} matchs KC`);
    allMatches.push(...matches);
  }

  // Insertion ou mise à jour des matchs (la date, remplie plus bas, n'est
  // plus écrasée par NULL à chaque import)
  for (const match of allMatches) {
    await pool.query(
      `INSERT INTO matches (id, competition, tournament_id, game, date, result, opps, nbgames, score_kc, score_opps, kc_team)
       VALUES ($1, $2, $3, 'lol', NULL, $4, $5, NULL, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         competition = EXCLUDED.competition,
         tournament_id = EXCLUDED.tournament_id,
         game = EXCLUDED.game,
         result = EXCLUDED.result,
         opps = EXCLUDED.opps,
         score_kc = EXCLUDED.score_kc,
         score_opps = EXCLUDED.score_opps,
         kc_team = EXCLUDED.kc_team`,
      [
        match.id,
        match.competition,
        match.tournamentId,
        match.result,
        match.opps,
        match.scoreKC,
        match.scoreOpps,
        match.kc_team,
      ],
    );
  }

  console.log('✅ Tous les matchs insérés ou mis à jour dans "matches"');

  // Insertion ou mise à jour des games
  for (const match of allMatches) {
    const url = `${EVENT_DETAILS_URL}?hl=fr-FR&id=${match.id}`;
    try {
      const res = await fetch(url, { headers });
      const json = (await res.json()) as {
        data?: { event?: { match?: { games?: { id: string }[] } } };
      };

      const games = json?.data?.event?.match?.games || [];
      // Id de la première game, qui sert à retrouver la date du match
      let firstGameId = games.length > 0 ? games[0]!.id : null;
      if (firstGameId === null) {
        console.warn(
          `⚠️ Aucun game trouvé pour le match ${match.id} (${match.competition})`,
        );
        firstGameId = (BigInt(match.id) + 1n).toString();
      }
      try {
        const gameDetailsRes = await fetch(`${GAME_DETAILS_URL}${firstGameId}`);
        const gameDetailsJson = (await gameDetailsRes.json()) as {
          frames?: { rfc460Timestamp?: string }[];
        };

        const rawTimestamp = gameDetailsJson?.frames?.[0]?.rfc460Timestamp;
        const date = rawTimestamp ? new Date(rawTimestamp) : null;

        if (date) {
          await pool.query('UPDATE matches SET date = $1 WHERE id = $2', [
            date,
            match.id,
          ]);
        }
      } catch (error) {
        console.error(
          `❌ Erreur lors de la récupération des détails du jeu pour le match ${match.id}`,
          error,
        );
      }

      for (const game of games) {
        await pool.query(
          `INSERT INTO games (id, match_id, result)
           VALUES ($1, $2, $3)
           ON CONFLICT (id) DO UPDATE SET
             match_id = EXCLUDED.match_id,
             result = EXCLUDED.result`,
          [game.id, match.id, null],
        );
      }

      console.log(
        `🕹️ ${games.length} games insérées ou mises à jour pour le match ${match.id} ${match.competition}`,
      );
    } catch (error) {
      console.error(
        `❌ Erreur lors de la récupération des games pour match ${match.id}`,
        error,
      );
    }
  }
} catch (err) {
  console.error('❌ Erreur dans le batch :', err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
