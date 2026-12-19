import { rng } from '../util.ts';

/* ---------- Bildverarbeitung: Gebiete aus einem Kartenbild erkennen ---------- */

export interface DetectOptions {
  target: number;
  tol: number;
  line: number;
  water: boolean;
}

/** true, wenn der Nachbar k (0 links, 1 rechts, 2 oben, 3 unten) außerhalb liegt */
const out = (k: number, p: number, x: number, W: number, N: number) =>
  (k === 0 && x === 0) || (k === 1 && x === W - 1) || (k === 2 && p < W) || (k === 3 && p >= N - W);

export function blur(a: Float32Array, W: number, H: number) {
  const t = new Float32Array(a.length);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) {
      const l = x > 0 ? a[o + x - 1]! : a[o + x]!, r = x < W - 1 ? a[o + x + 1]! : a[o + x]!;
      t[o + x] = (l + a[o + x]! + r) / 3;
    }
  }
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) {
      const u = y > 0 ? t[o + x - W]! : t[o + x]!, d = y < H - 1 ? t[o + x + W]! : t[o + x]!;
      a[o + x] = (u + t[o + x]! + d) / 3;
    }
  }
}

export function boxMean(a: Float32Array, W: number, H: number, r: number) {
  const W1 = W + 1, S = new Float64Array(W1 * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += a[y * W + x]!;
      S[(y + 1) * W1 + x + 1] = S[y * W1 + x + 1]! + row;
    }
  }
  const m = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      m[y * W + x] = (S[y1 * W1 + x1]! - S[y0 * W1 + x1]! - S[y1 * W1 + x0]! + S[y0 * W1 + x0]!) / ((y1 - y0) * (x1 - x0));
    }
  }
  return m;
}

type Labels = Int32Array | Int16Array;

/** Füllt freie Pixel von belegten Nachbarn aus (Breitensuche). */
export function grow(lab: Labels, W: number, H: number, isFree: (v: number) => boolean) {
  const N = W * H, q = new Int32Array(N), D = [-1, 1, -W, W];
  let h = 0, t = 0;
  for (let i = 0; i < N; i++) if (lab[i]! >= 0) q[t++] = i;
  while (h < t) {
    const p = q[h++]!, x = p % W;
    for (let k = 0; k < 4; k++) {
      if (out(k, p, x, W, N)) continue;
      const v = p + D[k]!;
      if (isFree(lab[v]!)) {
        lab[v] = lab[p]!;
        q[t++] = v;
      }
    }
  }
}

export function compact(lab: Labels) {
  let m = 0;
  const mp = new Map<number, number>();
  for (let i = 0; i < lab.length; i++) {
    const l = lab[i]!;
    if (l < 0) continue;
    let v = mp.get(l);
    if (v === undefined) {
      v = m++;
      mp.set(l, v);
    }
    lab[i] = v;
  }
  return m;
}

export function areas(lab: Labels, m: number) {
  const a = new Float64Array(m);
  for (let i = 0; i < lab.length; i++) if (lab[i]! >= 0) a[lab[i]!]!++;
  return a;
}

export function adjMaps(lab: Labels, W: number, H: number, m: number) {
  const adj = Array.from({ length: m }, () => new Map<number, number>());
  const inc = (a: number, b: number) => {
    adj[a]!.set(b, (adj[a]!.get(b) || 0) + 1);
    adj[b]!.set(a, (adj[b]!.get(a) || 0) + 1);
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, a = lab[i]!;
      if (a < 0) continue;
      if (x < W - 1) {
        const b = lab[i + 1]!;
        if (b >= 0 && b !== a) inc(a, b);
      }
      if (y < H - 1) {
        const b = lab[i + W]!;
        if (b >= 0 && b !== a) inc(a, b);
      }
    }
  return adj;
}

/** Behält pro Label nur das größte zusammenhängende Stück; Reste gehen an die Nachbarn. */
export function fixConn(lab: Labels, W: number, H: number, m: number) {
  const N = W * H, cid = new Int32Array(N).fill(-1), q = new Int32Array(N), D = [-1, 1, -W, W], csz: number[] = [], clab: number[] = [];
  let c = 0;
  for (let s = 0; s < N; s++) {
    const l = lab[s]!;
    if (l < 0 || cid[s]! >= 0) continue;
    let h = 0, t = 0;
    q[t++] = s;
    cid[s] = c;
    while (h < t) {
      const p = q[h++]!, x = p % W;
      for (let k = 0; k < 4; k++) {
        if (out(k, p, x, W, N)) continue;
        const v = p + D[k]!;
        if (lab[v] === l && cid[v]! < 0) {
          cid[v] = c;
          q[t++] = v;
        }
      }
    }
    csz.push(t);
    clab.push(l);
    c++;
  }
  const best = new Int32Array(m).fill(-1);
  for (let i = 0; i < c; i++) {
    const l = clab[i]!;
    if (best[l]! < 0 || csz[i]! > csz[best[l]!]!) best[l] = i;
  }
  let any = false;
  for (let i = 0; i < N; i++) {
    const l = lab[i]!;
    if (l >= 0 && best[l] !== cid[i]) {
      lab[i] = -2;
      any = true;
    }
  }
  if (any) {
    grow(lab, W, H, (v) => v === -2);
    for (let i = 0; i < N; i++) if (lab[i] === -2) lab[i] = -1;
  }
}

export function detect(px: ArrayLike<number>, W: number, H: number, o: DetectOptions): { lab: Int16Array; n: number } {
  const N = W * H, R = new Float32Array(N), Gr = new Float32Array(N), B = new Float32Array(N), A = new Uint8Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    R[i] = px[j]!;
    Gr[i] = px[j + 1]!;
    B[i] = px[j + 2]!;
    A[i] = px[j + 3]!;
  }
  blur(R, W, H);
  blur(Gr, W, H);
  blur(B, W, H);
  const L = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = 0.3 * R[i]! + 0.59 * Gr[i]! + 0.11 * B[i]!;
  const M = boxMean(L, W, H, Math.max(3, Math.round(Math.max(W, H) / 150)));
  const c = 64 - o.line * 0.52, bar = new Uint8Array(N), wat = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (A[i]! < 128) {
      wat[i] = 1;
      continue;
    }
    if (L[i]! < 26 || M[i]! - L[i]! > c) bar[i] = 1;
    else if (o.water && B[i]! > R[i]! + 14 && B[i]! > Gr[i]! - 8) wat[i] = 1;
  }
  // Regionen wachsen lassen
  const lab = new Int32Array(N).fill(-1), q = new Int32Array(N), D = [-1, 1, -W, W], t2 = o.tol * o.tol, l2 = (o.tol * 0.75) ** 2, area: number[] = [], isW: number[] = [];
  let n = 0;
  for (let s = 0; s < N; s++) {
    if (bar[s] || lab[s]! >= 0) continue;
    const w = wat[s]!;
    let h = 0, t = 0, sr = R[s]!, sg = Gr[s]!, sb = B[s]!, cn = 1;
    q[t++] = s;
    lab[s] = n;
    while (h < t) {
      const p = q[h++]!, x = p % W, mr = sr / cn, mg = sg / cn, mb = sb / cn;
      for (let k = 0; k < 4; k++) {
        if (out(k, p, x, W, N)) continue;
        const v = p + D[k]!;
        if (bar[v] || lab[v]! >= 0 || wat[v] !== w) continue;
        let a = R[v]! - mr, b = Gr[v]! - mg, e = B[v]! - mb;
        if (a * a + b * b + e * e > t2) continue;
        a = R[v]! - R[p]!;
        b = Gr[v]! - Gr[p]!;
        e = B[v]! - B[p]!;
        if (a * a + b * b + e * e > l2) continue;
        lab[v] = n;
        q[t++] = v;
        sr += R[v]!;
        sg += Gr[v]!;
        sb += B[v]!;
        cn++;
      }
    }
    area.push(cn);
    isW.push(w);
    n++;
  }
  const minA = Math.max(16, N * 0.0005);
  for (let i = 0; i < N; i++) {
    const l = lab[i]!;
    if (l >= 0 && area[l]! < minA) lab[i] = -1;
  }
  grow(lab, W, H, (v) => v === -1);
  for (let i = 0; i < N; i++) {
    const l = lab[i]!;
    if (l >= 0 && isW[l]) lab[i] = -1;
  }
  let m = compact(lab);
  if (!m) {
    for (let i = 0; i < N; i++) lab[i] = A[i]! < 128 ? -1 : 0;
    m = 1;
  }
  // Winzige Flächen verschmelzen
  let ar = areas(lab, m);
  const landA = ar.reduce((a, b) => a + b, 0), avg = landA / Math.max(2, o.target);
  const adj = adjMaps(lab, W, H, m), par = Int32Array.from({ length: m }, (_, i) => i), drop = new Uint8Array(m);
  const find = (a: number) => {
    while (par[a] !== a) a = par[a] = par[par[a]!]!;
    return a;
  };
  const order = [...Array(m).keys()].sort((a, b) => ar[a]! - ar[b]!);
  for (const a of order) {
    if (par[a] !== a || ar[a]! >= avg * 0.3) continue;
    let best = -1, bl = 0;
    for (const [b, l] of adj[a]!)
      if (l > bl) {
        bl = l;
        best = b;
      }
    if (best < 0) {
      if (ar[a]! < avg * 0.06) drop[a] = 1;
      continue;
    }
    par[a] = best;
    ar[best]! += ar[a]!;
    for (const [b, l] of adj[a]!) {
      if (b === best) continue;
      adj[best]!.set(b, (adj[best]!.get(b) || 0) + l);
      adj[b]!.delete(a);
      adj[b]!.set(best, (adj[b]!.get(best) || 0) + l);
    }
    adj[best]!.delete(a);
    adj[a] = new Map();
  }
  for (let i = 0; i < N; i++) {
    const l = lab[i]!;
    if (l < 0) continue;
    const r = find(l);
    lab[i] = drop[r] ? -1 : r;
  }
  m = compact(lab);
  ar = areas(lab, m);
  // Riesige Flächen teilen (k-Means auf Koordinaten)
  const off = new Int32Array(m + 1);
  for (let l = 0; l < m; l++) off[l + 1] = off[l]! + ar[l]!;
  const pos = off.slice(0, m), idx = new Int32Array(off[m]!);
  for (let i = 0; i < N; i++) {
    const l = lab[i]!;
    if (l >= 0) idx[pos[l]!++] = i;
  }
  const rr = rng(12345);
  let next = m;
  for (let l = 0; l < m; l++) {
    if (ar[l]! <= avg * 1.8) continue;
    const k = Math.min(14, Math.round(ar[l]! / avg));
    if (k < 2) continue;
    const pts = idx.subarray(off[l]!, off[l + 1]!), st = Math.max(1, Math.floor(pts.length / 3000)), sx: number[] = [], sy: number[] = [];
    for (let i = 0; i < pts.length; i += st) {
      sx.push(pts[i]! % W);
      sy.push((pts[i]! / W) | 0);
    }
    const cxs = [sx[0]!], cys = [sy[0]!];
    while (cxs.length < k) {
      let tot = 0;
      const dd = sx.map((x, i) => {
        let b = 1e18;
        for (let j = 0; j < cxs.length; j++) {
          const d = (x - cxs[j]!) ** 2 + (sy[i]! - cys[j]!) ** 2;
          if (d < b) b = d;
        }
        tot += b;
        return b;
      });
      let r = rr() * tot, ci = 0;
      for (; ci < dd.length - 1; ci++) {
        r -= dd[ci]!;
        if (r <= 0) break;
      }
      cxs.push(sx[ci]!);
      cys.push(sy[ci]!);
    }
    for (let it = 0; it < 12; it++) {
      const ax = new Float64Array(k), ay = new Float64Array(k), an = new Float64Array(k);
      for (let i = 0; i < sx.length; i++) {
        let b = 1e18, bj = 0;
        for (let j = 0; j < k; j++) {
          const d = (sx[i]! - cxs[j]!) ** 2 + (sy[i]! - cys[j]!) ** 2;
          if (d < b) {
            b = d;
            bj = j;
          }
        }
        ax[bj]! += sx[i]!;
        ay[bj]! += sy[i]!;
        an[bj]!++;
      }
      for (let j = 0; j < k; j++)
        if (an[j]) {
          cxs[j] = ax[j]! / an[j]!;
          cys[j] = ay[j]! / an[j]!;
        }
    }
    for (const p of pts) {
      const x = p % W, y = (p / W) | 0;
      let b = 1e18, bj = 0;
      for (let j = 0; j < k; j++) {
        const d = (x - cxs[j]!) ** 2 + (y - cys[j]!) ** 2;
        if (d < b) {
          b = d;
          bj = j;
        }
      }
      lab[p] = bj === 0 ? l : next + bj - 1;
    }
    next += k - 1;
  }
  m = next;
  fixConn(lab, W, H, m);
  m = compact(lab);
  return { lab: Int16Array.from(lab), n: m };
}

/** Lauflängen-Kodierung der Labelkarte für die Kartendatei. */
export function rle(a: ArrayLike<number>) {
  const o: number[] = [];
  let v = a[0]!, n = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === v) n++;
    else {
      o.push(v, n);
      v = a[i]!;
      n = 1;
    }
  }
  o.push(v, n);
  return o;
}

export function unrle(o: number[], N: number) {
  const a = new Int16Array(N).fill(-1);
  let p = 0;
  for (let i = 0; i < o.length; i += 2) {
    a.fill(o[i]!, p, p + o[i + 1]!);
    p += o[i + 1]!;
  }
  return a;
}
