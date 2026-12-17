import { Component, input } from '@angular/core';

/**
 * Liens vers les VODs d'un match, trouvées et vérifiées par l'import :
 * le replay Karmine Corp d'abord, la VOD officielle LoL Esports à côté.
 */
@Component({
  selector: 'app-vod-links',
  template: `
    @if (kc()) {
      <a
        class="vod main"
        [href]="kc()"
        target="_blank"
        rel="noopener noreferrer"
        [attr.aria-label]="'Replay Karmine Corp du match ' + label()"
        ><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg
        >Replay KC</a
      >
    }
    @if (official()) {
      <a
        class="vod"
        [class.main]="!kc()"
        [href]="official()"
        target="_blank"
        rel="noopener noreferrer"
        [attr.aria-label]="'VOD officielle LoL Esports du match ' + label()"
      >
        @if (!kc()) {
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
          </svg>
        }
        Officielle</a
      >
    }
    @if (!kc() && !official()) {
      <span class="vod off">Pas de VOD</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 4px;
    }
    .vod {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 0 10px;
      box-sizing: border-box;
      border-radius: 6px;
      color: inherit;
      font-size: 0.8125rem;
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
    }
    a.vod:hover {
      background: var(--tint);
    }
    a.main {
      background: var(--panel-fg);
      color: var(--panel);
      font-weight: 600;
    }
    a.main:hover {
      background: var(--panel-fg);
      opacity: 0.85;
    }
    .off {
      color: var(--panel-muted);
      font-size: 0.75rem;
    }
  `,
})
export class VodLinksComponent {
  /** Replay de la chaîne Karmine Corp Replay */
  readonly kc = input<string | null | undefined>(null);
  /** VOD officielle LoL Esports */
  readonly official = input<string | null | undefined>(null);
  /** Description du match pour les libellés accessibles, ex. 'KC vs G2 du 12.01.2025' */
  readonly label = input('');
}
