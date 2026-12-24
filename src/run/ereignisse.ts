import { BOSS_EREIGNIS_ALLE, EVENT_BUDGET_FROM, EVENT_REST, UNREST_FROM_ROUND, UNREST_ROUNDS } from './data.ts';
import type { Roll } from '../types.ts';
import type { EreignisArt, Termin } from './types.ts';

/* ---------- Kronenfeldzug: gemeinsamer Zeitplan für Wellen und Unruhe, und die Chance, eine Welle abzuwehren ---------- */

/** So viele Ereignisse hat Gefecht n höchstens */
export const eventBudget = (n: number) => EVENT_BUDGET_FROM.filter((f) => n >= f).length;
/** Späteste Runde für eine Ankündigung: danach bleiben dir noch EVENT_REST Züge */
export const letzteAnsage = (limit: number) => (limit ? Math.max(0, limit - EVENT_REST) : Infinity);

/** Passen die Termine zusammen? Höchstens einer je Runde, nie Wellen in zwei Runden hintereinander, nie zwei Unruhen zugleich. */
export function planGueltig(L: Termin[]) {
  return L.every((x, i) => {
    if (x.k === 'unruhe' && x.r < UNREST_FROM_ROUND) return false;
    return L.slice(i + 1).every((y) => x.r !== y.r && (x.k !== y.k || Math.abs(x.r - y.r) >= (x.k === 'welle' ? 2 : UNREST_ROUNDS)));
  });
}

/** Alle gültigen Zeitpläne mit genau k Ereignissen in den Runden 1 bis bis */
function plaene(k: number, bis: number, ab = 1): Termin[][] {
  if (!k) return [[]];
  const out: Termin[][] = [];
  for (let r = ab; r <= bis; r++) for (const art of ['welle', 'unruhe'] as EreignisArt[]) for (const rest of plaene(k - 1, bis, r + 1)) out.push([{ r, k: art }, ...rest]);
  return out.filter(planGueltig);
}

/** Ohne Zuglimit: das nächste Ereignis, BOSS_EREIGNIS_ALLE Runden nach dem letzten */
export function naechsterTermin(letzter: number, r: () => number): Termin {
  const n = letzter + BOSS_EREIGNIS_ALLE;
  return { r: n, k: n >= UNREST_FROM_ROUND && r() < 0.5 ? 'unruhe' : 'welle' };
}

/** Zeitplan eines Gefechts auslosen. Ohne Zuglimit (0) nur das erste Ereignis, die weiteren folgen mit naechsterTermin. Lässt das Zuglimit zu wenig Platz, gibt es weniger Ereignisse. */
export function rollTermine(n: number, limit: number, r: () => number): Termin[] {
  if (!limit) return [naechsterTermin(1 + ((r() * BOSS_EREIGNIS_ALLE) | 0) - BOSS_EREIGNIS_ALLE, r)];
  for (let k = eventBudget(n); k > 0; k--) {
    const L = plaene(k, letzteAnsage(limit));
    if (L.length) return L[(r() * L.length) | 0]!;
  }
  return [];
}

/* ---------- Chance gegen eine Welle ---------- */

type Kampf = (ad: number[], dd: number[]) => Pick<Roll, 'la' | 'ld'>;

/** Alle Würfe mit n Würfeln, absteigend sortiert, mit ihrer Häufigkeit */
function wuerfe(n: number): [number[], number][] {
  const m = new Map<string, [number[], number]>();
  for (let i = 0; i < 6 ** n; i++) {
    const w = Array.from({ length: n }, (_, j) => 1 + (Math.floor(i / 6 ** j) % 6)).sort((x, y) => y - x), k = w.join(), h = m.get(k);
    if (h) h[1]++;
    else m.set(k, [w, 1]);
  }
  return [...m.values()];
}
const WURF: Record<number, ReturnType<typeof wuerfe>> = {};
const alle = (n: number) => (WURF[n] ??= wuerfe(n));

/**
 * Genaue Wahrscheinlichkeit, dass d Verteidiger gegen a Angreifer übrig bleiben, wenn bis zum Ende gewürfelt wird.
 * kampf wertet einen Wurf mit denselben Regeln wie das Gefecht aus, dn ist die Höchstzahl der Verteidigungswürfel.
 */
export function halteChance(a: number, d: number, dn: number, kampf: Kampf): number {
  const stufe: Record<string, [number, number, number][]> = {}, memo = new Map<number, number>();
  /** Verluste eines Wurfs mit an gegen vn Würfel und ihre Wahrscheinlichkeit */
  const verluste = (an: number, vn: number) =>
    (stufe[`${an}-${vn}`] ??= (() => {
      const z: Record<string, number> = {}, N = 6 ** (an + vn);
      for (const [ad, x] of alle(an)) for (const [dd, y] of alle(vn)) {
        const r = kampf(ad, dd), k = `${r.la},${r.ld}`;
        z[k] = (z[k] ?? 0) + (x * y) / N;
      }
      return Object.entries(z).map(([k, p]) => [...k.split(',').map(Number), p] as [number, number, number]);
    })());
  const p = (x: number, y: number): number => {
    if (y <= 0) return 0;
    if (x <= 0) return 1;
    const k = x * 1000 + y, v = memo.get(k);
    if (v !== undefined) return v;
    const s = verluste(Math.min(3, x), Math.min(dn, y)).reduce((sum, [la, ld, q]) => sum + q * p(x - la, y - ld), 0);
    memo.set(k, s);
    return s;
  };
  return p(a, d);
}

/** Anteil als Text; 0 % und 100 % nur, wenn es sicher ist */
export const prozent = (p: number) => (p > 0 && p < 0.01 ? 'unter 1 %' : `${p < 1 ? Math.min(99, Math.round(p * 100)) : 100} %`);
