import { WAPPEN, zeigePunkte } from '../src/render/sicht.ts';
import { rng } from '../src/util.ts';
import { describe, expect, test } from 'bun:test';

const css = await Bun.file(new URL('../src/styles/app.css', import.meta.url)).text();

describe('Sichere Ränder', () => {
  test('env(safe-area-inset-*) steht nur in der Definition auf :root', async () => {
    const treffer: string[] = [];
    for (const f of new Bun.Glob('{src/**/*.{ts,css},index.html}').scanSync(new URL('..', import.meta.url).pathname)) {
      const L = (await Bun.file(new URL('../' + f, import.meta.url)).text()).split('\n');
      L.forEach((z, i) => z.includes('safe-area-inset') && !z.startsWith(':root{--sat:') && treffer.push(`${f}:${i + 1}`));
    }
    expect(treffer).toEqual([]);
  });
  test('alle vier Ränder sind mit 0px als Rückfallwert festgelegt', () => {
    for (const [v, k] of [['sat', 'top'], ['sar', 'right'], ['sab', 'bottom'], ['sal', 'left']]) expect(css).toContain(`--${v}:env(safe-area-inset-${k},0px)`);
  });
  test('kein fester Abstand für die Kopfleiste', () => {
    expect(css).not.toMatch(/top:56px/);
  });
});

describe('Kamera hält Gebiete im freien Bereich', () => {
  const v = { x: 0, y: 110, w: 330, h: 520 }, ort = (b: { x: number; y: number; s: number }, [x, y]: [number, number]) => [b.x + x * b.s, b.y + y * b.s] as const;
  const drin = (b: { x: number; y: number; s: number }, L: [number, number][]) => L.every((p) => {
    const [x, y] = ort(b, p);
    return x >= v.x + WAPPEN.l - 0.6 && x <= v.x + v.w - WAPPEN.r + 0.6 && y >= v.y + WAPPEN.o - 0.6 && y <= v.y + v.h - WAPPEN.u + 0.6;
  });

  test('beide Gebiete eines Angriffs sind sichtbar, egal wo sie liegen', () => {
    const r = rng(3);
    for (let i = 0; i < 500; i++) {
      const L: [number, number][] = [[r() * 1000, r() * 800], [r() * 1000, r() * 800]], b = { x: -600 * r(), y: -500 * r(), s: 0.5 + r() * 2 }, z = zeigePunkte(L, b, v) ?? b;
      expect(drin(z, L)).toBe(true);
      expect(z.s).toBeLessThanOrEqual(b.s);
    }
  });

  test('bewegt sich nicht, wenn alles frei liegt, und zoomt nur, wenn es nicht passt', () => {
    expect(zeigePunkte([[100, 300], [200, 400]], { x: 0, y: 0, s: 1 }, v)).toBeNull();
    // Unter der Seitenleiste: nur schieben
    const z = zeigePunkte([[320, 300], [200, 400]], { x: 0, y: 0, s: 1 }, v)!;
    expect([z.x, z.y, z.s]).toEqual([v.w - WAPPEN.r - 320, 0, 1]);
    expect(zeigePunkte([[0, 300], [900, 400]], { x: 0, y: 0, s: 1 }, v)!.s).toBeLessThan(1);
  });
});
