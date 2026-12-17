import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import type { Side } from '@karmine/shared';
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
  /** 'lol' | 'val' : Valorant n'a ni compositions ni patch (phase 1) */
  readonly sport = input('lol');

  protected readonly games = rxResource({
    params: () => this.matchId(),
    stream: ({ params }) => this.gamesService.games(params),
  });

  /** Patch de la série (en général un seul ; plusieurs si ça a changé) */
  protected readonly patches = computed(() =>
    [
      ...new Set(
        (this.games.value() ?? []).map((g) => g.patch).filter(Boolean),
      ),
    ].join(', '),
  );

  protected otherSide(side: Side | null): Side | null {
    return side && (side === 'blue' ? 'red' : 'blue');
  }

  /** « KC Canna » → « Canna » (le tag d'équipe est déjà affiché) */
  protected playerName(player: string | null): string {
    if (!player) return '';
    const space = player.indexOf(' ');
    return space > 0 ? player.slice(space + 1) : player;
  }

  protected sideLabel(side: Side | null): string {
    return side === 'blue' ? 'bleu' : side === 'red' ? 'rouge' : 'inconnu';
  }

  /** 2364 → « 39:24 » */
  protected duration(seconds: number | null): string {
    if (seconds === null) return '';
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
