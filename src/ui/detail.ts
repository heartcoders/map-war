import { html } from 'lit';
import { BUILDING_RULE, CLASS_NAMES, RARITY_NAMES, RELIC_MAX_TIER, buildingOf, SET_BONUS, generalOf, orderOf, relicOf, relicText } from '../run/data.ts';
import type { OfferKind } from '../run/types.ts';
import { openModal } from './modal.ts';

/** Was eine Detailansicht zeigt: Art, Id und Stufe (falls vorhanden) */
export interface DetailRef {
  kind: OfferKind;
  id: string;
  tier?: number;
}

const KIND = { general: 'General', relic: 'Relikt', order: 'Befehlskarte', building: 'Bau' } as const;
const ROMAN = ['I', 'II', 'III', 'IV'];

/** Name, Seltenheit, Wirkung und Nachteil eines Belohnungsobjekts */
export function detailInfo(d: DetailRef) {
  if (d.kind === 'general') {
    const g = generalOf(d.id), t = d.tier ?? 1;
    return { name: g.name, rarity: g.rarity, sub: `Klasse ${CLASS_NAMES[g.cls]}`, text: g.text(t), haken: '', extra: `Set-Bonus ab 2 ${CLASS_NAMES[g.cls]}: ${SET_BONUS[g.cls].text}` };
  }
  if (d.kind === 'relic') {
    const r = relicOf(d.id), x = relicText(d.id, d.tier ?? 1), nx = d.tier && d.tier < RELIC_MAX_TIER ? relicText(d.id, d.tier + 1) : null;
    return { name: r.name, rarity: r.rarity, sub: '', text: x.text, haken: x.haken ?? '', extra: nx ? `Nächste Stufe: ${nx.text}${nx.haken ? `, ${nx.haken}` : ''}` : '' };
  }
  if (d.kind === 'building') {
    const b = buildingOf(d.id);
    return { name: b.name, rarity: b.rarity, sub: '', text: b.text, haken: '', extra: BUILDING_RULE };
  }
  const o = orderOf(d.id);
  return { name: o.name, rarity: o.rarity, sub: 'einmalig im Gefecht einsetzbar', text: o.text, haken: '', extra: '' };
}

/**
 * Gemeinsame Detailansicht für Generäle, Relikte, Befehlskarten und Bauten (Shop, Ergebnis, Heer).
 * back: danach dorthin zurück (z. B. in die Heeresübersicht).
 */
export async function openDetail(d: DetailRef, back?: () => void) {
  const i = detailInfo(d);
  await openModal(
    html`<div class="detail r${i.rarity}">
      <small class="kind">${KIND[d.kind]} · ${RARITY_NAMES[i.rarity]}${d.tier ? ` · Stufe ${ROMAN[d.tier - 1]}` : ''}</small>
      <h3>${i.name}</h3>
      ${i.sub ? html`<p class="mute">${i.sub}</p>` : ''}
      <p><b>Wirkung:</b> ${i.text}</p>
      ${i.haken ? html`<p class="minus"><b>Nachteil:</b> ${i.haken}</p>` : ''}
      ${i.extra ? html`<p class="mute">${i.extra}</p>` : ''}
    </div>`,
    [back ? 'Zurück' : 'Schließen'],
  );
  back?.();
}
