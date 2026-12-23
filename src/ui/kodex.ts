import { html, type TemplateResult } from 'lit';
import { BUILDINGS, CLASS_NAMES, GENERALS, MERKMALE, PROFIL_NAMES, RARITY_NAMES, RELICS, VOELKER } from '../run/data.ts';
import { fortschritt, istFrei, profil, unlockOf } from '../run/profil.ts';
import type { Lohn, ProfilKey, Unlock } from '../run/types.ts';
import { openDetail, type DetailRef } from './detail.ts';
import { icon } from './icons.ts';
import { act, openModal } from './modal.ts';

/* ---------- Kodex: alles, was es im Kronenfeldzug gibt, und wie man Gesperrtes bekommt ---------- */

/** Fortschrittsbalken einer Freischaltung, z. B. „Eroberungen 18/25“ */
export const zielBalken = (u: Unlock) =>
  html`<span class="ziel"><small>${fortschritt(u)}</small><i style="--v:${Math.min(1, profil().werte[u.key] / u.n)}"></i></span>`;

/** Gesperrter Eintrag: Name, Bedingung und Fortschritt */
const gesperrt = (name: string, u: Unlock) =>
  html`<div class="kx zu">${icon('lock')}<div><b>${name}</b><span>${u.text}</span>${zielBalken(u)}</div></div>`;

const eintrag = (art: Lohn['art'], id: string, name: string, offen: () => TemplateResult) => {
  const u = unlockOf(art, id);
  return u && !istFrei(art, id) ? gesperrt(name, u) : offen();
};
const tippbar = (d: DetailRef, name: string, sub: string, text: string) =>
  html`<button class="kx" @click=${act(() => openDetail(d, openKodex))}><div><b>${name}</b><small>${sub}</small><span>${text}</span></div></button>`;

export function openKodex() {
  const w = profil().werte, keys = Object.keys(PROFIL_NAMES) as ProfilKey[], frei = (art: Lohn['art'], L: { id: string }[]) => `${L.filter((x) => istFrei(art, x.id)).length}/${L.length}`;
  const spielbar = VOELKER.filter((v) => v.playable);
  void openModal(
    html`<h3>Kodex</h3>
      <p class="mute">Freischaltungen bringen Abwechslung, nie dauerhafte Stärke.</p>
      <div class="stats">${keys.map((k) => html`<div><span>${PROFIL_NAMES[k]}</span><b>${w[k]}</b></div>`)}</div>
      <h4>Völker ${frei('volk', spielbar)}</h4>
      ${VOELKER.map((v) =>
        v.playable
          ? eintrag('volk', v.id, v.name, () => html`<div class="kx"><div><b>${v.name}</b><small>${v.stil}</small><span class="plus">${v.staerke}</span><span class="minus">${v.schwaeche}</span></div></div>`)
          : html`<div class="kx zu">${icon('lock')}<div><b>${v.name}</b><span>noch nicht verfügbar</span></div></div>`,
      )}
      <h4>Merkmale ${frei('merkmal', MERKMALE)}</h4>
      ${MERKMALE.map((m) => eintrag('merkmal', m.id, m.name, () => html`<div class="kx"><div><b>${m.name}</b><small>${m.stil}</small><span class="plus">${m.staerke}</span><span class="minus">${m.schwaeche}</span></div></div>`))}
      <h4>Relikte ${frei('relic', RELICS)}</h4>
      ${RELICS.map((r) => eintrag('relic', r.id, r.name, () => tippbar({ kind: 'relic', id: r.id }, r.name, RARITY_NAMES[r.rarity], r.text)))}
      <h4>Bauten ${frei('building', BUILDINGS)}</h4>
      ${BUILDINGS.map((b) => eintrag('building', b.id, b.name, () => tippbar({ kind: 'building', id: b.id }, b.name, RARITY_NAMES[b.rarity], b.text)))}
      <h4>Generäle ${GENERALS.length}/${GENERALS.length}</h4>
      ${GENERALS.map((g) => tippbar({ kind: 'general', id: g.id }, g.name, `${CLASS_NAMES[g.cls]} · ${RARITY_NAMES[g.rarity]}`, g.text(1)))}`,
    ['Schließen'],
  );
}
