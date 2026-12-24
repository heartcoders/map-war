import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { diceCount } from '../src/game/rules.ts';
import { ME, defDice, finishBattle, onConquer, onRound, startBattle, underdog } from '../src/run/battle.ts';
import { BUILDINGS, RARITY_FROM, RELICS, UNLOCKS, VOELKER } from '../src/run/data.ts';
import { ART_NAMES, detailInfo } from '../src/run/info.ts';
import { DEFEKT_KEY, PROFIL_KEY, allesFrei, behalten, fortschritt, istFrei, leseProfil, lohnKey, naechste, neuesProfil, profil, pruefen, setProfil, zaehleGefecht, zaehleStart } from '../src/run/profil.ts';
import { chooseMission, chooseVolk, eff, newRun, rollShop, settle, shopPool, statParts } from '../src/run/run.ts';
import type { Outcome, ProfilKey, Rarity, Run, VolkId } from '../src/run/types.ts';
import { S, alive, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';

/** Kleiner Browserspeicher für die Tests */
const mem = new Map<string, string>(), g = globalThis as { localStorage?: unknown };
const vorher = g.localStorage;
beforeEach(() => {
  mem.clear();
  g.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  setProfil(null);
});
afterEach(() => {
  g.localStorage = vorher;
  setProfil(neuesProfil());
});

const lauf = (seed = 1, n = 1): Run => Object.assign(newRun(seed), { n, stage: 'battle' as const });
const ende = (run: Run, o: Outcome, erob = 0, erobUz = 0) => zaehleGefecht(run, o, { erob, erobUz });
const gefecht = (seed: number, n = 1, volk: VolkId = 'land') => {
  opt.dice = 'tray';
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(1));
  run.n = n;
  run.missions = [{ id: 'halten' }];
  chooseMission(run, 0);
  startBattle();
  return { run, G: S.G!, B: S.G!.battle! };
};

describe('Profil: Speichern', () => {
  test('neuer Spieler: alle Werte 0, nur was in der Tabelle steht, ist gesperrt', () => {
    expect(Object.values(profil().werte).every((v) => v === 0)).toBe(true);
    const zu = [...RELICS.filter((r) => !istFrei('relic', r.id)).map((r) => r.id), ...BUILDINGS.filter((b) => !istFrei('building', b.id)).map((b) => b.id), ...VOELKER.filter((v) => !istFrei('volk', v.id)).map((v) => v.id)];
    expect(zu.sort()).toEqual(['altekarte', 'asche', 'blutbanner', 'blutpakt', 'davidskrone', 'festung', 'kronbanner']);
  });

  test('überlebt Niederlage, neuen Run und Neuladen', () => {
    ende(lauf(1), 'niederlage', 3, 1);
    S.run = newRun(2);
    setProfil(null);
    expect(profil().werte).toMatchObject({ runs: 1, eroberungen: 3, unterzahl: 1, gefechte: 0 });
    expect(istFrei('relic', 'altekarte')).toBe(true);
  });

  test('dasselbe Gefecht zählt nach dem Neuladen nicht doppelt', () => {
    ende(lauf(1, 3), 'sieg', 4);
    setProfil(null);
    ende(lauf(1, 3), 'sieg', 4);
    expect(profil().werte).toMatchObject({ gefechte: 1, missionen: 1, eroberungen: 4 });
    ende(lauf(1, 4), 'teil', 1);
    expect(profil().werte).toMatchObject({ gefechte: 2, missionen: 1, eroberungen: 5 });
  });

  test('beschädigtes Profil: neues beginnt, das alte bleibt beiseitegelegt', () => {
    for (const kaputt of ['{"v":1,"wer', 'null', '[]', '{"v":1}', '7']) {
      mem.clear();
      mem.set(PROFIL_KEY, kaputt);
      setProfil(null);
      expect(profil()).toEqual(neuesProfil());
      expect(mem.get(DEFEKT_KEY)).toBe(kaputt);
    }
    // Einzelne unsinnige Felder werden ersetzt, der Rest bleibt
    const p = leseProfil('{"werte":{"runs":2,"gefechte":-4,"elite":"viele","boss":1.7},"frei":["relic:altekarte",5,"relic:altekarte"]}')!;
    expect(p.werte).toMatchObject({ runs: 2, gefechte: 0, elite: 0, boss: 1, weit: 0 });
    expect(p.frei).toEqual(['relic:altekarte']);
  });
});

describe('Profil: Bedingungen', () => {
  for (const u of UNLOCKS)
    test(`${u.text} → ${u.lohn.map(lohnKey).join(', ')}`, () => {
      const p = neuesProfil();
      p.werte[u.key] = u.n - 1;
      const k = u.lohn.map(lohnKey), da = pruefen(p);
      expect(da.some((x) => k.includes(x))).toBe(false);
      p.werte[u.key] = u.n;
      expect(pruefen(p)).toEqual(expect.arrayContaining(k));
      expect(pruefen(p)).toEqual([]);
    });

  test('die Werte entstehen aus den richtigen Ereignissen', () => {
    const w = (f: () => void) => {
      setProfil(neuesProfil());
      f();
      return Object.fromEntries(Object.entries(profil().werte).filter(([, v]) => v)) as Partial<Record<ProfilKey, number>>;
    };
    expect(w(() => zaehleStart(lauf(1, 5)))).toEqual({ weit: 5 });
    expect(w(() => ende(lauf(1, 5), 'sieg', 2, 1))).toEqual({ gefechte: 1, missionen: 1, elite: 1, eroberungen: 2, unterzahl: 1 });
    expect(w(() => ende(lauf(1, 10), 'sieg'))).toEqual({ gefechte: 1, missionen: 1, boss: 1 });
    expect(w(() => ende(lauf(1, 5), 'niederlage'))).toEqual({ runs: 1 });
    expect(w(() => ende(lauf(1, 20), 'sieg'))).toEqual({ gefechte: 1, missionen: 1, boss: 1, runs: 1 });
    expect(w(() => ende(lauf(1, 3), 'teil'))).toEqual({ gefechte: 1 });
  });

  test('echtes Gefecht: Eroberungen und Unterzahl zählen, neu Freigeschaltetes steht im Run', () => {
    profil().werte.eroberungen = 24;
    const { run, G, B } = gefecht(11), a = alive().find((t) => G.owner[t] === ME && S.P!.adj[t]!.some((v) => G.owner[v] !== ME))!, d = S.P!.adj[a]!.find((v) => G.owner[v] !== ME)!;
    G.armies[a] = 3;
    G.armies[d] = 5;
    underdog(a, d);
    G.owner[d] = ME;
    onConquer(d, ME, a);
    expect([B.erob, B.erobUz]).toEqual([1, 1]);
    // Erst am Gefechtsende, nicht mittendrin
    expect(profil().werte.eroberungen).toBe(24);
    finishBattle('niederlage');
    expect(profil().werte).toMatchObject({ eroberungen: 25, unterzahl: 1, runs: 1, weit: 1 });
    expect(run.neu!.sort()).toEqual(['relic:altekarte', 'relic:blutbanner']);
    expect(newRun(3).neu).toEqual([]);
  });

  test('nächste Ziele: höchstens zwei, das weiteste zuerst, mit Fortschritt', () => {
    const p = profil();
    Object.assign(p.werte, { eroberungen: 18, missionen: 2 });
    expect(naechste().map((u) => fortschritt(u))).toEqual(['Eroberungen 18/25', 'Missionen erfüllt 2/5']);
    expect(naechste(allesFrei())).toEqual([]);
  });
});

describe('Profil: Gesperrtes kommt nie vor', () => {
  const zu = () => UNLOCKS.flatMap((u) => u.lohn.map(lohnKey)).filter((k) => !profil().frei.includes(k));

  test('Shop und Belohnungen eines neuen Spielers', () => {
    const run = lauf(1, 20), r = rng(5), gesehen = new Set<string>();
    for (let i = 0; i < 400; i++) for (const o of rollShop(run, r)) gesehen.add(`${o.kind}:${o.id}`);
    for (const k of zu()) expect(gesehen.has(k)).toBe(false);
    // Elite: episches Relikt, Region: seltenes
    const lohn = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const x = lauf(i, i % 2 ? 5 : 3);
      x.mission = { id: i % 2 ? 'halten' : 'region' };
      lohn.add(settle(x, 'sieg', 0, true, r).relic!);
    }
    expect([...lohn].every((id) => istFrei('relic', id))).toBe(true);
    expect(lohn.has('undefined')).toBe(false);
  });

  test('jede Stufe hat auch für neue Spieler genug Angebote', () => {
    const p = profil(), k = (rar: Rarity) => shopPool(rar).length;
    expect([k(0), k(1), k(2)]).toEqual([12, 9, 2]);
    // Gefecht 12 erreicht nur, wer den Elitegegner in Gefecht 5 besiegt hat
    expect(RARITY_FROM[3]).toBeGreaterThan(5);
    ende(lauf(1, 5), 'sieg');
    expect(p.frei).toContain('relic:blutpakt');
    expect(k(3)).toBe(1);
  });

  test('Freigeschaltetes gilt sofort im laufenden Run', () => {
    expect(shopPool(1).some((x) => x.id === 'festung')).toBe(false);
    zaehleStart(lauf(1, 5));
    expect(shopPool(1).some((x) => x.id === 'festung')).toBe(true);
  });
});

describe('Profil: alte Spielstände', () => {
  test('alles aus dem gespeicherten Run bleibt und gilt als freigeschaltet, Werte kommen aus dem Verlauf', () => {
    const run = Object.assign(lauf(9, 7), {
      stage: 'shop' as const, buildings: [{ id: 'festung', tier: 1, paid: 0 }], relics: [{ id: 'blutbanner', tier: 2, paid: 20 }, { id: 'trommel', tier: 1, paid: 8 }], pending: { id: 'kronbanner', paid: 22 },
      shop: [{ kind: 'relic' as const, id: 'davidskrone', rarity: 3 as const, price: 50 }],
      history: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ n, outcome: (n === 2 ? 'teil' : 'sieg') as Outcome, gold: 9 })),
    });
    delete run.neu;
    const kopie = JSON.parse(JSON.stringify(run));
    behalten(run);
    for (const k of ['building:festung', 'relic:blutbanner', 'relic:kronbanner', 'relic:davidskrone']) expect(profil().frei).toContain(k);
    expect(profil().werte).toMatchObject({ gefechte: 7, missionen: 6, elite: 1, boss: 0, weit: 7, runs: 0 });
    // Der Run selbst verliert nichts
    for (const k of ['relics', 'buildings', 'shop', 'pending'] as const) expect(run[k]).toEqual(kopie[k]);
    // Zweites Laden zählt den Verlauf nicht noch einmal
    setProfil(null);
    behalten(run);
    expect(profil().werte.gefechte).toBe(7);
  });

  test('vorhandenes Profil: der Verlauf wird nicht dazugezählt', () => {
    ende(lauf(1), 'sieg');
    setProfil(null);
    behalten(Object.assign(lauf(1, 2), { history: [{ n: 1, outcome: 'sieg' as const, gold: 9 }] }));
    expect(profil().werte.gefechte).toBe(1);
  });
});

describe('Aschenhorde', () => {
  test('+50 % Nachschub, auch nach Beförderung und mit Relikten, im Log einzeln genannt', () => {
    const run = newRun(1);
    chooseVolk(run, 'asche', rng(1));
    expect(run.stats.nachschub).toBe(3);
    expect(eff(run).nachschub).toBe(5);
    expect(statParts(run, 'nachschub')).toEqual([['Grundwert', 3], ['Aschenhorde', 2]]);
    run.stats.nachschub = 6;
    expect(eff(run).nachschub).toBe(9);
    run.relics = [{ id: 'blutpakt', tier: 1, paid: 34 }];
    expect(eff(run).nachschub).toBe(18);
    expect(statParts(run, 'nachschub').reduce((s, x) => s + x[1], 0)).toBe(18);
  });

  test('verteidigt überall mit nur einem Würfel, greift aber normal an', () => {
    const { G, B } = gefecht(11, 1, 'asche'), cap = B.capital, a = S.P!.adj[cap]!.find((v) => G.owner[v] !== ME) ?? alive().find((t) => G.owner[t] !== ME)!;
    G.armies[cap] = 8;
    G.armies[a] = 8;
    expect(diceCount(a, cap)).toEqual([3, 1]);
    expect(diceCount(cap, a)).toEqual([3, 2]);
    // Andere Völker und die freie Partie behalten zwei Würfel
    expect(defDice(a)).toBe(2);
    S.run!.volk = 'land';
    expect(diceCount(a, cap)).toEqual([3, 2]);
    S.run!.volk = 'asche';
    delete G.battle;
    expect(diceCount(a, cap)).toEqual([3, 2]);
  });

  test('auch gegen Wellen', () => {
    const { G, B } = gefecht(11, 1, 'asche'), t = alive().find((x) => G.owner[x] === ME && x !== B.capital)!;
    G.armies[t] = 6;
    B.waves = [t];
    G.turn = 2;
    onRound();
    const w = B.rep!.ev.find((e) => e.k === 'welle')!, K = w.d!.kaempfe as { raw: number[] }[];
    expect(K.length).toBeGreaterThan(0);
    expect(K.every((k) => k.raw.length === 1)).toBe(true);
  });
});

describe('Texte zu Freischaltungen', () => {
  test('alles Freischaltbare hat Art, Name, Wirkung und Detailansicht', () => {
    for (const u of UNLOCKS)
      for (const l of u.lohn) {
        const i = detailInfo({ kind: l.art, id: l.id });
        expect(ART_NAMES[l.art]).toBeTruthy();
        expect(i.name).toBeTruthy();
        expect(i.text.length).toBeGreaterThan(5);
        // Völker und Merkmale: Nachteil statt Seltenheit; Relikte: jede Stufe mit Text
        if (l.art === 'volk' || l.art === 'merkmal') expect([i.rarity, !!i.haken]).toEqual([undefined, true]);
        else expect(i.rarity).toBeGreaterThanOrEqual(0);
        if (l.art === 'relic') {
          expect(i.stufen).toHaveLength(3);
          expect(i.stufen[0]).toStartWith(i.text);
          expect(new Set(i.stufen).size).toBe(3);
        }
      }
    expect(detailInfo({ kind: 'building', id: 'festung' }).text).toStartWith('+2 Verteidigung in diesem Gebiet');
  });

  test('der Verlauf merkt sich die Mission', () => {
    const run = newRun(5);
    chooseVolk(run, 'stein');
    chooseMission(run, 0);
    settle(run, 'teil', 3, false, rng(1));
    expect(run.history[0]).toMatchObject({ n: 1, outcome: 'teil', mission: run.mission!.id });
  });
});
