import { Component, input } from '@angular/core';
import type { Tone } from './depth';

/** Calque d'effets de l'eau d'un niveau, derrière son contenu. */
@Component({
  selector: 'app-water-fx',
  template: '',
  styleUrl: './water-fx.component.css',
  host: {
    'aria-hidden': 'true',
    '[attr.data-tone]': 'tone()',
    '[class.surface]': 'surface()',
  },
})
export class WaterFxComponent {
  readonly tone = input.required<Tone>();
  /** Premier niveau : caustiques et rayons qui apparaissent en fondu */
  readonly surface = input(false);
}
