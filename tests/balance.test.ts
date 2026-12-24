import { describe, expect, test } from 'bun:test';
import { ME, defBoni, modRoll, nextWaveSize, onBeginTurn, resolve, startBattle, welleChance } from '../src/run/battle.ts';
import { BEWEG_ERSATZ_HEER, DEF_MAX, DEF_MAX_WUERFEL, OCCUPY_MAX, relicText } from '../src/run/data.ts';
import { halteChance } from '../src/run/ereignisse.ts';
import { allesFrei, setProfil } from '../src/run/profil.ts';
import { chooseVolk, defHinweis, eff, hakenText, landGold, newRun } from '../src/run/run.ts';
import type { MerkmalId, VolkId } from '../src/run/types.ts';
import { S, alive } from '../src/state.ts';
import { rng } from '../src/util.ts';

function gefecht(volk: VolkId = 'stein', n = 3, seed = 5) {
  setProfil(allesFrei());
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(seed));
  run.n = n;
  run.mission = { id: 'halten' };
  run.stage = 'battle';
  startBattle();
  const G = S.G!, B = G.battle!, a = B.capital, d = S.P!.adj[a]!.find((v) => G.owner[v] !== ME)!;
  return { run, G, B, a, d };
}
const summe = (L: number[]) => L.reduce((s, v) => s + v, 0);

describe('C1: Obergrenze der Verteidigung', () => {
  test('gilt für jede Kombination der Quellen, mit einem und mit zwei Würfeln', () => {
    for (const volk of ['land', 'stein', 'asche'] as VolkId[]) for (const merkmal of [undefined, 'verschanzt', 'tollkuehn'] as (MerkmalId | undefined)[])
      for (const plus of [0, 1, 4]) for (const ruestung of [0, 1, 3]) for (const berg of [false, true]) for (const festung of [false, true]) for (const tuerme of [false, true]) for (const n of [1, 2, 6]) {
        const { run, G, B, a, d } = basis(volk);
        run.merkmal = merkmal;
        run.stats.verteidigung = grund[volk] + plus;
        run.relics = ruestung ? [{ id: 'ruestung', tier: ruestung, paid: 0 }] : [];
        B.terrain[a] = berg ? 'berg' : 'flach';
        run.buildings = festung ? ['festung'] : [];
        B.place = festung ? [a] : [];
        B.razed = [false];
        B.foe = tuerme ? ['tuerme'] : [];
        B.angriffe = [];
        G.armies[a] = n;
        const w = volk === 'asche' ? 1 : Math.min(2, n), v = defBoni(a), r = modRoll(d, a, resolve([1], Array(w).fill(1))), mehr = r.dd.map((x) => x - 1);
        const soll = Math.min(v.summe, DEF_MAX, DEF_MAX_WUERFEL * w);
        expect(v.dB).toBe(tuerme && soll > 0 ? soll - 1 : soll);
        expect(Math.max(...mehr)).toBeLessThanOrEqual(DEF_MAX_WUERFEL);
        expect(summe(mehr)).toBe(Math.max(0, v.dB));
        expect(summe(v.mods.map((m) => m.v ?? 0))).toBe(v.dB);
      }
  });

  test('eine einzelne Armee mit Verteidigung 5 ist zu schlagen', () => {
    const { run, G, B, a } = gefecht();
    run.stats.verteidigung = 4;
    G.armies[a] = 1;
    B.terrain[a] = 'flach';
    expect(defBoni(a).summe).toBe(5);
    const p = halteChance(8, 1, 2, (ad, dd) => resolve(ad, dd.map((x) => Math.min(6, x + defBoni(a, 1).dB))));
    expect(p).toBeLessThan(0.1);
    expect(p).toBeGreaterThan(0);
  });

  test('Chance gegen eine Welle rechnet mit derselben Grenze', () => {
    const { run, G, B, a } = gefecht();
    B.waves = [a];
    B.terrain[a] = 'flach';
    G.armies[a] = 3;
    run.stats.verteidigung = 2;
    const drei = welleChance(a);
    run.stats.verteidigung = 9;
    expect(welleChance(a)).toBe(drei);
    run.stats.verteidigung = 0;
    expect(welleChance(a)).toBeLessThan(drei);
    expect(nextWaveSize()).toBeGreaterThan(0);
  });

  test('Shop und Beförderung nennen Angebote, deren Verteidigung nichts mehr bringt', () => {
    const { run } = gefecht();
    run.stats.verteidigung = DEF_MAX;
    expect(defHinweis(run, { kind: 'promo', id: 'verteidigung' })).toContain('höchstens 3 wirken');
    expect(defHinweis(run, { kind: 'relic', id: 'ruestung' })).not.toBe('');
    expect(defHinweis(run, { kind: 'building', id: 'festung' })).not.toBe('');
    expect(defHinweis(run, { kind: 'promo', id: 'angriff' })).toBe('');
    expect(run.relics).toEqual([]);
    run.stats.verteidigung = DEF_MAX - 1;
    expect(defHinweis(run, { kind: 'promo', id: 'verteidigung' })).toBe('');
  });
});

describe('C3: Gold im Gefecht', () => {
  test('Gebiete bringen 1 Gold je 2, mit Grundbuch 1 je Gebiet', () => {
    const { run } = gefecht('land');
    expect([0, 1, 2, 5, 8].map((n) => landGold(eff(run), n))).toEqual([0, 0, 1, 2, 4]);
    run.relics = [{ id: 'grundbuch', tier: 1, paid: 0 }];
    expect([1, 5, 8].map((n) => landGold(eff(run), n))).toEqual([1, 5, 8]);
    expect(relicText('grundbuch').text).toBe('1 Gold je Gebiet am Gefechtsende statt 1 Gold je 2 Gebiete');
    expect(relicText('grundbuch', 2).text).toStartWith('3 Gold je 2 Gebiete');
  });

  test('Besatzungssold endet bei 4 Gold je Gefecht, auch mit Goldrelikten und über mehrere Züge', () => {
    for (const relikt of [false, true]) {
      const { run, G, B } = gefecht('land'), fremd = alive().filter((t) => G.owner[t] !== ME);
      if (relikt) run.relics = [{ id: 'waage', tier: 3, paid: 0 }];
      B.earned = 0;
      for (const L of [fremd.slice(0, 3), fremd.slice(3, 6), fremd.slice(0, 2)]) {
        for (const t of L) G.owner[t] = ME;
        B.taken = L.slice();
        onBeginTurn(ME);
      }
      expect(B.pay!.hold).toBe(OCCUPY_MAX);
      expect(B.earned).toBe(OCCUPY_MAX);
    }
  });
});

describe('C4: Nachteile kosten immer etwas', () => {
  test('Schwere Rüstung kostet Heeresgröße, wenn die Beweglichkeit schon 1 ist', () => {
    const { run } = gefecht('stein'), vor = eff(run);
    expect(vor.beweglichkeit).toBe(1);
    for (const t of [1, 2, 3]) {
      run.relics = [{ id: 'ruestung', tier: t, paid: 0 }];
      const e = eff(run);
      expect([e.beweglichkeit, e.heer]).toEqual([1, Math.max(3, vor.heer - BEWEG_ERSATZ_HEER * t)]);
      expect(hakenText(run, 'ruestung', t)).toStartWith(`−${vor.heer - e.heer} Heeresgröße`);
    }
  });
  test('wer Beweglichkeit hat, verliert erst sie', () => {
    const { run } = gefecht('land'), vor = eff(run);
    run.relics = [{ id: 'ruestung', tier: 1, paid: 0 }];
    expect([eff(run).beweglichkeit, eff(run).heer]).toEqual([vor.beweglichkeit - 1, vor.heer]);
    expect(hakenText(run, 'ruestung', 1)).toBe('−1 Beweglichkeit');
    run.relics[0]!.tier = 3;
    expect([eff(run).beweglichkeit, eff(run).heer]).toEqual([1, vor.heer - 2 * BEWEG_ERSATZ_HEER]);
    // Stiefel fangen den Verlust auf
    run.relics.push({ id: 'stiefel', tier: 1, paid: 0 });
    expect(eff(run).beweglichkeit).toBe(1);
    expect(eff(run).heer).toBe(vor.heer - 2);
  });
});

/** Ein Gefecht je Volk genügt, die Quellen werden darin umgestellt */
const lager = new Map<VolkId, ReturnType<typeof gefecht>>(), grund = {} as Record<VolkId, number>;
function basis(volk: VolkId) {
  let x = lager.get(volk);
  if (!x) {
    lager.set(volk, (x = gefecht(volk)));
    grund[volk] = x.run.stats.verteidigung;
  }
  S.run = x.run;
  return x;
}
