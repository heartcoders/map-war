import { bus } from '../bus.ts';
import { S, flags, newTerr, view } from '../state.ts';
import { key } from '../util.ts';
import { afterEdit, genName } from './analysis.ts';
import { grow } from './detect.ts';
import { setPushUndo } from './project.ts';

/* ---------- Werkstatt: Bearbeiten der Labelkarte ---------- */

export function pushUndo() {
  const P = S.P!;
  if (!P.lab) return;
  S.undo.push({ lab: P.lab.slice(), T: JSON.stringify(P.T), R: JSON.stringify(P.R), add: P.add.slice(), del: P.del.slice() });
  if (S.undo.length > 25) S.undo.shift();
}
setPushUndo(pushUndo);

export function doUndo() {
  const u = S.undo.pop(), P = S.P!;
  if (!u) return;
  P.lab = u.lab;
  P.T = JSON.parse(u.T);
  P.R = JSON.parse(u.R);
  P.add = u.add;
  P.del = u.del;
  S.sel = S.pick = -1;
  afterEdit();
  bus.toast('Rückgängig gemacht');
}

export function opMerge(a: number, b: number) {
  const P = S.P!;
  if (a === b || a < 0 || b < 0) return;
  pushUndo();
  const L = P.lab!;
  for (let i = 0; i < L.length; i++) if (L[i] === b) L[i] = a;
  P.T[b]!.dead = true;
  S.sel = a;
  afterEdit();
  bus.toast(`${P.T[a]!.name} vereint`);
}

export function opDelete(t: number) {
  const P = S.P!;
  pushUndo();
  const L = P.lab!;
  for (let i = 0; i < L.length; i++) if (L[i] === t) L[i] = -1;
  P.T[t]!.dead = true;
  S.sel = -1;
  afterEdit();
}

export function opLink(a: number, b: number) {
  const P = S.P!;
  if (a === b) return;
  pushUndo();
  const k = key(a, b), has = P.links.some((l) => key(l.a, l.b) === k);
  P.add = P.add.filter((x) => x !== k);
  P.del = P.del.filter((x) => x !== k);
  if (has) P.del.push(k);
  else P.add.push(k);
  afterEdit();
  bus.toast(has ? 'Verbindung entfernt' : 'Verbindung hinzugefügt');
}

export function stamp(x: number, y: number) {
  const P = S.P!, r = Math.max(1, S.brush / view.s / 2), { W, H } = P, L = P.lab!;
  for (let yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(H - 1, Math.ceil(y + r)); yy++)
    for (let xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(W - 1, Math.ceil(x + r)); xx++)
      if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r) L[yy * W + xx] = S.paintT;
}

export function paintSeg(a: number[], b: number[]) {
  const r = Math.max(1, S.brush / view.s / 4), n = Math.ceil(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) / r) + 1;
  for (let i = 0; i <= n; i++) stamp(a[0]! + ((b[0]! - a[0]!) * i) / n, a[1]! + ((b[1]! - a[1]!) * i) / n);
  flags.ovDirty = flags.dirty = true;
}

/** Gebiete entlang einer gezogenen Linie teilen. */
export function opSplit(st: number[][]) {
  const P = S.P!, { W, H } = P, L = P.lab!, N = W * H, mask = new Uint8Array(N);
  for (let s = 1; s < st.length; s++) {
    const a = st[s - 1]!, b = st[s]!, n = Math.ceil(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) * 2) + 1;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(a[0]! + ((b[0]! - a[0]!) * i) / n), y = Math.round(a[1]! + ((b[1]! - a[1]!) * i) / n);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < H) mask[yy * W + xx] = 1;
        }
    }
  }
  const hit = new Set<number>();
  for (let i = 0; i < N; i++) if (mask[i] && L[i]! >= 0) hit.add(L[i]!);
  const D = [-1, 1, -W, W], q = new Int32Array(N), seen = new Uint8Array(N);
  let did = false;
  for (const t of hit) {
    const comps: number[][] = [];
    for (let s = 0; s < N; s++) {
      if (L[s] !== t || mask[s] || seen[s]) continue;
      let h = 0, e = 0;
      q[e++] = s;
      seen[s] = 1;
      const arr = [s];
      while (h < e) {
        const p = q[h++]!, x = p % W;
        for (let k = 0; k < 4; k++) {
          if ((k === 0 && x === 0) || (k === 1 && x === W - 1) || (k === 2 && p < W) || (k === 3 && p >= N - W)) continue;
          const v = p + D[k]!;
          if (L[v] === t && !mask[v] && !seen[v]) {
            seen[v] = 1;
            q[e++] = v;
            arr.push(v);
          }
        }
      }
      comps.push(arr);
    }
    comps.sort((a, b) => b.length - a.length);
    const big = comps.filter((c) => c.length >= Math.max(25, (P.T[t]!.area || 0) * 0.03));
    if (big.length < 2) continue;
    if (!did) {
      pushUndo();
      did = true;
    }
    for (let j = 1; j < big.length; j++) {
      const id = P.T.length;
      P.T.push(newTerr(genName(false), P.T[t]!.region));
      for (const p of big[j]!) L[p] = id;
    }
    for (let i = 0; i < N; i++) if (mask[i] && L[i] === t) L[i] = -2;
    grow(L, W, H, (v) => v === -2);
    for (let i = 0; i < N; i++) if (L[i] === -2) L[i] = t;
  }
  if (did) {
    afterEdit();
    bus.toast('Gebiet geteilt');
  } else bus.toast('Zieh die Linie ganz quer durch ein Gebiet');
}

/** Neues, noch leeres Gebiet zum Malen anlegen. */
export function newPaintTerritory() {
  const P = S.P!, id = P.T.length;
  P.T.push(newTerr(genName(false), -1, true));
  S.paintT = id;
  return P.T[id]!;
}
