import { InjectionToken } from '@angular/core';

/**
 * Base de l'API. Relative par défaut : en dev, `ng serve` redirige /api vers
 * le backend (proxy.conf.json) ; en prod, l'hébergeur fait de même.
 */
export const API_URL = new InjectionToken<string>('API_URL', {
  factory: () => '/api',
});
