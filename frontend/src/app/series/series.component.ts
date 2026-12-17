import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ChampionIconComponent } from './champion-icon.component';
import { GamesService } from './games.service';

/** Détail d'une série, game par game (chargé à l'ouverture). */
@Component({
  selector: 'app-series',
  imports: [ChampionIconComponent],
  templateUrl: './series.component.html',
  styleUrl: './series.component.css',
})
export class SeriesComponent {
  private readonly gamesService = inject(GamesService);

  readonly matchId = input.required<string>();
  readonly kcTeam = input<string | null>(null);
  readonly opp = input<string | null>(null);

  protected readonly games = rxResource({
    params: () => this.matchId(),
    stream: ({ params }) => this.gamesService.games(params),
  });
}
