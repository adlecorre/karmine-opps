import { Component, input } from '@angular/core';
import type { Decor } from './depth';
import { FishSchoolComponent } from './fish-school.component';

/** Paire d'yeux des abysses : position (repère 1200 × 900, calé en bas),
 * rayon, écart, et son propre cycle (ouverts quelques secondes, puis fermés) */
interface Eyes {
  x: number;
  y: number;
  r: number;
  gap: number;
  cycle: string;
  delay: string;
  /** Regard long (avec un clignement) ou simple coup d'œil */
  look: 'stare' | 'glance';
  /** Les petits yeux, plus loin, brillent moins et sont flous */
  glow: number;
  far: boolean;
}

/** Yeux semés au hasard (graine fixe : toujours le même placement), hors du
 * centre où flotte l'ennemi et du titre, sans se chevaucher */
function sowEyes(count: number): Eyes[] {
  let seed = 0x5eed;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const eyes: Eyes[] = [];
  for (let tries = 0; eyes.length < count && tries < 500; tries++) {
    const x = 60 + rand() * 1080;
    // Au-dessus du plancher
    const y = 110 + rand() * 440;
    // Surtout des petits : la plupart sont loin
    const r = 1.4 + rand() ** 2.4 * 8;
    const center = x > 400 && x < 800 && y > 170 && y < 600;
    const title = x < 560 && y < 320;
    const crowded = eyes.some((e) => Math.hypot(e.x - x, e.y - y) < 140);
    if (center || title || crowded) continue;
    eyes.push({
      x: Math.round(x),
      y: Math.round(y),
      r: +r.toFixed(1),
      gap: Math.round(r * (3.2 + rand() * 1.4)),
      cycle: (6 + rand() * 9).toFixed(2) + 's',
      delay: (0.2 + rand() * 4).toFixed(2) + 's',
      look: rand() < 0.5 ? 'stare' : 'glance',
      glow: +(0.3 + (r / 9.4) * 0.7).toFixed(2),
      far: r < 3,
    });
  }
  return eyes;
}

const EYES = sowEyes(6);

/**
 * Décor d'un niveau, au fond : une planche au trait (SVG statique de
 * assets/decor, généré par scripts/decor.mjs, animé de l'intérieur).
 * Dans les abysses, la planche n'est que le plancher, en bas de la page ;
 * au-dessus, du brouillard et des yeux qui s'ouvrent et se ferment au hasard
 * une fois qu'on y est (dessinés ici pour que la page puisse les déclencher).
 */
@Component({
  selector: 'app-water-decor',
  imports: [FishSchoolComponent],
  template: `
    <img
      [src]="'assets/decor/' + kind() + '.svg'"
      alt=""
      loading="lazy"
      decoding="async"
    />
    @if (kind() === 'surface') {
      <app-fish-school />
    }
    @if (kind() === 'abyss') {
      <svg
        class="eyes"
        viewBox="0 0 1200 900"
        preserveAspectRatio="xMidYMax slice"
      >
        @for (e of eyes; track $index) {
          <g
            class="pair"
            [class]="e.look"
            [class.far]="e.far"
            [style.transform-origin]="e.x + 'px ' + e.y + 'px'"
            [style.--cycle]="e.cycle"
            [style.--delay]="e.delay"
            [style.fill-opacity]="e.glow"
          >
            <circle
              [attr.cx]="e.x - e.gap / 2"
              [attr.cy]="e.y"
              [attr.r]="e.r"
            />
            <circle
              [attr.cx]="e.x + e.gap / 2"
              [attr.cy]="e.y"
              [attr.r]="e.r"
            />
          </g>
        }
      </svg>
    }
  `,
  styleUrl: './water-decor.component.css',
  host: {
    'aria-hidden': 'true',
    '[attr.data-kind]': 'kind()',
    '[class.open]': 'open()',
  },
})
export class WaterDecorComponent {
  readonly kind = input.required<Decor>();
  /** Abysses : les yeux ne s'animent qu'une fois qu'on y est */
  readonly open = input(false);

  protected readonly eyes = EYES;
}
