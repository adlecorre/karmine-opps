import { Component, inject, input, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Vod } from '@karmine/shared';
import { API_URL } from '../api';

type State = 'idle' | 'loading' | 'found' | 'none' | 'unavailable';

/**
 * Cherche la VOD YouTube d'un match à la demande (une recherche coûte du
 * quota côté API), puis se transforme en lien.
 */
@Component({
  selector: 'app-vod-button',
  template: `
    @switch (state()) {
      @case ('found') {
        <a
          class="vod"
          [href]="vod()?.url"
          target="_blank"
          rel="noopener noreferrer"
          [title]="vod()?.title"
          ><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg
          >Regarder</a
        >
      }
      @case ('none') {
        <span class="vod off">Pas de VOD</span>
      }
      @case ('unavailable') {
        <span class="vod off">VOD indispo.</span>
      }
      @default {
        <button
          type="button"
          class="vod"
          [disabled]="state() === 'loading'"
          [attr.aria-label]="'Chercher la VOD du match du ' + date()"
          (click)="search()"
        >
          @if (state() !== 'loading') {
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="M5 3.5v9l7.5-4.5z" fill="currentColor" />
            </svg>
          }
          {{ state() === 'loading' ? 'Recherche…' : 'VOD' }}
        </button>
      }
    }
  `,
  styles: `
    .vod {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 0 10px;
      box-sizing: border-box;
      border: 0;
      border-radius: 6px;
      background: none;
      color: inherit;
      font-size: 0.8125rem;
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
    }
    button.vod:hover {
      background: var(--tint);
    }
    a.vod {
      background: var(--panel-fg);
      color: var(--panel);
      font-weight: 600;
    }
    .off {
      color: var(--panel-muted);
      font-size: 0.75rem;
    }
  `,
})
export class VodButtonComponent {
  private readonly http = inject(HttpClient);
  private readonly api = inject(API_URL);

  readonly matchId = input.required<string>();
  /** Date lisible, pour le libellé accessible */
  readonly date = input('');

  protected readonly state = signal<State>('idle');
  protected readonly vod = signal<Vod | null>(null);

  async search(): Promise<void> {
    this.state.set('loading');
    try {
      const vod = await firstValueFrom(
        this.http.get<Vod>(`${this.api}/matches/${this.matchId()}/vod`),
      );
      this.vod.set(vod);
      this.state.set('found');
    } catch (error) {
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.state.set(status === 404 ? 'none' : 'unavailable');
    }
  }
}
