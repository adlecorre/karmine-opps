import { Component, computed, inject } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import type { OppSummary } from '@karmine/shared';
import { API_URL } from '../api';
import { formatWinrate } from '../format';
import { GaugeComponent } from '../gauge/gauge.component';

@Component({
  selector: 'app-home',
  imports: [RouterLink, GaugeComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  private readonly api = inject(API_URL);

  protected readonly opps = httpResource<OppSummary[]>(
    () => `${this.api}/opps`,
    { defaultValue: [] },
  );

  protected readonly totals = computed(() =>
    this.opps.value().reduce(
      (acc, o) => ({
        played: acc.played + o.record.played,
        wins: acc.wins + o.record.wins,
      }),
      { played: 0, wins: 0 },
    ),
  );

  protected readonly rivalNames = computed(() => {
    const names = this.opps.value().map((o) => o.name);
    return names.length
      ? new Intl.ListFormat('fr', { type: 'conjunction' }).format(names)
      : 'ses rivaux';
  });

  protected wrLabel(opp: OppSummary): string {
    return `KC gagne ${formatWinrate(opp.record.winrate)} des matchs contre ${opp.name}`;
  }
}
