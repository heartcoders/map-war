import { autoRegions } from '../core/analysis.ts';
import { detectInto } from '../core/project.ts';
import { genWorld } from '../core/worldgen.ts';
import { S, alive, opt } from '../state.ts';
import type { Project } from '../types.ts';
import { rng } from '../util.ts';
import type { Terrain } from './types.ts';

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
