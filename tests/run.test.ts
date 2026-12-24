import { describe, expect, test } from 'bun:test';
import { aiAttackPick, aiTurn, attackTargets, spaeherZiele } from '../src/game/ai.ts';
import { conquer, gTap, log, reach, terrOf } from '../src/game/rules.ts';
import {
  ME, fixRegion, goalTiles, missing, missionProgress, announcePlan, ergaenzeGefecht, lastRound, nebenanText, canHire, hire, soeldnerPreis, landNachschub, bisLandbonus, nachschubText, welleChance, planSize, planTarget, canUseOrder, useOrder, addAll, addTop, autoPlace, buildingAt, nextPlace, modRoll, onBeginTurn, underdog, aiDiff, logText, aiIncomeMin, announceUnrest, battleIncome, bump, finishBattle, isFaction, onRound, onConquer, markInfo, missionDone, onEndTurn, resolve, startBattle, tickUnrest, waveSize,
} from '../src/run/battle.ts';
import type { MissionOffer } from '../src/run/types.ts';
import { MISSIONS, REGION_ANTEIL_MAX, REGION_FEHLT_MIN, SIEGE_INCOME, FOE_MODS, relicOf, CAPITAL_GRACE_ROUNDS, LOG_KEEP, OCCUPY_GOLD, TURN_LIMIT, AI_ELITE, AI_GROWTH, AI_GROWTH_ACT2, AI_INCOME_MIN, AI_INCOME_MIN_START, GENERAL_SLOTS, PROMO_OPTIONS_TEIL, SOLD_BASE, SOLD_PER_N, LAND_GOLD, RARITY_FROM, BUILDING_MAX_TIER, BUILDING_SLOTS, buildingOf, HELDENLIED_CAP, TODESMUT_HEER, RELIC_MAX_TIER, RELIC_SLOTS, actOf, relicText, actRange, isBoss, REBEL_ARMIES, SHOP_SIZE, UNREST_FROM_ROUND, UNREST_NEED, UNREST_ROUNDS } from '../src/run/data.ts';
import { vorschau } from '../src/run/aufstellung.ts';
import { kronen, missionLast } from '../src/run/kronen.ts';
import { MAP_MAX, MAP_MIN, battleMap, previewRegion } from '../src/run/mapgen.ts';
import {
  missionFolge, missionLohn, rollMissions, rollBosses, afterResult, bossOf, buy, canBuy, chooseMission, resolvePending, sellBuilding, sellRelic, swapBuy, defaultMission, chooseVolk, eff, landGold, leaveShop, migrateRun, rollFoe, maxRarity, newRun, priceOf, promoOptions, promote, soldOf, rerollCost, reroll, rollShop, settle, toggleLock,
} from '../src/run/run.ts';
import { JSON_MARK, reportFile, reportText } from '../src/run/report.ts';
import { S, alive, opt, regMembers } from '../src/state.ts';
import { NAME_BLOCK, SY1, rng, rollName } from '../src/util.ts';

describe('Kronenfeldzug: Karten', () => {
  test('frische Karte mit 12–20 Gebieten in 2–3 Regionen', () => {
    for (const seed of [1, 42, 777]) {
      const P = battleMap(seed, 'Test');
      const n = alive().length;
      expect(n).toBeGreaterThanOrEqual(MAP_MIN);
      expect(n).toBeLessThanOrEqual(MAP_MAX);
      expect(P.R.length).toBeGreaterThanOrEqual(2);
      expect(P.R.length).toBeLessThanOrEqual(3);
      // alles zusammenhängend
      const ids = alive(), seen = new Set([ids[0]!]), q = [ids[0]!];
      for (let h = 0; h < q.length; h++) for (const b of P.adj[q[h]!]!) if (!seen.has(b)) (seen.add(b), q.push(b));
      expect(seen.size).toBe(n);
    }
  }, 30000);
});

describe('Kronenfeldzug: Shop und Beförderung', () => {
  const fresh = () => {
    const run = newRun(5);
    chooseVolk(run, 'land', rng(1));
    return run;
  };

  test('Landvolk hat eine Auswahl mehr', () => {
    const run = fresh();
    expect(promoOptions(run, rng(2)).length).toBe(5);
    chooseVolk(run, 'stein', rng(1));
    expect(promoOptions(run, rng(2)).length).toBe(4);
    expect(eff(run).verteidigung).toBe(1);
    expect(eff(run).beweglichkeit).toBe(1);
  });

  test('Neuwürfeln wird teurer, Sperren bleibt liegen', () => {
    const run = fresh();
    run.gold = 100;
    promote(run, 0, rng(3));
    expect(run.shop.length).toBe(SHOP_SIZE);
    const c0 = rerollCost(run);
    toggleLock(run, 0);
    const kept = run.shop[0]!;
    expect(reroll(run, rng(4))).toBe(true);
    expect(rerollCost(run)).toBeGreaterThan(c0);
    expect(run.shop[0]).toBe(kept);
    leaveShop(run, rng(5));
    expect(run.n).toBe(2);
    run.stage = 'promo';
    run.promo = promoOptions(run, rng(6));
    promote(run, 0, rng(7));
    expect(run.shop[0]!.id).toBe(kept.id);
    expect(run.shop.length).toBe(SHOP_SIZE);
  });

  test('Preise steigen, Seltenheit erst ab bestimmten Gefechten', () => {
    expect(priceOf(10, 'relic', 0)).toBeGreaterThan(priceOf(1, 'relic', 0));
    expect(maxRarity(1)).toBe(0);
    expect(maxRarity(RARITY_FROM[1])).toBe(1);
    expect(maxRarity(RARITY_FROM[3])).toBe(3);
    const run = fresh();
    for (let i = 0; i < 30; i++) for (const o of rollShop(run, rng(i))) expect(o.rarity).toBe(0);
  });

  test('zwei gleiche Generäle werden zusammengelegt, höchstens 6 Plätze', () => {
    const run = fresh();
    run.gold = 1000;
    run.shop = [
      { kind: 'general', id: 'quartier', rarity: 0, price: 5 },
      { kind: 'general', id: 'quartier', rarity: 0, price: 5 },
    ];
    expect(buy(run, 0)).toBe(true);
    expect(buy(run, 1)).toBe(true);
    expect(run.generals).toEqual([{ id: 'quartier', tier: 2 }]);
    expect(eff(run).nachschub).toBe(run.stats.nachschub + 4);
    run.generals = Array.from({ length: GENERAL_SLOTS }, (_, i) => ({ id: ['belagerer', 'bogen', 'brand', 'sturm', 'quartier', 'belagerer'][i]!, tier: i === 5 ? 2 : 1 }));
    run.shop = [{ kind: 'general', id: 'sturm', rarity: 1, price: 5 }, { kind: 'general', id: 'quartier', rarity: 0, price: 5 }];
    // Platz voll, aber Sturmrufer I lässt sich zusammenlegen
    expect(buy(run, 0)).toBe(true);
    expect(run.generals.find((g) => g.id === 'sturm')!.tier).toBe(2);
  });

  test('Sold für jedes überstandene Gefecht, nicht bei Niederlage', () => {
    for (const o of ['sieg', 'teil', 'niederlage'] as const) {
      const run = fresh();
      run.n = 3;
      chooseMission(run, 0);
      expect(settle(run, o, 0, o === 'sieg', rng(1)).sold).toBe(o === 'niederlage' ? 0 : Math.round(SOLD_BASE + 3 * SOLD_PER_N));
    }
  });

  test('Niederlage beendet den Run, Teilerfolg bringt keinen Missionsbonus', () => {
    const run = fresh();
    chooseMission(run, 0);
    const r = settle(run, 'teil', 10, false, rng(1));
    expect(r.bonus).toBe(0);
    expect(r.sold).toBe(soldOf(eff(run), 1));
    expect(run.gold).toBe(10 + soldOf(eff(run), 1));
    afterResult(run, rng(2));
    // Teilerfolg: Beförderung mit weniger Auswahl (Landvolk +1)
    expect(run.stage).toBe('promo');
    expect(run.promo.length).toBe(PROMO_OPTIONS_TEIL + 1);
    promote(run, 0, rng(3));
    expect(run.shop.length).toBe(SHOP_SIZE);
    settle(run, 'niederlage', 3, false, rng(1));
    afterResult(run);
    expect(run.stage).toBe('over');
  });
});

describe('Kronenfeldzug: Reliktleiste', () => {
  const fresh = () => {
    const run = newRun(5);
    chooseVolk(run, 'land', rng(1));
    run.gold = 1000;
    return run;
  };
  const offer = (id: string, price = 10) => ({ kind: 'relic' as const, id, rarity: 0 as const, price });

  test('gleiches Relikt hebt die Stufe statt einen Platz zu belegen, Wirkung mal Stufe', () => {
    const run = fresh(), n0 = eff(run).nachschub;
    run.shop = [offer('trommel'), offer('trommel', 12), offer('trommel'), offer('trommel')];
    expect(buy(run, 0)).toBe(true);
    expect(buy(run, 1)).toBe(true);
    expect(run.relics).toEqual([{ id: 'trommel', tier: 2, paid: 22 }]);
    expect(eff(run).nachschub).toBe(n0 + 2);
    expect(buy(run, 2)).toBe(true);
    expect(run.relics[0]!.tier).toBe(RELIC_MAX_TIER);
    expect(canBuy(run, 3)).toBe('Höchste Stufe');
    expect(relicText('trommel', 3).text).toBe('+3 Nachschub');
    // Nachteile wachsen mit
    run.relics = [{ id: 'blutbanner', tier: 2, paid: 0 }];
    expect(eff(run).verteidigung).toBe(-2);
  });

  test('Verkaufen bringt die Hälfte des bezahlten Preises', () => {
    const run = fresh();
    run.relics = [{ id: 'trommel', tier: 2, paid: 23 }];
    const g = run.gold;
    expect(sellRelic(run, 0)).toBe(11);
    expect(run.gold).toBe(g + 11);
    expect(run.relics.length).toBe(0);
  });

  test('volle Leiste: Kauf nur gegen Verkauf, Belohnung wartet auf eine Entscheidung', () => {
    const run = fresh();
    run.relics = ['trommel', 'rekruten', 'steuerbuch', 'muenze', 'waage'].map((id) => ({ id, tier: 1, paid: 10 }));
    expect(run.relics.length).toBe(RELIC_SLOTS);
    run.shop = [offer('blutbanner'), offer('trommel')];
    expect(canBuy(run, 0)).toBe('Reliktleiste voll');
    expect(buy(run, 0)).toBe(false);
    // Stufe heben geht auch bei voller Leiste
    expect(canBuy(run, 1)).toBeNull();
    const g = run.gold;
    expect(swapBuy(run, 0, 1)).toBe(true);
    expect(run.gold).toBe(g + 5 - 10);
    expect(run.relics.map((r) => r.id)).toEqual(['trommel', 'steuerbuch', 'muenze', 'waage', 'blutbanner']);
    // Belohnung der Region-Mission bei voller Leiste
    run.relics = ['trommel', 'rekruten', 'steuerbuch', 'muenze', 'muenze2'].map((id, i) => ({ id: i === 4 ? 'altekarte' : id, tier: 1, paid: 10 }));
    run.mission = { id: 'region' };
    const res = settle(run, 'sieg', 0, true, rng(3));
    expect(res.relic).toBeTruthy();
    expect(run.pending?.id).toBe(res.relic!);
    expect(run.relics.length).toBe(RELIC_SLOTS);
    resolvePending(run, 0);
    expect(run.pending).toBeNull();
    expect(run.relics.some((r) => r.id === res.relic)).toBe(true);
    expect(run.relics.some((r) => r.id === 'trommel')).toBe(false);
    // Auslassen
    run.pending = { id: 'blutbanner', paid: 14 };
    resolvePending(run, -1);
    expect(run.pending).toBeNull();
    expect(run.relics.length).toBe(RELIC_SLOTS);
  });

  test('alte Spielstände: Liste von Ids wird zur Leiste, Doppelte werden zu Stufen', () => {
    const run = fresh() as unknown as Record<string, unknown>;
    run.relics = ['trommel', 'trommel', 'waage', 'trommel', 'trommel'];
    delete run.pending;
    const m = migrateRun(run as unknown as ReturnType<typeof newRun>);
    expect(m.pending).toBeNull();
    expect(m.relics.map((r) => [r.id, r.tier])).toEqual([['trommel', RELIC_MAX_TIER], ['waage', 1]]);
    expect(m.relics[0]!.paid).toBe(3 * priceOf(m.n, 'relic', 0));
  });
});

describe('Kronenfeldzug: Würfel', () => {
  test('+1 auf den höchsten Würfel, höchstens 6', () => {
    expect(bump([5, 3, 1], 1)).toEqual([6, 3, 1]);
    expect(bump([6, 3], 2)).toEqual([6, 4]);
    expect(bump([2, 1], -3)).toEqual([1, 1]);
    const r = resolve([6, 2], [5, 2]);
    expect(r.ld).toBe(1);
    expect(r.la).toBe(1);
  });
});

describe('Kronenfeldzug: Gefecht', () => {
  test('Gefecht läuft bis zum Zuglimit oder zur Niederlage', async () => {
    opt.dice = 'tray';
    const run = (S.run = newRun(99));
    chooseVolk(run, 'stein', rng(1));
    chooseMission(run, 0);
    startBattle();
    const G = S.G!, B = G.battle!;
    expect(G.owner[B.capital]).toBe(ME);
    expect(G.players.length).toBeGreaterThanOrEqual(3);
    expect(alive().filter((t) => G.owner[t] === ME).length).toBeGreaterThanOrEqual(2);
    // Verschieben nur 1 Gebiet weit (Steinvolk)
    const far = reach(B.capital, ME, 1);
    for (const t of far) expect(S.P!.adj[B.capital]!.includes(t)).toBe(true);
    // Der Mensch spielt hier wie ein Computer
    G.players[ME]!.ai = true;
    G.fast = true;
    void aiTurn();
    const t0 = Date.now();
    while (!G.over && Date.now() - t0 < 25000) {
      G.fast = true;
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(G.over).toBe(true);
    expect(B.outcome).toBeDefined();
    expect(G.turn).toBeLessThanOrEqual(B.limit + 1);
    expect(run.stage).toBe('result');
    if (B.outcome === 'sieg') expect(missionDone()).toBe(true);
    if (B.outcome !== 'niederlage') expect(G.owner[B.capital]).toBe(ME);
  }, 30000);
});

/** Gefecht ohne Oberfläche aufbauen. */
function battleFor(seed: number, n = 1, volk: 'land' | 'stein' = 'land', mission: MissionOffer = { id: 'halten' }) {
  opt.dice = 'tray';
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(1));
  run.n = n;
  run.missions = isBoss(n, run.length) ? [] : [mission];
  run.mission = isBoss(n, run.length) ? defaultMission(run) : null;
  chooseMission(run, 0);
  startBattle();
  return { run, G: S.G!, B: S.G!.battle! };
}

describe('Kronenfeldzug: Unterzahl', () => {
  /** Eigenes Gebiet a mit feindlichem Nachbarn d */
  const pair = (): [number, number] => {
    const G = S.G!;
    for (const a of alive().filter((t) => G.owner[t] === ME)) for (const d of S.P!.adj[a]!) if (G.owner[d] !== ME) return [a, d];
    throw new Error('kein Paar');
  };
  const setup = (relics: [string, number][] = []) => {
    const o = battleFor(11), [a, d] = pair();
    o.run.relics = relics.map(([id, tier]) => ({ id, tier, paid: 10 }));
    o.B.rerolls = 0;
    o.G.armies[a] = 3;
    o.G.armies[d] = 5;
    return { ...o, a, d };
  };

  test('wird einmal zu Beginn des Angriffs festgestellt und gilt bis zur Eroberung', () => {
    const { G, a, d } = setup();
    expect(underdog(a, d)).toBe(true);
    // Der Verteidiger verliert Armeen, der Angriff bleibt in Unterzahl
    G.armies[d] = 1;
    expect(underdog(a, d)).toBe(true);
    onBeginTurn(ME);
    expect(underdog(a, d)).toBe(false);
    // Gleich viele Armeen sind keine Unterzahl
    onBeginTurn(ME);
    G.armies[d] = 3;
    expect(underdog(a, d)).toBe(false);
    // Angriffe der KI zählen nie
    expect(underdog(d, a)).toBe(false);
  });

  test('Schleuder: Stufe I +1 auf den höchsten Würfel, II +1 und III +2 auf alle', () => {
    const { run, G, B, a, d } = setup([['schleuder', 1]]);
    expect(addTop([4, 6, 2].sort((x, y) => y - x), 1)).toEqual([6, 4, 2]);
    expect(addAll([6, 2], 2)).toEqual([6, 4]);
    expect(modRoll(a, d, resolve([4, 2], [5, 3])).ad).toEqual([5, 2]);
    run.relics[0]!.tier = 2;
    expect(modRoll(a, d, resolve([4, 2], [5, 3])).ad).toEqual([5, 3]);
    run.relics[0]!.tier = 3;
    expect(modRoll(a, d, resolve([4, 2], [5, 3])).ad).toEqual([6, 4]);
    expect(B.trig!.schleuder).toBe(3);
    // Ohne Unterzahl keine Wirkung
    onBeginTurn(ME);
    G.armies[a] = 9;
    expect(modRoll(a, d, resolve([4, 2], [5, 3])).ad).toEqual([4, 2]);
  });

  test('Davids Krone: Gleichstand gewinnt in Unterzahl der Angreifer, sonst −1 Angriff', () => {
    const { G, B, a, d } = setup([['davidskrone', 1]]);
    const r = modRoll(a, d, resolve([5, 3], [5, 3]));
    expect([r.la, r.ld, r.tie]).toEqual([0, 2, true]);
    expect(B.trig!.davidskrone).toBe(1);
    onBeginTurn(ME);
    G.armies[a] = 9;
    const n = modRoll(a, d, resolve([5, 3], [4, 3]));
    expect(n.ad).toEqual([4, 3]);
    expect([n.la, n.ld]).toEqual([2, 0]);
  });

  test('Heldenlied wächst mit jeder Eroberung in Unterzahl bis zur Grenze und zahlt am Gefechtsende', () => {
    const { run, G, a, d } = setup([['heldenlied', 1]]);
    const own = G.owner[d]!;
    for (let i = 0; i < HELDENLIED_CAP[0] + 2; i++) {
      G.owner[d] = own;
      G.armies[a] = 3;
      G.armies[d] = 5;
      expect(underdog(a, d)).toBe(true);
      G.owner[d] = ME;
      onConquer(d, ME, a);
    }
    expect(run.relics[0]!.grow).toBe(HELDENLIED_CAP[0]);
    // Eroberung ohne Unterzahl zählt nicht
    run.relics[0]!.tier = 2;
    G.owner[d] = own;
    G.armies[a] = 9;
    underdog(a, d);
    G.owner[d] = ME;
    onConquer(d, ME, a);
    expect(run.relics[0]!.grow).toBe(HELDENLIED_CAP[0]);
    expect(eff(run).nachschub).toBe(run.stats.nachschub - 1);
    finishBattle('teil');
    expect(run.result!.parts!.extra).toEqual([['Heldenlied', HELDENLIED_CAP[0]]]);
  });

  test('Todesmut: nach einer Eroberung in Unterzahl zählt der nächste Angriff im Zug auch als Unterzahl', () => {
    const { run, G, B, a, d } = setup([['todesmut', 1]]);
    expect(eff(run).heer).toBe(Math.max(3, run.stats.heer + TODESMUT_HEER));
    const others = alive().filter((t) => t !== a && t !== d);
    expect(underdog(a, d)).toBe(true);
    G.owner[d] = ME;
    onConquer(d, ME, a);
    expect(B.mut).toBe(1);
    G.armies[d] = 9;
    expect(underdog(d, others[0]!)).toBe(true);
    expect(B.trig!.todesmut).toBe(1);
    expect(underdog(d, others[1]!)).toBe(false);
    // Neuer Zug: Todesmut verfällt
    B.mut = 1;
    onBeginTurn(ME);
    expect(underdog(d, others[2]!)).toBe(false);
  });
});

describe('Kronenfeldzug: Bauten', () => {
  const setup = (bs: string[], tier = 1) => {
    opt.dice = 'tray';
    const run = (S.run = newRun(13));
    chooseVolk(run, 'land', rng(1));
    run.buildings = bs.map((id) => ({ id, tier, paid: 8 }));
    run.missions = [{ id: 'halten' }];
    chooseMission(run, 0);
    startBattle();
    const G = S.G!, B = G.battle!;
    B.rerolls = 0;
    return { run, G, B };
  };
  const foeNext = (t: number) => S.P!.adj[t]!.find((v) => S.G!.owner[v] !== ME)!;

  const imShop = (ids: string[]) => {
    const run = newRun(5);
    chooseVolk(run, 'land', rng(1));
    run.gold = 1000;
    run.shop = ids.map((id) => ({ kind: 'building' as const, id, rarity: 0 as const, price: 8 }));
    return run;
  };

  test('Shop: 2 Plätze, ein zweiter Kauf hebt die Stufe statt einen Platz zu belegen, bei Stufe III ist Schluss', () => {
    const run = imShop(['mine', 'festung', 'heldenmal', 'mine', 'mine', 'mine']);
    expect([buy(run, 0), buy(run, 1)]).toEqual([true, true]);
    expect(run.buildings).toHaveLength(BUILDING_SLOTS);
    expect(canBuy(run, 2)).toBe('Alle Plätze für Bauten sind belegt');
    expect([buy(run, 3), buy(run, 4)]).toEqual([true, true]);
    expect(run.buildings).toEqual([{ id: 'mine', tier: BUILDING_MAX_TIER, paid: 24 }, { id: 'festung', tier: 1, paid: 8 }]);
    expect(canBuy(run, 5)).toBe('Höchste Stufe');
    // Verkaufen bringt die Hälfte dessen, was er gekostet hat
    const g = run.gold;
    sellBuilding(run, 0);
    expect(run.gold - g).toBe(12);
    expect(run.buildings.map((o) => o.id)).toEqual(['festung']);
    expect(canBuy(run, 2)).toBeNull();
  });

  test('alte Spielstände: Doppelte werden Stufen, das vierte Exemplar bringt den halben Preis, drei verschiedene bleiben', () => {
    const alt = (L?: string[]) => {
      const run = imShop([]);
      (run as unknown as { buildings?: string[] }).buildings = L;
      return migrateRun(JSON.parse(JSON.stringify(run)) as typeof run);
    };
    const p = priceOf(newRun(5).n, 'building', buildingOf('mine').rarity);
    expect(alt().buildings).toEqual([]);
    const m = alt(['mine', 'festung', 'mine', 'heldenmal']);
    expect(m.buildings.map((o) => [o.id, o.tier])).toEqual([['mine', 2], ['festung', 1], ['heldenmal', 1]]);
    expect([m.buildings[0]!.paid, m.gold]).toEqual([2 * p, 1000]);
    const v = alt(['mine', 'mine', 'mine', 'mine']);
    expect(v.buildings).toEqual([{ id: 'mine', tier: 3, paid: 3 * p }]);
    expect(v.gold).toBe(1000 + Math.floor(p / 2));
    // Ein zweites Laden ändert nichts
    expect(migrateRun(JSON.parse(JSON.stringify(v)) as typeof v)).toEqual(v);
  });

  test('alte Spielstände im laufenden Gefecht: ein stehendes Exemplar gewinnt, danach eines, das noch zu setzen ist', () => {
    const legen = (L: string[], place: number[], razed: boolean[]) => {
      const run = imShop([]), b = { place, razed };
      (run as unknown as { buildings: string[] }).buildings = L;
      migrateRun(run, b);
      expect([b.place.length, b.razed.length]).toEqual([run.buildings.length, run.buildings.length]);
      return [b.place, b.razed];
    };
    expect(legen(['mine', 'festung', 'mine'], [4, 5, 6], [true, false, false])).toEqual([[6, 5], [false, false]]);
    expect(legen(['mine', 'mine'], [4, -1], [true, false])).toEqual([[-1], [false]]);
    expect(legen(['mine', 'mine'], [4, 6], [true, true])).toEqual([[4], [true]]);
    expect(legen(['mine', 'heldenmal'], [4, -2], [false, false])).toEqual([[4, -2], [false, false]]);
  });

  test('Festung ab Stufe II: Armeen beim Setzen, Verteidigung bleibt gleich', () => {
    for (const tier of [1, 2, 3]) {
      const { G, B } = setup(['festung'], tier), vor = G.armies[B.capital]!;
      autoPlace();
      expect(G.armies[B.capital]! - vor).toBe([0, 2, 3][tier - 1]!);
      expect(modRoll(foeNext(B.capital), B.capital, resolve([6, 5], [3, 2])).dd).toEqual([5, 3]);
    }
  });

  test('Heldenmal: +1 / +2 / +3 nach Stufe', () => {
    for (const tier of [1, 2, 3]) {
      const { G, B } = setup(['heldenmal'], tier);
      autoPlace();
      const a = B.place![0]!, d = foeNext(a);
      G.armies[a] = 4;
      G.armies[d] = 9;
      expect(modRoll(a, d, resolve([3, 2, 1], [6, 6])).ad.reduce((x, y) => x + y, 0)).toBe(6 + tier);
    }
  });

  test('Bauphase zu Beginn: nur eigene Gebiete, einer je Gebiet, Automatisch setzt die Festung in die Hauptstadt', () => {
    const { G, B } = setup(['mine', 'festung']);
    expect(nextPlace()).toBe(0);
    const foe = alive().find((t) => G.owner[t] !== ME)!;
    gTap(foe);
    expect(B.place![0]).toBe(-1);
    const own = alive().find((t) => G.owner[t] === ME && t !== B.capital)!;
    gTap(own);
    expect(B.place![0]).toBe(own);
    // Während der Bauphase werden keine Armeen gesetzt
    expect(G.phase).toBe('reinforce');
    autoPlace();
    expect(B.place![1]).toBe(B.capital);
    expect(nextPlace()).toBe(-1);
  });

  test('Festung: +2 Verteidigung, fällt mit dem Gebiet für den Rest des Gefechts', () => {
    const { G, B } = setup(['festung']);
    autoPlace();
    const t = B.capital, a = foeNext(t);
    expect(buildingAt(t, 'festung')).toBe(1);
    // Hauptstadt +1 und Festung +2, verteilt auf die höchsten Würfel
    expect(modRoll(a, t, resolve([6, 5], [3, 2])).dd).toEqual([5, 3]);
    expect(B.trig!.festung).toBe(1);
    const own = alive().find((v) => G.owner[v] === ME && v !== t)!;
    B.place = [own];
    G.owner[own] = 1;
    onConquer(own, 1, -1);
    expect(B.razed![0]).toBe(true);
    G.owner[own] = ME;
    expect(buildingAt(own, 'festung')).toBe(0);
  });

  test('Heldenmal: +1 Angriff nur bei Angriffen in Unterzahl von hier', () => {
    const { G, B } = setup(['heldenmal']);
    autoPlace();
    const a = B.place![0]!, d = foeNext(a);
    G.armies[a] = 3;
    G.armies[d] = 6;
    expect(modRoll(a, d, resolve([4, 2], [6, 6])).ad).toEqual([5, 2]);
    expect(B.trig!.heldenmal).toBe(1);
    onBeginTurn(ME);
    G.armies[a] = 9;
    expect(modRoll(a, d, resolve([4, 2], [6, 6])).ad).toEqual([4, 2]);
  });

  test('Mine: 3 / 5 / 6 Gold nach Stufe am Gefechtsende, wenn das Gebiet noch dir gehört', () => {
    for (const tier of [1, 2, 3]) for (const lose of [false, true]) {
      const { run, G, B } = setup(['festung', 'mine'], tier);
      autoPlace();
      const m = B.place![1]!, mg = [3, 5, 6][tier - 1]!;
      if (lose) {
        G.owner[m] = 1;
        onConquer(m, 1, -1);
      }
      const e0 = B.earned;
      finishBattle('teil');
      expect(run.result!.parts!.extra ?? []).toEqual(lose ? [] : [[`Mine ${'I'.repeat(tier)}`, mg]]);
      expect(B.earned - e0).toBe(B.pay!.land + (lose ? 0 : mg));
    }
  });
});

describe('Kronenfeldzug: Gold', () => {
  test('Gebietsgold kommt nur am Gefechtsende', () => {
    const { run, B } = battleFor(7);
    B.earned = 0;
    onEndTurn(ME);
    onEndTurn(ME);
    expect(B.earned).toBe(0);
    const held = terrOf(ME).length;
    finishBattle('sieg');
    expect(B.earned).toBe(Math.floor(held * LAND_GOLD));
    expect(run.result!.earned).toBe(Math.floor(held * LAND_GOLD));
  });

  test('Auszahlung wird nach Quelle aufgeschlüsselt: Gebiete, Beute, Steuern, Missionsstand', () => {
    const { run, G, B } = battleFor(7);
    const t = alive().find((x) => G.owner[x] !== ME)!;
    G.owner[t] = ME;
    onConquer(t, ME);
    const held = terrOf(ME).length;
    finishBattle('sieg');
    const p = run.result!.parts!;
    expect(p.landN).toBe(held);
    expect(p.land).toBe(Math.floor(held * LAND_GOLD));
    expect(p.lootN).toBe(1);
    // Die Eroberung gehört dir am Ende noch: Besatzungssold
    expect(p.hold).toBe(OCCUPY_GOLD);
    expect(p.land + p.loot + p.hold! + p.tax).toBe(B.earned);
    expect(run.result!.progress).toBeTruthy();
  });

  test('Grundbuch verdoppelt das Gebietsgold und streicht die Grundbeute', () => {
    const { run, G, B } = battleFor(9);
    const plain = landGold(eff(run), 6);
    expect(plain).toBe(6 * LAND_GOLD);
    run.relics.push({ id: 'grundbuch', tier: 1, paid: 14 });
    expect(landGold(eff(run), 6)).toBe(2 * plain);
    // Eroberung bringt keine Beute mehr, Brandschatzer weiterhin
    const d = alive().find((t) => G.owner[t] !== ME)!;
    G.owner[d] = ME;
    B.earned = 0;
    onConquer(d, ME);
    expect(B.earned).toBe(0);
    run.generals.push({ id: 'brand', tier: 1 });
    onConquer(d, ME);
    expect(B.earned).toBe(3);
    B.earned = 0;
    const held = terrOf(ME).length;
    finishBattle('sieg');
    expect(B.earned).toBe(Math.floor(2 * held * LAND_GOLD) + OCCUPY_GOLD);
  });

  test('bei einer Niederlage gibt es kein Gebietsgold', () => {
    const { B } = battleFor(8);
    B.earned = 0;
    finishBattle('niederlage');
    expect(B.earned).toBe(0);
  });
});

describe('Kronenfeldzug: Randwellen', () => {
  test('Wellengröße wächst mit Gefecht und Runde', () => {
    expect([2, 3, 4, 5].map((r) => waveSize(1, r, false))).toEqual([4, 6, 7, 9]);
    expect([2, 5].map((r) => waveSize(3, r, false))).toEqual([6, 10]);
    expect([2, 5].map((r) => waveSize(10, r, false))).toEqual([11, 15]);
    expect(waveSize(5, 2, true)).toBe(Math.round(7 * 1.3));
  });

  test('angekündigte Welle erklärt sich beim Antippen', () => {
    const { G, B } = battleFor(11, 4);
    const t = alive().find((x) => G.owner[x] !== ME)!;
    B.waves = [t];
    const s = waveSize(4, G.turn + 1, false);
    G.owner[t] = 1;
    G.players[1]!.name = 'Die Sturmmark';
    expect(markInfo(t)).toBe(`Welle ${s} greift hier die Sturmmark an.`);
    G.owner[t] = ME;
    G.armies[t] = 1;
    expect(markInfo(t)).toContain(`Welle ${s} landet nächste Runde und greift dieses Gebiet an. Halten deine Armeen stand, ist sie abgewehrt. Sonst gehört das Gebiet den Grenzhorden.`);
    expect(markInfo(t)).toMatch(/Mit 1 Armee: .* % · mit 3: \d+ % · mit 5: \d+ %/);
    // Mehr Armeen, bessere Chance
    const vorher = welleChance(t);
    G.armies[t] = 5;
    expect(welleChance(t)).toBeGreaterThan(vorher);
    expect(markInfo(t)).toContain('Mit 5 Armeen:');
  });
});

describe('Kronenfeldzug: Gefechtslog', () => {
  test('behält alle Zeilen des Gefechts mit Rundennummer', () => {
    const { G, B } = battleFor(5);
    const vorher = B.log!.length;
    for (let i = 0; i < 12; i++) {
      if (i === 6) G.turn = 3;
      log(`Eintrag ${i}`);
    }
    expect(G.log.length).toBeLessThanOrEqual(6);
    expect(B.log!.length).toBe(vorher + 12);
    expect(B.log!.at(-1)).toEqual({ r: 3, m: 'Eintrag 11' });
    expect(B.log![vorher]).toEqual({ r: 1, m: 'Eintrag 0' });
  });

  test('Text zum Kopieren und Speichern: Überschrift und eine Zeile je Eintrag', () => {
    const { B } = battleFor(5);
    B.log = [{ r: 1, m: 'Das Gefecht beginnt.' }, { r: 2, m: 'Unruhe in Osteth gebannt' }];
    expect(logText(B, 'Kronenfeldzug · Gefecht 1')).toBe('Kronenfeldzug · Gefecht 1\n\nRunde 1 · Das Gefecht beginnt.\nRunde 2 · Unruhe in Osteth gebannt\n');
  });
});

describe('Kronenfeldzug: Unruhe', () => {
  /** Gefecht mit Unruhe (ab Gefecht und Runde), ein eigenes Gebiet t (nicht die Hauptstadt), ohne vorhandene Unruhe */
  const setup = () => {
    const { G, B } = battleFor(21, 2);
    G.turn = UNREST_FROM_ROUND;
    B.unrest = [];
    const t = terrOf(ME).find((x) => x !== B.capital)!;
    return { G, B, t };
  };

  test('wird im eigenen Zug sofort gebannt, sobald die Schwelle erreicht ist', () => {
    const { G, B, t } = setup();
    G.cur = ME;
    G.phase = 'reinforce';
    G.left = 10;
    G.step = 1;
    G.armies[t] = UNREST_NEED - 2;
    B.unrest = [{ t, left: UNREST_ROUNDS }];
    expect(markInfo(t)).toContain(`Bring ${UNREST_NEED} Armeen hierher, dann endet sie sofort. Es fehlen noch 2.`);
    gTap(t);
    expect(G.armies[t]).toBe(UNREST_NEED - 1);
    expect(markInfo(t)).toContain('Es fehlt noch 1.');
    expect(B.unrest.length).toBe(1);
    gTap(t);
    expect(G.armies[t]).toBe(UNREST_NEED);
    expect(B.unrest.length).toBe(0);
    expect(G.log[0]).toContain('gebannt');
  });

  test('kostet pro Runde genau 1 Armee und fällt bei 0 an die Freien Lande', () => {
    const { G, B, t } = setup();
    G.armies[t] = 2;
    B.unrest = [{ t, left: UNREST_ROUNDS }];
    tickUnrest();
    expect(G.armies[t]).toBe(1);
    expect(G.owner[t]).toBe(ME);
    expect(B.unrest[0]!.left).toBe(UNREST_ROUNDS - 1);
    tickUnrest();
    expect(G.owner[t]).toBe(B.neutral);
    expect(G.armies[t]).toBe(REBEL_ARMIES);
    expect(B.unrest.length).toBe(0);
  });

  test('endet sofort, wenn die Schwelle erreicht ist', () => {
    const { G, B, t } = setup();
    G.armies[t] = UNREST_NEED;
    B.unrest = [{ t, left: UNREST_ROUNDS }];
    tickUnrest();
    expect(G.armies[t]).toBe(UNREST_NEED);
    expect(B.unrest.length).toBe(0);
  });

  test('legt sich nach der Dauer von selbst', () => {
    const { G, B, t } = setup();
    // knapp unter der Schwelle halten, damit sie weder niedergeschlagen wird noch abfällt
    B.unrest = [{ t, left: UNREST_ROUNDS }];
    for (let i = 0; i < UNREST_ROUNDS; i++) {
      G.armies[t] = UNREST_NEED - 1;
      tickUnrest();
    }
    expect(B.unrest.length).toBe(0);
    expect(G.owner[t]).toBe(ME);
    expect(markInfo(t) ?? '').not.toContain('Unruhe');
  });
});

describe('Kronenfeldzug: Gegner', () => {
  test('zwei KI-Fraktionen ab Gefecht 3, Freie Lande stärker besetzt', () => {
    const { G, B } = battleFor(31, 3);
    expect(G.players.filter((_, p) => isFaction(p)).length).toBe(2);
    for (const t of alive().filter((x) => G.owner[x] === B.neutral)) expect(G.armies[t]).toBe(2);
    expect(B.diff).toBeCloseTo(1 + 2 * AI_GROWTH);
  });

  test('Einstieg: KI-Mindestnachschub steigt von Gefecht zu Gefecht bis zum Normalwert', () => {
    expect([1, 2, 3, 4, 5, 10].map(aiIncomeMin)).toEqual([1, 2, 3, 4, 5, 5].map((v) => Math.min(AI_INCOME_MIN, v - 1 + AI_INCOME_MIN_START)));
    expect(aiIncomeMin(1)).toBe(AI_INCOME_MIN_START);
    expect(aiIncomeMin(20)).toBe(AI_INCOME_MIN);
  });

  test('KI wächst in Akt 2 schneller, Elite obendrauf', () => {
    expect(aiDiff(10, 20, false)).toBeCloseTo(1 + 9 * AI_GROWTH);
    expect(aiDiff(12, 20, false)).toBeCloseTo(1 + 11 * AI_GROWTH + 2 * AI_GROWTH_ACT2);
    expect(aiDiff(5, 20, true)).toBeCloseTo((1 + 4 * AI_GROWTH) * AI_ELITE);
  });

  test('Gegner-Boni erst in Akt 2, alte Spielstände bekommen ein leeres Feld', () => {
    expect(rollFoe(10, rng(1))).toEqual([]);
    expect(rollFoe(11, rng(1)).length).toBe(1);
    expect(new Set(rollFoe(15, rng(1))).size).toBe(2);
    const old = newRun(3) as Partial<ReturnType<typeof newRun>>;
    delete old.foe;
    expect(migrateRun(old as ReturnType<typeof newRun>).foe).toEqual([]);
  });

  test('Volle Kriegskasse erhöht den KI-Nachschub', () => {
    const { B } = battleFor(32, 3);
    const p = 1, base = battleIncome(p)!;
    B.foe = ['kasse'];
    expect(battleIncome(p)!).toBeGreaterThan(base);
  });
});

describe('Kronenfeldzug: Missionen', () => {
  const run0 = (volk: 'land' | 'stein' | 'asche', n = 1) => {
    const run = newRun(5);
    chooseVolk(run, volk, rng(1));
    run.n = n;
    return run;
  };

  test('Belagerung: Fraktionen bekommen 25 % mehr Nachschub und wollen vor allem die Hauptstadt', () => {
    // Regionsboni ausblenden
    const nach = () => (S.P!.R.forEach((r) => (r.bonus = 0)), battleIncome(1)!);
    const land = battleFor(3, 6, 'land', { id: 'landnahme', target: 7 }), ohne = nach(), ziel = land.B.capital;
    const { G, B } = battleFor(3, 6);
    expect(B.capital).toBe(ziel);
    expect(Math.abs(nach() - ohne * SIEGE_INCOME)).toBeLessThanOrEqual(1);
    expect(nach()).toBeGreaterThan(ohne);
    expect(MISSIONS.halten.name).toBe('Belagerung');
    // Gleich gute Ziele: in der Belagerung immer die Hauptstadt
    const from = S.P!.adj[B.capital]!.find((t) => S.P!.adj[t]!.some((v) => v !== B.capital && S.P!.adj[B.capital]!.includes(v)))!, other = S.P!.adj[from]!.find((v) => v !== B.capital && S.P!.adj[B.capital]!.includes(v))!;
    alive().forEach((t) => ((G.owner[t] = B.neutral), (G.armies[t] = 50)));
    Object.assign(G.owner, { [from]: 1, [B.capital]: ME, [other]: ME });
    Object.assign(G.armies, { [from]: 9, [B.capital]: 3, [other]: 2 });
    G.turn = 2;
    const wahl = () => new Set(Array.from({ length: 30 }, (_, i) => aiAttackPick(1, rng(i))![1]));
    expect([...wahl()]).toEqual([B.capital]);
    B.mission = { id: 'landnahme', target: 7 };
    expect(wahl().size).toBe(2);
  });

  test('Belohnungen: Belagerung bringt eine Befehlskarte, Region ein seltenes Relikt, Landnahme nur Gold', () => {
    for (const [id, karten, relikt] of [['halten', 1, false], ['landnahme', 0, false], ['region', 0, true]] as const) {
      const run = run0('land'), l = missionLohn(run, { id });
      run.mission = { id };
      const res = settle(run, 'sieg', 0, true, rng(3));
      expect(run.orders.length).toBe(karten);
      expect(res.order).toBe(run.orders[0]);
      expect(!!res.relic).toBe(relikt);
      expect(res.bonus).toBe(l.gold);
      expect([l.befehl, l.relikt !== undefined]).toEqual([!!karten, relikt]);
    }
    const run = run0('land');
    run.mission = { id: 'halten' };
    settle(run, 'teil', 0, false, rng(3));
    expect(run.orders).toEqual([]);
  });

  test('Folge beim Verfehlen nennt die echten Zahlen je Volk, in Elite und Boss endet der Feldzug', () => {
    for (const volk of ['land', 'stein', 'asche'] as const) {
      const run = run0(volk), zahl = (o: 'sieg' | 'teil') => {
        run.result = { outcome: o } as never;
        afterResult(run, rng(1));
        return run.promo.length;
      };
      expect(missionFolge(run, { id: 'landnahme' })).toBe(`Verfehlt: kein Missionsbonus, nur ${zahl('teil')} statt ${zahl('sieg')} Beförderungen zur Wahl.`);
      expect(missionFolge(run, { id: 'halten' })).toBe('Fällt die Hauptstadt, endet der Feldzug.');
    }
    for (const n of [5, 10, 15, 20]) expect(missionFolge(run0('land', n), { id: 'region' })).toBe('Verfehlt: Der Feldzug endet.');
  });

  test('Kronen stehen beim Angebot fest, 1 bis 3, und wachsen mit der Aufgabe; die Aufstellung ist dieselbe wie im Gefecht', () => {
    const run = run0('land', 3);
    for (const m of rollMissions(run, rng(2))) expect([1, 2, 3]).toContain(m.kronen!);
    const last = (target: number) => missionLast(run, { id: 'landnahme', target });
    expect(last(3)).toBe(0);
    expect(last(5)).toBeLessThan(last(7));
    expect(last(7)).toBeLessThan(last(10));
    S.run = run;
    const vorher = vorschau(run, (_, A) => A);
    run.mission = { id: 'landnahme', target: 7 };
    startBattle();
    expect(S.G!.owner).toEqual(vorher.owner);
    expect(S.G!.armies).toEqual(vorher.armies);
  });

  test('alte Spielstände mit der Mission „halten“ laden weiter, laufend und als Angebot ohne Kronen', () => {
    const { run, G, B } = battleFor(4, 3);
    const alt = JSON.parse(JSON.stringify({ run, G }));
    delete alt.G.battle.termine;
    delete alt.G.battle.soeldner;
    S.G = alt.G;
    S.run = migrateRun(alt.run);
    ergaenzeGefecht(rng(1));
    expect(missionProgress()).toBe('Hauptstadt hält');
    expect(missionDone()).toBe(true);
    finishBattle('sieg');
    expect(S.run!.result!.order).toBeDefined();
    expect(B.mission.id).toBe('halten');
    expect(G.over).toBe(false);
    expect(kronen(run, { id: 'halten' })).toBeGreaterThanOrEqual(1);
  });
});

describe('Kronenfeldzug: Nachschub', () => {
  test('Landbonus: +1 je 3 Gebiete über 3, als eigene Zeile und mit nächstem Schritt', () => {
    expect([1, 3, 4, 5, 6, 7, 9].map(landNachschub)).toEqual([0, 0, 0, 0, 1, 1, 2]);
    expect([1, 3, 4, 5, 6].map(bisLandbonus)).toEqual([5, 3, 2, 1, 3]);
    const { run, G, B } = battleFor(9), ids = alive().filter((t) => t !== B.capital), halte = (n: number) => {
      alive().forEach((t) => (G.owner[t] = B.neutral));
      G.owner[B.capital] = ME;
      ids.slice(0, n - 1).forEach((t) => (G.owner[t] = ME));
      // Regionsbonus ausblenden
      S.P!.R.forEach((r) => (r.bonus = 0));
      return battleIncome(ME)!;
    };
    expect(halte(3)).toBe(eff(run).nachschub);
    expect(halte(6)).toBe(eff(run).nachschub + 1);
    expect(nachschubText()).toStartWith('Basis 3, Land +1');
    expect(nachschubText()).toEndWith('· noch 3 Gebiete bis +1 Nachschub');
    // Aschenhorde: der Faktor des Volks gilt nicht für den Landbonus
    run.volk = 'asche';
    expect(halte(9)).toBe(eff(run).nachschub + 2);
  });
});

describe('Kronenfeldzug: Söldner', () => {
  test('3 Gold, jeder weitere im Gefecht 1 mehr, höchstens 3 je Runde, nur beim Verstärken', () => {
    const { run, G, B } = battleFor(9), left = G.left;
    run.gold = 100;
    B.earned = 0;
    expect([hire(), hire(), hire(), hire()]).toEqual([true, true, true, false]);
    expect(run.gold).toBe(100 - 3 - 4 - 5);
    expect(G.left).toBe(left + 3);
    expect(canHire()).toBe('Höchstens 3 Söldner je Runde');
    expect(B.rep!.ev.filter((e) => e.k === 'soeldner').map((e) => e.d!.preis)).toEqual([3, 4, 5]);
    expect(logText(B)).toContain('Söldner angeheuert: +1 Armee für 5 Gold');
    // Neue Runde: wieder drei, der Preis steigt weiter
    onBeginTurn(ME);
    expect(soeldnerPreis()).toBe(6);
    expect(canHire()).toBeNull();
    G.phase = 'attack';
    expect(hire()).toBe(false);
  });

  test('bezahlt aus der Kasse, dann aus dem Gefechtsgold; die Auszahlung stimmt weiter', () => {
    const { run, B } = battleFor(9, 1, 'land', { id: 'halten' });
    run.gold = 2;
    B.earned = 3;
    B.pay!.tax = 3;
    expect(hire()).toBe(true);
    expect([run.gold, B.earned]).toEqual([0, 2]);
    expect(canHire()).toBe('Zu wenig Gold');
    finishBattle('sieg');
    const p = run.result!.parts!;
    expect(p.extra).toContainEqual(['Söldner', -1]);
    expect(p.land + p.loot + (p.hold ?? 0) + p.tax + p.extra!.reduce((a, x) => a + x[1], 0)).toBe(run.result!.earned);
    expect(B.rep!.end!.auszahlung.reduce((a, x) => a + x[1], 0)).toBe(B.rep!.end!.summe);
  });
});

describe('Kronenfeldzug: Akte und Bossvorschau', () => {
  test('zwei Akte, jeder endet mit seinem Boss', () => {
    expect(actRange(0, 20)).toEqual([1, 10]);
    expect(actRange(1, 20)).toEqual([11, 20]);
    expect([1, 10, 11, 20].map((n) => actOf(n, 20))).toEqual([0, 0, 1, 1]);
  });

  test('Boss wird beim Start des Akts ausgelost und gespeichert', () => {
    const run = newRun(4);
    chooseVolk(run, 'land', rng(1));
    expect(run.bosses.length).toBe(1);
    expect(run.bosses[0]).toBe(bossOf(run));
    run.n = 10;
    run.stage = 'shop';
    leaveShop(run, rng(2));
    expect(run.n).toBe(11);
    expect(run.bosses.length).toBe(2);
  });

  test('Akt 2 hat immer einen anderen Boss, und alle drei kommen vor', () => {
    const da = [new Set<string>(), new Set<string>()];
    for (let s = 1; s <= 80; s++) {
      // Nur auslosen wie beim Start des Akts, ohne die Karten der Missionswahl
      const run = newRun(s), r = rng(s);
      rollBosses(run, r);
      expect(run.bosses.length).toBe(1);
      run.n = 11;
      rollBosses(run, r);
      expect(run.bosses[0]).not.toBe(run.bosses[1]!);
      run.bosses.forEach((b, i) => da[i]!.add(b));
    }
    expect(da.map((x) => x.size)).toEqual([3, 3]);
  });

  test('alte Runs mit zweimal demselben Boss bekommen für Akt 2 einen neuen, außer das Gefecht läuft', () => {
    const alt = (stage: 'shop' | 'battle', n: number) => {
      const run = newRun(5);
      Object.assign(run, { stage, n, bosses: ['kriegsherr', 'kriegsherr'] });
      return migrateRun(run).bosses;
    };
    expect(alt('shop', 13)[1]).not.toBe('kriegsherr');
    expect(alt('battle', 20)).toEqual(['kriegsherr', 'kriegsherr']);
  });

  test('alte Spielstände ohne Boss-Feld laden weiter', () => {
    const old = newRun(5) as Partial<ReturnType<typeof newRun>>;
    old.stage = 'shop';
    old.n = 12;
    delete old.bosses;
    delete old.foe;
    const run = migrateRun(old as ReturnType<typeof newRun>);
    expect(run.bosses.length).toBe(2);
    expect(run.foe).toEqual([]);
  });
});

describe('Kronenfeldzug: Pflichtmissionen', () => {
  /** Gefecht bis zum Zuglimit vorspulen und auswerten */
  const toLimit = () => {
    const G = S.G!;
    G.turn = G.battle!.limit + 1;
    expect(onRound()).toBe(true);
    return S.run!;
  };
  const tooMuch: MissionOffer = { id: 'landnahme', target: 99 };

  test('Teilerfolg im normalen Gefecht bringt eine Beförderung mit 2 Optionen', () => {
    battleFor(41, 2, 'land', tooMuch);
    S.G!.battle!.mission.target = 99;
    const run = toLimit();
    expect(run.result!.outcome).toBe('teil');
    expect(run.result!.bonus).toBe(0);
    afterResult(run, rng(1));
    expect(run.stage).toBe('promo');
    expect(run.promo.length).toBe(PROMO_OPTIONS_TEIL + 1);
  });

  test('verfehlte Mission im Elitegefecht beendet den Run', () => {
    battleFor(42, 5, 'land', tooMuch);
    expect(S.G!.battle!.elite).toBe(true);
    S.G!.battle!.mission.target = 99;
    const run = toLimit();
    expect(run.result!.outcome).toBe('niederlage');
    expect(run.result!.reason).toBe('pflicht');
    afterResult(run, rng(1));
    expect(run.stage).toBe('over');
  });

  test('Bossgefecht: erst der Thron erfüllt die Mission', () => {
    const { G, B } = battleFor(43, 10);
    expect(B.mission.id).toBe('boss');
    expect(missionDone()).toBe(false);
    for (const t of terrOf(B.boss)) G.owner[t] = B.neutral;
    expect(missionDone()).toBe(true);
  });
});

describe('Namen', () => {
  test('10.000 Namen ohne gesperrte, keine Silbe „Ered“', () => {
    for (const w of ['mordor', 'gondor', 'eriador', 'lorien', 'moria', 'andor', 'valmar']) expect(NAME_BLOCK.has(w)).toBe(true);
    expect(SY1).not.toContain('Ered');
    const r = rng(7), hits: string[] = [];
    for (let i = 0; i < 10000; i++) {
      const nm = rollName(i % 5 === 0, r);
      if (NAME_BLOCK.has(nm.toLowerCase()) || /^ered/i.test(nm)) hits.push(nm);
    }
    expect(hits).toEqual([]);
  });
});

describe('Kronenfeldzug: Zielregion', () => {
  /** Run mit Region-Angebot vor Gefecht n */
  const offered = (seed: number, n: number) => {
    const run = (S.run = newRun(seed));
    chooseVolk(run, 'land', rng(1));
    run.n = n;
    run.missions = [{ id: 'region', region: previewRegion(run) }];
    return run;
  };

  test('steht beim Angebot fest und ist im Gefecht dieselbe: unter den verdienten die mit den wenigsten fehlenden Gebieten', () => {
    for (const [seed, n] of [[1, 1], [2, 3], [3, 7], [4, 13]] as const) {
      const before = battleMap(5, 'Andere Karte'), run = offered(seed, n), g = run.missions[0]!.region!;
      // Die Vorschau lässt die gezeigte Karte in Ruhe
      expect(S.P).toBe(before);
      chooseMission(run, 0);
      startBattle();
      const G = S.G!, B = G.battle!, P = S.P!;
      expect(B.region).toBe(g.i);
      expect(P.R[g.i]!.name).toBe(g.name);
      expect(P.R[g.i]!.bonus).toBe(g.bonus);
      expect(goalTiles().map((t) => P.T[t]!.name)).toEqual(g.gebiete);
      const fehlt = (i: number) => regMembers(i).filter((t) => G.owner[t] !== ME).length;
      expect(g.own).toBe(goalTiles().filter((t) => G.owner[t] === ME).length);
      const verdient = (i: number) => regMembers(i).length > 0 && (regMembers(i).length - fehlt(i)) / regMembers(i).length <= REGION_ANTEIL_MAX && fehlt(i) >= REGION_FEHLT_MIN;
      expect(verdient(g.i)).toBe(true);
      P.R.forEach((_, i) => verdient(i) && expect(fehlt(g.i)).toBeLessThanOrEqual(fehlt(i)));
    }
  });

  test('Vorschau und Neuberechnung ergeben dieselbe Karte', () => {
    const run = offered(6, 4);
    chooseMission(run, 0);
    startBattle();
    const a = JSON.stringify([S.G!.owner, S.G!.armies, S.P!.T.map((t) => t.name), S.G!.dsty]);
    // zweites Mal ohne Vorschau
    run.stage = 'battle';
    startBattle();
    expect(JSON.stringify([S.G!.owner, S.G!.armies, S.P!.T.map((t) => t.name), S.G!.dsty])).toBe(a);
  });

  test('bleibt das ganze Gefecht gleich, nur sie zählt', () => {
    const run = offered(2, 3);
    chooseMission(run, 0);
    startBattle();
    const G = S.G!, B = G.battle!, P = S.P!, ziel = B.region, other = P.R.findIndex((_, i) => i !== ziel && regMembers(i).length > 0);
    // Eine andere Region komplett besitzen reicht nicht und ändert das Ziel nicht
    alive().forEach((t) => (G.owner[t] = P.T[t]!.region === other || t === B.capital ? ME : B.neutral));
    expect(missionDone()).toBe(false);
    expect(B.region).toBe(ziel);
    const all = goalTiles();
    expect(missionProgress()).toBe(`${P.R[ziel]!.name} ${all.length - missing().length}/${all.length}`);
    for (const t of all) G.owner[t] = ME;
    G.owner[all.find((t) => t !== B.capital)!] = B.neutral;
    expect(missionDone()).toBe(false);
    expect(missing().length).toBe(1);
    for (const t of all) G.owner[t] = ME;
    expect(missionDone()).toBe(true);
  });

  test('alte Spielstände bekommen ein festes Ziel', () => {
    const run = offered(2, 3);
    chooseMission(run, 0);
    startBattle();
    const B = S.G!.battle!, ziel = B.region;
    B.region = -1;
    delete B.mission.region;
    fixRegion();
    expect(B.region).toBe(ziel);
    fixRegion();
    expect(B.region).toBe(ziel);
    run.stage = 'mission';
    run.missions = [{ id: 'region' }];
    expect(migrateRun(run).missions[0]!.region!.i).toBe(ziel);
  });
});

describe('Kronenfeldzug: Angriffe der Gegner', () => {
  /** Ein ganzes Gefecht KI gegen KI mit festem Seed, zurück kommen die Ereignisse des Analyse-Logs */
  const events = async (n: number, seed: number) => {
    const real = Math.random;
    Math.random = rng(seed * 7919 + n);
    try {
      const { G, B } = battleFor(seed, n);
      G.fast = true;
      G.players[ME]!.ai = true;
      void aiTurn();
      while (!G.over) {
        G.fast = true;
        await new Promise((r) => setTimeout(r, 0));
      }
      return { ev: B.rep!.ev, cap: B.capital, fac: G.players.map((_, p) => p).filter(isFaction) };
    } finally {
      Math.random = real;
    }
  };

  test('kein Angriff aus Armeen desselben Zugs, mehrere Angriffe je Zug, Schonrunde', async () => {
    let caps = 0, mehrfach = 0, andere = 0;
    for (const n of [1, 3, 5, 10])
      for (let seed = 1; seed <= 6; seed++) {
        const { ev, cap, fac } = await events(n, seed), jeZug: Record<string, Set<number>> = {};
        ev.forEach((e, i) => {
          if (e.k !== 'angriff' || !fac.includes(e.p)) return;
          // Verstärkt wird erst nach dem letzten Angriff des Zugs
          expect(ev.slice(0, i).some((x) => x.r === e.r && x.p === e.p && (x.k === 'setzen' || x.k === 'verlegen'))).toBe(false);
          if (e.d!.ziel !== ME) return void andere++;
          expect(e.r).toBeGreaterThan(CAPITAL_GRACE_ROUNDS);
          (jeZug[`${e.r}:${e.p}`] ??= new Set()).add(e.d!.d as number);
          if (e.d!.d === cap) caps++;
        });
        mehrfach += Object.values(jeZug).filter((s) => s.size > 1).length;
        // Fraktionen sagen nichts mehr an
        expect(ev.some((x) => x.k === 'ankuendigung' && fac.includes(x.p))).toBe(false);
      }
    // Die Prüfung ist nur etwas wert, wenn solche Angriffe wirklich vorkommen
    expect(mehrfach).toBeGreaterThan(5);
    expect(caps).toBeGreaterThan(5);
    expect(andere).toBeGreaterThan(20);
  }, 60000);

  /** Stapel der ersten Fraktion neben zwei eigenen Gebieten, eines davon die Hauptstadt */
  const setup = () => {
    const x = battleFor(3), P = S.P!, from = P.adj[x.B.capital]!.find((t) => P.adj[t]!.some((v) => v !== x.B.capital && P.adj[x.B.capital]!.includes(v)))!;
    const other = P.adj[from]!.find((v) => v !== x.B.capital && P.adj[x.B.capital]!.includes(v))!;
    alive().forEach((t) => ((x.G.owner[t] = x.B.neutral), (x.G.armies[t] = 2)));
    x.G.owner[from] = 1;
    x.G.armies[from] = 9;
    for (const t of [x.B.capital, other]) x.G.owner[t] = ME;
    return { ...x, from, other };
  };

  test('Schonrunde: in Runde 1 ist dein Land kein Ziel, danach auch die Hauptstadt', () => {
    const { G, B, from, other } = setup();
    // Alles andere ist zu stark, nur dein Land lohnt sich
    alive().forEach((t) => G.owner[t] === B.neutral && (G.armies[t] = 50));
    expect(aiAttackPick(1)).toBeNull();
    G.turn = CAPITAL_GRACE_ROUNDS + 1;
    for (const [stark, ziel] of [[other, B.capital], [B.capital, other]] as const) {
      G.armies[ziel] = 1;
      G.armies[stark] = 50;
      expect(aiAttackPick(1)).toEqual([from, ziel]);
    }
  });

  test('schwache Hauptstadt hat Vorrang, unter ähnlich guten Zielen wechselt die Wahl', () => {
    const { G, B, from, other } = setup();
    B.mission = { id: 'landnahme', target: 7 };
    G.turn = 2;
    alive().forEach((t) => G.owner[t] === B.neutral && (G.armies[t] = 50));
    const wahl = (cap: number, rest: number) => {
      G.armies[B.capital] = cap;
      G.armies[other] = rest;
      return new Set(Array.from({ length: 40 }, (_, i) => aiAttackPick(1, rng(i))![1]));
    };
    expect([...wahl(1, 2)]).toEqual([B.capital]);
    // Hauptstadt besser bewacht: beide Ziele sind etwa gleich gut
    expect(wahl(3, 2).size).toBe(2);
    expect(attackTargets(1)[0]!.a).toBe(from);
  });

  test('Antippen zeigt feindliche Armeen nebenan: Fraktionen zählen, Freie Lande und Horden nicht', () => {
    const { G, B, from, other } = setup(), nm = S.P!.T[from]!.name;
    expect(nebenanText(B.capital)).toBe(`Feindliche Armeen nebenan: 9 (${nm}).`);
    G.owner[other] = 1;
    G.armies[other] = 4;
    expect(nebenanText(B.capital)).toBe(`Feindliche Armeen nebenan: 13 (${nm} 9, ${S.P!.T[other]!.name} 4).`);
    expect(nebenanText(from)).toBe('');
    for (const t of [from, other]) G.owner[t] = B.horde;
    expect(nebenanText(B.capital)).toBe('Feindliche Armeen nebenan: keine.');
  });

  test('Relikt Späher zeigt je Fraktion das wahrscheinlichste Ziel, je Stufe eins mehr', () => {
    const { run, G, B, from, other } = setup();
    alive().forEach((t) => G.owner[t] === B.neutral && (G.armies[t] = 50));
    G.turn = 2;
    G.armies[B.capital] = 1;
    G.armies[other] = 3;
    expect(spaeherZiele()).toEqual([]);
    run.relics = [{ id: 'kundschafter', tier: 1, paid: 14 }];
    expect(spaeherZiele()).toEqual([{ p: 1, from, to: B.capital }]);
    expect(markInfo(B.capital)).toContain('Späher:');
    run.relics[0]!.tier = 2;
    expect(spaeherZiele().map((z) => z.to)).toEqual([B.capital, other]);
    // Kein doppelter Name mit dem Gegner-Bonus
    expect(Object.values(FOE_MODS).some((f) => f.name === relicOf('kundschafter').name)).toBe(false);
  });

  test('nur der Boss sagt seinen Marsch an, alte Ansagen der Fraktionen verfallen beim Laden', () => {
    const { G, B, from, other } = setup();
    B.boss = 2;
    B.plans = [{ p: 1, from, to: other, n: 8 }, { p: 2, from: other, to: from, n: 3 }];
    ergaenzeGefecht();
    expect(B.plans.map((x) => x.p)).toEqual([2]);
    B.plans = undefined as never;
    ergaenzeGefecht();
    expect(B.plans).toEqual([]);
    B.boss = 1;
    announcePlan(1, from, other);
    expect(planTarget(B.plans[0]!)).toBe(other);
    expect(planSize(B.plans[0]!)).toBe(8);
    G.owner[from] = ME;
    expect(planTarget(B.plans[0]!)).toBe(-1);
    G.turn = TURN_LIMIT;
    announcePlan(1, from, other);
    expect(B.plans).toEqual([]);
  });

  test('Waffenruhe trifft nur Gegner, die ziehen, sonst bleibt die Karte', () => {
    const { run, G, B, from } = setup();
    // Freie Lande und Horde sind viel stärker als die Fraktion
    alive().forEach((t) => G.owner[t] === B.neutral && (G.armies[t] = 50));
    const h = alive().find((t) => G.owner[t] === B.neutral)!;
    G.owner[h] = B.horde;
    G.armies[h] = 500;
    run.orders = ['waffenruhe', 'waffenruhe'];
    expect(useOrder(0)).toBe(true);
    expect(B.truce).toBe(1);
    // Zweite Karte: niemand mehr übrig, der zieht
    expect(canUseOrder('waffenruhe')).toBe('Kein Gegner, der noch zieht');
    expect(useOrder(0)).toBe(false);
    expect(run.orders).toEqual(['waffenruhe']);
    B.truce = -1;
    G.owner[from] = B.neutral;
    expect(useOrder(0)).toBe(false);
  });

  test('letzte Runde: Hinweis nennt nur, wer noch zieht', () => {
    const { G, B, from } = setup();
    G.players[1]!.name = 'Die Sturmmark';
    expect(lastRound()).toBe('');
    G.turn = TURN_LIMIT;
    expect(lastRound()).toBe('Letzte Runde · nach dir noch Sturmmark');
    B.truce = 1;
    expect(lastRound()).toBe('Letzte Runde · nach dir zieht niemand mehr');
    B.truce = -1;
    G.owner[from] = ME;
    expect(lastRound()).toBe('Letzte Runde · nach dir zieht niemand mehr');
  });

  test('Freie Lande scheiden nicht aus, eine Fraktion schon', () => {
    const { G, B, from } = setup();
    G.cur = ME;
    G.owner[from] = B.neutral;
    // Nur noch ein Gebiet der Freien Lande, das du eroberst
    alive().forEach((t) => t !== from && G.owner[t] === B.neutral && (G.owner[t] = B.horde));
    conquer(B.capital, from, 1);
    expect(G.players[B.neutral]!.alive).toBe(true);
    expect(logText(B)).not.toContain('Freie Lande ist ausgeschieden');
    G.move = null;
    G.owner[from] = 1;
    conquer(B.capital, from, 1);
    expect(logText(B)).toContain('ist ausgeschieden');
  });

  test('Besatzungssold nur für Eroberungen, die zu deinem nächsten Zug noch dir gehören', () => {
    const { G, B, from, other } = setup();
    for (const t of [from, other]) {
      G.owner[t] = ME;
      onConquer(t, ME);
    }
    G.owner[other] = 1;
    B.earned = 0;
    onBeginTurn(ME);
    expect(B.earned).toBe(OCCUPY_GOLD);
    // einmal je Eroberung
    onBeginTurn(ME);
    expect(B.earned).toBe(OCCUPY_GOLD);
  });
});

describe('Kronenfeldzug: Analyse-Log', () => {
  test('Rückschau steht im Ergebnis, im Text und in den Daten', () => {
    const { G, B } = battleFor(7, 1, 'land', { id: 'landnahme', target: 9 });
    // Nach Runde 1 fast am Ziel, danach fällt ein Gebiet an eine Welle
    const [weg, ...rest] = alive().filter((t) => t !== B.capital);
    alive().forEach((t) => (G.owner[t] = B.neutral));
    for (const t of [B.capital, weg!, ...rest.slice(0, 7)]) (G.owner[t] = ME), (G.armies[t] = 1);
    onEndTurn(ME);
    G.turn = TURN_LIMIT;
    G.owner[weg!] = B.horde;
    B.rep!.ev.push({ r: 2, p: ME, k: 'welle', m: 'überrannt', d: { t: weg } });
    finishBattle('teil');
    const L = B.rep!.end!.auffiel!;
    expect(L[0]!.m).toBe('Nach Runde 1 hattest du 9 von 9 Gebieten. Danach ging 1 an Wellen verloren.');
    for (const b of L) expect(reportText(B.rep!)).toContain(`Was auffiel: ${b.m}`);
    expect(JSON.parse(reportFile(B.rep!).split(JSON_MARK)[1]!).end.auffiel).toEqual(L);
  });

  /** Gefecht n mit festem Seed von der KI zu Ende spielen lassen */
  const playSeeded = async (n: number, seed = 1) => {
    const real = Math.random;
    Math.random = rng(seed * 7919 + n);
    opt.dice = 'tray';
    try {
      const run = S.run?.logs && S.run.seed === seed ? S.run : (S.run = newRun(seed));
      if (run.stage === 'volk') chooseVolk(run, 'stein', rng(seed));
      Object.assign(run, { n, relics: [{ id: 'altekarte', tier: 2, paid: 8 }], buildings: [{ id: 'festung', tier: 1, paid: 0 }], missions: [{ id: 'region' }] });
      chooseMission(run, 0);
      startBattle();
      const G = S.G!;
      G.fast = true;
      autoPlace();
      G.players[ME]!.ai = true;
      void aiTurn();
      while (!G.over) {
        G.fast = true;
        await new Promise((r) => setTimeout(r, 0));
      }
      return G.battle!.rep!;
    } finally {
      Math.random = real;
    }
  };

  test('enthält Kopf, Rundenstand, Angriff mit Würfeln und Boni und die Endauswertung', async () => {
    S.run = null;
    const R = await playSeeded(3), tx = reportText(R), T = S.P!.T;
    // Kopf
    for (const s of ['Gefecht 3 von 20', 'Run-Seed 1', 'Volk: Steinvolk', 'Relikte: Alte Karte II', 'Bauten: Festung', 'Mission: Region', 'WAVE_BASE', `Schwierigkeit ×${String(aiDiff(3, 20, false)).replace('.', ',')}`]) expect(tx).toContain(s);
    for (const t of alive()) expect(tx).toContain(`#${t} ${T[t]!.name} · `);
    // Stand zu Beginn jeder gespielten Runde, mit allen Gebieten
    const st = R.ev.filter((e) => e.k === 'stand');
    expect(st.map((e) => e.r)).toEqual(Array.from({ length: R.end!.runde }, (_, i) => i + 1).slice(0, st.length));
    expect(tx).toMatch(/R1 · Stand: .*: Du \d+ \(Hauptstadt/);
    // Angriff auf die befestigte Hauptstadt oder ein eigenes Gebiet: Würfel vorher → nachher und Boni mit Quelle
    expect(tx).toMatch(/R\d · .* greift an: .* \d+ → .* \(Du\) \d+.* · Würfel [\d ]+ gegen [\d ]+ → [\d ]+ · Verteidigung: Grundwert \+1.* · Verluste \d\/\d · danach \d+ gegen \d+/);
    expect(tx).toMatch(/Nachschub \(Basis \d+/);
    expect(tx).toMatch(/Welle \d+ angekündigt/);
    // Ende
    expect(tx).toMatch(/Ende: (Sieg|Teilerfolg|Niederlage)\. /);
    expect(tx).toMatch(new RegExp(`Mission: ${S.P!.R[S.G!.battle!.region]!.name} \\d+/\\d+`));
    expect(R.end!.auszahlung.reduce((s, x) => s + x[1], 0)).toBe(R.end!.summe);
  }, 20000);

  test('Armeen im Log stimmen von Ereignis zu Ereignis mit dem Rundenstand überein', async () => {
    S.run = null;
    const R = await playSeeded(4, 2);
    let a: number[] = [];
    for (const e of R.ev) {
      const d = e.d as Record<string, never>;
      if (e.k === 'stand') a = (d.armeen as number[]).slice();
      else if (e.k === 'setzen') {
        expect(a[d.t]).toBe(d.vorher);
        a[d.t] = d.nachher;
      } else if (['angriff', 'verlegen', 'nachruecken'].includes(e.k)) {
        expect([a[d.a], a[d.d]]).toEqual(d.vorher);
        [a[d.a], a[d.d]] = d.nachher as [never, never];
      }
    }
  }, 20000);

  test('Datei: Text und dieselben Daten als JSON, behalten werden die letzten Gefechte', async () => {
    S.run = null;
    for (let n = 1; n <= LOG_KEEP + 1; n++) {
      const R = await playSeeded(n === 5 ? 9 : n, 3);
      expect(JSON.parse(reportFile(R).split(JSON_MARK)[1]!)).toEqual(JSON.parse(JSON.stringify(R)));
      S.run!.stage = 'mission';
    }
    expect(S.run!.logs!.length).toBe(LOG_KEEP);
    expect(S.run!.logs![0]!.head.n).toBe(2);
    const old = JSON.parse(JSON.stringify(S.run));
    delete old.logs;
    expect(migrateRun(old).logs).toEqual([]);
  }, 40000);
});
