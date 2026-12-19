import { bus, redraw } from '../bus.ts';
import { S, alive, flags, opt } from '../state.ts';
import { RCOL, RSUF, SY1, SY2, clamp, key, keyA, keyB, pickOf } from '../util.ts';
import type { Link, LinkType, Project } from '../types.ts';

/* ---------- Karten-Analyse: Flächen, Beschriftung, Nachbarschaft, Regionen ---------- */

const D4 = (W: number) => [-1, 1, -W, W];
const out = (k: number, p: number, x: number, W: number, N: number) =>
  (k === 0 && x === 0) || (k === 1 && x === W - 1) || (k === 2 && p < W) || (k === 3 && p >= N - W);

export function computeInfo(P: Project = S.P!) {
  const prevLand = P.landN, bb = [1e9, 1e9, -1, -1];
  P.bb = bb;
  const { W, H, T } = P, lab = P.lab!, N = W * H, n = T.length, d = new Int16Array(N), q = new Int32Array(N), D = D4(W);
  let h = 0, t = 0;
  const ar = new Float64Array(n), sx = new Float64Array(n), sy = new Float64Array(n);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, l = lab[i]!;
      if (l < 0) {
        d[i] = -1;
        continue;
      }
      ar[l]!++;
      sx[l]! += x;
      sy[l]! += y;
      if (x < bb[0]!) bb[0] = x;
      if (x > bb[2]!) bb[2] = x;
      if (y < bb[1]!) bb[1] = y;
      if (y > bb[3]!) bb[3] = y;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || lab[i - 1] !== l || lab[i + 1] !== l || lab[i - W] !== l || lab[i + W] !== l) {
        d[i] = 1;
        q[t++] = i;
      } else d[i] = 0;
    }
  while (h < t) {
    const p = q[h++]!, x = p % W;
    for (let k = 0; k < 4; k++) {
      if (out(k, p, x, W, N)) continue;
      const v = p + D[k]!;
      if (d[v] === 0) {
        d[v] = d[p]! + 1;
        q[t++] = v;
      }
    }
  }
  P.dist = d;
  const best = new Int32Array(n).fill(-1), bd = new Int16Array(n);
  for (let i = 0; i < N; i++) {
    const l = lab[i]!;
    if (l >= 0 && d[i]! > bd[l]!) {
      bd[l] = d[i]!;
      best[l] = i;
    }
  }
  T.forEach((tt, l) => {
    tt.area = ar[l]!;
    tt.dead = !ar[l];
    if (ar[l]) {
      tt.cx = sx[l]! / ar[l]!;
      tt.cy = sy[l]! / ar[l]!;
      tt.lx = (best[l]! % W) + 0.5;
      tt.ly = ((best[l]! / W) | 0) + 0.5;
      tt.r = bd[l]!;
    }
  });
  P.landN = ar.reduce((a, b) => a + b, 0);
  if (prevLand !== P.landN) flags.baseStale = true;
  computePaths(P);
  flags.namesDirty = true;
  flags.vecDirty = true;
}

/** Bogen entlang der Hauptachse jedes Gebiets, für geschwungene Namen. */
export function computePaths(P: Project) {
  const { W, H, T } = P, lab = P.lab!, n = T.length, cx = new Float32Array(n), cy = new Float32Array(n), sxx = new Float64Array(n), syy = new Float64Array(n), sxy = new Float64Array(n);
  for (let l = 0; l < n; l++) {
    cx[l] = T[l]!.cx || 0;
    cy[l] = T[l]!.cy || 0;
  }
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const l = lab[i]!;
      if (l < 0) continue;
      const dx = x - cx[l]!, dy = y - cy[l]!;
      sxx[l]! += dx * dx;
      syy[l]! += dy * dy;
      sxy[l]! += dx * dy;
    }
  const ux = new Float32Array(n), uy = new Float32Array(n), sg = new Float32Array(n), bx = new Float64Array(n * 3), by = new Float64Array(n * 3), bn = new Float64Array(n * 3);
  for (let l = 0; l < n; l++) {
    const a = T[l]!.area;
    if (!a) continue;
    const xx = sxx[l]! / a, yy = syy[l]! / a, xy = sxy[l]! / a, k = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy), l1 = (xx + yy) / 2 + k, l2 = (xx + yy) / 2 - k;
    if (l2 / l1 > 0.55) {
      ux[l] = 1;
      uy[l] = 0;
      sg[l] = Math.sqrt(xx);
    } else {
      const th = 0.5 * Math.atan2(2 * xy, xx - yy);
      let c = Math.cos(th), s = Math.sin(th);
      if (c < 0) {
        c = -c;
        s = -s;
      }
      ux[l] = c;
      uy[l] = s;
      sg[l] = Math.sqrt(l1);
    }
  }
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const l = lab[i]!;
      if (l < 0) continue;
      const p = (x - cx[l]!) * ux[l]! + (y - cy[l]!) * uy[l]!, b = l * 3 + (p < -0.58 * sg[l]! ? 0 : p > 0.58 * sg[l]! ? 2 : 1);
      bx[b]! += x;
      by[b]! += y;
      bn[b]!++;
    }
  for (let l = 0; l < n; l++) {
    const t = T[l]!;
    if (!t.area) {
      t.path = null;
      continue;
    }
    const c = (k: number, fx: number, fy: number) => (bn[l * 3 + k]! > 4 ? [bx[l * 3 + k]! / bn[l * 3 + k]!, by[l * 3 + k]! / bn[l * 3 + k]!] : [fx, fy]) as [number, number];
    const p1 = c(1, cx[l]!, cy[l]!),
      a = c(0, p1[0] - ux[l]! * sg[l]! * 1.1, p1[1] - uy[l]! * sg[l]! * 1.1),
      b = c(2, p1[0] + ux[l]! * sg[l]! * 1.1, p1[1] + uy[l]! * sg[l]! * 1.1),
      E = 1.32,
      p0 = [p1[0] + (a[0] - p1[0]) * E, p1[1] + (a[1] - p1[1]) * E] as const,
      p2 = [p1[0] + (b[0] - p1[0]) * E, p1[1] + (b[1] - p1[1]) * E] as const;
    t.path = [p0[0], p0[1], 2 * p1[0] - (p0[0] + p2[0]) / 2, 2 * p1[1] - (p0[1] + p2[1]) / 2, p2[0], p2[1]].map((v) => +v.toFixed(1));
    t.plen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  }
}

/** Land-, See- und manuelle Verbindungen; sorgt dafür, dass alles erreichbar ist. */
export function computeAdj(P: Project = S.P!) {
  const { W, H, T } = P, lab = P.lab!, N = W * H, n = T.length, D = D4(W), cnt = new Map<number, number>();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, a = lab[i]!;
      if (a < 0) continue;
      if (x < W - 1) {
        const b = lab[i + 1]!;
        if (b >= 0 && b !== a) {
          const k = key(a, b);
          cnt.set(k, (cnt.get(k) || 0) + 1);
        }
      }
      if (y < H - 1) {
        const b = lab[i + W]!;
        if (b >= 0 && b !== a) {
          const k = key(a, b);
          cnt.set(k, (cnt.get(k) || 0) + 1);
        }
      }
    }
  const links = new Map<number, LinkType>();
  for (const [k, c] of cnt) if (c >= 2) links.set(k, 'land');
  const lim = Math.max(1, Math.round(((opt.sea / 100) * Math.max(W, H)) / 2)), o = new Int16Array(N).fill(-1), dd = new Uint16Array(N), q = new Int32Array(N);
  let h = 0, t = 0;
  const sea = (a: number, b: number) => {
    const k = key(a, b);
    if (!links.has(k)) links.set(k, 'sea');
  };
  if (opt.sea > 0) {
    for (let i = 0; i < N; i++) {
      if (lab[i]! >= 0) continue;
      const x = i % W;
      let f = -1;
      for (let k = 0; k < 4; k++) {
        if (out(k, i, x, W, N)) continue;
        const l = lab[i + D[k]!]!;
        if (l >= 0) {
          if (f < 0) f = l;
          else if (l !== f) sea(f, l);
        }
      }
      if (f >= 0) {
        o[i] = f;
        dd[i] = 1;
        q[t++] = i;
      }
    }
    while (h < t) {
      const p = q[h++]!, x = p % W;
      for (let k = 0; k < 4; k++) {
        if (out(k, p, x, W, N)) continue;
        const v = p + D[k]!;
        if (lab[v]! >= 0) continue;
        if (o[v]! < 0) {
          if (dd[p]! < lim) {
            o[v] = o[p]!;
            dd[v] = dd[p]! + 1;
            q[t++] = v;
          }
        } else if (o[v] !== o[p]) sea(o[v]!, o[p]!);
      }
    }
  }
  const ok = (k: number) => !!T[keyA(k)] && !!T[keyB(k)] && !T[keyA(k)]!.dead && !T[keyB(k)]!.dead;
  P.add = P.add.filter(ok);
  P.del = P.del.filter(ok);
  for (const k of P.del) links.delete(k);
  for (const k of P.add) if (!links.has(k)) links.set(k, 'man');
  // Zusammenhang sicherstellen
  const ids = P.T.map((tt, i) => (tt.dead ? -1 : i)).filter((i) => i >= 0);
  for (let guard = 0; guard < 200 && ids.length > 1; guard++) {
    const nb: number[][] = Array.from({ length: n }, () => []);
    for (const k of links.keys()) {
      const a = keyA(k), b = keyB(k);
      nb[a]!.push(b);
      nb[b]!.push(a);
    }
    const seen = new Set([ids[0]!]), st = [ids[0]!];
    while (st.length) {
      const a = st.pop()!;
      for (const b of nb[a]!)
        if (!seen.has(b)) {
          seen.add(b);
          st.push(b);
        }
    }
    if (seen.size >= ids.length) break;
    let bk = -1, bd = 1e18;
    for (const a of seen)
      for (const b of ids) {
        if (seen.has(b)) continue;
        const k = key(a, b);
        if (P.del.includes(k)) continue;
        const d = Math.hypot(T[a]!.lx - T[b]!.lx, T[a]!.ly - T[b]!.ly) - T[a]!.r - T[b]!.r;
        if (d < bd) {
          bd = d;
          bk = k;
        }
      }
    if (bk < 0) break;
    links.set(bk, 'sea');
  }
  P.links = [...links].map(([k, t]): Link => ({ a: keyA(k), b: keyB(k), t }));
  P.adj = Array.from({ length: n }, () => []);
  for (const l of P.links) {
    P.adj[l.a]!.push(l.b);
    P.adj[l.b]!.push(l.a);
  }
}

export function genName(region: boolean) {
  const P = S.P!, used = new Set(P.T.map((t) => t.name).concat(P.R.map((r) => r.name)));
  for (let k = 0; k < 80; k++) {
    const nm = pickOf(SY1, S.nameR) + (region ? pickOf(RSUF, S.nameR) : pickOf(SY2, S.nameR));
    if (!used.has(nm)) return nm;
  }
  return (region ? 'Region ' : 'Gebiet ') + (P.T.length + 1);
}

export function calcBonus() {
  const P = S.P!;
  P.R.forEach((r, i) => {
    if (r.fix) return;
    const mem = alive().filter((t) => P.T[t]!.region === i);
    const b = mem.filter((t) => P.adj[t]!.some((v) => P.T[v]!.region !== i)).length;
    r.bonus = mem.length ? Math.max(1, Math.round(mem.length * 0.35 + b * 0.45)) : 0;
  });
}

export function splitGroup(c: number[], k: number, nb: number[][]) {
  const cs = new Set(c), T = S.P!.T;
  let mx = 0, my = 0;
  for (const t of c) {
    mx += T[t]!.lx;
    my += T[t]!.ly;
  }
  mx /= c.length;
  my /= c.length;
  const seeds: number[] = [];
  let f = c[0]!, fd = -1;
  for (const t of c) {
    const d = (T[t]!.lx - mx) ** 2 + (T[t]!.ly - my) ** 2;
    if (d > fd) {
      fd = d;
      f = t;
    }
  }
  seeds.push(f);
  while (seeds.length < k) {
    let bt = -1, bd = -1;
    for (const t of c) {
      if (seeds.includes(t)) continue;
      let m = 1e18;
      for (const s of seeds) m = Math.min(m, (T[t]!.lx - T[s]!.lx) ** 2 + (T[t]!.ly - T[s]!.ly) ** 2);
      if (m > bd) {
        bd = m;
        bt = t;
      }
    }
    seeds.push(bt);
  }
  const g = new Map<number, number>(),
    groups = seeds.map((s, i) => {
      g.set(s, i);
      return [s];
    });
  let left = c.length - k;
  while (left > 0) {
    let prog = false;
    const ord = groups.map((_, i) => i).sort((a, b) => groups[a]!.length - groups[b]!.length);
    for (const i of ord) {
      let best = -1, bd = 1e18;
      const sd = T[seeds[i]!]!;
      for (const t of groups[i]!)
        for (const v of nb[t]!)
          if (cs.has(v) && !g.has(v)) {
            const d = (T[v]!.lx - sd.lx) ** 2 + (T[v]!.ly - sd.ly) ** 2;
            if (d < bd) {
              bd = d;
              best = v;
            }
          }
      if (best >= 0) {
        g.set(best, i);
        groups[i]!.push(best);
        left--;
        prog = true;
        break;
      }
    }
    if (!prog) break;
  }
  for (const t of c) if (!g.has(t)) groups[0]!.push(t);
  return groups;
}

export function autoRegions(M?: number) {
  const P = S.P!, ids = alive(), n = ids.length;
  if (!n) {
    P.R = [];
    return;
  }
  M = M || clamp(Math.round(n / 6.5), 2, 10);
  M = Math.min(M, Math.max(1, Math.floor(n / 2)));
  const ideal = n / M;
  const landN: number[][] = Array.from({ length: P.T.length }, () => []);
  for (const l of P.links)
    if (l.t === 'land') {
      landN[l.a]!.push(l.b);
      landN[l.b]!.push(l.a);
    }
  const seen = new Set<number>(), comps: number[][] = [];
  for (const s of ids) {
    if (seen.has(s)) continue;
    const c = [s];
    seen.add(s);
    for (let i = 0; i < c.length; i++)
      for (const v of landN[c[i]!]!)
        if (!seen.has(v)) {
          seen.add(v);
          c.push(v);
        }
    comps.push(c);
  }
  let groups: number[][] = [];
  for (const c of comps) {
    const k = Math.round(c.length / ideal);
    if (k >= 2) groups.push(...splitGroup(c, k, landN));
    else groups.push(c);
  }
  for (let guard = 0; guard < 500 && groups.length > 1; guard++) {
    groups.sort((a, b) => a.length - b.length);
    const g = groups[0]!;
    if (g.length >= ideal * 0.45 && groups.length <= M * 1.4) break;
    const gi = new Map<number, number>();
    groups.forEach((gg, i) => gg.forEach((t) => gi.set(t, i)));
    const cnt = new Map<number, number>();
    for (const t of g)
      for (const v of P.adj[t]!) {
        const j = gi.get(v);
        if (j !== undefined && j > 0) cnt.set(j, (cnt.get(j) || 0) + 1);
      }
    let bj = -1, bc = 0;
    for (const [j, c] of cnt)
      if (c > bc || (c === bc && groups[j]!.length < groups[bj]!.length)) {
        bc = c;
        bj = j;
      }
    if (bj < 0) break;
    groups[bj]!.push(...g);
    groups.splice(0, 1);
  }
  const ctr = (a: number[]) => a.reduce((s, t) => s + P.T[t]!.ly * 2 + P.T[t]!.lx, 0) / a.length;
  groups.sort((a, b) => ctr(a) - ctr(b));
  P.R = [];
  groups.forEach((g, i) => {
    P.R.push({ name: genName(true), color: RCOL[i % RCOL.length]!, bonus: 0, fix: false });
    g.forEach((t) => (P.T[t]!.region = i));
  });
  calcBonus();
}

/** Nach jeder Änderung an der Labelkarte: alles neu berechnen. */
export function afterEdit() {
  const P = S.P!;
  computeInfo();
  computeAdj();
  for (const t of alive()) {
    const tt = P.T[t]!;
    if (tt.region == null || tt.region < 0 || tt.region >= P.R.length) {
      const c = new Map<number, number>();
      for (const v of P.adj[t]!) {
        const r = P.T[v]!.region;
        if (r >= 0 && r < P.R.length) c.set(r, (c.get(r) || 0) + 1);
      }
      let br = 0, bc = -1;
      for (const [r, cc] of c)
        if (cc > bc) {
          bc = cc;
          br = r;
        }
      tt.region = br;
    }
  }
  if (!P.R.length) autoRegions(opt.nreg);
  calcBonus();
  redraw();
  bus.dock();
  bus.save();
}
