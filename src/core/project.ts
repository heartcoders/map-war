import { bus, redraw } from '../bus.ts';
import { S, alive, newTerr, opt } from '../state.ts';
import { SY1, SY2, canvas, pickOf, rng } from '../util.ts';
import type { Project, ProjectFile } from '../types.ts';
import { autoRegions, computeAdj, computeInfo, genName } from './analysis.ts';
import { detect, rle, unrle } from './detect.ts';

export const DEMO_NAME = 'Beispielwelt';

export function pixelsOf(src: CanvasImageSource, W: number, H: number) {
  const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, W, H);
  return g.getImageData(0, 0, W, H).data;
}

function resetSelection() {
  S.undo = [];
  S.sel = S.pick = -1;
  S.paintT = -2;
}

export function endGame() {
  if (S.G) {
    S.G.tok++;
    S.G = null;
  }
}

/** Neues Bild als Karte übernehmen und Gebiete erkennen. */
export function setImage(src: HTMLImageElement | HTMLCanvasElement, name?: string) {
  const w0 = (src as HTMLImageElement).naturalWidth || src.width, h0 = (src as HTMLImageElement).naturalHeight || src.height;
  if (!w0 || !h0) {
    bus.toast('Bild ist leer');
    return;
  }
  const ds = Math.min(1, 2000 / Math.max(w0, h0)), dc = canvas(Math.round(w0 * ds), Math.round(h0 * ds));
  dc.getContext('2d')!.drawImage(src, 0, 0, dc.width, dc.height);
  const ws = Math.min(1, 1000 / Math.max(w0, h0)), W = Math.max(40, Math.round(w0 * ws)), H = Math.max(40, Math.round(h0 * ws));
  endGame();
  S.P = { name: name || 'Meine Karte', W, H, img: dc.toDataURL('image/webp', 0.86), px: pixelsOf(src, W, H), lab: null, T: [], R: [], add: [], del: [], links: [], adj: [] };
  S.imgEl = dc;
  resetSelection();
  S.mode = 'edit';
  S.tool = 'select';
  S.needFit = true;
  bus.fit();
  runDetect(false);
}

/** Erkennung auf den Pixeln eines Projekts ausführen (ohne Oberfläche). */
export function detectInto(P: Project) {
  const r = detect(P.px!, P.W, P.H, opt);
  P.lab = r.lab;
  S.nameR = rng(r.n * 7919 + P.W);
  P.T = [];
  P.R = [];
  P.add = [];
  P.del = [];
  for (let i = 0; i < r.n; i++) P.T.push(newTerr('', -1));
  P.T.forEach((t) => (t.name = genName(false)));
  computeInfo(P);
  computeAdj(P);
  autoRegions(opt.nreg);
}

export function runDetect(keepUndo: boolean) {
  const P = S.P;
  if (!P) return;
  if (keepUndo && P.lab) pushUndoRef?.();
  bus.busy('Erkenne Gebiete, Grenzen und Seewege …');
  setTimeout(() => {
    try {
      detectInto(P);
      S.sel = S.pick = -1;
      S.paintT = -2;
      redraw();
      bus.dock();
      bus.save();
      if (S.fitted) bus.fit();
      bus.toast(`${alive().length} Gebiete und ${P.R.length} Regionen erkannt`);
    } catch (e) {
      console.error(e);
      bus.toast('Erkennung fehlgeschlagen');
    }
    bus.busy(false);
  }, 40);
}

/** Wird von edit.ts gesetzt, um einen Importzyklus zu vermeiden. */
let pushUndoRef: (() => void) | null = null;
export const setPushUndo = (f: () => void) => (pushUndoRef = f);

export function ser(P: Project = S.P!): ProjectFile {
  return {
    kartenkrieg: 1,
    name: P.name,
    W: P.W,
    H: P.H,
    img: P.img,
    lab: rle(P.lab!),
    T: P.T.map((t) => ({ name: t.name, region: t.region, dead: !!t.dead })),
    R: P.R,
    add: P.add,
    del: P.del,
    sea: opt.sea,
    raw: !!P.raw,
  };
}

export const isProjectFile = (o: unknown): o is ProjectFile =>
  !!o && typeof o === 'object' && typeof (o as ProjectFile).img === 'string' && Array.isArray((o as ProjectFile).lab);

/** Kartendatei in ein Projekt umwandeln (ohne Pixel), inklusive Analyse. */
export function projFromFile(o: ProjectFile): Project {
  const P: Project = {
    name: o.name || 'Karte',
    W: o.W,
    H: o.H,
    img: o.img,
    px: null,
    lab: unrle(o.lab, o.W * o.H),
    T: o.T.map((t) => newTerr(t.name, t.region, !!t.dead)),
    R: o.R || [],
    add: o.add || [],
    del: o.del || [],
    links: [],
    adj: [],
    raw: !!o.raw,
  };
  if (o.sea != null) opt.sea = o.sea;
  computeInfo(P);
  computeAdj(P);
  return P;
}

export function loadProj(o: unknown, cb?: () => void) {
  if (!isProjectFile(o)) {
    bus.toast('Das ist keine Kartenkrieg-Karte');
    return;
  }
  const im = new Image();
  im.onload = () => {
    S.imgEl = im;
    S.P = projFromFile(o);
    S.P.px = pixelsOf(im, o.W, o.H);
    resetSelection();
    S.needFit = true;
    bus.fit();
    bus.busy(false);
    redraw();
    bus.dock();
    cb?.();
  };
  im.onerror = () => bus.toast('Karte konnte nicht geladen werden');
  im.src = o.img;
}

/** Zufällige Beispielwelt erzeugen. */
export function demo() {
  const W = 1100, H = 760, c = canvas(W, H), g = c.getContext('2d')!, im = g.createImageData(W, H), d = im.data, r = rng((Math.random() * 1e9) >>> 0);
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
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const nx = x / W - 0.5, ny = y / H - 0.5, e = fbm(x / 190 + 3, y / 190 + 7) - (nx * nx * 1.4 + ny * ny * 1.6) * 1.1;
      land[y * W + x] = e > 0.27 ? 1 : 0;
    }
  const sx: number[] = [], sy: number[] = [];
  for (let k = 0; k < 6000 && sx.length < 48; k++) {
    const x = (r() * W) | 0, y = (r() * H) | 0;
    if (!land[y * W + x]) continue;
    let ok = true;
    for (let j = 0; j < sx.length; j++)
      if ((sx[j]! - x) ** 2 + (sy[j]! - y) ** 2 < 58 * 58) {
        ok = false;
        break;
      }
    if (ok) {
      sx.push(x);
      sy.push(y);
    }
  }
  const cell = new Int16Array(W * H).fill(-1);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!land[i]) continue;
      const px = x + (fbm(x / 70 + 11, y / 70, 3) - 0.5) * 70, py = y + (fbm(x / 70, y / 70 + 19, 3) - 0.5) * 70;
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
  g.putImageData(im, 0, 0);
  g.font = 'italic 600 15px Georgia,serif';
  g.fillStyle = '#3b2a1a';
  g.textAlign = 'center';
  S.nameR = rng(sx.length);
  for (let j = 0; j < sx.length; j += 2) g.fillText(pickOf(SY1, S.nameR) + pickOf(SY2, S.nameR), sx[j]!, sy[j]!);
  setImage(c, DEMO_NAME);
}
