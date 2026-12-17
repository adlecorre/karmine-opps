import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

// Même clé que le script inline de index.html (évite un flash au chargement)
const STORAGE_KEY = 'kvo-theme';

/** Thème clair (« Hybride ») ou sombre (« Nuit »), posé sur <html data-theme>. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly theme = signal<Theme>(this.initialTheme());

  constructor() {
    effect(() => {
      this.document.documentElement.dataset['theme'] = this.theme();
    });
  }

  toggle(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // stockage indisponible (navigation privée) : le choix vaut pour la session
    }
  }

  private initialTheme(): Theme {
    const current = this.document.documentElement.dataset['theme'];
    if (current === 'light' || current === 'dark') return current;
    return this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)')
      .matches
      ? 'dark'
      : 'light';
  }
}
