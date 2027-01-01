import { describe, expect, test } from 'bun:test';
import { aiAttackPick, attackTargets } from '../src/game/ai.ts';
import { income } from '../src/game/rules.ts';
import { ME, aiDiff, battleIncome, defBoni, ergaenzeGefecht, landNachschub, modRoll, nextWaveSize, onBeginTurn, resolve, siegChance, startBattle, welleChance } from '../src/run/battle.ts';
import { AI_ANGRIFF_AB, AI_INCOME_MIN, BEWEG_ERSATZ_HEER, DEF_MAX, DEF_MAX_WUERFEL, OCCUPY_MAX, relicText } from '../src/run/data.ts';
import { halteChance } from '../src/run/ereignisse.ts';
import { allesFrei, setProfil } from '../src/run/profil.ts';
import { chooseVolk, defHinweis, eff, hakenText, landGold, newRun } from '../src/run/run.ts';
import type { FoeModId, MerkmalId, MissionOffer, VolkId } from '../src/run/types.ts';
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
        run.buildings = festung ? [{ id: 'festung', tier: 1, paid: 0 }] : [];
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

describe('C5: Fraktionen urteilen nach echter Siegchance', () => {
  /** Nur zwei Gebiete zählen: ein Stapel der Fraktion neben deiner Hauptstadt */
  function duell(volk: VolkId, stapel: number, wehr: number, vert = 0) {
    const x = gefecht(volk), { run, G, B, a } = x, d = S.P!.adj[a]!.find((v) => G.owner[v] !== ME)!;
    run.stats.verteidigung = vert;
    G.turn = 3;
    // Die Fraktion hat dich gerade erst angegriffen, sie drängt also nicht
    B.letzterAngriff = { 1: 3 };
    B.terrain[a] = 'flach';
    for (const t of alive()) {
      if (t !== a) G.owner[t] = 1;
      G.armies[t] = 1;
    }
    G.armies[a] = wehr;
    G.armies[d] = stapel;
    return { ...x, d };
  }

  test('kein Angriff, wo sie nicht gewinnen kann, auch bei Überzahl', () => {
    // 7 gegen 5 mit voller Verteidigung: nach Köpfen lohnend, mit Würfeln nicht
    const { a, d } = duell('stein', 8, 5, 5);
    expect(siegChance(d, a)).toBeLessThan(AI_ANGRIFF_AB);
    expect(attackTargets(1)).toEqual([]);
    expect(aiAttackPick(1)).toBeNull();
  });

  test('sie greift ab 55 % an und achtet auf Verteidigung und Würfelzahl', () => {
    for (const [volk, vert] of [['land', 0], ['stein', 2], ['asche', 0]] as [VolkId, number][])
      for (let n = 2; n < 20; n++) {
        const { a, d } = duell(volk, n, 4, vert), p = siegChance(d, a);
        expect(attackTargets(1).some((x) => x.d === a)).toBe(p >= AI_ANGRIFF_AB);
      }
  }, 60000);

  test('die Chance stimmt mit ausgewürfelten Kämpfen überein', () => {
    const { G, a, d } = duell('stein', 9, 4, 1), r = rng(4), soll = siegChance(d, a), w = (n: number) => Array.from({ length: n }, () => 1 + ((r() * 6) | 0)).sort((x, y) => y - x);
    let siege = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) {
      let x = 9, y = 4;
      while (x > 1 && y > 0) {
        G.armies[d] = x;
        G.armies[a] = y;
        const o = modRoll(d, a, resolve(w(Math.min(3, x - 1)), w(Math.min(2, y))));
        x -= o.la;
        y -= o.ld;
      }
      if (y <= 0) siege++;
    }
    expect(Math.abs(siege / N - soll)).toBeLessThan(0.03);
  });

  test('schnell genug fürs Handy: alle Angriffe mit großen Stapeln unter 50 ms', () => {
    const { G } = duell('stein', 60, 60, 3);
    for (const t of alive()) G.armies[t] = 30 + t;
    const t0 = performance.now();
    attackTargets(1);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});

describe('Landbonus der Fraktionen', () => {
  /** Fraktion 1 hält genau n Gebiete, Regionsboni ausgeblendet */
  const halte = (n: number, mission: MissionOffer = { id: 'landnahme', target: 7 }) => {
    const x = gefecht('land', 5), { G, B } = x;
    B.mission = mission;
    S.P!.R.forEach((r) => (r.bonus = 0));
    alive().forEach((t) => (G.owner[t] = t === B.capital ? ME : B.neutral));
    alive().filter((t) => t !== B.capital).slice(0, n).forEach((t) => (G.owner[t] = 1));
    return x;
  };

  test('gleiche Regel wie für dich: +1 je 3 Gebiete über 3, zusätzlich zur Basis', () => {
    const basis = (halte(3), battleIncome(1)!);
    expect(basis).toBe(Math.round(AI_INCOME_MIN * aiDiff(5, 20, true)));
    for (const n of [1, 5, 6, 7, 9]) expect((halte(n), battleIncome(1)!) - basis).toBe(landNachschub(n));
  });

  test('Belagerung und Kriegskasse vergrößern den Landbonus nicht, im Log steht er als eigener Posten', () => {
    for (const mission of [{ id: 'landnahme', target: 7 }, { id: 'halten' }] as MissionOffer[]) for (const foe of [[], ['kasse']] as FoeModId[][]) {
      const nach = (n: number) => ((halte(n, mission).B.foe = foe), battleIncome(1)!);
      expect(nach(9) - nach(3)).toBe(2);
      onBeginTurn(1);
      expect(S.G!.battle!.rep!.ev.filter((e) => e.k === 'nachschub' && e.p === 1).at(-1)!.m).toContain('Basis 4');
    }
    halte(9);
    onBeginTurn(1);
    expect(S.G!.battle!.rep!.ev.at(-1)!.m).toContain('Land +2');
  });

  test('Horde, Freie Lande und die freie Partie bekommen keinen', () => {
    const { G, B } = halte(9);
    alive().forEach((t) => (G.owner[t] = B.neutral));
    expect([battleIncome(B.neutral), battleIncome(B.horde)]).toEqual([0, 0]);
    alive().slice(0, 9).forEach((t) => (G.owner[t] = 1));
    delete G.battle;
    // Freie Partie: ein Drittel der Gebiete, mindestens 3
    expect(income(1)).toBe(3);
  });

  test('alter Spielstand mit Nachrücken lädt weiter, der Zuschlag entfällt', () => {
    const { B } = halte(6), vor = battleIncome(1);
    Object.assign(B, { nachruecken: { 1: 1 } });
    ergaenzeGefecht();
    expect(battleIncome(1)).toBe(vor);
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
