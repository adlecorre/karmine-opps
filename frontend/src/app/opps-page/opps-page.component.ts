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
import type { Match, OppDetail } from '@karmine/shared';
import { API_URL } from '../api';
import { formatWinrate } from '../format';
import { GaugeComponent } from '../gauge/gauge.component';
import { SeriesComponent } from '../series/series.component';
import { VodButtonComponent } from '../vod-button/vod-button.component';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-opps-page',
  imports: [
    DatePipe,
    RouterLink,
    GaugeComponent,
    SeriesComponent,
    VodButtonComponent,
  ],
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

  /** Filtre par compétition, remis à zéro quand on change de rival */
  protected readonly competition = linkedSignal<string, string | null>({
    source: this.slug,
    computation: () => null,
  });
  protected readonly limit = linkedSignal({
    source: () => [this.slug(), this.competition()],
    computation: () => PAGE_SIZE,
  });

  /** Séries dépliées (remis à zéro quand on change d'Opp) */
  protected readonly expanded = linkedSignal<string, ReadonlySet<string>>({
    source: this.slug,
    computation: () => new Set(),
  });

  /** Compétitions du filtre, avec le nombre de matchs (à venir compris) */
  protected readonly competitions = computed(() => {
    const counts = new Map<string, number>();
    for (const m of this.matches.value()) {
      counts.set(m.competition, (counts.get(m.competition) ?? 0) + 1);
    }
    return [...counts]
      .sort(([, a], [, b]) => b - a)
      .map(([name, count]) => ({ name, count }));
  });

  protected readonly filtered = computed(() => {
    const comp = this.competition();
    return this.matches
      .value()
      .filter((m) => comp === null || m.competition === comp);
  });
  protected readonly visible = computed(() =>
    this.filtered().slice(0, this.limit()),
  );

  /** Une ligne par année, une case par match joué (ordre chronologique) */
  protected readonly years = computed(() => {
    const byYear = new Map<number, Match[]>();
    for (const m of this.matches.value()) {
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

  protected wrLabel(d: OppDetail): string {
    return `KC gagne ${formatWinrate(d.record.winrate)} des matchs contre ${d.name}`;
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
