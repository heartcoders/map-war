import { bus, redraw } from '../bus.ts';
import { afterEdit } from '../core/analysis.ts';
import { opLink, opMerge, opSplit, paintSeg, pushUndo, stamp } from '../core/edit.ts';
import { gTap } from '../game/rules.ts';
import { S, flags, locked, view } from '../state.ts';
import { camState, zoomAt } from './camera.ts';
import { gest } from './gesture.ts';

/* ---------- Eingabe: Maus, Stift, Touch, Mausrad ---------- */

const ptr = new Map<string | number, [number, number]>();
const wpos = (x: number, y: number) => [(x - view.x) / view.s, (y - view.y) / view.s];

/** Gebiet unter einem Bildschirmpunkt, -1 für Wasser. */
export function hit(x: number, y: number) {
  const P = S.P;
  if (!P || !P.lab) return -1;
  const [wx, wy] = wpos(x, y), X = Math.floor(wx!), Y = Math.floor(wy!);
  if (X < 0 || Y < 0 || X >= P.W || Y >= P.H) return -1;
  return P.lab[Y * P.W + X]!;
}

function pDown(id: string | number, x: number, y: number, btn: number, shift: boolean) {
  camState.anim = null;
  ptr.set(id, [x, y]);
  if (ptr.size === 2) {
    if (gest.g0 && gest.g0.stroke) endStroke();
    const [a, b] = [...ptr.values()] as [[number, number], [number, number]];
    gest.g0 = { pinch: true, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, x0: 0, y0: 0, lx: 0, ly: 0, moved: false, draw: false, stroke: null };
    return;
  }
  if (ptr.size > 2) return;
  gest.g0 = { x0: x, y0: y, lx: x, ly: y, moved: false, draw: S.mode === 'edit' && !locked() && (S.tool === 'paint' || S.tool === 'split') && btn === 0 && !shift, stroke: null };
}

function pMove(id: string | number, x: number, y: number) {
  if (!ptr.has(id)) return;
  ptr.set(id, [x, y]);
  const g0 = gest.g0;
  if (!g0) return;
  if (g0.pinch) {
    if (ptr.size < 2) return;
    const [a, b] = [...ptr.values()] as [[number, number], [number, number]], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    zoomAt(g0.cx!, g0.cy!, d / g0.d!);
    view.x += mx - g0.cx!;
    view.y += my - g0.cy!;
    g0.d = d;
    g0.cx = mx;
    g0.cy = my;
    return;
  }
  if (!g0.moved && Math.hypot(x - g0.x0, y - g0.y0) > 7) {
    g0.moved = true;
    if (g0.draw) startStroke();
  }
  if (g0.moved) {
    if (g0.draw && g0.stroke) {
      const p = wpos(x, y), last = g0.stroke[g0.stroke.length - 1]!;
      if (S.tool === 'paint') paintSeg(last, p);
      g0.stroke.push(p);
      flags.dirty = true;
    } else {
      view.x += x - g0.lx;
      view.y += y - g0.ly;
      S.fitted = false;
      flags.dirty = true;
    }
  }
  g0.lx = x;
  g0.ly = y;
}

function startStroke() {
  const g0 = gest.g0!;
  if (S.tool === 'paint' && S.paintT === -2) {
    bus.toast('Tippe zuerst das Zielgebiet an oder wähle „Neues Gebiet“');
    g0.draw = false;
    return;
  }
  g0.stroke = [wpos(g0.x0, g0.y0)];
  if (S.tool === 'paint') {
    pushUndo();
    stamp(g0.stroke[0]![0]!, g0.stroke[0]![1]!);
  }
}

function endStroke() {
  const g0 = gest.g0!, st = g0.stroke!;
  g0.stroke = null;
  if (S.tool === 'paint') afterEdit();
  else if (S.tool === 'split' && st.length > 1) opSplit(st);
  flags.dirty = true;
}

function pUp(id: string | number, isUp: boolean) {
  if (!ptr.has(id)) return;
  ptr.delete(id);
  const g0 = gest.g0;
  if (!g0) return;
  if (g0.pinch) {
    if (!ptr.size) gest.g0 = null;
    return;
  }
  if (isUp && !g0.moved) tap(g0.x0, g0.y0);
  if (g0.stroke) endStroke();
  gest.g0 = null;
}

/** Tipp auf die Karte: in der Partie an die Regeln, sonst an das aktive Werkzeug. */
function tap(x: number, y: number) {
  const t = hit(x, y);
  if (S.mode === 'game') {
    gTap(t);
    return;
  }
  if (locked()) return;
  const tool = S.tool, P = S.P!;
  if (tool === 'select' || tool === 'split' || tool === 'regions' || tool === 'detect') {
    S.sel = t;
    if (tool !== 'select' && t >= 0) S.tool = 'select';
  } else if (tool === 'paint') {
    if (t >= 0) {
      S.paintT = t;
      bus.toast(`Malen mit: ${P.T[t]!.name}`);
    }
  } else if (tool === 'merge' || tool === 'link') {
    if (t < 0) S.pick = -1;
    else if (S.pick < 0) S.pick = t;
    else {
      const a = S.pick;
      S.pick = -1;
      if (tool === 'merge') opMerge(a, t);
      else opLink(a, t);
    }
  }
  redraw();
  bus.dock();
}

export function attachInput(cv: HTMLCanvasElement) {
  const lp = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {
      /* nicht unterstützt */
    }
    const [x, y] = lp(e);
    pDown(e.pointerId, x, y, e.button, e.shiftKey);
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const [x, y] = lp(e);
    pMove(e.pointerId, x, y);
  });
  cv.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') pUp(e.pointerId, true);
  });
  cv.addEventListener('pointercancel', (e) => {
    if (e.pointerType !== 'touch') pUp(e.pointerId, false);
  });
  const tch = (f: (id: string, x: number, y: number) => void) => (e: TouchEvent) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const [x, y] = lp(t);
      f('t' + t.identifier, x, y);
    }
  };
  cv.addEventListener('touchstart', tch((id, x, y) => pDown(id, x, y, 0, false)), { passive: false });
  cv.addEventListener('touchmove', tch(pMove), { passive: false });
  cv.addEventListener('touchend', tch((id) => pUp(id, true)), { passive: false });
  cv.addEventListener('touchcancel', tch((id) => pUp(id, false)), { passive: false });
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const [x, y] = lp(e);
      zoomAt(x, y, Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
}
