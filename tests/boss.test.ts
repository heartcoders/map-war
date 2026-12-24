import { describe, expect, test } from 'bun:test';
import { bus } from '../src/bus.ts';
import { attackTargets } from '../src/game/ai.ts';
import { applyRoll, conquer, endTurn, terrOf } from '../src/game/rules.ts';
import { ME, announceEvent, announceWaves, defBoni, finishBattle, infoInhalt, markInfo, onBeginTurn, onEndTurn, planSize, onConquer, ergaenzeGefecht, lastRound, onRound, startBattle } from '../src/run/battle.ts';
import { announceBoss, bekannteThrone, besitzerSicht, bleibt, bossHeer, bossStand, bossStapel, bossStep, gesehen, istThron, lichteNebel, moeglicheOrte, pruefeFrist, thronBesatzung, throne, wandleBoss, zorn, zornText } from '../src/run/boss.ts';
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

  for (const boss of ['kriegsherr', 'nebelkoenig', 'zwillinge'] as BossId[]) test(`wer nur in der Hauptstadt sitzt, verliert immer: ${boss}`, async () => {
    opt.dice = 'tray';
    const real = Math.random;
    try {
      for (const volk of ['land', 'stein', 'asche'] as VolkId[]) for (const seed of [1, 3]) {
        Math.random = rng(seed * 31);
        const { G, B, run } = gefecht(boss, 10, seed, volk);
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

describe('D4: Kriegsherr', () => {
  test('rückt mit allem über der Besatzung aus und kehrt um, wenn du seinen Thron bedrohst', () => {
    const { G, B, P } = gefecht(), t = throne()[0]!, d = distFrom(P, t), c = distFrom(P, B.capital);
    expect(planSize(B.plans[0]!)).toBe(bossHeer('kriegsherr', 10));
    raeumen();
    G.armies[t] = 8;
    const s = P.adj[t]!.find((x) => c[x]! > 1)!, a = P.adj[t]!.find((x) => x !== s && x !== B.capital)!;
    G.owner[s] = B.boss;
    G.armies[s] = 40;
    expect(c[bossStep()![1]]).toBe(c[s]! - 1);
    // Mit zu wenigen Armeen nebenan ist der Thron nicht in Gefahr
    G.owner[a] = ME;
    G.armies[a] = 4;
    expect(bossStep()![1]).not.toBe(t);
    G.armies[a] = 20;
    expect(d[s]).toBe(1);
    announceBoss();
    expect(B.plans[0]).toMatchObject({ from: s, to: t });
    expect(B.log!.some((l) => /kehrt um/.test(l.m))).toBe(true);
    // Wieder zu Hause bleibt er, solange du drohst
    G.owner[s] = B.neutral;
    G.armies[t] = 47;
    G.armies[a] = 80;
    expect(bossStep()).toBeNull();
    G.armies[a] = 4;
    expect(bossStep()![0]).toBe(t);
  });
});

describe('D4: Zwillingskönige', () => {
  /** Ersten Thron erobern; dein Heer von 9 rückt ein */
  const erster = () => {
    const x = gefecht('zwillinge'), { G, B, P } = x;
    raeumen();
    const [t, u] = throne() as [number, number], a = P.adj[t]!.find((v) => v !== u)!;
    G.turn = 3;
    G.cur = ME;
    G.owner[a] = ME;
    G.armies[a] = 2;
    G.owner[t] = ME;
    G.armies[t] = 7;
    onConquer(t, ME, a, B.boss);
    return { ...x, t, u, a };
  };

  test('zwei Throne; erst der zweite beendet das Gefecht', () => {
    const { G, B, run, u } = erster();
    expect(B.throne!.length).toBe(2);
    expect(G.over).toBe(false);
    expect(B.gefallen!.bis).toBe(4);
    expect(bossStand()).toBe('Thron 1/2, zweiter bis Runde 4');
    G.turn = 4;
    G.owner[u] = ME;
    onConquer(u, ME, -1, B.boss);
    expect(run.result!.outcome).toBe('sieg');
  });

  test('fällt der zweite nicht bis zum Ende deines nächsten Zuges, kommt der erste zurück und deine Armeen weichen aus', () => {
    const { G, B, t, a } = erster();
    onEndTurn(ME);
    expect(G.owner[t]).toBe(ME);
    G.turn = 4;
    onEndTurn(ME);
    expect([G.owner[t], G.armies[t], G.armies[a]]).toEqual([B.boss, Math.ceil(B.besatzung! / 2), 9]);
    expect(B.gefallen).toBeUndefined();
    expect(throne().length).toBe(2);
    expect(B.log!.some((l) => /weichen nach/.test(l.m))).toBe(true);
  });

  test('ohne eigenes Gebiet nebenan sind die Armeen verloren', () => {
    const { G, B, t, P } = erster();
    for (const v of P.adj[t]!) if (!istThron(v)) G.owner[v] = B.neutral;
    G.turn = 4;
    const sonst = alive().filter((v) => v !== t).map((v) => G.armies[v]!);
    pruefeFrist();
    expect(G.owner[t]).toBe(B.boss);
    expect(alive().filter((v) => v !== t).map((v) => G.armies[v]!)).toEqual(sonst);
  });

  test('was über der Besatzung steht, rückt angekündigt aus', () => {
    const { G, B } = gefecht('zwillinge'), t = throne()[1]!;
    expect(bossStep()).toBeNull();
    G.armies[t]! += 6;
    announceBoss();
    expect(B.plans[0]!.from).toBe(t);
    expect(planSize(B.plans[0]!)).toBe(6);
  });
});

describe('D4: Nebelkönig', () => {
  test('drei mögliche Orte, einer davon ist es; Besitzer und Armeen nur neben deinem Land', () => {
    const wahr = new Set<number>();
    for (let s = 1; s <= 12; s++) {
      const { G, B, P } = gefecht('nebelkoenig', 10, s);
      expect(throne().length).toBe(1);
      if (moeglicheOrte().length) {
        expect(moeglicheOrte()).toContain(throne()[0]!);
        expect(bekannteThrone()).toEqual([]);
        wahr.add(B.orte!.indexOf(throne()[0]!));
      }
      for (const t of alive()) {
        const nah = G.owner[t] === ME || P.adj[t]!.some((v) => G.owner[v] === ME);
        expect(gesehen(t)).toBe(nah);
        expect(besitzerSicht(t)).toBe(nah ? G.owner[t]! : -1);
      }
    }
    expect(wahr.size).toBeGreaterThan(1);
  }, 30000);

  test('Land daneben zeigt den Thron oder schließt den Ort aus', () => {
    const { G, B, P } = gefecht('nebelkoenig', 10, 1);
    raeumen();
    const t = throne()[0]!, falsch = B.orte!.filter((x) => x !== t), nimm = (x: number) => {
      G.owner[P.adj[x]!.find((v) => v !== t && !P.adj[t]!.includes(v)) ?? P.adj[x]![0]!] = ME;
      lichteNebel();
    };
    expect(bossStand()).toBe('Thron: 3 mögliche Orte');
    nimm(falsch[0]!);
    expect(moeglicheOrte()).not.toContain(falsch[0]!);
    nimm(t);
    expect(bekannteThrone()).toEqual([t]);
    expect(moeglicheOrte()).toEqual([]);
  });

  test('ein Ausfall nennt nur das Ziel, nicht den Thron', () => {
    const { G, B, P } = gefecht('nebelkoenig', 10, 1);
    raeumen();
    const t = throne()[0]!, name = P.T[t]!.name;
    B.log = [];
    G.armies[t]! += 8;
    announceBoss();
    const pl = B.plans[0]!;
    expect(pl.from).toBe(t);
    expect(B.log.map((l) => l.m).join()).toContain(P.T[pl.to]!.name);
    expect(B.log.map((l) => l.m).join()).not.toContain(name);
    expect(markInfo(pl.to)).not.toContain(name);
    S.info = { offen: true, t, hinweis: '' };
    expect(infoInhalt()!.zeilen.join()).toMatch(/^Im Nebel: Besitzer und Armeen siehst du nur neben deinem Land · [^·]*Hier könnte der Thron/);
  });

  test('Meldungen, Rückblick und Log verraten nichts aus dem Nebel', async () => {
    opt.dice = 'tray';
    const real = Math.random, feed = bus.feed, toast = bus.toast, meldungen: string[] = [];
    try {
      Math.random = rng(7);
      const { G, B, P } = gefecht('nebelkoenig', 10, 3), pruefe = (m: string) => {
        // Jede Meldung über ein Gebiet, das du nicht siehst, wäre verraten; erlaubt sind Ansagen, Wellen und deine Verluste
        for (const t of alive()) if (!gesehen(t) && m.includes(P.T[t]!.name) && !/rückt aus|Welle|Thron|erobert|scheitert|greift|Unruhe|Aufstand|überrennen|Sturm/.test(m)) meldungen.push(m);
      };
      bus.feed = bus.toast = pruefe;
      while (!G.over && G.turn <= 8) {
        if (G.cur === ME && !G.busy) {
          for (const e of G.recap ?? []) if (e.q !== ME) for (const t of [e.t, e.a, e.d]) if (t != null) expect(gesehen(t)).toBe(true);
          G.armies[B.capital]! += G.left + 30;
          G.left = 0;
          endTurn();
        } else {
          G.fast = true;
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      expect(G.turn).toBeGreaterThan(4);
      expect(meldungen).toEqual([]);
    } finally {
      Math.random = real;
      bus.feed = feed;
      bus.toast = toast;
    }
  }, 30000);
});
