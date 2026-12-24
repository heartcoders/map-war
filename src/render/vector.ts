import { besitzerSicht } from '../run/boss.ts';
import { playerColor, targetSet } from '../game/rules.ts';
import { S, flags, isGame, regionView, view } from '../state.ts';
import { hex, mixc, type RGB } from '../util.ts';
import { R } from './ctx.ts';

/* ---------- Vektorgrenzen ---------- */

type Loops = Map<number, number[][]>;

/** Umrisse aller Flächen mit gleicher id als geschlossene Eckpunktschleifen. */
export function traceLoops(ids: ArrayLike<number>): Loops {
  const { W, H } = S.P!, VW = W + 1, E = new Map<number, Map<number, number | number[]>>();
  const add = (g: number, a: number, b: number) => {
    let m = E.get(g);
    if (!m) {
      m = new Map();
      E.set(g, m);
    }
    const v = m.get(a);
    if (v === undefined) m.set(a, b);
    else if (typeof v === 'number') m.set(a, [v, b]);
    else v.push(b);
  };
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const g = ids[i]!;
      if (g < 0) continue;
      const k = y * VW + x;
      if (y === 0 || ids[i - W] !== g) add(g, k, k + 1);
      if (x === W - 1 || ids[i + 1] !== g) add(g, k + 1, k + 1 + VW);
      if (y === H - 1 || ids[i + W] !== g) add(g, k + 1 + VW, k + VW);
      if (x === 0 || ids[i - 1] !== g) add(g, k + VW, k);
    }
  const out: Loops = new Map();
  for (const [g, m] of E) {
    const loops: number[][] = [];
    for (const start of [...m.keys()]) {
      while (m.has(start)) {
        const loop: number[] = [];
        let a = start;
        for (;;) {
          const v = m.get(a);
          if (v === undefined) break;
          let b: number;
          if (typeof v === 'number') {
            b = v;
            m.delete(a);
          } else {
            b = v.pop()!;
            if (v.length === 1) m.set(a, v[0]!);
          }
          loop.push(a);
          a = b;
          if (a === start) break;
        }
        if (loop.length > 3) loops.push(loop);
      }
    }
    out.set(g, loops);
  }
  return out;
}

/** Schleifen geglättet (quadratische Kurven durch Kantenmitten) an einen Pfad hängen. */
export function addLoops(path: Path2D, loops: number[][]) {
  const VW = S.P!.W + 1;
  for (const lp of loops) {
    const n = lp.length, mx = new Float32Array(n), my = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = lp[i]!, b = lp[(i + 1) % n]!;
      mx[i] = ((a % VW) + (b % VW)) / 2;
      my[i] = (((a / VW) | 0) + ((b / VW) | 0)) / 2;
    }
    const qx: number[] = [], qy: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = (i + n - 1) % n, q = (i + 1) % n, ax = mx[i]! - mx[p]!, ay = my[i]! - my[p]!, bx = mx[q]! - mx[i]!, by = my[q]! - my[i]!;
      if (Math.abs(ax * by - ay * bx) > 1e-6 || ax * bx + ay * by < 0) {
        qx.push(mx[i]!);
        qy.push(my[i]!);
      }
    }
    const k = qx.length;
    if (k < 3) continue;
    path.moveTo((qx[k - 1]! + qx[0]!) / 2, (qy[k - 1]! + qy[0]!) / 2);
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k;
      path.quadraticCurveTo(qx[i]!, qy[i]!, (qx[i]! + qx[j]!) / 2, (qy[i]! + qy[j]!) / 2);
    }
    path.closePath();
  }
}

/** Farben der Ansicht „Regionen“: untereinander und von den meisten Wappenfarben klar verschieden */
const REGION_COLS: RGB[] = [[38, 170, 165], [205, 80, 150], [235, 150, 60], [125, 120, 215], [150, 190, 70]];

let VEC: { terr: Path2D[]; prov: Path2D; coast: Path2D } | null = null;
let realmP = new Map<number, Path2D>(), realmKey = '';

function ensureVec() {
  const P = S.P!, { W, H, T } = P, lab = P.lab!, N = W * H;
  if (flags.vecDirty || !VEC) {
    flags.vecDirty = false;
    const terr: Path2D[] = [], prov = new Path2D();
    for (const [t, loops] of traceLoops(lab)) {
      const p = new Path2D();
      addLoops(p, loops);
      terr[t] = p;
      prov.addPath(p);
    }
    const land = new Int8Array(N);
    for (let i = 0; i < N; i++) land[i] = lab[i]! < 0 ? -1 : 0;
    const coast = new Path2D();
    addLoops(coast, traceLoops(land).get(0) || []);
    VEC = { terr, prov, coast };
    realmKey = '';
  }
  const G = S.G, byReg = regionView(), game = isGame() && !byReg, key = byReg ? 'r' + T.map((t) => t.region).join() : game ? 'g' + T.map((_, t) => besitzerSicht(t)).join() : 'e' + T.map((t) => t.region).join();
  if (key !== realmKey) {
    realmKey = key;
    const realm = new Int16Array(T.length);
    for (let t = 0; t < T.length; t++) {
      const r = game ? besitzerSicht(t) : T[t]!.region;
      realm[t] = r == null ? -1 : r;
    }
    const ids = new Int16Array(N);
    for (let i = 0; i < N; i++) {
      const l = lab[i]!;
      ids[i] = l < 0 ? -1 : realm[l]!;
    }
    realmP = new Map();
    for (const [r, loops] of traceLoops(ids)) {
      const p = new Path2D();
      addLoops(p, loops);
      realmP.set(r, p);
    }
  }
  return VEC!;
}

let regP: Path2D[] = [], regKey = '', regFor: Int16Array | null = null;
/** Umrisse der Regionen und Flächen der Gebiete in Kartenkoordinaten (zwischengespeichert, ändern sich im Gefecht nicht). */
export function regionPaths() {
  const P = S.P!, lab = P.lab!, key = P.T.map((t) => t.region).join(), terr = ensureVec().terr;
  if (regFor !== lab || key !== regKey) {
    regFor = lab;
    regKey = key;
    regP = [];
    const ids = new Int16Array(lab.length);
    for (let i = 0; i < lab.length; i++) ids[i] = lab[i]! < 0 ? -1 : P.T[lab[i]!]!.region;
    for (const [r, loops] of traceLoops(ids)) addLoops((regP[r] = new Path2D()), loops);
  }
  return { reg: regP, terr };
}

/** Ausgewähltes Gebiet und Ziel (Partie oder Werkstatt). */
export function selPair(): [number, number] {
  const G = S.G;
  if (isGame()) return [G!.sel, G!.tgt];
  return [S.sel, S.pick >= 0 ? S.pick : S.paintT];
}

/** Farbe eines Reichs: Spieler in der Partie, Region in der Werkstatt und in der Ansicht „Regionen“. */
export function realmColor(r: number): RGB {
  const P = S.P!;
  if (regionView()) return REGION_COLS[r % REGION_COLS.length] ?? [150, 150, 150];
  if (isGame()) return hex(playerColor(r));
  return r >= 0 && P.R[r] ? hex(P.R[r]!.color) : [150, 150, 150];
}

export function drawVec() {
  const C = R.C, V = ensureVec(), byReg = regionView(), s = view.s, tg = targetSet(), [s1, s2] = selPair(), css = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  C.lineJoin = 'round';
  C.globalCompositeOperation = 'multiply';
  C.globalAlpha = 0.45;
  for (const [r, p] of realmP) {
    C.fillStyle = css(realmColor(r), 1);
    C.fill(p);
  }
  C.globalAlpha = 1;
  C.globalCompositeOperation = 'source-over';
  // Ansicht „Regionen“: kräftiger färben, damit das Gelände die Farben nicht verfälscht
  if (byReg)
    for (const [r, p] of realmP) {
      C.fillStyle = css(realmColor(r), 0.34);
      C.fill(p);
    }
  for (const t of tg)
    if (V.terr[t]) {
      C.fillStyle = 'rgba(255,246,214,.2)';
      C.fill(V.terr[t]!);
    }
  for (const t of [s1, s2])
    if (t >= 0 && V.terr[t]) {
      C.fillStyle = 'rgba(255,246,214,.3)';
      C.fill(V.terr[t]!);
    }
  C.strokeStyle = byReg ? 'rgba(22,15,8,.5)' : 'rgba(22,15,8,.24)';
  C.lineWidth = 1.1 / s;
  C.stroke(V.prov);
  const band = (Math.max(2.2, Math.min(5, 2.4 * s + 1.4)) * (byReg ? 1.25 : 1)) / s;
  for (const [r, p] of realmP) {
    const c = realmColor(r), li = mixc(c, 0.35, 255), dk = mixc(c, 0.18, 0);
    C.save();
    C.clip(p);
    C.strokeStyle = css(li, 0.14);
    C.lineWidth = band * 6;
    C.stroke(p);
    C.strokeStyle = css(li, 0.22);
    C.lineWidth = band * 3.6;
    C.stroke(p);
    C.strokeStyle = css(dk, 0.96);
    C.lineWidth = band * 2;
    C.stroke(p);
    C.restore();
  }
  C.strokeStyle = 'rgba(18,12,6,.75)';
  C.lineWidth = 1.3 / s;
  C.stroke(V.coast);
  for (const t of [s1, s2])
    if (t >= 0 && V.terr[t]) {
      C.strokeStyle = 'rgba(20,12,6,.9)';
      C.lineWidth = 4.6 / s;
      C.stroke(V.terr[t]!);
      C.strokeStyle = '#fff';
      C.lineWidth = 2.4 / s;
      // Angreifer mit durchgezogenem, Ziel mit gestricheltem Rand
      if (t === s2 && isGame()) C.setLineDash([9 / s, 6 / s]);
      C.stroke(V.terr[t]!);
      C.setLineDash([]);
    }
}
