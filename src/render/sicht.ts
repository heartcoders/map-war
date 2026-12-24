/* ---------- Kamera ohne DOM: welcher Ausschnitt zeigt bestimmte Punkte? ---------- */

export interface Rechteck {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Blick {
  x: number;
  y: number;
  s: number;
}

/** So viel Platz braucht ein Wappen mit Krone und Zahl um seine Mitte (Pixel) */
export const WAPPEN = { l: 26, r: 30, o: 44, u: 26 };

/**
 * Ausschnitt, in dem alle Punkte (Kartenkoordinaten) samt Wappen im freien Bereich v liegen; null, wenn es schon so ist.
 * Verschoben wird nur so weit wie nötig, herausgezoomt nur, wenn die Punkte sonst nicht zusammen hineinpassen.
 */
export function zeigePunkte(p: [number, number][], b: Blick, v: Rechteck, minS = 0): Blick | null {
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys),
    w = Math.max(1, v.w - WAPPEN.l - WAPPEN.r), h = Math.max(1, v.h - WAPPEN.o - WAPPEN.u), s = Math.max(minS, Math.min(b.s, w / Math.max(1e-6, x1 - x0), h / Math.max(1e-6, y1 - y0)));
  // Beim Herauszoomen bleibt die Mitte der Punkte stehen
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  let x = b.x + mx * (b.s - s), y = b.y + my * (b.s - s);
  const schub = (lo: number, hi: number, von: number, bis: number) => (hi - lo > bis - von + 0.5 ? (von + bis) / 2 - (lo + hi) / 2 : lo < von ? von - lo : hi > bis ? bis - hi : 0);
  x += schub(x + x0 * s, x + x1 * s, v.x + WAPPEN.l, v.x + v.w - WAPPEN.r);
  y += schub(y + y0 * s, y + y1 * s, v.y + WAPPEN.o, v.y + v.h - WAPPEN.u);
  return Math.abs(x - b.x) < 0.5 && Math.abs(y - b.y) < 0.5 && s === b.s ? null : { x, y, s };
}
