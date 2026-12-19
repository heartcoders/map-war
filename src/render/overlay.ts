import { playerColor, targetSet } from '../game/rules.ts';
import { SK } from '../skins.ts';
import { S, isGame } from '../state.ts';
import { canvas, hex, mixc, type RGB } from '../util.ts';
import { realmColor, selPair } from './vector.ts';

/* ---------- Pixel-Overlay: Flächenfarben und Grenzen ---------- */

export const ov = canvas(1, 1);
const ovx = ov.getContext('2d')!;
let ovImg: ImageData | null = null;
export const tintCv = canvas(1, 1);
const tix = tintCv.getContext('2d')!;
let tintImg: ImageData | null = null;
export const glowCv = canvas(1, 1);
const glx = glowCv.getContext('2d')!;
let rdBuf: Uint8Array | null = null, rq: Int32Array | null = null;

function sizeOv(W: number, H: number) {
  if (ov.width !== W || ov.height !== H || !ovImg) {
    ov.width = W;
    ov.height = H;
    ovImg = ovx.createImageData(W, H);
  }
}

/** Krone während des Malens: Reichsfarben mit weichem Innenrand. */
function renderOvPaint() {
  const P = S.P!, { W, H, T } = P, lab = P.lab!, N = W * H;
  sizeOv(W, H);
  if (tintCv.width !== W || tintCv.height !== H || !tintImg) {
    tintCv.width = W;
    tintCv.height = H;
    tintImg = tix.createImageData(W, H);
  }
  if (!rdBuf || rdBuf.length !== N) {
    rdBuf = new Uint8Array(N);
    rq = new Int32Array(N);
  }
  const d = ovImg!.data, td = tintImg.data, tg = targetSet(), G = S.G, game = isGame(), [s1, s2] = selPair(), n = T.length, realm = new Int16Array(n), col: RGB[][] = [],
    dist = P.dist && P.dist.length === N ? P.dist : null, rd = rdBuf, q = rq!;
  for (let t = 0; t < n; t++) {
    const r = game ? G!.owner[t]! : T[t]!.region == null ? -1 : T[t]!.region;
    realm[t] = r;
    const c = realmColor(r);
    col[t] = [t === s1 || t === s2 ? mixc(c, 0.5, 255) : tg.has(t) ? mixc(c, 0.3, 255) : c, mixc(c, 0.2, 0), mixc(c, 0.35, 255)];
  }
  rd.fill(99);
  let h = 0, e = 0;
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const l = lab[i]!;
      if (l < 0) continue;
      const r = realm[l];
      let b = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      if (!b) {
        const a = lab[i - 1]!, c = lab[i + 1]!, u = lab[i - W]!, v = lab[i + W]!;
        b = a < 0 || c < 0 || u < 0 || v < 0 || realm[a] !== r || realm[c] !== r || realm[u] !== r || realm[v] !== r;
      }
      if (b) {
        rd[i] = 1;
        q[e++] = i;
      }
    }
  while (h < e) {
    const p = q[h++]!, v = rd[p]! + 1;
    if (v > 9) continue;
    const x = p % W;
    if (x > 0 && rd[p - 1]! > v && lab[p - 1]! >= 0) { rd[p - 1] = v; q[e++] = p - 1; }
    if (x < W - 1 && rd[p + 1]! > v && lab[p + 1]! >= 0) { rd[p + 1] = v; q[e++] = p + 1; }
    if (p >= W && rd[p - W]! > v && lab[p - W]! >= 0) { rd[p - W] = v; q[e++] = p - W; }
    if (p < N - W && rd[p + W]! > v && lab[p + W]! >= 0) { rd[p + W] = v; q[e++] = p + W; }
  }
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const l = lab[i]!, j = i * 4;
      if (l < 0) {
        d[j + 3] = 0;
        td[j + 3] = 0;
        continue;
      }
      const c = col[l]!, tc = c[0]!, r = rd[i]!;
      td[j] = tc[0];
      td[j + 1] = tc[1];
      td[j + 2] = tc[2];
      td[j + 3] = 255;
      if ((l === s1 || l === s2) && dist && dist[i]! <= 2) {
        d[j] = d[j + 1] = d[j + 2] = 255;
        d[j + 3] = 255;
      } else if (r <= 2) {
        const k = c[1]!;
        d[j] = k[0];
        d[j + 1] = k[1];
        d[j + 2] = k[2];
        d[j + 3] = 245;
      } else if ((x < W - 1 && lab[i + 1] !== l && lab[i + 1]! >= 0) || (y < H - 1 && lab[i + W] !== l && lab[i + W]! >= 0)) {
        d[j] = 22;
        d[j + 1] = 15;
        d[j + 2] = 8;
        d[j + 3] = 102;
      } else if (r <= 8) {
        const k = c[2]!;
        d[j] = k[0];
        d[j + 1] = k[1];
        d[j + 2] = k[2];
        d[j + 3] = (9 - r) * 17;
      } else d[j + 3] = 0;
    }
  ovx.putImageData(ovImg!, 0, 0);
  tix.putImageData(tintImg, 0, 0);
}

/** live = Grenzen direkt aus der Labelkarte (während des Malens). */
export function renderOv(live: boolean) {
  const sk = SK();
  if (sk.paint) return renderOvPaint();
  const P = S.P!, { W, H, T } = P, lab = P.lab!;
  sizeOv(W, H);
  const d = ovImg!.data, tg = targetSet(), cols: number[][] = [], A = sk.fillA, holo = sk.glow, G = S.G, game = isGame(), [s1, s2] = selPair(), dist = P.dist;
  live = live || !dist || dist.length !== lab.length;
  for (let t = 0; t < T.length; t++) {
    let rgb: RGB, a = A[0];
    if (game) {
      rgb = hex(playerColor(G!.owner[t]!));
      a = A[0] + 14;
      if (tg.has(t)) a = A[1];
    } else {
      const r = T[t]!.region;
      rgb = r >= 0 && P.R[r] ? hex(P.R[r]!.color) : [150, 150, 150];
    }
    let b = sk.brd(rgb);
    if (t === s1 || t === s2) {
      a = A[2];
      b = sk.selB;
    }
    cols[t] = [rgb[0], rgb[1], rgb[2], a, b[0], b[1], b[2]];
  }
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i++) {
      const l = lab[i]!, j = i * 4;
      if (l < 0) {
        d[j + 3] = 0;
        continue;
      }
      const c = cols[l]!, hot = l === s1 || l === s2;
      const dd = live ? ((x > 0 && lab[i - 1] !== l) || (x < W - 1 && lab[i + 1] !== l) || (y > 0 && lab[i - W] !== l) || (y < H - 1 && lab[i + W] !== l) ? 1 : 99) : dist![i]!;
      if (dd <= 1 || (hot && dd <= 3)) {
        d[j] = c[4]!;
        d[j + 1] = c[5]!;
        d[j + 2] = c[6]!;
        d[j + 3] = hot ? 255 : sk.brdA;
      } else {
        let a = c[3]!;
        if (holo) a = dd < 6 ? a + (6 - dd) * 24 : (y & 3) === 0 ? a + 40 : a * 0.5;
        else if (dd < 10) a += ((10 - dd) * (215 - a)) / 9;
        d[j] = c[0]!;
        d[j + 1] = c[1]!;
        d[j + 2] = c[2]!;
        d[j + 3] = a > 255 ? 255 : a;
      }
    }
  ovx.putImageData(ovImg!, 0, 0);
  if (holo) {
    const gw = Math.ceil(W / 6), gh = Math.ceil(H / 6);
    if (glowCv.width !== gw || glowCv.height !== gh) {
      glowCv.width = gw;
      glowCv.height = gh;
    }
    glx.clearRect(0, 0, gw, gh);
    glx.imageSmoothingEnabled = true;
    glx.drawImage(ov, 0, 0, gw, gh);
  }
}
