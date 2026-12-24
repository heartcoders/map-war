import { describe, expect, test } from 'bun:test';
import { bus } from '../src/bus.ts';
import { leseProfil, profil, setProfil } from '../src/run/profil.ts';
import { ME, WELLE_HINWEIS, onBeginTurn, resolve, welleChance, announceEvent, announceUnrest, announceWaves, ergaenzeGefecht, goalTiles, onRound, startBattle } from '../src/run/battle.ts';
import { EVENT_REST, TURN_LIMIT, UNREST_ARMIES, UNREST_FROM_ROUND, isBoss } from '../src/run/data.ts';
import { halteChance, prozent, eventBudget, letzteAnsage, planGueltig, rollTermine } from '../src/run/ereignisse.ts';
import { chooseMission, chooseVolk, defaultMission, newRun } from '../src/run/run.ts';
import type { MissionOffer, VolkId } from '../src/run/types.ts';
import { S, alive, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';

/** Gefecht ohne Oberfläche aufbauen */
function gefecht(seed: number, n: number, mission: MissionOffer = { id: 'halten' }, volk: VolkId = 'land') {
  opt.dice = 'tray';
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(1));
  run.n = n;
  run.missions = isBoss(n, run.length) ? [] : [mission];
  run.mission = isBoss(n, run.length) ? defaultMission(run) : null;
  run.foe = [];
  chooseMission(run, 0);
  startBattle();
  return { run, G: S.G!, B: S.G!.battle! };
}

describe('Ereignisse: Zeitplan', () => {
  test('Anzahl je Gefecht: keins, 1, 2, ab Gefecht 11 drei', () => {
    expect([1, 2, 4, 5, 10, 11, 20].map(eventBudget)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  test('höchstens eins je Runde, nie zwei Wellen hintereinander, keine späten, Art und Zeitpunkt wechseln', () => {
    expect(letzteAnsage(TURN_LIMIT)).toBe(TURN_LIMIT - EVENT_REST);
    for (const n of [1, 2, 4, 5, 9, 11, 19]) {
      const arten = new Set<string>();
      for (let s = 0; s < 200; s++) {
        const L = rollTermine(n, TURN_LIMIT, rng(s));
        expect(L.length).toBe(eventBudget(n));
        expect(new Set(L.map((x) => x.r)).size).toBe(L.length);
        for (const x of L) expect(x.r).toBeLessThanOrEqual(3);
        for (const x of L) if (x.k === 'unruhe') expect(x.r).toBeGreaterThanOrEqual(UNREST_FROM_ROUND);
        const W = L.filter((x) => x.k === 'welle').map((x) => x.r);
        W.slice(1).forEach((r, i) => expect(r - W[i]!).toBeGreaterThan(1));
        arten.add(JSON.stringify(L));
      }
      expect(arten.size).toBe(eventBudget(n) === 1 ? 5 : eventBudget(n) === 2 ? 5 : 1);
    }
  });

  test('zu kurzes Zuglimit: weniger Ereignisse', () => {
    expect(rollTermine(11, 4, rng(1)).length).toBe(2);
    expect(rollTermine(11, 3, rng(1)).length).toBe(1);
    expect(rollTermine(11, 2, rng(1))).toEqual([]);
    expect(planGueltig([{ r: 1, k: 'welle' }, { r: 2, k: 'welle' }])).toBe(false);
    expect(planGueltig([{ r: 1, k: 'unruhe' }])).toBe(false);
  });
});

describe('Welle: angezeigte Chance', () => {
  test('stimmt mit dem echten Kampf überein, für Größen, Gelände, Bauten, Merkmale und Gegner-Boni', () => {
    const N = 3000, real = Math.random;
    for (const [volk, mehr] of [['land', {}], ['stein', {}], ['stein', { berg: true }], ['stein', { berg: true, tuerme: true }], ['land', { festung: true }], ['land', { verschanzt: true }], ['asche', {}], ['asche', { festung: true, tuerme: true }]] as [VolkId, { berg?: boolean; festung?: boolean; tuerme?: boolean; verschanzt?: boolean }][]) {
      const { run, G, B } = gefecht(3, 6, { id: 'halten' }, volk), t = alive().find((x) => x !== B.capital && G.owner[x] === ME)!;
      B.terrain[t] = mehr.berg ? 'berg' : 'flach';
      if (mehr.tuerme) B.foe = ['tuerme'];
      if (mehr.verschanzt) run.merkmal = 'verschanzt';
      if (mehr.festung) Object.assign((run.buildings = [{ id: 'festung', tier: 1, paid: 0 }], B), { place: [t], razed: [false] });
      for (const [runde, d] of [[1, 2], [2, 4], [3, 6]] as const) {
        G.turn = runde;
        G.owner[t] = ME;
        G.armies[t] = d;
        B.razed = [false];
        const p = welleChance(t);
        let haelt = 0;
        Math.random = rng(runde * 100 + d);
        try {
          for (let i = 0; i < N; i++) {
            Object.assign(B, { waves: [t], termine: [], unrest: [], log: [], place: mehr.festung ? [t] : [], razed: [false] });
            B.rep!.ev = [];
            G.owner[t] = ME;
            G.armies[t] = d;
            G.turn = runde + 1;
            onRound();
            if (G.owner[t] === ME) haelt++;
          }
        } finally {
          Math.random = real;
        }
        // Vier Standardabweichungen Spielraum
        expect(Math.abs(haelt / N - p)).toBeLessThan(4 * Math.sqrt((p * (1 - p)) / N) + 0.002);
      }
    }
  }, 60000);

  test('Ränder: ohne Verteidiger verloren, 0 % und 100 % nur, wenn es sicher ist', () => {
    const k = (ad: number[], dd: number[]) => resolve(ad, dd);
    expect(halteChance(5, 0, 2, k)).toBe(0);
    expect(halteChance(0, 3, 2, k)).toBe(1);
    // Ein Würfel gegen einen: Gleichstand gewinnt der Verteidiger, 21 von 36
    expect(halteChance(1, 1, 2, k)).toBeCloseTo(21 / 36, 10);
    expect([prozent(0), prozent(0.004), prozent(0.52), prozent(0.998), prozent(1)]).toEqual(['0 %', 'unter 1 %', '52 %', '99 %', '100 %']);
  });

  test('der Hinweis zur ersten Welle auf dein Land kommt genau einmal, alte Profile kennen ihn noch nicht', () => {
    const { G, B } = gefecht(3, 6), t = alive().find((x) => x !== B.capital && G.owner[x] === ME)!, da: (string | null)[] = [], alt = bus.info;
    setProfil(leseProfil('{"werte":{"runs":2}}'));
    bus.info = (_t, m) => void (m && da.push(m));
    try {
      B.waves = [alive().find((x) => G.owner[x] !== ME)!];
      onBeginTurn(ME);
      expect(da).toEqual([]);
      B.waves = [t];
      onBeginTurn(ME);
      onBeginTurn(ME);
      expect(da).toEqual([WELLE_HINWEIS]);
      expect(leseProfil(JSON.stringify(profil()))!.hinweise).toEqual(['welle']);
    } finally {
      bus.info = alt;
      setProfil(null);
    }
  });
});

describe('Ereignisse: im Gefecht', () => {
  test('ganze Gefechte: höchstens eins je Runde und nie mehr als erlaubt, letzte Ankündigung in Runde 3', () => {
    for (const n of [1, 3, 6, 12])
      for (let seed = 1; seed <= 4; seed++) {
        const { G, B } = gefecht(seed, n), real = Math.random;
        Math.random = rng(seed);
        let k = 0;
        try {
          for (let vor = 0; !G.over; ) {
            const u = B.unrest.length, neu = B.waves.length + Math.max(0, u - vor);
            expect(neu).toBeLessThanOrEqual(1);
            expect(u).toBeLessThanOrEqual(1);
            if (neu) expect(G.turn).toBeLessThanOrEqual(3);
            k += neu;
            // Du verlierst nichts, damit das Gefecht bis zum Zuglimit läuft
            G.turn++;
            if (onRound()) break;
            vor = B.unrest.some((x) => x.left === 3) ? 0 : B.unrest.length;
          }
        } finally {
          Math.random = real;
        }
        expect(k).toBeLessThanOrEqual(eventBudget(n));
      }
  }, 30000);

  test('Wellen nie auf Land der Horden oder der Hauptstadt, reihum andere Besitzer; ohne Ziel fällt die Welle aus', () => {
    const { G, B } = gefecht(11, 6), kueste = alive().filter((t) => B.coast[t] && t !== B.capital);
    kueste.forEach((t, i) => (G.owner[t] = [ME, 1, B.neutral, B.horde][i % 4]!));
    for (let i = 0; i < 60; i++) {
      B.welleAn = [];
      const wer = [1, 2, 3].map((k) => {
        announceWaves(rng(i * 10 + k));
        expect(B.waves.length).toBe(1);
        expect(kueste).toContain(B.waves[0]!);
        return G.owner[B.waves[0]!]!;
      });
      expect(wer.sort()).toEqual([ME, 1, B.neutral].sort());
    }
    kueste.forEach((t) => (G.owner[t] = B.horde));
    announceWaves(rng(1));
    expect(B.waves).toEqual([]);
  });

  test('Unruhe nur im Hinterland: nie Hauptstadt, nie neben Fraktion oder Horde, nur eine zugleich', () => {
    const { G, B } = gefecht(21, 6), P = S.P!, feind = (t: number) => P.adj[t]!.some((v) => G.owner[v] === 1 || G.owner[v] === B.horde);
    let da = 0;
    for (let i = 0; i < 60; i++) {
      const r = rng(i);
      alive().forEach((t) => ((G.owner[t] = r() < 0.6 ? ME : r() < 0.4 ? 1 : r() < 0.5 ? B.horde : B.neutral), (G.armies[t] = 1 + ((r() * 4) | 0))));
      G.owner[B.capital] = ME;
      B.unrest = [];
      const frei = alive().filter((t) => G.owner[t] === ME && t !== B.capital && G.armies[t]! <= UNREST_ARMIES && !feind(t));
      expect(announceUnrest(r)).toBe(frei.length > 0);
      if (!frei.length) continue;
      da++;
      expect(frei).toContain(B.unrest[0]!.t);
      expect(announceUnrest(r)).toBe(false);
    }
    expect(da).toBeGreaterThan(10);
  });

  test('Unruhe ohne passendes Gebiet: Welle, wenn keine andere direkt davor oder danach kommt, sonst Ruhe', () => {
    const { G, B } = gefecht(21, 6), fall = (termine: NonNullable<typeof B.termine>, welleIn?: number) => {
      Object.assign(B, { termine, welleIn, waves: [], unrest: [], welleAn: [] });
      G.turn = 2;
      // Alles stark besetzt: keine Unruhe möglich
      alive().forEach((t) => (G.armies[t] = 9));
      announceEvent(rng(1));
      return B.waves.length;
    };
    expect(fall([{ r: 2, k: 'unruhe' }])).toBe(1);
    expect(fall([{ r: 1, k: 'welle' }, { r: 2, k: 'unruhe' }], 1)).toBe(0);
    expect(fall([{ r: 2, k: 'unruhe' }, { r: 3, k: 'welle' }])).toBe(0);
    expect(fall([{ r: 3, k: 'unruhe' }])).toBe(0);
  });

  test('Mission Region: höchstens ein Ereignis je Gefecht trifft die Zielregion', () => {
    const { G, B } = gefecht(5, 6, { id: 'region' }), m = goalTiles();
    expect(m.length).toBeGreaterThan(0);
    // Nur die Zielregion liegt an der Küste
    B.coast = B.coast.map((_, t) => m.includes(t));
    B.zielEreignisse = 0;
    alive().forEach((t) => (G.owner[t] = B.neutral));
    announceWaves(rng(1));
    expect(m).toContain(B.waves[0]!);
    announceWaves(rng(2));
    expect(B.waves).toEqual([]);
    // Auch Unruhe weicht der Zielregion aus
    alive().forEach((t) => ((G.owner[t] = ME), (G.armies[t] = 1)));
    for (let i = 0; i < 20; i++) {
      B.unrest = [];
      expect(announceUnrest(rng(i))).toBe(true);
      expect(m).not.toContain(B.unrest[0]!.t);
    }
  });

  test('alte Spielstände: Angekündigtes gilt weiter, der Rest bekommt einen neuen Zeitplan', () => {
    const { G, B } = gefecht(8, 6), [a, b, c] = alive().filter((t) => t !== B.capital);
    G.turn = 2;
    delete B.termine;
    Object.assign(B, { waves: [a, b], unrest: [{ t: c, left: 2 }] });
    G.owner[a!] = 1;
    G.owner[b!] = B.horde;
    ergaenzeGefecht(rng(3));
    expect(B.waves).toEqual([a!]);
    expect(B.unrest.length).toBe(1);
    expect(B.termine!.every((x) => x.r > 2)).toBe(true);
    // Direkt nach der alten Welle kommt keine neue
    B.termine = [{ r: 3, k: 'welle' }];
    G.turn = 3;
    announceEvent(rng(1));
    expect(B.waves).toEqual([]);
  });
});
