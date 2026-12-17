import type { Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { OppsPageComponent } from './opps-page/opps-page.component';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'Karmine vs Opps' },
  // Le titre de la page rival est posé par le composant (nom du rival)
  { path: 'opps/:slug', component: OppsPageComponent },
  { path: '**', redirectTo: '' },
];
