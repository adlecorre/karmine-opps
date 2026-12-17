import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type { Match, OppDetail, WinLoss } from '@karmine/shared';
import { API_URL } from '../api';
import { formatWinrate } from '../format';
import { SeriesComponent } from '../series/series.component';
import { VodLinksComponent } from '../vod-links/vod-links.component';

const PAGE_SIZE = 20;

const GAME_LABELS: Record<string, string> = {
  lol: 'League of Legends',
  val: 'Valorant',
};
const GAME_ORDER = ['lol', 'val'];

function winLoss(rows: readonly WinLoss[]): WinLoss {
  const played = rows.reduce((n, r) => n + r.played, 0);
  const wins = rows.reduce((n, r) => n + r.wins, 0);
  const losses = rows.reduce((n, r) => n + r.losses, 0);
  const decided = wins + losses;
  return {
    played,
    wins,
    losses,
    winrate: decided > 0 ? Math.round((wins / decided) * 1000) / 10 : null,
  };
}

@Component({
  selector: 'app-opps-page',
  imports: [DatePipe, RouterLink, SeriesComponent, VodLinksComponent],
  templateUrl: './opps-page.component.html',
  styleUrl: './opps-page.component.css',
})
export class OppsPageComponent {
  private readonly api = inject(API_URL);
  private readonly title = inject(Title);

  /** Paramètre de route :slug (anciennes URLs en majuscules acceptées) */
  readonly slug = input.required<string>();
  private readonly base = computed(
    () => `${this.api}/opps/${encodeURIComponent(this.slug().toLowerCase())}`,
  );

  protected readonly detail = httpResource<OppDetail>(() => this.base());
  protected readonly matches = httpResource<Match[]>(
    () => `${this.base()}/matches`,
    { defaultValue: [] },
  );

  protected readonly notFound = computed(
    () =>
      (this.detail.error() as { status?: number } | undefined)?.status === 404,
  );

  /** Filtre par jeu (toute la page), remis à zéro quand on change de rival */
  protected readonly game = linkedSignal<string, string | null>({
    source: this.slug,
    computation: () => null,
  });
  /** Filtre par compétition (liste des matchs), remis à zéro avec le jeu */
  protected readonly competition = linkedSignal<
    readonly [string, string | null],
    string | null
  >({
    source: () => [this.slug(), this.game()] as const,
    computation: () => null,
  });
  protected readonly limit = linkedSignal({
    source: () => [this.slug(), this.game(), this.competition()],
    computation: () => PAGE_SIZE,
  });

  /** Jeux où KC a affronté ce rival ; le filtre n'apparaît que s'il y en a 2+ */
  protected readonly games = computed(() => {
    const present = new Set(
      this.detail.value()?.byCompetition.map((c) => c.game) ?? [],
    );
    return GAME_ORDER.filter((g) => present.has(g)).map((id) => ({
      id,
      label: GAME_LABELS[id] ?? id,
    }));
  });

  /** Bilan par compétition et bilan global, restreints au jeu choisi */
  protected readonly byCompetition = computed(() => {
    const game = this.game();
    return (this.detail.value()?.byCompetition ?? []).filter(
      (c) => game === null || c.game === game,
    );
  });
  protected readonly record = computed(() =>
    this.game() === null
      ? this.detail.value()?.record
      : winLoss(this.byCompetition()),
  );

  private readonly gameMatches = computed(() => {
    const game = this.game();
    return this.matches.value().filter((m) => game === null || m.game === game);
  });

  protected readonly filteredCount = computed(() => this.gameMatches().length);

  /** Équipes de KC rencontrées par ce rival, ex. 'KC / KCB' */
  protected readonly kcTeams = computed(() => {
    const teams = new Set(this.gameMatches().map((m) => m.kc_team ?? 'KC'));
    return teams.size ? [...teams].sort().join(' / ') : 'KC';
  });

  /** Séries dépliées (remis à zéro quand on change d'Opp) */
  protected readonly expanded = linkedSignal<string, ReadonlySet<string>>({
    source: this.slug,
    computation: () => new Set(),
  });

  /** Compétitions du filtre, avec le nombre de matchs (à venir compris) */
  protected readonly competitions = computed(() => {
    const counts = new Map<string, number>();
    for (const m of this.gameMatches()) {
      counts.set(m.competition, (counts.get(m.competition) ?? 0) + 1);
    }
    return [...counts]
      .sort(([, a], [, b]) => b - a)
      .map(([name, count]) => ({ name, count }));
  });

  protected readonly filtered = computed(() => {
    const comp = this.competition();
    return this.gameMatches().filter(
      (m) => comp === null || m.competition === comp,
    );
  });
  protected readonly visible = computed(() =>
    this.filtered().slice(0, this.limit()),
  );

  /** Une ligne par année, une case par match joué (ordre chronologique) */
  protected readonly years = computed(() => {
    const byYear = new Map<number, Match[]>();
    for (const m of this.gameMatches()) {
      if (!m.date || !m.result) continue;
      const year = new Date(m.date).getFullYear();
      byYear.set(year, [...(byYear.get(year) ?? []), m]);
    }
    return [...byYear.entries()]
      .sort(([a], [b]) => a - b)
      .map(([year, list]) => {
        const matches = list.sort((a, b) => a.date!.localeCompare(b.date!));
        const wins = matches.filter((m) => m.result === 'win').length;
        return { year, matches, wins, losses: matches.length - wins };
      });
  });

  protected readonly fmt = formatWinrate;

  constructor() {
    effect(() => {
      const name = this.detail.value()?.name;
      this.title.setTitle(name ? `${name} — KC vs Opps` : 'KC vs Opps');
    });
  }

  protected toggle(matchId: string): void {
    this.expanded.update((open) => {
      const next = new Set(open);
      if (!next.delete(matchId)) next.add(matchId);
      return next;
    });
  }

  protected showMore(): void {
    this.limit.update((n) => n + PAGE_SIZE);
  }
}
