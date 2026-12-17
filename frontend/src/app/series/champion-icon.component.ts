import { Component, computed, input, linkedSignal } from '@angular/core';

// Identifiants Data Dragon dont le nom affiché ne se déduit pas
const NAMES: Record<string, string> = {
  belveth: "Bel'Veth",
  chogath: "Cho'Gath",
  drmundo: 'Dr. Mundo',
  fiddlesticks: 'Fiddlesticks',
  kaisa: "Kai'Sa",
  khazix: "Kha'Zix",
  kogmaw: "Kog'Maw",
  ksante: "K'Sante",
  leblanc: 'LeBlanc',
  monkeyking: 'Wukong',
  nunu: 'Nunu & Willump',
  reksai: "Rek'Sai",
  renata: 'Renata Glasc',
  velkoz: "Vel'Koz",
};

/** « LeeSin » → « Lee Sin », « JarvanIV » → « Jarvan IV » */
export function championName(id: string): string {
  return (
    NAMES[id.toLowerCase()] ??
    id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([a-z])(IV)$/, '$1 $2')
  );
}

/**
 * Icône d'un champion : WebP 64 px servi avec le site (généré au build par
 * scripts/champion-icons.mts) ; à défaut, l'image de Data Dragon.
 */
@Component({
  selector: 'app-champion-icon',
  template: `
    @if (source() !== 'none') {
      <img
        [src]="src()"
        [alt]="name()"
        [title]="tooltip()"
        width="40"
        height="40"
        loading="lazy"
        decoding="async"
        (error)="fallback()"
      />
    } @else {
      <span class="missing" [title]="tooltip()">{{ name().slice(0, 2) }}</span>
    }
  `,
  styles: `
    :host {
      display: block;
      width: var(--icon-size, 40px);
      height: var(--icon-size, 40px);
    }
    img,
    .missing {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: 4px;
      background: rgb(12 12 16 / 8%);
    }
    .missing {
      display: grid;
      place-items: center;
      font-size: 0.75rem;
      font-weight: 600;
    }
  `,
})
export class ChampionIconComponent {
  /** Identifiant Data Dragon, ex. 'LeeSin' */
  readonly champion = input.required<string>();
  readonly player = input<string | null>(null);
  /** Patch court de la game, ex. '16.20' (pour l'image de secours) */
  readonly patch = input<string | null>(null);

  protected readonly source = linkedSignal<string, 'local' | 'remote' | 'none'>(
    { source: this.champion, computation: () => 'local' },
  );
  protected readonly name = computed(() => championName(this.champion()));
  protected readonly tooltip = computed(() =>
    this.player() ? `${this.name()} — ${this.player()}` : this.name(),
  );
  protected readonly src = computed(() =>
    this.source() === 'local'
      ? `assets/champions/${this.champion().toLowerCase()}.webp`
      : `https://ddragon.leagueoflegends.com/cdn/${this.patch() ?? '16.24'}.1/img/champion/${this.champion()}.png`,
  );

  protected fallback(): void {
    this.source.update((s) => (s === 'local' ? 'remote' : 'none'));
  }
}
