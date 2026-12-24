import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { applyRoll, fortify } from '../src/game/rules.ts';
import { ME, announceUnrest, finishBattle, modRoll, onBeginTurn, onConquer, onEndTurn, onRound, preAttack, standDef, startBattle } from '../src/run/battle.ts';
import { BERITTEN_HEER, BUILDING_SLOTS, LAND_GOLD, LOOT_GOLD, MERKMALE, PAARE, RELIC_SLOTS, UNLOCKS, VOELKER, merkmalOf, paarErlaubt, paarName, volkOf } from '../src/run/data.ts';
import { detailInfo } from '../src/run/info.ts';
import { allesFrei, behalten, istFrei, neuesProfil, profil, pruefen, setProfil } from '../src/run/profil.ts';
import { reportText } from '../src/run/report.ts';
import { buildingSlots, canBuy, chooseMission, choosePaar, chooseVolk, eff, migrateRun, newRun, relicSlots, rollPaare, settle, statParts } from '../src/run/run.ts';
import type { MerkmalId, Run, VolkId } from '../src/run/types.ts';
import { S, alive, opt } from '../src/state.ts';
import type { Roll } from '../src/types.ts';
import { rng } from '../src/util.ts';

beforeEach(() => setProfil(allesFrei()));
afterEach(() => setProfil(neuesProfil()));

/** Gefecht mit einem Paar; ohne Merkmal wie ein alter Run */
const gefecht = (volk: VolkId, merkmal?: MerkmalId, n = 1, seed = 5) => {
  opt.dice = 'tray';
  const run = (S.run = newRun(seed));
  if (merkmal) choosePaar(run, { volk, merkmal }, rng(1));
  else chooseVolk(run, volk, rng(1));
  run.n = n;
  run.missions = [{ id: 'halten' }];
  chooseMission(run, 0);
  startBattle();
  return { run, G: S.G!, B: S.G!.battle! };
};
/** Eigenes Gebiet a neben fremdem d */
const front = () => {
  const G = S.G!, a = alive().find((t) => G.owner[t] === ME && t !== G.battle!.capital && S.P!.adj[t]!.some((v) => G.owner[v] !== ME))!;
  return [a, S.P!.adj[a]!.find((v) => G.owner[v] !== ME)!] as const;
};
const wurf = (ad: number[], dd: number[]): Roll => ({ ad, dd, la: 0, ld: 0, an: ad.length });
const wert = (volk: VolkId, m?: MerkmalId) => {
  const run = newRun(1);
  if (m) choosePaar(run, { volk, merkmal: m }, rng(1));
  else chooseVolk(run, volk, rng(1));
  return eff(run);
};

describe('Merkmale: Wirkung und Schwäche', () => {
  test('Beritten: zweimal verschieben, −2 Heeresgröße', () => {
    expect(wert('land', 'beritten').heer).toBe(wert('land').heer + BERITTEN_HEER);
    const { G, B } = gefecht('land', 'beritten'), [a] = front(), b = S.P!.adj[a]!.find((v) => G.owner[v] === ME) ?? S.P!.adj[a]![0]!;
    G.owner[b] = ME;
    expect(B.moves).toBe(2);
    G.phase = 'fortify';
    for (const danach of [ME, -1]) {
      G.armies[a] = 5;
      Object.assign(G, { sel: a, tgt: b, fv: 1 });
      const runde = G.hist.length;
      fortify();
      expect(G.hist.length).toBeGreaterThan(runde);
      if (danach === ME) expect([G.cur, G.phase, B.moves]).toEqual([ME, 'fortify', 1]);
      else expect(G.cur === ME && G.phase === 'fortify').toBe(false);
    }
    S.G!.tok++;
    expect(gefecht('land').B.moves).toBe(1);
  });

  test('Plündernd: doppelte Beute, kein Gebietsgold, auch nicht mit Grundbuch; Besatzungssold bleibt', () => {
    const { run, G, B } = gefecht('land', 'pluendernd'), [a, d] = front();
    G.owner[d] = ME;
    const vor = B.earned;
    onConquer(d, ME, a);
    expect(B.earned - vor).toBe(2 * LOOT_GOLD);
    run.relics.push({ id: 'grundbuch', tier: 2, paid: 0 });
    expect(eff(run).landGold).toBe(0);
    const zeilen = B.log!.length;
    onEndTurn(ME);
    expect(B.log!.slice(zeilen).some((l) => /Gebieten/.test(l.m))).toBe(false);
    finishBattle('sieg');
    expect(B.pay!.land).toBe(0);
    expect(B.pay!.hold).toBe(1);
  });

  test('Tollkühn: in Unterzahl +1 auf den höchsten Würfel, −1 Verteidigung', () => {
    expect(wert('stein', 'tollkuehn').verteidigung).toBe(wert('stein').verteidigung - 1);
    const { G, B } = gefecht('land', 'tollkuehn'), [a, d] = front();
    G.armies[a] = 3;
    G.armies[d] = 6;
    preAttack(a, d);
    const r = modRoll(a, d, wurf([4, 2], [4, 1]));
    expect(r.ad).toEqual([5, 2]);
    expect(B.trig!.tollkuehn).toBe(1);
    applyRoll(a, d, r);
    expect(reportText(B.rep!)).toContain('Angriff: Tollkühn +1');
    // In Überzahl wirkt es nicht
    G.armies[a] = 9;
    B.uzAt = undefined;
    expect(modRoll(a, d, wurf([4, 2], [4, 1])).ad).toEqual([4, 2]);
  });

  test('Wachsam: keine Unruhe, −1 Nachschub', () => {
    expect(wert('land', 'wachsam').nachschub).toBe(wert('land').nachschub - 1);
    for (const [m, k] of [['wachsam', 0], [undefined, 1]] as const) {
      const { G, B } = gefecht('land', m, 3);
      G.turn = 2;
      for (const t of alive()) if (G.owner[t] === ME) G.armies[t] = 1;
      announceUnrest(rng(1));
      expect(B.unrest.length).toBe(k);
    }
  });

  test('Verschanzt: +1 Verteidigung nur ohne Angriff, bis zu deinem nächsten Zug; −1 Beweglichkeit', () => {
    expect(wert('land', 'verschanzt').beweglichkeit).toBe(wert('land').beweglichkeit - 1);
    const { G, B } = gefecht('land', 'verschanzt'), [a, d] = front();
    G.armies[a] = G.armies[d] = 4;
    B.terrain[a] = 'flach';
    expect(standDef(a)).toBe(1);
    expect(modRoll(d, a, wurf([4], [3])).dd).toEqual([4]);
    preAttack(a, d);
    modRoll(a, d, wurf([4], [3]));
    expect(standDef(a)).toBe(0);
    expect(modRoll(d, a, wurf([4], [3])).dd).toEqual([3]);
    // Nur eigene Gebiete, und ab deinem nächsten Zug wieder für alle
    expect(standDef(d)).toBe(0);
    onBeginTurn(ME);
    expect(standDef(a)).toBe(1);
    expect(gefecht('land').B && standDef(front()[0])).toBe(0);
  });

  test('Verschanzt hilft auch gegen Wellen', () => {
    const { G, B } = gefecht('land', 'verschanzt'), [a] = front();
    B.waves = [a];
    G.armies[a] = 6;
    G.turn = 2;
    onRound();
    expect(B.trig!.verschanzt).toBe(1);
    expect(B.rep!.ev.some((e) => e.k === 'welle' && e.m.includes('Verschanzt'))).toBe(true);
  });

  test('Baumeisterlich: Bau zum Start, 3 Plätze für Bauten, 4 für Relikte', () => {
    const run = newRun(1);
    choosePaar(run, { volk: 'land', merkmal: 'baumeisterlich', bau: 'mine' }, rng(1));
    expect(run.buildings).toMatchObject([{ id: 'mine', tier: 1 }]);
    expect([buildingSlots(run), relicSlots(run)]).toEqual([BUILDING_SLOTS + 1, RELIC_SLOTS - 1]);
    Object.assign(run, { gold: 999, stage: 'shop' });
    run.shop = [{ kind: 'relic', id: 'trommel', rarity: 0, price: 1 }, { kind: 'building', id: 'dritter', rarity: 0, price: 1 }];
    run.relics = ['muenze', 'waage', 'steuerbuch'].map((id) => ({ id, tier: 1, paid: 0 }));
    run.buildings = ['mine', 'festung'].map((id) => ({ id, tier: 1, paid: 0 }));
    expect([canBuy(run, 0), canBuy(run, 1)]).toEqual([null, null]);
    run.relics.push({ id: 'rekruten', tier: 1, paid: 0 });
    run.buildings.push({ id: 'heldenmal', tier: 1, paid: 0 });
    expect(canBuy(run, 0)).toBe('Reliktleiste voll');
    expect(canBuy(run, 1)).toBe('Alle Plätze für Bauten sind belegt');
  });

  test('jeder Wert lässt sich aufschlüsseln, das Merkmal steht mit Namen dabei', () => {
    for (const v of VOELKER.filter((x) => x.playable))
      for (const m of MERKMALE) {
        const run = newRun(1);
        choosePaar(run, { volk: v.id, merkmal: m.id }, rng(1));
        for (const k of ['angriff', 'verteidigung', 'nachschub'] as const) {
          const P = statParts(run, k);
          expect(P.reduce((s, x) => s + x[1], 0)).toBe(eff(run)[k]);
          if (m.mods?.stats?.[k]) expect(P).toContainEqual([m.name, m.mods.stats[k]]);
        }
      }
  });
});

describe('Merkmale: Angebote vor dem Run', () => {
  const pruefe = (n: number, voelker: VolkId[], merkmale: MerkmalId[]) => {
    const gesehen = new Set<string>();
    for (let s = 1; s <= n; s++) {
      const L = rollPaare(rng(s));
      expect(L.length).toBe(PAARE);
      expect(new Set(L.map((p) => p.merkmal)).size).toBe(3);
      expect(new Set(L.map((p) => p.volk)).size).toBeGreaterThanOrEqual(2);
      for (const p of L) {
        expect(voelker).toContain(p.volk);
        expect(merkmale).toContain(p.merkmal);
        expect(paarErlaubt(p.volk, p.merkmal)).toBe(true);
        expect(!!p.bau).toBe(p.merkmal === 'baumeisterlich');
        gesehen.add(`${p.volk}+${p.merkmal}`);
      }
    }
    return gesehen;
  };

  test('neues Profil: nur Landvolk und Steinvolk mit Beritten, Plündernd, Wachsam', () => {
    setProfil(neuesProfil());
    expect(pruefe(300, ['land', 'stein'], ['beritten', 'pluendernd', 'wachsam']).size).toBe(6);
  });

  test('alles frei: alle 17 Paare kommen vor, Steinvolk + Verschanzt nie', () => {
    const G = pruefe(1500, ['land', 'stein', 'asche'], MERKMALE.map((m) => m.id));
    expect(G.size).toBe(17);
    expect(G.has('stein+verschanzt')).toBe(false);
  });

  test('Verschanzt frei, Aschenhorde nicht: trotzdem immer zwei Völker', () => {
    const p = neuesProfil();
    p.werte.gefechte = 10;
    pruefen(p);
    setProfil(p);
    pruefe(300, ['land', 'stein'], ['beritten', 'pluendernd', 'wachsam', 'verschanzt']);
  });

  test('das Angebot liegt im Run: Laden würfelt nicht neu, die Wahl räumt es weg', () => {
    const run = newRun(77), L = structuredClone(run.wahl);
    expect(migrateRun(structuredClone(run)).wahl).toEqual(L!);
    choosePaar(run, L![0]!, rng(1));
    expect([run.volk, run.merkmal, run.stage, run.wahl]).toEqual([L![0]!.volk, L![0]!.merkmal, 'mission', undefined]);
  });

  test('Freischaltung: drei Merkmale von Anfang an, schon erfüllte Bedingungen zählen beim Laden', () => {
    setProfil(neuesProfil());
    expect(MERKMALE.filter((m) => istFrei('merkmal', m.id)).map((m) => m.id)).toEqual(['beritten', 'pluendernd', 'wachsam']);
    const p = neuesProfil();
    Object.assign(p.werte, { unterzahl: 5, gefechte: 10, weit: 5 });
    pruefen(p);
    setProfil(p);
    expect(MERKMALE.every((m) => istFrei('merkmal', m.id))).toBe(true);
    for (const u of UNLOCKS) for (const l of u.lohn) expect(detailInfo({ kind: l.art, id: l.id }).name).toBeTruthy();
  });
});

test('Namen: richtige Endung für alle acht Völker', () => {
  expect(VOELKER.map((v) => paarName(v.id, 'beritten'))).toEqual([
    'Berittenes Landvolk', 'Berittenes Steinvolk', 'Berittene Steppenreiter', 'Berittene Aschenhorde', 'Berittene Hainhüter', 'Berittener Silberbund', 'Berittener Totenschwur', 'Berittene Küstenfahrer',
  ]);
  expect(MERKMALE.map((m) => paarName('asche', m.id))).toEqual(['Berittene Aschenhorde', 'Plündernde Aschenhorde', 'Tollkühne Aschenhorde', 'Wachsame Aschenhorde', 'Verschanzte Aschenhorde', 'Baumeisterliche Aschenhorde']);
  expect(paarName('land')).toBe('Landvolk');
});

test('Log: Merkmal steht im Kopf, ohne Merkmal bleibt die Zeile wie bisher', () => {
  expect(reportText(gefecht('stein', 'wachsam').B.rep!)).toContain('Volk: Steinvolk · Merkmal: Wachsam (Unruhe bricht nie aus; −1 Nachschub) · Gold vorher');
  expect(reportText(gefecht('stein').B.rep!)).toContain('Volk: Steinvolk · Gold vorher');
});

describe('Alte Spielstände ohne Merkmal', () => {
  const alt = (stage: Run['stage']): Run => {
    const { wahl: _, merkmal: __, neu: ___, ...o } = newRun(9);
    return { ...o, stage };
  };
  test('laufender Run: gleiche Werte und Plätze, nichts kommt dazu', () => {
    setProfil(neuesProfil());
    const run = migrateRun({ ...alt('shop'), volk: 'stein', stats: { ...volkOf('stein').stats } });
    behalten(run);
    expect([run.merkmal, run.wahl]).toEqual([undefined, undefined]);
    expect(eff(run)).toMatchObject({ ...volkOf('stein').stats, landGold: LAND_GOLD, lootMul: 1 });
    expect([relicSlots(run), buildingSlots(run)]).toEqual([RELIC_SLOTS, BUILDING_SLOTS]);
    expect(merkmalOf(run.merkmal)).toBeUndefined();
    expect(profil().frei).toEqual([]);
    settle(run, 'sieg', 3, true, rng(1));
    expect(run.stage).toBe('result');
  });
  test('noch auf der Volkswahl: bekommt drei Angebote, immer dieselben', () => {
    const a = migrateRun(alt('volk')).wahl!;
    expect(a.length).toBe(3);
    expect(migrateRun(alt('volk')).wahl).toEqual(a);
  });
});
