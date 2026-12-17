import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { formatDepth } from './depth';

/** Ce que la sonde doit savoir d'un niveau */
export interface HudLevel {
  name: string;
  /** Profondeur du haut et du bas du niveau, en mètres */
  from: number;
  to: number;
}

/**
 * Éléments fixes de l'accueil en profondeur : la sonde (profondeur en mètres,
 * niveau courant) et les bords rouges des abysses. La profondeur suit le
 * scroll avec au plus une écriture DOM par image, sans détection de
 * changements Angular.
 */
@Component({
  selector: 'app-depth-hud',
  template: `
    <!-- Les abysses débordent sur tout l'écran : bords rouges qui battent, éclair à l'entrée -->
    <div
      class="takeover"
      [class.on]="abyss()"
      [class.flash]="quaking()"
      aria-hidden="true"
    ></div>

    <aside
      class="sounder mono"
      [class.visible]="current() >= 0"
      [class.abyss]="abyss()"
      aria-hidden="true"
    >
      <span class="readout" #readout>−0 m</span>
      <span class="now">{{ levels()[current()]?.name }}</span>
      <div class="track">
        @for (level of levels(); track $index; let i = $index) {
          <span
            class="stop"
            [class.here]="current() === i"
            [style.top.%]="(i / levels().length) * 100"
            >{{ level.name }}</span
          >
        }
        <span class="marker" #marker></span>
      </div>
    </aside>
  `,
  styleUrl: './depth-hud.component.css',
})
export class DepthHudComponent {
  readonly levels = input.required<HudLevel[]>();
  /** Sections des niveaux, dans le même ordre que levels */
  readonly sections = input.required<HTMLElement[]>();
  /** Index du niveau au milieu de l'écran, -1 au-dessus de l'eau */
  readonly current = input.required<number>();
  readonly abyss = input(false);
  readonly quaking = input(false);

  private readonly readout = viewChild<ElementRef<HTMLElement>>('readout');
  private readonly marker = viewChild<ElementRef<HTMLElement>>('marker');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      let frame = 0;
      const update = () => {
        frame = 0;
        this.update();
      };
      const onScroll = () => (frame ||= requestAnimationFrame(update));
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll, { passive: true });
      destroyRef.onDestroy(() => {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
        cancelAnimationFrame(frame);
      });
    });
    effect(() => {
      if (this.sections().length) this.update();
    });
  }

  /** Profondeur au milieu de l'écran : interpolée dans la section traversée */
  private update(): void {
    const els = this.sections();
    const levels = this.levels();
    const readout = this.readout()?.nativeElement;
    const marker = this.marker()?.nativeElement;
    if (!els.length || !readout || !marker) return;
    const mid = innerHeight / 2;
    let meters = 0;
    let position = 0;
    els.forEach((el, i) => {
      const { top, height } = el.getBoundingClientRect();
      const p = Math.min(Math.max((mid - top) / height, 0), 1);
      if (mid >= top && levels[i]) {
        meters = levels[i].from + (levels[i].to - levels[i].from) * p;
        position = (i + p) / els.length;
      }
    });
    readout.textContent = `−${formatDepth(meters)}`;
    marker.style.transform = `translateY(${(position * 100).toFixed(2)}cqh)`;
  }
}
