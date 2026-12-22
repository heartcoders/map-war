export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Ungeordneter Schlüssel für ein Gebietspaar. */
export const key = (a: number, b: number) => (a < b ? a * 4096 + b : b * 4096 + a);
export const keyA = (k: number) => Math.floor(k / 4096);
export const keyB = (k: number) => k % 4096;
export type RGB = [number, number, number];
export const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mixc = (c: RGB, k: number, v: number): RGB => [
  (c[0] + (v - c[0]) * k) | 0,
  (c[1] + (v - c[1]) * k) | 0,
  (c[2] + (v - c[2]) * k) | 0,
];

/** Kleiner deterministischer Zufallsgenerator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(a: T[], r: () => number = Math.random): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export const RCOL = ['#d1495b', '#edae49', '#66a182', '#2a9d8f', '#8d6a9f', '#e07a5f', '#4f77b8', '#a3b18a', '#c9a227', '#b56576', '#6d9dc5', '#9c6644'];
export const AINAMES = ['Fürst Morvan', 'Königin Elara', 'Graf Dorlin', 'Herzogin Ysra', 'Lord Talos'];
export const SY1 = ['Ar', 'Bel', 'Cal', 'Dor', 'El', 'Fen', 'Gal', 'Har', 'Il', 'Kar', 'Lor', 'Mor', 'Nar', 'Os', 'Ral', 'Sil', 'Tal', 'Ul', 'Val', 'Wen', 'Thar', 'Ost', 'Mir', 'Bre', 'Gon', 'Ro', 'Hel', 'An', 'Fal', 'Nor'];
export const SY2 = ['ador', 'mar', 'heim', 'wald', 'gard', 'dun', 'ith', 'ond', 'ia', 'fels', 'tal', 'rim', 'eth', 'burg', 'an', 'dor', 'wyn', 'hall', 'au', 'stein'];
export const RSUF = ['land', 'reich', 'mark', 'lande', 'ien'];
export const pickOf = <T>(a: T[], r: () => number): T => a[(r() * a.length) | 0]!;

/** Namen aus fremden Welten (Tolkien und andere) und belastete Namen, die sich aus den Silben ergeben könnten */
export const NAME_BLOCK = new Set([
  'mordor', 'gondor', 'eriador', 'lorien', 'moria', 'andor', 'valmar', 'arador', 'galador', 'galdor', 'uldor', 'falmar', 'silmar', 'hareth', 'arien', 'arwyn', 'morwyn',
  'falador', 'taldor', 'valdor', 'breland', 'valheim', 'morheim', 'elwyn', 'ostmark', 'ostland',
]);
/** Zufälliger Name für ein Gebiet oder eine Region; gesperrte Namen werden neu gewürfelt. */
export function rollName(region: boolean, r: () => number): string {
  for (;;) {
    const nm = pickOf(SY1, r) + pickOf(region ? RSUF : SY2, r);
    if (!NAME_BLOCK.has(nm.toLowerCase())) return nm;
  }
}

export function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
export function lsSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* privat/gesperrt */
  }
}
