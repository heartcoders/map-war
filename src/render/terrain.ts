import { DEMO_NAME } from '../core/project.ts';
import type { Project } from '../types.ts';
import { canvas } from '../util.ts';
import { R } from './ctx.ts';
import { NP, fb, nh, sst, vno } from './noise.ts';

/* ---------- Gemaltes Gelände für das Krone-Design ---------- */

export function buildTerrain(P: Project, out: HTMLCanvasElement) {
  const { W, H } = P, lab = P.lab!, px = P.px!, N = W * H, gen = !!P.gen || P.name === DEMO_NAME;
  out.width = W;
  out.height = H;
  const g = out.getContext('2d')!, im = g.createImageData(W, H), o = im.data;
  const cd = new Uint8Array(N).fill(60), q = new Int32Array(N);
  let h = 0, e = 0;
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const L = lab[i]! >= 0;
      if ((x > 0 && lab[i - 1]! >= 0 !== L) || (x < W - 1 && lab[i + 1]! >= 0 !== L) || (y > 0 && lab[i - W]! >= 0 !== L) || (y < H - 1 && lab[i + W]! >= 0 !== L)) {
        cd[i] = 1;
        q[e++] = i;
      }
    }
  while (h < e) {
    const p = q[h++]!, v = cd[p]! + 1;
    if (v > 44) continue;
    const x = p % W;
    if (x > 0 && cd[p - 1]! > v) { cd[p - 1] = v; q[e++] = p - 1; }
    if (x < W - 1 && cd[p + 1]! > v) { cd[p + 1] = v; q[e++] = p + 1; }
    if (p >= W && cd[p - W]! > v) { cd[p - W] = v; q[e++] = p - W; }
    if (p < N - W && cd[p + W]! > v) { cd[p + W] = v; q[e++] = p + W; }
  }
  const el = new Float32Array(N), mt = new Float32Array(N);
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++)
      if (lab[i]! >= 0) {
        const b = fb(x / 95 + 3.1, y / 95 + 7.7, 4) * (0.55 + 0.45 * Math.min(1, cd[i]! / 22)), m = sst(0.5, 0.66, b);
        mt[i] = m;
        el[i] = b + m * (1 - Math.abs(2 * vno(x / 11, y / 11) - 1)) * 0.22 + 0.012 * vno(x / 5, y / 5);
      }
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const j = i * 4;
      let r: number, gg: number, bb: number;
      if (lab[i]! >= 0) {
        const dz = x > 0 && x < W - 1 && y > 0 && y < H - 1 && lab[i + 1]! >= 0 && lab[i - 1]! >= 0 && lab[i + W]! >= 0 && lab[i - W]! >= 0 ? el[i + 1]! - el[i - 1]! + (el[i + W]! - el[i - W]!) : 0;
        let sh = 1 + Math.max(-0.4, Math.min(0.4, dz * 14));
        if (gen) {
          const mo = fb(x / 75 + 40, y / 75 + 11, 3), m = mt[i]!, b = el[i]!, k = sst(0.34, 0.56, mo);
          r = 182 + (138 - 182) * k;
          gg = 166 + (152 - 166) * k;
          bb = 108 + (90 - 108) * k;
          const f = sst(0.5, 0.62, mo) * (1 - m);
          if (f > 0) {
            const sp = 0.78 + 0.44 * vno(x / 2.3, y / 2.3);
            r += (66 * sp - r) * f;
            gg += (98 * sp - gg) * f;
            bb += (56 * sp - bb) * f;
          }
          const hf = sst(0.4, 0.54, b) * 0.7;
          r += (156 - r) * hf;
          gg += (132 - gg) * hf;
          bb += (90 - bb) * hf;
          r += (126 - r) * m;
          gg += (116 - gg) * m;
          bb += (106 - bb) * m;
          const sn = sst(0.78, 0.9, b);
          r += (228 - r) * sn;
          gg += (224 - gg) * sn;
          bb += (212 - bb) * sn;
          if (cd[i]! < 5) {
            const s = ((5 - cd[i]!) / 5) * 0.6;
            r += (206 - r) * s;
            gg += (190 - gg) * s;
            bb += (142 - bb) * s;
          }
        } else {
          r = px[j]!;
          gg = px[j + 1]!;
          bb = px[j + 2]!;
          sh = 1 + (sh - 1) * 0.7;
        }
        const gr = sh * (0.95 + 0.1 * nh(x, y));
        r *= gr;
        gg *= gr;
        bb *= gr;
      } else {
        const c = cd[i]!, k = Math.pow(Math.min(c, 44) / 44, 0.6);
        r = 46 + (15 - 46) * k;
        gg = 96 + (40 - 96) * k;
        bb = 96 + (50 - 96) * k;
        if (c < 34 && c % 8 === 4 && vno(x / 7, y / 7) > 0.3) {
          const a = (1 - c / 34) * 30;
          r += a;
          gg += a;
          bb += a;
        } else if (Math.sin(y * 0.8 + fb(x / 45, y / 45, 2) * 16) > 0.94) {
          r += 7;
          gg += 9;
          bb += 9;
        }
        const gr = 0.96 + 0.08 * nh(x, y);
        r *= gr;
        gg *= gr;
        bb *= gr;
        if (!gen) {
          r = px[j]! * 0.3 + r * 0.7;
          gg = px[j + 1]! * 0.3 + gg * 0.7;
          bb = px[j + 2]! * 0.3 + bb * 0.7;
        }
      }
      o[j] = r;
      o[j + 1] = gg;
      o[j + 2] = bb;
      o[j + 3] = 255;
    }
  g.putImageData(im, 0, 0);
}

let detPat: CanvasPattern | null = null;
/** Papierstruktur über die ganze Karte legen. */
export function drawDetail(P: Project) {
  const C = R.C;
  if (!detPat) {
    const n = 256, c = canvas(n, n), g = c.getContext('2d')!, im = g.createImageData(n, n), d = im.data, bp = new Float32Array(n * n);
    const vp = (x: number, y: number, cell: number) => {
      const p = n / cell, X = x / cell, Y = y / cell, xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf),
        h = (a: number, b: number) => NP[((((a % p) + p) % p) * 7919 + (((b % p) + p) % p) * 104729) & 4095]!,
        a = h(xi, yi), b = h(xi + 1, yi), c2 = h(xi, yi + 1), e = h(xi + 1, yi + 1);
      return a + (b - a) * u + (c2 - a) * v + (a - b - c2 + e) * u * v;
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bp[y * n + x] = vp(x, y, 16) * 0.5 + vp(x, y, 8) * 0.32 + vp(x, y, 4) * 0.18;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = bp[((y + 1) % n) * n + ((x + 1) % n)]!, b = bp[((y + n - 1) % n) * n + ((x + n - 1) % n)]!,
          v = Math.max(168, Math.min(255, 226 + (a - b) * 230 + (NP[(x * 31 + y * 977) & 4095]! - 0.5) * 26)), j = (y * n + x) * 4;
        d[j] = v;
        d[j + 1] = v * 0.985;
        d[j + 2] = v * 0.95;
        d[j + 3] = 255;
      }
    g.putImageData(im, 0, 0);
    detPat = C.createPattern(c, 'repeat');
    try {
      detPat!.setTransform(new DOMMatrix().scale(0.5));
    } catch {
      /* ältere Browser */
    }
  }
  C.globalCompositeOperation = 'multiply';
  C.fillStyle = detPat!;
  C.fillRect(0, 0, P.W, P.H);
  C.globalCompositeOperation = 'source-over';
}
