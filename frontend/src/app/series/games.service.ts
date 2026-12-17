import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { type Observable, shareReplay, tap } from 'rxjs';
import type { MatchGame } from '@karmine/shared';
import { API_URL } from '../api';

/**
 * Version du format des games, ajoutée à l'URL : les réponses sont mises en
 * cache par le navigateur, l'incrémenter force le rechargement de toutes
 * les séries quand leur contenu change (nouveau champ, correction…).
 */
const GAMES_DATA_VERSION = 6;

/**
 * Games d'une série, chargées à la première ouverture puis gardées en
 * mémoire : rouvrir une série (ou revenir sur la page) ne refait pas
 * d'appel. Le navigateur garde aussi la réponse en cache (Cache-Control).
 */
@Injectable({ providedIn: 'root' })
export class GamesService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);
  private readonly cache = new Map<string, Observable<MatchGame[]>>();

  games(matchId: string): Observable<MatchGame[]> {
    let games = this.cache.get(matchId);
    if (!games) {
      games = this.http
        .get<MatchGame[]>(`${this.api}/matches/${matchId}/games`, {
          params: { v: GAMES_DATA_VERSION },
        })
        .pipe(
          // En cas d'erreur, on oublie l'entrée pour pouvoir réessayer
          tap({ error: () => this.cache.delete(matchId) }),
          shareReplay(1),
        );
      this.cache.set(matchId, games);
    }
    return games;
  }
}
