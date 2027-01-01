import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { terrOf } from '../src/game/rules.ts';
import { aufstellung, vorschau } from '../src/run/aufstellung.ts';
import { ergaenzeGefecht, startBattle } from '../src/run/battle.ts';
import { AUFSTELLUNG_V } from '../src/run/data.ts';
import { layoutOf } from '../src/run/mapgen.ts';
import { missionAngebot } from '../src/run/missionen.ts';
import { chooseMission, migrateRun, prepareBattle } from '../src/run/run.ts';
import type { Run } from '../src/run/types.ts';
import { S, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';
import { vorGefecht } from './aufstellung.ts';

const echt = Math.random;
beforeEach(() => {
  Math.random = rng(7);
  opt.dice = 'tray';
});
afterEach(() => {
  Math.random = echt;
});

describe('Startaufstellung', () => {
  test('gemeldeter Fall: Tharreich, Gefecht 3, die Sturmmark saß mit einem Gebiet neben dir fest', () => {
    const run = vorGefecht(100061539 - 3 * 104729, 3);
    layoutOf(run, (L) => {
      const A = aufstellung(run, L), nah = (t: number) => L.P.adj[t]!.some((v) => L.mine.includes(v));
      for (const f of [1, 2]) {
        const own = L.ids.filter((t) => A.owner[t] === f);
        expect(own.length).toBeGreaterThanOrEqual(3);
        expect(own.every(nah)).toBe(false);
      }
    });
  });

  test('das Gefecht beginnt genau mit der Aufstellung der Vorschau', () => {
    const run = (S.run = vorGefecht(12, 7)), A = vorschau(run, (_, x) => structuredClone(x));
    run.missions = [{ id: 'halten' }];
    chooseMission(run, 0);
    startBattle();
    S.G!.tok++;
    expect(S.G!.owner).toEqual(A.owner);
    expect(S.G!.armies).toEqual(A.armies);
  });

  test('alter Spielstand vor der Missionswahl: dieselben Missionen mit Gebieten der heutigen Karte', () => {
    const run = vorGefecht(3, 7);
    prepareBattle(run, rng(4));
    run.missions = [{ ...missionAngebot(run, 'schluessel')!, mod: 'nebel' }, missionAngebot(run, 'sturm')!];
    const richtig = structuredClone(run.missions), alt = JSON.parse(JSON.stringify(run)) as Run;
    delete alt.aufstellung;
    for (const m of alt.missions) m.orte = [{ t: 0, name: 'Gibt es nicht' }];
    const neu = migrateRun(alt);
    expect(neu.missions.map((m) => m.orte)).toEqual(richtig.map((m) => m.orte));
    expect(neu.missions[0]!.mod).toBe('nebel');
    expect(neu.aufstellung).toBe(AUFSTELLUNG_V);
    // Was schon passt, bleibt unberührt
    neu.missions[0]!.orte = [];
    expect(migrateRun(JSON.parse(JSON.stringify(neu)) as Run).missions[0]!.orte).toEqual([]);
  });

  test('laufendes Gefecht aus einem alten Spielstand behält Aufstellung und Mission', () => {
    const run = (S.run = vorGefecht(3, 7));
    run.missions = [missionAngebot(run, 'schluessel')!];
    chooseMission(run, 0);
    startBattle();
    S.G!.tok++;
    const v = JSON.parse(JSON.stringify({ G: S.G, run })) as { G: NonNullable<typeof S.G>; run: Run }, vorher = { owner: v.G.owner.slice(), armies: v.G.armies.slice(), orte: v.run.mission!.orte };
    delete v.run.aufstellung;
    S.G = v.G;
    ergaenzeGefecht(rng(1));
    S.run = migrateRun(v.run, S.G.battle);
    expect(S.G.owner).toEqual(vorher.owner);
    expect(S.G.armies).toEqual(vorher.armies);
    expect(S.run.mission!.orte).toEqual(vorher.orte);
    expect(terrOf(1).length).toBeGreaterThan(0);
  });
});
