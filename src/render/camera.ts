import { terrOf, viewer } from '../game/rules.ts';
import { INS, S, flags, isGame, view } from '../state.ts';
import { $, clamp, reduced } from '../util.ts';
import { R } from './ctx.ts';

/* ---------- Kamera: Einpassen, Zoomen, Folgen ---------- */

export interface CamAnim {
  x0: number;
  y0: number;
  s0: number;
  x: number;
  y: number;
  s: number;
  t0: number;
  dur: number;
}
export const camState = { anim: null as CamAnim | null };

/** Sicherer Rand des Bildschirms in Pixeln (CSS-Variablen auf :root) */
export const rand = (k: 'sat' | 'sar' | 'sab' | 'sal') => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--' + k)) || 0;

/** Bereich der Karte, der nicht von Leisten verdeckt ist. */
export function vis() {
  const w = R.cv.clientWidth, h = R.cv.clientHeight;
  return { x: INS.il, y: INS.it, w: Math.max(80, w - INS.il - INS.ir), h: Math.max(80, h - INS.it - INS.ib) };
}

export function applyInsets() {
  const scr = document.body.dataset.scr, top = scr === 'title' ? 0 : $('top')?.offsetHeight || 0,
    il = scr === 'edit' ? $('rail')?.offsetWidth || 0 : rand('sal'),
    bot = scr === 'game' ? $('cmd') : scr === 'edit' ? $('prop') : null,
    ibc = Math.max(0, bot ? bot.offsetHeight + (scr === 'edit' ? 4 + Math.max(8, rand('sab')) : -22) : 0),
    info = scr === 'game' ? $('info') : null,
    ib = ibc + (info && !info.hidden ? info.offsetHeight + 8 : 0);
  INS.il = il;
  INS.ir = rand('sar');
  INS.ib = ib;
  INS.it = top + (scr === 'game' ? 54 : 0);
  const st = $('main')?.style;
  if (!st) return;
  st.setProperty('--il', il + 'px');
  st.setProperty('--ib', ib + 'px');
  st.setProperty('--ibc', ibc + 'px');
  st.setProperty('--it', top + 'px');
}

export function clampCam(x: number, y: number, s: number): [number, number] {
  const P = S.P!, v = vis(), b = P.bb && P.bb[2]! >= 0 ? P.bb : [0, 0, P.W, P.H],
    ax = (lo: number, hi: number, vo: number, vl: number, p: number) => {
      const L = (hi - lo) * s;
      return L <= vl ? vo + (vl - L) / 2 - lo * s : clamp(p, vo + vl - hi * s, vo - lo * s);
    };
  return [ax(b[0]!, b[2]!, v.x, v.w, x), ax(b[1]!, b[3]!, v.y, v.h, y)];
}

function target(whole: boolean) {
  applyInsets();
  const P = S.P!, v = vis(), b = P.bb && P.bb[2]! >= 0 ? P.bb : [0, 0, P.W, P.H], pad = Math.max(P.W, P.H) * 0.025,
    x0 = Math.max(0, b[0]! - pad), y0 = Math.max(0, b[1]! - pad), x1 = Math.min(P.W, b[2]! + pad), y1 = Math.min(P.H, b[3]! + pad), bw = x1 - x0, bh = y1 - y0,
    sc = Math.min(v.w / bw, v.h / bh), s = whole ? sc : Math.min(Math.max(v.w / bw, v.h / bh), sc * 2.4);
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (!whole && isGame()) {
    const own = terrOf(viewer());
    if (own.length) {
      cx = own.reduce((a, t) => a + P.T[t]!.lx, 0) / own.length;
      cy = own.reduce((a, t) => a + P.T[t]!.ly, 0) / own.length;
    }
  }
  const hw = v.w / 2 / s, hh = v.h / 2 / s;
  cx = bw > 2 * hw ? clamp(cx, x0 + hw, x1 - hw) : (x0 + x1) / 2;
  cy = bh > 2 * hh ? clamp(cy, y0 + hh, y1 - hh) : (y0 + y1) / 2;
  view.minS = Math.min(v.w / P.W, v.h / P.H, sc) * 0.7;
  view.maxS = sc * 16;
  return { s, x: v.x + v.w / 2 - cx * s, y: v.y + v.h / 2 - cy * s };
}

export function fit(whole?: boolean, anim?: boolean) {
  if (!S.P || !R.cv || !R.cv.clientWidth) return;
  S.fitWhole = whole === true;
  const t = target(S.fitWhole);
  if (anim === true && !reduced) camState.anim = { x0: view.x, y0: view.y, s0: view.s, x: t.x, y: t.y, s: t.s, t0: performance.now(), dur: 450 };
  else {
    camState.anim = null;
    view.s = t.s;
    view.x = t.x;
    view.y = t.y;
  }
  S.needFit = false;
  S.fitted = true;
  flags.dirty = true;
}

export function zoomAt(x: number, y: number, f: number) {
  S.fitted = false;
  camState.anim = null;
  const s = clamp(view.s * f, view.minS, view.maxS);
  f = s / view.s;
  view.x = x - (x - view.x) * f;
  view.y = y - (y - view.y) * f;
  view.s = s;
  flags.dirty = true;
}

/** Kamera sanft zum Gebiet t schwenken, falls es am Rand (Abstand m) oder unter einer Leiste liegt. */
export function follow(t: number, m = 40) {
  if ((S.G && S.G.fast) || !S.P?.T[t]) return;
  const T = S.P!.T[t]!, x = view.x + T.lx * view.s, y = view.y + T.ly * view.s, v = vis();
  if (x < v.x + m || y < v.y + m || x > v.x + v.w - m || y > v.y + v.h - m) {
    const [tx, ty] = clampCam(view.x + v.x + v.w / 2 - x, view.y + v.y + v.h / 2 - y, view.s);
    S.fitted = false;
    if (reduced) {
      view.x = tx;
      view.y = ty;
    } else camState.anim = { x0: view.x, y0: view.y, s0: view.s, x: tx, y: ty, s: view.s, t0: performance.now(), dur: 450 };
    flags.dirty = true;
  }
}

/** Kamerafahrt einen Schritt weiterführen. */
export function stepCam(now: number) {
  const cam = camState.anim;
  if (!cam) return;
  const q = Math.min(1, (now - cam.t0) / cam.dur), e = 1 - Math.pow(1 - q, 3);
  view.x = cam.x0 + (cam.x - cam.x0) * e;
  view.y = cam.y0 + (cam.y - cam.y0) * e;
  view.s = cam.s0 + (cam.s - cam.s0) * e;
  if (q >= 1) camState.anim = null;
  flags.dirty = true;
}

export const visCenter = (): [number, number] => {
  const v = vis();
  return [v.x + v.w / 2, v.y + v.h / 2];
};
