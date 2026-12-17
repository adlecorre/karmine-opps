import { Component, computed, input } from '@angular/core';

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
        title="Replay Karmine Corp"
        [attr.aria-label]="'Replay Karmine Corp du match ' + label()"
        ><svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 2.5v11l9-5.5z" /></svg
        >KC</a
      >
    }
    @if (official()) {
      <a
        class="vod"
        [href]="official()"
        target="_blank"
        rel="noopener noreferrer"
        [title]="'VOD officielle ' + source()"
        [attr.aria-label]="
          'VOD officielle ' + source() + ' du match ' + label()
        "
        ><svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 2.5v11l9-5.5z" /></svg
        >{{ sport() === 'val' ? 'VCT' : 'LoL' }}</a
      >
    }
    @if (!kc() && !official()) {
      <span class="off" title="Pas de VOD" aria-label="Pas de VOD">—</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .vod {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 7px 0 6px;
      box-sizing: border-box;
      border: 1px solid var(--panel-ln);
      border-radius: 5px;
      color: inherit;
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      font-weight: 600;
      letter-spacing: 0.02em;
      text-decoration: none;
      white-space: nowrap;
    }
    .vod svg {
      width: 8px;
      height: 8px;
      fill: currentColor;
    }
    .vod:hover {
      background: var(--tint);
    }
    .main {
      border-color: var(--panel-fg);
      background: var(--panel-fg);
      color: var(--panel);
    }
    .main:hover {
      background: var(--panel-fg);
      opacity: 0.85;
    }
    .off {
      padding-inline: 6px;
      color: var(--panel-muted);
      font-size: 0.75rem;
    }
  `,
})
export class VodLinksComponent {
  /** 'lol' | 'val' : libellé de la VOD officielle */
  readonly sport = input('lol');
  protected readonly source = computed(() =>
    this.sport() === 'val' ? 'Valorant Esports' : 'LoL Esports',
  );
  /** Replay de la chaîne Karmine Corp Replay */
  readonly kc = input<string | null | undefined>(null);
  /** VOD officielle LoL Esports */
  readonly official = input<string | null | undefined>(null);
  /** Description du match pour les libellés accessibles, ex. 'KC vs G2 du 12.01.2025' */
  readonly label = input('');
}
