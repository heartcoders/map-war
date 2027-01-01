import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { attackTargets } from '../src/game/ai.ts';
import { terrOf } from '../src/game/rules.ts';
import { aufstellung, vorschau } from '../src/run/aufstellung.ts';
import { ME, ergaenzeGefecht, modRoll, siegChance, startBattle } from '../src/run/battle.ts';
import { AI_ANGRIFF_AB, AI_ANGRIFF_AB_LETZTE, AUFSTELLUNG_V } from '../src/run/data.ts';
import { karten, layoutOf } from '../src/run/mapgen.ts';
import { missionAngebot } from '../src/run/missionen.ts';
import { chooseMission, migrateRun, prepareBattle } from '../src/run/run.ts';
import type { Run } from '../src/run/types.ts';
import { S, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';
import { vorGefecht } from './aufstellung.ts';

const echt = Math.random;
// Eine Karte hängt nur vom Seed ab: jede nur einmal erzeugen
const erzeugen = karten.neu, speicher = new Map<number, ReturnType<typeof erzeugen>>();
karten.neu = (seed, name) => speicher.get(seed) ?? speicher.set(seed, erzeugen(seed, name)).get(seed)!;
afterAll(() => {
  karten.neu = erzeugen;
});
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

describe('Die letzte Fraktion drängt', () => {
  /** Nur Fraktion 1 lebt: a (ihr) grenzt an d (dir) und n (Freie Lande), sonst ist alles stark besetzt */
  function lage(armeen: number, turn = 3) {
    const run = (S.run = vorGefecht(5, 6));
    run.missions = [{ id: 'landnahme', target: 7 }];
    chooseMission(run, 0);
    startBattle();
    const G = S.G!, B = G.battle!, P = S.P!;
    G.tok++;
    const d = P.adj[B.capital]!.find((v) => P.adj[v]!.filter((x) => x !== B.capital).length >= 2)!, a = P.adj[d]!.find((v) => v !== B.capital && P.adj[v]!.some((x) => x !== d && x !== B.capital))!, n = P.adj[a]!.find((v) => v !== d && v !== B.capital)!;
    G.owner.fill(B.neutral);
    G.armies.fill(60);
    for (const [t, p, k] of [[B.capital, ME, 60], [d, ME, 5], [a, 1, armeen], [n, B.neutral, 1]] as const) (G.owner[t] = p), (G.armies[t] = k);
    G.turn = turn;
    return { G, B, a, d, n };
  }
  /** Armeen, mit denen die Chance zwischen beiden Schwellen liegt */
  function knapp() {
    for (let k = 3; k < 12; k++) {
      const { a, d } = lage(k), p = siegChance(a, d);
      if (p >= AI_ANGRIFF_AB_LETZTE && p < AI_ANGRIFF_AB) return k;
    }
    throw new Error('keine passende Stärke');
  }

  test('nach zwei ruhigen Runden reichen 45 %, und du gehst vor Freien Landen', () => {
    const k = knapp(), ruhig = lage(k);
    expect(attackTargets(1).map((x) => x.d)).toEqual([ruhig.d]);
    const frueh = lage(k, 2);
    expect(attackTargets(1).map((x) => x.d)).toEqual([frueh.n]);
  });

  test('ein Angriff auf dich setzt die Ruhe zurück', () => {
    const { G, B, a, d, n } = lage(knapp());
    G.cur = 1;
    modRoll(a, d, { ad: [3], dd: [3], la: 1, ld: 0, an: 1 });
    expect(B.letzterAngriff).toEqual({ 1: 3 });
    expect(attackTargets(1).map((x) => x.d)).toEqual([n]);
    G.turn = 5;
    expect(attackTargets(1).map((x) => x.d)).toEqual([n]);
    G.turn = 6;
    expect(attackTargets(1).map((x) => x.d)).toEqual([d]);
  });

  test('ohne echte Chance und mit einer zweiten Fraktion bleibt alles wie sonst', () => {
    const { n } = lage(3);
    expect(attackTargets(1).map((x) => x.d)).toEqual([n]);
    const { G } = lage(knapp()), frei = G.owner.findIndex((p, t) => p === G.battle!.neutral && !S.P!.T[t]!.dead && G.armies[t] === 60);
    G.owner[frei] = 2;
    expect(attackTargets(1).some((x) => G.owner[x.d] === ME)).toBe(false);
  });
});
