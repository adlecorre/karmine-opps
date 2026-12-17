import {
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import type { OppSummary, OppsOverview } from '@karmine/shared';
import { API_URL } from '../api';
import { formatWinrate } from '../format';
import { ThemeService } from '../theme.service';
import { DepthHudComponent } from './depth-hud.component';
import { WaterFxComponent } from './water-fx.component';
import { WaterDecorComponent } from './water-decor.component';
import { decorOf, formatDepth, hash01, levelStyles } from './depth';

/** Durée de la secousse à l'entrée des abysses (ms), réplique comprise */
const QUAKE_MS = 3400;

/**
 * Accueil « en profondeur » : une colonne d'eau qui s'assombrit, un niveau par
 * cercle de rivaux, de la surface (clubs amis) aux abysses. Les animations
 * d'apparition sont en CSS pilotées par le scroll ; le JS ne fait que suivre
 * le niveau courant (IntersectionObserver) ; la sonde est dans DepthHudComponent.
 */
@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    DepthHudComponent,
    WaterDecorComponent,
    WaterFxComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  private readonly api = inject(API_URL);
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly theme = inject(ThemeService).theme;

  protected readonly overview = httpResource<OppsOverview>(
    () => `${this.api}/opps`,
    { defaultValue: { levels: [], opps: [] } },
  );

  protected readonly levels = computed(() => {
    const { levels, opps } = this.overview.value();
    const styles = levelStyles(levels.length, this.theme());
    const most = Math.max(1, ...opps.map((o) => o.record.played));
    const abyss = levels.length - 1;
    return levels.map((level, i) => ({
      ...level,
      ...styles[i],
      depthLabel: formatDepth(styles[i].from),
      decor: decorOf(i, levels.length),
      opps: opps
        .filter((o) => o.depth === level.rank)
        .sort((a, b) => b.record.played - a.record.played)
        .map((opp) => ({
          ...opp,
          // L'ennemi des abysses est toujours net, face à nous
          float: floatOf(opp.slug, i === abyss && i > 0),
          // Taille selon le nombre de matchs : les rivaux croisés le plus en imposent
          size: (0.75 + 0.5 * Math.sqrt(opp.record.played / most)).toFixed(3),
          wr: formatWinrate(opp.record.winrate),
        })),
    }));
  });

  protected readonly totals = computed(() =>
    this.overview.value().opps.reduce(
      (acc, o) => ({
        played: acc.played + o.record.played,
        wins: acc.wins + o.record.wins,
      }),
      { played: 0, wins: 0 },
    ),
  );

  /** Index du niveau au milieu de l'écran, -1 au-dessus de l'eau */
  protected readonly current = signal(-1);
  protected readonly inAbyss = computed(() => {
    const n = this.levels().length;
    return n > 1 && this.current() === n - 1;
  });
  protected readonly quaking = signal(false);

  private readonly sections = viewChildren<ElementRef<HTMLElement>>('zone');
  protected readonly sectionEls = computed(() =>
    this.sections().map((r) => r.nativeElement),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    this.root.classList.add('depths');
    destroyRef.onDestroy(() =>
      this.root.classList.remove('depths', 'depths-abyss'),
    );

    // Niveau courant : la ligne du milieu de l'écran traverse une section
    effect((onCleanup) => {
      const els = this.sectionEls();
      if (!els.length) return;
      // Recalcul complet à chaque seuil franchi (rare) : juste même après un saut
      const locate = () => {
        const mid = innerHeight / 2;
        const i = els.findIndex((el) => {
          const r = el.getBoundingClientRect();
          return r.top <= mid && r.bottom > mid;
        });
        if (i >= 0) this.current.set(i);
        else if (els[0].getBoundingClientRect().top > mid) this.current.set(-1);
      };
      const observer = new IntersectionObserver(locate, {
        rootMargin: '-50% 0px -50% 0px',
      });
      els.forEach((el) => observer.observe(el));
      onCleanup(() => observer.disconnect());
    });

    // Les abysses prennent le contrôle : couleurs de la page et secousse
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasAbyss = false;
    effect(() => {
      const abyss = this.inAbyss();
      this.root.classList.toggle('depths-abyss', abyss);
      if (abyss && !wasAbyss) {
        this.quaking.set(true);
        clearTimeout(timer);
        timer = setTimeout(() => this.quaking.set(false), QUAKE_MS);
      }
      wasAbyss = abyss;
    });
    destroyRef.onDestroy(() => clearTimeout(timer));
  }

  /** Côté où tracer la ligne des stats : vers le centre de l'écran */
  protected aim(event: Event): void {
    const el = event.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    el.dataset['side'] =
      r.left + r.width / 2 > innerWidth / 2 ? 'left' : 'right';
  }

  protected wrLabel(opp: OppSummary): string {
    return `KC gagne ${formatWinrate(opp.record.winrate)} des matchs contre ${opp.name}`;
  }
}

/**
 * Décalage, inclinaison, rythme de flottaison et distance (z : 0 = proche et
 * net, 1 = loin et flou) propres à chaque Opp, stables d'une visite à l'autre.
 */
function floatOf(slug: string, near = false) {
  const a = hash01(slug);
  const b = hash01(`${slug}~`);
  const z = near ? 0 : hash01(`${slug}#z`);
  return {
    dy: a.toFixed(3),
    rot: (b * 2 - 1).toFixed(3),
    delay: `${(-a * 6).toFixed(2)}s`,
    z: z.toFixed(3),
    // Les plus proches passent devant
    layer: 10 - Math.round(z * 10),
  };
}
