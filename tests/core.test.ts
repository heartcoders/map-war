import { describe, expect, test } from 'bun:test';
import { detect, rle, unrle } from '../src/core/detect.ts';
import { detectInto, projFromFile, ser } from '../src/core/project.ts';
import { S, alive, opt, setup } from '../src/state.ts';
import { findSet, tradeVal, winP, newGame } from '../src/game/rules.ts';
import type { Project, ProjectFile } from '../src/types.ts';

/** Raster aus farbigen Feldern mit dunklen Grenzlinien und blauem Meer am Rand. */
function gridImage(W: number, H: number, cols: number, rows: number) {
  const px = new Uint8ClampedArray(W * H * 4);
  const pal = [[220, 200, 150], [200, 180, 120], [180, 200, 140], [215, 175, 125], [195, 165, 145], [170, 185, 150]];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * 4, m = 20;
      let c: number[];
      if (x < m || y < m || x >= W - m || y >= H - m) c = [60, 110, 170];
      else {
        const cx = Math.floor(((x - m) / (W - 2 * m)) * cols), cy = Math.floor(((y - m) / (H - 2 * m)) * rows);
        const bx = ((x - m) / (W - 2 * m)) * cols - cx, by = ((y - m) / (H - 2 * m)) * rows - cy;
        c = bx < 0.03 || by < 0.03 ? [40, 30, 20] : pal[(cx + cy * cols) % pal.length]!;
      }
      px[j] = c[0]!;
      px[j + 1] = c[1]!;
      px[j + 2] = c[2]!;
      px[j + 3] = 255;
    }
  return px;
}

function project(): Project {
  const W = 300, H = 200;
  return { name: 'Test', W, H, img: '', px: gridImage(W, H, 5, 4), lab: null, T: [], R: [], add: [], del: [], links: [], adj: [] };
}

describe('Erkennung', () => {
  test('findet die Felder eines Rasters', () => {
    const P = project();
    const r = detect(P.px!, P.W, P.H, { ...opt, target: 20 });
    expect(r.n).toBeGreaterThanOrEqual(16);
    expect(r.n).toBeLessThanOrEqual(24);
  });

  test('Lauflängen-Kodierung ist verlustfrei', () => {
    const a = Int16Array.from([-1, -1, 0, 0, 0, 1, 2, 2, -1]);
    expect([...unrle(rle(a), a.length)]).toEqual([...a]);
  });

  test('Analyse, Regionen und Kartendatei', () => {
    const P = project();
    S.P = P;
    detectInto(P);
    const n = alive().length;
    expect(n).toBeGreaterThan(10);
    expect(P.R.length).toBeGreaterThan(1);
    for (const t of alive()) expect(P.adj[t]!.length).toBeGreaterThan(0);
    const file = JSON.parse(JSON.stringify(ser(P))) as ProjectFile;
    const Q = projFromFile(file);
    expect(Q.T.filter((t) => !t.dead).length).toBe(n);
    expect(Q.links.length).toBe(P.links.length);
  });
});

describe('Regeln', () => {
  test('Kartensätze', () => {
    expect(findSet([0, 0, 0])).not.toBeNull();
    expect(findSet([0, 1, 2])).not.toBeNull();
    expect(findSet([0, 0, 1])).toBeNull();
    expect(findSet([0, 0, 3])).not.toBeNull();
    expect(tradeVal(0)).toBe(4);
    expect(tradeVal(6)).toBe(20);
  });

  test('Siegchance', () => {
    expect(winP(1, 1)).toBeCloseTo(0.4167, 3);
    expect(winP(10, 1)).toBeGreaterThan(0.99);
    expect(winP(1, 10)).toBeLessThan(0.01);
  });

  test('Computer gegen Computer spielen eine Partie zu Ende', async () => {
    const P = project();
    S.P = P;
    detectInto(P);
    opt.dice = 'tray';
    S.mode = 'game';
    setup.players = [
      { name: 'A', ai: true },
      { name: 'B', ai: true },
      { name: 'C', ai: true },
    ];
    newGame();
    S.G!.fast = true;
    const t0 = Date.now();
    while (!S.G!.over && Date.now() - t0 < 20000) {
      S.G!.fast = true;
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(S.G!.over).toBe(true);
    const w = S.G!.owner[alive()[0]!];
    expect(alive().every((t) => S.G!.owner[t] === w)).toBe(true);
  }, 30000);
});

describe('Mittelerde', () => {
  test('Kartendatei lädt', async () => {
    const o = (await Bun.file(new URL('../public/maps/mittelerde.json', import.meta.url)).json()) as ProjectFile;
    const P = projFromFile(o);
    S.P = P;
    expect(P.T.filter((t) => !t.dead).length).toBeGreaterThan(20);
    expect(P.links.length).toBeGreaterThan(30);
  });
});
