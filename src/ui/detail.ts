import { html } from 'lit';
import { RARITY_NAMES } from '../run/data.ts';
import { ART_NAMES, detailInfo, type DetailRef } from '../run/info.ts';
import { istFrei, unlockOf } from '../run/profil.ts';
import type { Lohn } from '../run/types.ts';
import { zielBalken } from './ziel.ts';
import { openModal } from './modal.ts';

export type { DetailRef } from '../run/info.ts';

const ROMAN = ['I', 'II', 'III', 'IV'];

/** Noch Gesperrtes: Bedingung und Fortschritt */
function sperre(d: DetailRef) {
  if (d.kind === 'general' || d.kind === 'order') return '';
  const art: Lohn['art'] = d.kind, u = unlockOf(art, d.id);
  return u && !istFrei(art, d.id) ? html`<div class="frei"><p><b>So bekommst du es:</b> ${u.text}.</p>${zielBalken(u)}</div>` : '';
}

/**
 * Gemeinsame Detailansicht für Generäle, Relikte, Befehlskarten, Bauten, Völker und Merkmale.
 * back: danach dorthin zurück (z. B. in die Heeresübersicht). Sonst geht der Fokus dorthin zurück, wo er war.
 * gruende: was in diesem Run anders ist, z. B. warum ein Nachteil Heer kostet
 */
export async function openDetail(d: DetailRef, back?: () => void, gruende: string[] = []) {
  const i = detailInfo(d), vorher = document.activeElement as HTMLElement | null;
  const zu = openModal(
    html`<div class="detail r${i.rarity ?? ''}" role="dialog" aria-modal="true" aria-label=${i.name}>
      <small class="kind">${ART_NAMES[d.kind]}${i.rarity === undefined ? '' : ` · ${RARITY_NAMES[i.rarity]}`}${d.tier ? ` · Stufe ${ROMAN[d.tier - 1]}` : ''}</small>
      <h3>${i.name}</h3>
      ${i.sub ? html`<p class="mute">${i.sub}</p>` : ''}
      ${i.stufen.length
        ? html`<p><b>Wirkung je Stufe:</b></p><ol class="stufen">${i.stufen.map((s, k) => html`<li><b>${ROMAN[k]}</b><span>${s}</span></li>`)}</ol>`
        : html`<p><b>Wirkung:</b> ${i.text}</p>`}
      ${i.haken ? html`<p class="minus"><b>Nachteil:</b> ${i.haken}</p>` : ''}
      ${gruende.map((g) => html`<p class="grund"><b>Bei dir:</b> ${g}.</p>`)}
      ${i.extra ? html`<p class="mute">${i.extra}</p>` : ''}
      ${sperre(d)}
    </div>`,
    [back ? 'Zurück' : 'Schließen'],
    true,
  );
  await zu;
  if (back) back();
  else if (vorher?.isConnected) vorher.focus({ preventScroll: true });
}
