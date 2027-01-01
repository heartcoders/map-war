import { autoRegions } from '../core/analysis.ts';
import { detectInto } from '../core/project.ts';
import { genWorld } from '../core/worldgen.ts';
import { S, alive, opt, regMembers } from '../state.ts';
import type { Project } from '../types.ts';
import { rng, shuffle } from '../util.ts';
import { FACTION_NAMES, KARTEN_MAX, REGION_ANTEIL_MAX, REGION_FEHLT_MIN, TWO_FACTIONS_FROM, actOf, isBoss } from './data.ts';
import { gegner, type Aufstellung } from './aufstellung.ts';
import type { RegionGoal, Run, Terrain } from './types.ts';

/* ---------- Kronenfeldzug: frische Karte für jedes Gefecht ---------- */

export const MAP_MIN = 12;
export const MAP_MAX = 20;

/**
 * Zufällige Insel mit 12–20 Gebieten in 2–3 Regionen.
 * Setzt S.P auf die neue Karte (die Analyse arbeitet auf S.P).
 */
export function battleMap(seed: number, name: string): Project {
  let best: Project | null = null;
  for (let k = 0; k < 6; k++) {
    const r = rng(seed + k * 7919), cells = MAP_MIN + Math.floor(r() * (MAP_MAX - MAP_MIN + 1)), w = genWorld(seed + k * 7919, cells, 1000, 690);
    const P: Project = { name, W: w.W, H: w.H, img: '', px: w.px, lab: null, T: [], R: [], add: [], del: [], links: [], adj: [], gen: true };
    S.P = P;
    const t0 = opt.target, n0 = opt.nreg;
    opt.target = cells;
    try {
      detectInto(P);
    } finally {
      opt.target = t0;
      opt.nreg = n0;
    }
    const n = alive().length;
    autoRegions(n >= 16 ? 3 : 2);
    best = P;
    if (n >= MAP_MIN && n <= MAP_MAX) break;
  }
  S.P = best;
  return best!;
}

/** Gebiete, die an Wasser grenzen (Kartenrand der Insel). */
export function coastOf(P: Project): boolean[] {
  const { W, H } = P, lab = P.lab!, cnt = new Int32Array(P.T.length);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, l = lab[i]!;
      if (l >= 0 && (lab[i - 1]! < 0 || lab[i + 1]! < 0 || lab[i - W]! < 0 || lab[i + W]! < 0)) cnt[l]!++;
    }
  return P.T.map((t, i) => !t.dead && cnt[i]! >= 6);
}

/** Woher neue Karten kommen; die Simulation merkt sie sich hier, weil eine Karte nur vom Seed abhängt */
export const karten = {
  neu(seed: number, name: string) {
    const P = battleMap(seed, name);
    return { P, coast: coastOf(P) };
  },
};

/** Gelände je Gebiet: Berge, Wald oder Flachland. */
export function terrainOf(P: Project, seed: number): Terrain[] {
  const r = rng(seed ^ 0x5bd1e995);
  return P.T.map(() => {
    const x = r();
    return x < 0.3 ? 'berg' : x < 0.6 ? 'wald' : 'flach';
  });
}

export const TERRAIN_NAMES: Record<Terrain, string> = { flach: 'Flachland', wald: 'Wald', berg: 'Berge' };

/** Abstand in Schritten von s zu allen Gebieten (über alle Verbindungen). */
export function distFrom(P: Project, s: number): number[] {
  const d = P.T.map(() => Infinity), q = [s];
  d[s] = 0;
  for (let h = 0; h < q.length; h++) {
    const a = q[h]!;
    for (const b of P.adj[a]!)
      if (d[b] === Infinity) {
        d[b] = d[a]! + 1;
        q.push(b);
      }
  }
  return d;
}

/** Seed der Karte des aktuellen oder nächsten Gefechts; k: so oft wurde schon eine neue gezogen */
export const battleSeed = (run: Run, k = 0) => (run.seed + run.n * 104729 + k * 15485863) >>> 0;

/** Karte eines Gefechts; r ist der Zufall, mit dem die Aufstellung weiterrechnet, start das Ergebnis davon, versuch zählt verworfene Karten davor */
export interface Layout {
  P: Project;
  r: () => number;
  seed: number;
  ids: number[];
  coast: boolean[];
  nFac: number;
  names: string[];
  style: number[];
  capital: number;
  mine: number[];
  /** Steht fest, sobald die Karte gewählt ist */
  start?: Aufstellung;
  versuch: number;
}

/** Karte und Startaufstellung von Gefecht n: Vorschau und Gefecht rechnen beide hiermit, also mit demselben Ergebnis. Geht auf einer Karte keine faire Aufstellung, kommt die nächste. */
function makeLayout(run: Run): Layout {
  for (let k = 0; ; k++) {
    const L = zieheKarte(run, k), start = gegner(run, L);
    if (start) return { ...L, start };
    if (k >= KARTEN_MAX) throw new Error(`Keine faire Aufstellung für Seed ${run.seed}, Gefecht ${run.n}`);
  }
}

/** Karte mit deinem Startland */
function zieheKarte(run: Run, k: number): Layout {
  const n = run.n, seed = battleSeed(run, k), r = rng(seed), boss = isBoss(n, run.length), { P, coast } = karten.neu(seed, `Gefecht ${n}`);
  S.P = P;
  const ids = alive(), nFac = boss ? 1 : n < TWO_FACTIONS_FROM ? 1 : 2, names = shuffle(FACTION_NAMES.slice(), r);
  // Würfelstil je Computer-Gegner: Fraktionen, Horde, Freie Lande, Boss
  const style = Array.from({ length: nFac + 2 + (boss ? 1 : 0) }, () => (r() * 5) | 0);
  // Hauptstadt: möglichst im Inland und gut vernetzt
  const inland = ids.filter((t) => !coast[t]), pool = inland.length ? inland : ids;
  pool.sort((a, b) => P.adj[b]!.length - P.adj[a]!.length);
  const capital = pool[Math.min(pool.length - 1, (r() * Math.min(3, pool.length)) | 0)]!;
  const mine = [capital, ...shuffle(P.adj[capital]!.filter((t) => ids.includes(t)), r).slice(0, 2)];
  return { P, r, seed, ids, coast, nFac, names, style, capital, mine, versuch: k };
}

/** Aufstellung aus der Vorschau, damit das Gefecht die Karte nicht noch einmal berechnen muss */
let ready: { key: string; L: Layout } | null = null;
const layoutKey = (run: Run) => `${run.seed}:${run.n}:${run.length}:${run.bosses[actOf(run.n, run.length)] ?? ''}`;

/** Karte und Aufstellung für den Beginn des Gefechts; setzt S.P. */
export function battleLayout(run: Run) {
  const L = ready?.key === layoutKey(run) ? ready.L : makeLayout(run);
  ready = null;
  S.P = L.P;
  return L;
}

/**
 * Zielregion auf der Karte S.P: die mit den wenigsten Gebieten, die dir noch fehlen, bei Gleichstand die mit deinem größeren Anteil.
 * Sie muss verdient sein: Dir gehört höchstens REGION_ANTEIL_MAX davon, und mindestens REGION_FEHLT_MIN Gebiete fehlen; sonst undefined.
 * alt: jede Region ist recht, für alte Spielstände ohne festes Ziel.
 */
export function pickRegion(mine: number[], alt = false): RegionGoal | undefined {
  const P = S.P!, own = (m: number[]) => m.filter((t) => mine.includes(t)).length;
  const L = P.R.map((_, i) => ({ i, m: regMembers(i) })).filter((x) => x.m.length && (alt || (own(x.m) / x.m.length <= REGION_ANTEIL_MAX && x.m.length - own(x.m) >= REGION_FEHLT_MIN)));
  L.sort((a, b) => (a.m.length - own(a.m)) - (b.m.length - own(b.m)) || own(b.m) / b.m.length - own(a.m) / a.m.length || a.i - b.i);
  const g = L[0];
  return g && { i: g.i, name: P.R[g.i]!.name, bonus: P.R[g.i]!.bonus, gebiete: g.m.map((t) => P.T[t]!.name), own: own(g.m) };
}

/** Mit der Karte des nächsten Gefechts rechnen; die gerade gezeigte Karte bleibt, wie sie ist. */
export function layoutOf<T>(run: Run, f: (L: Layout) => T): T {
  const P = S.P, nameR = S.nameR;
  try {
    if (ready?.key !== layoutKey(run)) ready = { key: layoutKey(run), L: makeLayout(run) };
    S.P = ready.L.P;
    return f(ready.L);
  } finally {
    S.P = P;
    S.nameR = nameR;
  }
}

/** Zielregion des nächsten Gefechts vorab berechnen */
export const previewRegion = (run: Run, alt = false): RegionGoal | undefined => layoutOf(run, (L) => pickRegion(L.mine, alt));
