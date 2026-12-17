import { Component, computed, input } from '@angular/core';
import { formatWinrate } from '../format';

const CX = 60;
const CY = 60;
const R = 50;

/** Point de l'arc pour une fraction 0..1 (0 = gauche, 1 = droite). */
function point(fraction: number, radius: number): [number, number] {
  const angle = Math.PI * (1 - fraction);
  return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)];
}

// Graduations du rapporteur : une tous les 10 %, plus longue à 50 %
const TICKS = Array.from({ length: 11 }, (_, i) => {
  const [x1, y1] = point(i / 10, i === 5 ? 32 : 37);
  const [x2, y2] = point(i / 10, 42);
  return { x1, y1, x2, y2 };
});

/** Jauge en rapporteur du winrate de KC : victoires en bleu, défaites en rouge. */
@Component({
  selector: 'app-gauge',
  template: `
    <svg viewBox="0 0 120 66" role="img" [attr.aria-label]="label()">
      <!-- Fond de l'arc : rouge (défaites) dès qu'un match a été joué -->
      <path
        d="M10 60 A50 50 0 0 1 110 60"
        class="track"
        [class.played]="winrate() !== null"
        fill="none"
        stroke-width="8"
      />
      @if (arc(); as d) {
        <path [attr.d]="d" fill="none" stroke="var(--win)" stroke-width="8" />
      }
      @for (t of ticks; track $index) {
        <line
          [attr.x1]="t.x1"
          [attr.y1]="t.y1"
          [attr.x2]="t.x2"
          [attr.y2]="t.y2"
          stroke="currentColor"
          stroke-width="0.8"
        />
      }
      <text x="60" y="57" text-anchor="middle">{{ text() }}</text>
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
    }
    .track {
      stroke: currentColor;
      stroke-opacity: 0.2;
    }
    .track.played {
      stroke: var(--lose);
      stroke-opacity: 1;
    }
    text {
      font-family: var(--font-mono);
      font-size: 15px;
      font-weight: 600;
      fill: currentColor;
    }
  `,
})
export class GaugeComponent {
  /** Winrate en pourcentage (0-100), null si aucun match joué */
  readonly winrate = input.required<number | null>();
  readonly label = input.required<string>();

  protected readonly ticks = TICKS;
  protected readonly text = computed(() => formatWinrate(this.winrate()));
  protected readonly arc = computed(() => {
    const value = this.winrate();
    if (value === null || value <= 0) return null;
    // Un arc SVG de 180° pile est ambigu : on s'arrête juste avant
    const [x, y] = point(Math.min(value / 100, 0.9999), R);
    return `M10 60 A50 50 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
  });
}
