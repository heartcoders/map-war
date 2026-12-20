import { rng } from '../util.ts';

/* ---------- Zufällige Welt als Pixelbild (ohne DOM, damit testbar) ---------- */

export interface World {
  W: number;
  H: number;
  /** RGBA-Pixel */
  px: Uint8ClampedArray;
  /** Mittelpunkte der Gebiete */
  sx: number[];
  sy: number[];
}

/**
 * Insel aus Rauschen, aufgeteilt in etwa `cells` Gebiete mit dunklen Grenzlinien.
 * Gleicher Seed ergibt dieselbe Welt.
 */
export function genWorld(seed: number, cells = 48, W = 1100, H = 760): World {
  const r = rng(seed >>> 0);
  const perm = new Float32Array(4096).map(() => r()), hs = (x: number, y: number) => perm[((x * 73856093) ^ (y * 19349663)) & 4095]!;
  const vn = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), a = hs(xi, yi), b = hs(xi + 1, yi), e = hs(xi, yi + 1), f = hs(xi + 1, yi + 1);
    return a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v;
  };
  const fbm = (x: number, y: number, oc = 5) => {
    let s = 0, a = 0.5, f = 1;
    for (let o = 0; o < oc; o++) {
      s += a * vn(x * f, y * f);
      a *= 0.5;
      f *= 2;
    }
    return s;
  };
  const land = new Uint8Array(W * H);
  let landN = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = x / W - 0.5, ny = y / H - 0.5, e = fbm(x / 190 + 3, y / 190 + 7) - (nx * nx * 1.4 + ny * ny * 1.6) * 1.1;
      if (e > 0.27) {
        land[y * W + x] = 1;
        landN++;
      }
    }
  // Mindestabstand so wählen, dass etwa `cells` Mittelpunkte auf die Landfläche passen
  const md = Math.max(40, Math.sqrt(landN / cells) * 0.82), md2 = md * md, sx: number[] = [], sy: number[] = [];
  for (let k = 0; k < 9000 && sx.length < cells; k++) {
    const x = (r() * W) | 0, y = (r() * H) | 0;
    if (!land[y * W + x]) continue;
    let ok = true;
    for (let j = 0; j < sx.length; j++)
      if ((sx[j]! - x) ** 2 + (sy[j]! - y) ** 2 < md2) {
        ok = false;
        break;
      }
    if (ok) {
      sx.push(x);
      sy.push(y);
    }
  }
  const cell = new Int16Array(W * H).fill(-1), wob = Math.min(90, md * 0.6);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!land[i]) continue;
      const px = x + (fbm(x / 70 + 11, y / 70, 3) - 0.5) * wob, py = y + (fbm(x / 70, y / 70 + 19, 3) - 0.5) * wob;
      let b = 1e18, bj = 0;
      for (let j = 0; j < sx.length; j++) {
        const dd = (px - sx[j]!) ** 2 + (py - sy[j]!) ** 2;
        if (dd < b) {
          b = dd;
          bj = j;
        }
      }
      cell[i] = bj;
    }
  const pal = [[220, 201, 150], [203, 183, 124], [186, 196, 136], [214, 176, 126], [198, 168, 146], [170, 186, 152], [226, 190, 140], [190, 176, 112]] as const;
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, j = i * 4, tx = 0.9 + 0.18 * fbm(x / 22, y / 22, 3);
      let col: number[];
      if (!land[i]) {
        const w = 0.88 + 0.2 * fbm(x / 40 + 5, y / 12, 3);
        col = [78 * w, 128 * w, 164 * w];
      } else {
        const ce = cell[i]!,
          coast = (x > 0 && !land[i - 1]) || (x < W - 1 && !land[i + 1]) || (y > 0 && !land[i - W]) || (y < H - 1 && !land[i + W]);
        const bd = (x < W - 1 && land[i + 1] && cell[i + 1] !== ce) || (y < H - 1 && land[i + W] && cell[i + W] !== ce);
        if (coast) col = [46, 36, 26];
        else if (bd) col = [84, 58, 36];
        else {
          const p = pal[ce % pal.length]!;
          col = [p[0] * tx, p[1] * tx, p[2] * tx];
        }
      }
      d[j] = col[0]!;
      d[j + 1] = col[1]!;
      d[j + 2] = col[2]!;
      d[j + 3] = 255;
    }
  return { W, H, px: d, sx, sy };
}
