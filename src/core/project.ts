import { bus, redraw } from '../bus.ts';
import { S, alive, newTerr, opt } from '../state.ts';
import { SY1, SY2, canvas, pickOf, rng } from '../util.ts';
import type { Project, ProjectFile } from '../types.ts';
import { autoRegions, computeAdj, computeInfo, genName } from './analysis.ts';
import { detect, rle, unrle } from './detect.ts';
import { genWorld, type World } from './worldgen.ts';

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

/** Laufende Partie beenden; eine freie Karte beendet auch den Feldzug. */
export function endGame() {
  if (S.G) {
    S.G.tok++;
    S.G = null;
  }
  S.run = null;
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
    gen: !!P.gen,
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
    gen: !!o.gen,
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
  const w = genWorld((Math.random() * 1e9) >>> 0, 48), c = worldCanvas(w), g = c.getContext('2d')!;
  g.font = 'italic 600 15px Georgia,serif';
  g.fillStyle = '#3b2a1a';
  g.textAlign = 'center';
  S.nameR = rng(w.sx.length);
  for (let j = 0; j < w.sx.length; j += 2) g.fillText(pickOf(SY1, S.nameR) + pickOf(SY2, S.nameR), w.sx[j]!, w.sy[j]!);
  setImage(c, DEMO_NAME);
}

/** Pixel einer erzeugten Welt auf eine Leinwand bringen. */
export function worldCanvas(w: World) {
  const c = canvas(w.W, w.H), g = c.getContext('2d')!, im = g.createImageData(w.W, w.H);
  im.data.set(w.px);
  g.putImageData(im, 0, 0);
  return c;
}
