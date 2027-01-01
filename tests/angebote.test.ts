import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { BUILDINGS, GENERALS, GENERAL_SLOTS, PROMO_STEP, RELICS, RELIC_MAX_TIER, RELIKT_REGEL, SHOP_SIZE } from '../src/run/data.ts';
import { allesFrei, neuesProfil, setProfil } from '../src/run/profil.ts';
import { bringtNichts, chooseVolk, defMax, eff, generalAuswahl, newRun, promoOptions, rollRarity, rollShop, shopPool } from '../src/run/run.ts';
import type { MerkmalId, Rarity, Run, StatKey, VolkId } from '../src/run/types.ts';
import { rng } from '../src/util.ts';

const VOELKER = ['land', 'stein', 'asche'] as const;
const neu = (volk: VolkId = 'land'): Run => {
  const run = newRun(5);
  chooseVolk(run, volk, rng(1));
  return run;
};
/** Ein zufälliger Stand mitten im Run */
function zufall(seed: number): Run {
  const r = rng(seed), run = neu(VOELKER[(r() * 3) | 0]), w = (n: number) => (r() * n) | 0;
  run.n = 1 + w(19);
  run.merkmal = ([undefined, 'pluendernd', 'baumeisterlich', 'tollkuehn'] as (MerkmalId | undefined)[])[w(4)];
  for (const s of Object.keys(PROMO_STEP) as StatKey[]) run.stats[s] += PROMO_STEP[s] * w(3);
  for (const x of RELICS) if (run.relics.length < 5 && r() < 0.3) run.relics.push({ id: x.id, tier: 1 + w(RELIC_MAX_TIER), paid: 8 });
  for (const x of BUILDINGS) if (run.buildings.length < 2 && r() < 0.5) run.buildings.push({ id: x.id, tier: 1 + w(3), paid: 8 });
  for (let i = w(GENERAL_SLOTS + 1); i > 0; i--) run.generals.push({ id: GENERALS[w(GENERALS.length)]!.id, tier: 1 + w(4) });
  return run;
}

beforeEach(() => setProfil(allesFrei()));
afterAll(() => setProfil(neuesProfil()));

describe('Nützliche Angebote', () => {
  test('1000 Shops: nichts doppelt, nichts Nutzloses, solange es in der Seltenheit etwas anderes gibt', () => {
    for (let i = 0; i < 1000; i++) {
      const run = zufall(i), r = rng(i + 5000);
      run.shop = rollShop(run, r);
      run.shop[(r() * SHOP_SIZE) | 0]!.locked = true;
      const fest = run.shop.find((o) => o.locked)!, L = (run.shop = rollShop(run, r));
      expect(L).toContain(fest);
      expect(L.length).toBe(SHOP_SIZE);
      expect(new Set(L.map((o) => `${o.kind}:${o.id}`)).size, `Shop ${i}`).toBe(SHOP_SIZE);
      for (const o of L) if (o !== fest && bringtNichts(run, o)) {
        const sonst = shopPool(o.rarity).filter((p) => !bringtNichts(run, p) && !L.some((x) => x.kind === p.kind && x.id === p.id));
        expect(sonst, `Shop ${i}: ${o.id}`).toEqual([]);
      }
    }
  });

  test('die Seltenheit bleibt, wie sie ausgelost wurde', () => {
    const run = neu();
    run.n = 14;
    const soll = [0, 0, 0, 0], ist = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) soll[rollRarity(run, rng(i))]!++;
    for (let i = 0; i < 1000; i++) for (const o of rollShop(run, rng(i + 9000))) ist[o.rarity]!++;
    for (const k of [0, 1, 2, 3]) expect(Math.abs(ist[k]! - soll[k]!) / 4000, `Seltenheit ${k}`).toBeLessThan(0.03);
  });

  test('nutzlos: höchste Stufe, voller Schild, kein Platz, kein Wert steigt', () => {
    const run = neu();
    run.relics = [{ id: 'trommel', tier: RELIC_MAX_TIER, paid: 0 }];
    expect(bringtNichts(run, { kind: 'relic', id: 'trommel' })).toBe(true);
    run.stats.verteidigung = defMax(run);
    expect(bringtNichts(run, { kind: 'relic', id: 'ruestung' })).toBe(true);
    expect(bringtNichts(run, { kind: 'building', id: 'festung' })).toBe(true);
    expect(bringtNichts(run, { kind: 'promo', id: 'verteidigung' })).toBe(true);
    expect(bringtNichts(run, { kind: 'relic', id: 'kronbanner' })).toBe(false);
    run.buildings = [{ id: 'mine', tier: 3, paid: 0 }, { id: 'festung', tier: 1, paid: 0 }];
    expect(BUILDINGS.map((b) => bringtNichts(run, { kind: 'building', id: b.id }))).toEqual([true, true, false]);
    run.generals = Array.from({ length: GENERAL_SLOTS }, () => ({ id: 'brand', tier: 2 }));
    expect(bringtNichts(run, { kind: 'general', id: 'bogen' })).toBe(true);
    run.merkmal = 'pluendernd';
    expect(bringtNichts(run, { kind: 'relic', id: 'grundbuch' })).toBe(true);
    // Volle Reliktleiste: tauschen geht immer
    run.relics = ['muenze', 'steuerbuch', 'waage', 'stiefel', 'schleuder'].map((id) => ({ id, tier: 1, paid: 0 }));
    expect(bringtNichts(run, { kind: 'relic', id: 'rekruten' })).toBe(false);
  });

  test('Relikte ohne steigenden Wert stehen in der Liste mit eigener Regel', () => {
    for (const x of RELICS) if (!RELIKT_REGEL.includes(x.id)) expect(bringtNichts(neu(), { kind: 'relic', id: x.id }), x.name).toBe(false);
  });

  test('Beförderung und Generäle: Nutzloses kommt nur, wenn sonst zu wenig da ist', () => {
    const run = neu('stein');
    run.stats.verteidigung = 9;
    for (let i = 0; i < 200; i++) {
      const L = promoOptions(run, rng(i));
      expect(L.length).toBe(4);
      expect(L.some((o) => o.stat === 'verteidigung')).toBe(false);
    }
    run.n = 9;
    run.generals = [{ id: 'brand', tier: 1 }, { id: 'quartier', tier: 1 }, ...Array.from({ length: 4 }, () => ({ id: 'bogen', tier: 4 }))];
    for (let i = 0; i < 50; i++) expect(generalAuswahl(run, 2, rng(i)).sort()).toEqual(['brand', 'quartier']);
    run.generals = Array.from({ length: GENERAL_SLOTS }, () => ({ id: 'bogen', tier: 4 }));
    expect(generalAuswahl(run, 2, rng(1)).length).toBe(2);
  });

  test('der Run bleibt beim Würfeln unverändert', () => {
    const run = zufall(3), vor = JSON.stringify(run);
    rollShop(run, rng(1));
    expect(JSON.stringify(run)).toBe(vor);
    expect(eff(run).heer).toBeGreaterThan(0);
  });
});
