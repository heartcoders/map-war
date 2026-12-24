import { winP } from '../game/rules.ts';
import { S } from '../state.ts';
import { ME, OBERGRENZE, defBoni, isFaction, kampfBoni, nextWaveSize, planSize, planTarget } from './battle.ts';
import { gesehen, istThron } from './boss.ts';
import { sturmDef } from './missionen.ts';
import type { RollMod } from './report.ts';
import { DEF_MAX, volkOf } from './data.ts';

/* ---------- Kronenfeldzug: was vor dem nächsten Tipp wichtig ist ---------- */

export const sg = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);

/** Eine Seite der schmalen Zeile */
export interface Seite {
  name: string;
  /** Zahl hinter dem Namen, z. B. „5“ oder „5 Armeen“ */
  text: string;
  /** Wirksamer Bonus im Angriff (Schwert) oder in der Verteidigung (Schild); 0 wird nicht gezeigt */
  angriff?: number;
  verteidigung?: number;
}
export interface Zeile {
  von: Seite;
  nach?: Seite;
  /** Kurze Zusätze, das Wichtigste zuerst */
  zusatz: string[];
}

/** Was einem Gebiet gerade droht, in Stichworten */
function drohung(t: number): string[] {
  const b = S.G!.battle;
  if (!b) return [];
  return [
    ...(b.waves.includes(t) ? [`Welle ${nextWaveSize()}`] : []),
    ...(b.unrest.some((u) => u.t === t) ? ['Unruhe'] : []),
    ...b.plans.filter((x) => planTarget(x) === t).map((x) => gesehen(x.from) ? `Angriff ${planSize(x)}` : 'Ausfall'),
  ];
}

/** Schmale Zeile über dem Hauptknopf zum gewählten Gebiet, Angriff oder Marsch; null ohne Auswahl */
export function kampfZeile(): Zeile | null {
  const G = S.G, P = S.P;
  if (!G || !P || G.over || G.move || G.players[G.cur]!.ai || G.sel < 0) return null;
  const a = G.sel, d = G.tgt, B = G.battle, nm = (t: number) => P.T[t]!.name, n = G.armies[a]!;
  if (G.phase === 'reinforce' && (!B || G.owner[a] !== G.cur)) return null;
  if (d < 0) return { von: { name: nm(a), text: `${n} ${n === 1 ? 'Armee' : 'Armeen'}`, verteidigung: defBoni(a).dB }, zusatz: drohung(a) };
  if (G.phase !== 'attack') return { von: { name: nm(a), text: '' }, nach: { name: nm(d), text: '' }, zusatz: [`${n - 1} verfügbar`, ...drohung(d)] };
  const k = kampfBoni(a, d);
  return {
    von: { name: nm(a), text: `${n}`, angriff: k.aB + k.top + k.all },
    nach: { name: nm(d), text: `${G.armies[d]}`, verteidigung: k.dB },
    zusatz: B ? [...(k.uz ? ['Unterzahl'] : []), ...drohung(d)] : [`Siegchance ${Math.round(winP(n - 1, G.armies[d]!) * 100)} %`],
  };
}

/** Quellen als Text: „Steinvolk +1, Berge +1, Hauptstadt +1“. Der Grundwert teilt sich in Volk und Beförderungen. */
function quellen(mods: RollMod[], s: 'a' | 'd'): string {
  const v = volkOf(S.run!.volk), vb = v.stats[s === 'a' ? 'angriff' : 'verteidigung'];
  return mods
    .filter((m) => m.s === s && m.q !== OBERGRENZE)
    .flatMap((m): RollMod[] => (m.q === 'Grundwert' ? [{ s, q: v.name, v: vb }, { s, q: 'Beförderungen', v: m.v! - vb }].filter((x) => x.v) as RollMod[] : [m]))
    .map((m) => (m.v ? `${m.q.replace(` (${v.name})`, '')} ${sg(m.v)}` : m.q))
    .join(', ');
}

/** Zeilen der Info-Karte: Verteidigung und Angriff von Gebiet t mit ihren Quellen */
export function boniZeilen(t: number): string[] {
  const G = S.G!, a = G.sel, out: string[] = [], zeile = (kopf: string, k: number, mods: RollMod[], s: 'a' | 'd') => {
    const q = quellen(mods, s);
    if (k || q) out.push(`${kopf} ${sg(k)}${q ? `: ${q}` : ''}`);
  };
  if (G.owner[t] === ME) {
    const v = defBoni(t), ziel = a === t && G.phase === 'attack' ? G.tgt : -1, k = kampfBoni(t, ziel);
    // Mehr als die Obergrenze: „Verteidigung 5, höchstens 3 wirken“
    const max = v.summe + (v.mods.find((m) => m.q === OBERGRENZE)?.v ?? 0);
    if (v.summe > max) out.push(`Verteidigung ${v.summe}, höchstens ${max} ${max === 1 ? 'wirkt' : 'wirken'}${max < DEF_MAX ? ' mit einem Würfel' : ''}: ${quellen(v.mods, 'd')}`);
    else zeile('Verteidigung', v.dB, v.mods, 'd');
    zeile('Angriff', k.aB + k.top + k.all, k.mods, 'a');
    return out;
  }
  if (G.phase === 'attack' && G.tgt === t && a >= 0) {
    const k = kampfBoni(a, t);
    zeile(`Dein Angriff von ${S.P!.T[a]!.name}`, k.aB + k.top + k.all, k.mods, 'a');
  }
  if (istThron(t) || sturmDef(t)) zeile('Verteidigung', defBoni(t).dB, defBoni(t).mods, 'd');
  if (isFaction(G.owner[t]!) || G.owner[t] === G.battle!.boss) {
    const k = kampfBoni(t, -1);
    zeile('Angriff', k.aB, k.mods, 'a');
  }
  return out;
}
