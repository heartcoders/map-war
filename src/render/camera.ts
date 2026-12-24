import { gesehen } from '../run/boss.ts';
import { terrOf, viewer } from '../game/rules.ts';
import { INS, S, flags, isGame, view } from '../state.ts';
import { $, clamp, reduced } from '../util.ts';
import { R } from './ctx.ts';
import { type Rechteck, WAPPEN, zeigePunkte } from './sicht.ts';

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

/** Handy im Querformat: die Befehle stehen links statt unten (wie im Stylesheet) */
const QUER = '(max-height:500px) and (orientation:landscape)';

/** Bereich der Karte, der nicht von Leisten verdeckt ist. */
export function vis(): Rechteck {
  const w = R.cv.clientWidth, h = R.cv.clientHeight;
  return { x: INS.il, y: INS.it, w: Math.max(80, w - INS.il - INS.ir), h: Math.max(80, h - INS.it - INS.ib) };
}

export function applyInsets() {
  const scr = document.body.dataset.scr, top = scr === 'title' ? 0 : $('top')?.offsetHeight || 0,
    game = scr === 'game', cmd = $('cmd'), quer = game && matchMedia(QUER).matches, side = $('side'), hint = quer ? cmd?.querySelector<HTMLElement>('.hint') : null,
    il = scr === 'edit' ? $('rail')?.offsetWidth || 0 : quer ? cmd!.offsetWidth : rand('sal'),
    bot = game && !quer ? cmd : scr === 'edit' ? $('prop') : null,
    ibc = quer ? Math.max(rand('sab'), hint ? hint.offsetHeight + 12 : 0) : Math.max(0, bot ? bot.offsetHeight + (scr === 'edit' ? 4 + Math.max(8, rand('sab')) : -22) : 0),
    // Oben rechts der Phasentitel mit Missionsstand, oben links die Reihenfolge der Spieler
    kopf = game ? Math.max(...['#phase', '#phase em', '#order'].map((q) => document.querySelector(q)?.getBoundingClientRect().bottom ?? 0)) - ($('main')?.getBoundingClientRect().top ?? 0) + 4 : 0,
    info = scr === 'game' ? $('info') : null,
    ib = ibc + (info && !info.hidden ? info.offsetHeight + 8 : 0);
  INS.il = il;
  INS.ir = rand('sar') + (game && side?.offsetWidth ? side.offsetWidth + 12 : 0);
  INS.ib = ib;
  INS.it = Math.max(top, kopf);
  const st = $('main')?.style;
  if (!st) return;
  st.setProperty('--il', il + 'px');
  st.setProperty('--ib', ib + 'px');
  st.setProperty('--ir', INS.ir + 'px');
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

/** Ganze Karte: links neben der Seitenleiste oder in voller Breite darunter, je nachdem, wo sie größer wird */
function groesster(v: Rechteck, quote: number): Rechteck {
  const side = isGame() ? $('side') : null;
  if (!side?.offsetHeight) return v;
  const y = Math.max(v.y, side.offsetTop + side.offsetHeight + 6), u = { x: v.x, y, w: v.w + INS.ir - rand('sar'), h: v.y + v.h - y }, g = (r: Rechteck) => Math.min(r.w, r.h * quote);
  return g(u) > g(v) ? u : v;
}

function target(whole: boolean) {
  applyInsets();
  let v = vis();
  const P = S.P!, b = P.bb && P.bb[2]! >= 0 ? P.bb : [0, 0, P.W, P.H], pad = Math.max(P.W, P.H) * 0.025,
    x0 = Math.max(0, b[0]! - pad), y0 = Math.max(0, b[1]! - pad), x1 = Math.min(P.W, b[2]! + pad), y1 = Math.min(P.H, b[3]! + pad), bw = x1 - x0, bh = y1 - y0;
  if (whole) v = groesster(v, bw / bh);
  const sc = Math.min(v.w / bw, v.h / bh), s = whole ? sc : Math.min(Math.max(v.w / bw, v.h / bh), sc * 2.4);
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

/** Liegt der Punkt auf der ganzen Karte schon frei, z. B. rechts unter der Seitenleiste? */
function frei(x: number, y: number) {
  const v = vis(), sb = $('side'), unten = sb ? sb.offsetTop + sb.offsetHeight + WAPPEN.o : 0;
  return y > unten && y < v.y + v.h - WAPPEN.u && x > v.x + WAPPEN.l && x < R.cv.clientWidth - rand('sar') - WAPPEN.r;
}

/** Kamera sanft so weit bewegen, dass die Gebiete L samt Wappen frei von allen Leisten liegen. */
export function followAll(L: number[]) {
  const P = S.P;
  if ((S.G && S.G.fast) || !P || !L.length || L.some((t) => !P.T[t])) return;
  const c = camState.anim ?? view, p = L.map((t): [number, number] => [P.T[t]!.lx, P.T[t]!.ly]);
  if (p.every(([x, y]) => frei(c.x + x * c.s, c.y + y * c.s))) return;
  const z = zeigePunkte(p, c, vis(), view.minS);
  if (!z) return;
  const [x, y] = clampCam(z.x, z.y, z.s);
  if (Math.abs(x - c.x) < 1 && Math.abs(y - c.y) < 1 && z.s === c.s) return;
  S.fitted = false;
  if (reduced) {
    camState.anim = null;
    Object.assign(view, { x, y, s: z.s });
  } else camState.anim = { x0: view.x, y0: view.y, s0: view.s, x, y, s: z.s, t0: performance.now(), dur: 450 };
  flags.dirty = true;
}
export const follow = (t: number) => followAll([t]);

let auswahl = '';
/** Gewähltes Gebiet und Ziel im Bild halten, wenn sich die Auswahl oder der freie Bereich ändert */
export function followAuswahl() {
  const G = S.G, L = isGame() && G && !G.over ? [G.sel, G.tgt].filter((t) => t >= 0 && gesehen(t)) : [], k = L.length ? `${L.join()}|${INS.ib}|${INS.il}|${INS.it}` : '';
  if (k === auswahl) return;
  auswahl = k;
  if (L.length) followAll(L);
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
