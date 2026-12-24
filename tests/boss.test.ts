import { describe, expect, test } from 'bun:test';
import { attackTargets } from '../src/game/ai.ts';
import { applyRoll, conquer, endTurn, terrOf } from '../src/game/rules.ts';
import { ME, announceEvent, announceWaves, defBoni, finishBattle, onBeginTurn, onConquer, ergaenzeGefecht, lastRound, onRound, startBattle } from '../src/run/battle.ts';
import { bleibt, bossHeer, bossStapel, bossStep, istThron, thronBesatzung, throne, wandleBoss, zorn, zornText } from '../src/run/boss.ts';
import { BOSS_EREIGNIS_ALLE, BOSS_GOLD_BIS, THRON_DEF, THRON_MIN } from '../src/run/data.ts';
import { distFrom } from '../src/run/mapgen.ts';
import { allesFrei, setProfil } from '../src/run/profil.ts';
import { chooseVolk, defaultMission, newRun } from '../src/run/run.ts';
import type { BossId, VolkId } from '../src/run/types.ts';
import { S, alive, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';

function gefecht(boss: BossId = 'kriegsherr', n = 10, seed = 5, volk: VolkId = 'land') {
  setProfil(allesFrei());
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(seed));
  run.n = n;
  run.bosses = [boss, boss];
  run.missions = [];
  run.mission = defaultMission(run);
  run.stage = 'battle';
  startBattle();
  const G = S.G!, B = G.battle!;
  return { run, G, B, P: S.P! };
}
/** Alles Land an die Freien Lande geben, nur Hauptstadt und Throne bleiben */
function raeumen() {
  const G = S.G!, B = G.battle!;
  for (const t of alive()) if (t !== B.capital && !istThron(t)) (G.owner[t] = B.neutral), (G.armies[t] = 1);
}

describe('D1: Thron statt Zuglimit', () => {
  test('der Thron liegt am weitesten von der Hauptstadt, mit Besatzung und Verteidigung +1', () => {
    for (const n of [10, 20]) {
      const { G, B, P } = gefecht('kriegsherr', n), d = distFrom(P, B.capital), t = throne()[0]!;
      expect(B.throne).toEqual([t]);
      expect(d[t]).toBe(Math.max(...alive().map((x) => d[x]!)));
      expect(G.armies[t]).toBe(thronBesatzung('kriegsherr', n) + bossHeer('kriegsherr', n));
      expect(bleibt(t)).toBe(thronBesatzung('kriegsherr', n));
      expect(defBoni(t)).toMatchObject({ dB: THRON_DEF, mods: [{ q: 'Thron' }] });
      expect(bossStep()![0]).toBe(t);
    }
  });

  test('wer den Thron erobert, gewinnt sofort, auch wenn der Stapel noch steht', () => {
    const { run, G, B, P } = gefecht(), t = throne()[0]!, a = P.adj[t]![0]!;
    raeumen();
    const s = alive().find((x) => x !== a && x !== t && x !== B.capital)!;
    G.owner[s] = B.boss;
    G.armies[s] = 40;
    expect(bossStapel()).toBe(s);
    G.owner[a] = ME;
    G.armies[a] = 9;
    G.cur = ME;
    conquer(a, t, 3);
    expect(G.over).toBe(true);
    expect(run.result!.outcome).toBe('sieg');
    expect([G.armies[a], G.armies[t]]).toEqual([1, 8]);
  });

  test('fremdes Land zu erobern oder den Stapel zu schlagen beendet das Gefecht nicht', () => {
    const { G, B, P } = gefecht();
    raeumen();
    const d = P.adj[B.capital]!.find((x) => !istThron(x))!;
    G.owner[d] = B.boss;
    G.armies[B.capital] = 9;
    G.cur = ME;
    conquer(B.capital, d, 3);
    expect(G.over).toBe(false);
  });

  test('kein Zuglimit: auch Runde 50 läuft weiter, ohne Hinweis auf eine letzte Runde', () => {
    const { G, B } = gefecht();
    B.waves = [];
    G.turn = 50;
    G.armies[B.capital] = 500;
    expect(B.limit).toBe(0);
    expect(onRound()).toBe(false);
    G.cur = ME;
    expect(lastRound()).toBe('');
  });

  test('Ereignisse hören nie auf und kommen höchstens alle drei Runden', () => {
    for (const s of [1, 2, 3, 4]) {
      const { G, B } = gefecht('kriegsherr', 10, s), r = rng(s);
      for (G.turn = 1; G.turn <= 60; G.turn++) {
        B.unrest = [];
        announceEvent(r);
      }
      const L = B.termine!.map((x) => x.r);
      expect(L.length).toBeGreaterThanOrEqual(19);
      expect(L[0]).toBeLessThanOrEqual(BOSS_EREIGNIS_ALLE);
      L.slice(1).forEach((x, i) => expect(x - L[i]!).toBeGreaterThanOrEqual(BOSS_EREIGNIS_ALLE));
    }
  });

  test('Fraktionen und Wellen lassen den Thron in Ruhe', () => {
    const { G, B, P } = gefecht(), t = throne()[0]!;
    B.foe = ['spaeher'];
    for (const x of alive()) if (x !== t && x !== B.capital) (G.owner[x] = 1), (G.armies[x] = 90);
    G.armies[t] = 1;
    G.turn = 5;
    expect(P.adj[t]!.length).toBeGreaterThan(0);
    expect(attackTargets(1).some((x) => x.d === t)).toBe(false);
    for (let s = 0; s < 40; s++) {
      announceWaves(rng(s));
      expect(B.waves).not.toContain(t);
    }
  });

  test('alter Spielstand mitten im Bossgefecht: Thron, kein Limit, Stapel und Land bleiben', () => {
    const { G, B, P } = gefecht();
    raeumen();
    const s = alive().find((x) => x !== B.capital && !P.adj[B.capital]!.includes(x))!;
    G.owner[throne()[0]!] = B.neutral;
    G.owner[s] = B.boss;
    G.armies[s] = 37;
    G.turn = 4;
    // So sah der Stand vor dem Umbau aus
    delete B.throne;
    delete B.besatzung;
    B.limit = 5;
    B.termine = [{ r: 2, k: 'welle' }];
    B.plans = [];
    const alt = JSON.parse(JSON.stringify(G)) as typeof G;
    S.G = alt;
    ergaenzeGefecht(rng(1));
    expect(wandleBoss(rng(1))).toBe(true);
    const b = alt.battle!, t = throne()[0]!, d = distFrom(P, b.capital);
    expect(b.limit).toBe(0);
    expect(alt.armies[s]).toBe(37);
    expect(t).not.toBe(s);
    expect(d[t]).toBe(Math.max(...alive().filter((x) => x !== s).map((x) => d[x]!)));
    expect(alt.armies[t]).toBe(thronBesatzung('kriegsherr', 10));
    expect(b.termine!.every((x) => x.r === 2 || x.r > 4)).toBe(true);
    expect(b.plans.length).toBe(1);
    // Beim zweiten Laden passiert nichts mehr
    expect(wandleBoss()).toBe(false);
    expect(terrOf(ME)).toContain(b.capital);
  });
});

describe('D2: Zorn und Gold', () => {
  test('ab Runde 6 wächst der Thron um 1, 2, 3 …, vorher nicht', () => {
    const { G, B } = gefecht(), t = throne()[0]!;
    G.armies[B.capital] = 500;
    expect([4, 5, 6, 7, 8].map(zorn)).toEqual([0, 0, 1, 2, 3]);
    const plus = [4, 5, 6, 7, 8].map((r) => {
      B.waves = [];
      const vor = G.armies[t]!;
      G.turn = r;
      onRound();
      return G.armies[t]! - vor;
    });
    expect(plus).toEqual([0, 0, 1, 2, 3]);
  });

  test('ist der Stapel unterwegs, wächst er statt des Throns', () => {
    const { G, B } = gefecht(), t = throne()[0]!;
    raeumen();
    const s = alive().find((x) => x !== t && x !== B.capital)!;
    G.owner[s] = B.boss;
    G.armies[s] = 30;
    G.armies[t] = 8;
    B.waves = [];
    G.turn = 7;
    onRound();
    expect([G.armies[s], G.armies[t]]).toEqual([32, 8]);
  });

  test('der nächste Zorn steht von Anfang an da', () => {
    const { G } = gefecht();
    expect(zornText()).toBe('Zorn ab Runde 6');
    G.turn = 6;
    expect(zornText()).toBe('Zorn +2 in Runde 7');
  });

  test('Beute, Land und Besatzungssold gibt es nur in den ersten 6 Runden', () => {
    const { G, B } = gefecht();
    raeumen();
    const L = alive().filter((x) => G.owner[x] === B.neutral);
    const nimm = (t: number) => {
      G.owner[t] = ME;
      onConquer(t, ME);
    };
    G.turn = BOSS_GOLD_BIS;
    nimm(L[0]!);
    expect(B.pay!.loot).toBeGreaterThan(0);
    const beute = B.pay!.loot;
    // Runde 7: der Sold für die Eroberung aus Runde 6 kommt noch, danach nichts mehr
    B.waves = [];
    G.turn++;
    onRound();
    onBeginTurn(ME);
    expect([B.pay!.hold, B.landFest]).toEqual([1, 2]);
    for (const t of L.slice(1, 6)) nimm(t);
    B.waves = [];
    G.turn++;
    onRound();
    onBeginTurn(ME);
    expect([B.pay!.loot, B.pay!.hold]).toEqual([beute, 1]);
    finishBattle('sieg');
    expect([B.pay!.landN, B.pay!.land]).toEqual([2, 1]);
  });

  test('wer nur in der Hauptstadt sitzt, verliert immer', async () => {
    opt.dice = 'tray';
    const real = Math.random;
    try {
      for (const volk of ['land', 'stein', 'asche'] as VolkId[]) for (const seed of [1, 3]) {
        Math.random = rng(seed * 31);
        const { G, B, run } = gefecht('kriegsherr', 10, seed, volk);
        G.fast = true;
        B.place = [];
        while (!G.over && G.turn <= 60) {
          if (G.cur === ME && !G.busy) {
            G.armies[B.capital]! += G.left;
            G.left = 0;
            endTurn();
          } else {
            G.fast = true;
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        expect({ volk, seed, ende: run.result?.outcome }).toEqual({ volk, seed, ende: 'niederlage' });
      }
    } finally {
      Math.random = real;
    }
  }, 60000);
});

describe('D3: Angriffe schwächen den Thron', () => {
  test('je 3 Verluste beim Angriff auf dich verliert der Thron 1 Armee, nie unter 3', () => {
    const { G, B, P } = gefecht(), t = throne()[0]!;
    raeumen();
    const s = P.adj[B.capital]!.find((x) => !istThron(x))!, wurf = (la: number) => applyRoll(s, B.capital, { ad: [1, 1], dd: [6, 6], la, ld: 0, an: 2 });
    G.owner[s] = B.boss;
    G.armies[s] = 60;
    G.armies[t] = 5;
    G.armies[B.capital] = 50;
    wurf(2);
    expect(G.armies[t]).toBe(5);
    wurf(2);
    expect(G.armies[t]).toBe(4);
    expect(B.log!.at(-1)!.m).toBe('Seine Verluste schwächen den Thron: −1 Armee');
    for (let i = 0; i < 9; i++) wurf(2);
    expect(G.armies[t]).toBe(THRON_MIN);
  });

  test('Verluste gegen andere oder in deiner Offensive zählen nicht', () => {
    const { G, B, P } = gefecht(), t = throne()[0]!;
    raeumen();
    const s = P.adj[B.capital]!.find((x) => !istThron(x))!, d = P.adj[s]!.find((x) => G.owner[x] === B.neutral)!, vor = G.armies[t];
    G.owner[s] = B.boss;
    G.armies[s] = 60;
    G.armies[d] = 60;
    for (let i = 0; i < 6; i++) applyRoll(s, d, { ad: [1, 1], dd: [6, 6], la: 2, ld: 0, an: 2 });
    G.armies[B.capital] = 60;
    for (let i = 0; i < 6; i++) applyRoll(B.capital, s, { ad: [6, 6], dd: [1, 1], la: 0, ld: 2, an: 2 });
    expect(G.armies[t]).toBe(vor!);
  });
});
