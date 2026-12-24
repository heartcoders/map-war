import { html } from 'lit';
import { fortschritt, profil } from '../run/profil.ts';
import type { Unlock } from '../run/types.ts';

/** Fortschrittsbalken einer Freischaltung, z. B. „Eroberungen 18/25“ */
export const zielBalken = (u: Unlock) =>
  html`<span class="ziel"><small>${fortschritt(u)}</small><i style="--v:${Math.min(1, profil().werte[u.key] / u.n)}"></i></span>`;
