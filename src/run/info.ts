import { BUILDING_MAX_TIER, BUILDING_RULE, CLASS_NAMES, RELIC_MAX_TIER, SET_BONUS, buildingOf, generalOf, merkmalOf, orderOf, relicOf, relicText, volkOf } from './data.ts';
import type { Lohn, MerkmalId, OfferKind, Rarity, VolkId } from './types.ts';

/* ---------- Texte zu allem, was man bekommen kann: eine Quelle für Detailansicht, Kodex und Endbildschirm ---------- */

/** Worum es geht: Art, Id und Stufe (falls vorhanden) */
export interface DetailRef {
  kind: OfferKind | Lohn['art'];
  id: string;
  tier?: number;
}
export interface DetailInfo {
  name: string;
  /** fehlt bei Völkern und Merkmalen */
  rarity?: Rarity;
  sub: string;
  text: string;
  haken: string;
  extra: string;
  /** Wirkung je Stufe, wenn keine bestimmte gemeint ist */
  stufen: string[];
}

export const ART_NAMES: Record<DetailRef['kind'], string> = { general: 'General', relic: 'Relikt', order: 'Befehlskarte', building: 'Bau', volk: 'Volk', merkmal: 'Merkmal' };

const reliktStufe = (id: string, t: number) => {
  const x = relicText(id, t);
  return `${x.text}${x.haken ? `, ${x.haken}` : ''}`;
};

/** Name, Seltenheit, Wirkung und Nachteil */
export function detailInfo(d: DetailRef): DetailInfo {
  const leer = { sub: '', haken: '', extra: '', stufen: [] as string[] };
  switch (d.kind) {
    case 'general': {
      const g = generalOf(d.id);
      return { ...leer, name: g.name, rarity: g.rarity, sub: `Klasse ${CLASS_NAMES[g.cls]}`, text: g.text(d.tier ?? 1), extra: `Set-Bonus ab 2 ${CLASS_NAMES[g.cls]}: ${SET_BONUS[g.cls].text}` };
    }
    case 'relic': {
      const r = relicOf(d.id), x = relicText(d.id, d.tier ?? 1);
      return {
        ...leer, name: r.name, rarity: r.rarity, text: x.text, haken: x.haken ?? '',
        extra: d.tier && d.tier < RELIC_MAX_TIER ? `Nächste Stufe: ${reliktStufe(d.id, d.tier + 1)}` : '',
        stufen: d.tier ? [] : Array.from({ length: RELIC_MAX_TIER }, (_, i) => reliktStufe(d.id, i + 1)),
      };
    }
    case 'building': {
      const b = buildingOf(d.id);
      return {
        ...leer, name: b.name, rarity: b.rarity, text: b.text(d.tier ?? 1),
        extra: `${d.tier && d.tier < BUILDING_MAX_TIER ? `Nächste Stufe: ${b.text(d.tier + 1)}. ` : ''}${BUILDING_RULE}`,
        stufen: d.tier ? [] : Array.from({ length: BUILDING_MAX_TIER }, (_, i) => b.text(i + 1)),
      };
    }
    case 'order': {
      const o = orderOf(d.id);
      return { ...leer, name: o.name, rarity: o.rarity, sub: 'einmalig im Gefecht einsetzbar', text: o.text };
    }
    default: {
      const x = d.kind === 'volk' ? volkOf(d.id as VolkId) : merkmalOf(d.id as MerkmalId)!;
      return { ...leer, name: x.name, text: x.staerke, haken: x.schwaeche, extra: `Spielweise: ${x.stil}. Gilt für einen ganzen Feldzug, du wählst davor.` };
    }
  }
}
