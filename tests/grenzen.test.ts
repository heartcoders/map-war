import { describe, expect, test } from 'bun:test';
import { aiAttackPick, aiFortify, aiReinforceTarget, aiVerteilung, garnison } from '../src/game/ai.ts';
import { endTurn, terrOf } from '../src/game/rules.ts';
import { ME, isFaction, siegChance, startBattle } from '../src/run/battle.ts';
import { throne } from '../src/run/boss.ts';
import { AI_BLOCK_AB, AI_GARNISON, AI_HAUPT_ANTEIL } from '../src/run/data.ts';
import { allesFrei, setProfil } from '../src/run/profil.ts';
import { chooseVolk, defaultMission, newRun } from '../src/run/run.ts';
import type { BossId } from '../src/run/types.ts';
import { S, alive, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';

function gefecht(n = 5, seed = 5, boss: BossId = 'kriegsherr') {
  opt.dice = 'tray';
  setProfil(allesFrei());
  const run = (S.run = newRun(seed));
  chooseVolk(run, 'land', rng(seed));
  run.n = n;
  run.bosses = [boss, boss];
  run.mission = n === 10 ? defaultMission(run) : { id: 'landnahme', target: 7 };
  run.stage = 'battle';
  startBattle();
  const G = S.G!, B = G.battle!;
  return { run, G, B, P: S.P! };
}
/** Karte leeren: alles gehört den Freien Landen, nur die Hauptstadt dir */
function leer(seed = 5) {
  const x = gefecht(5, seed), { G, B } = x;
  for (const t of alive()) (G.owner[t] = B.neutral), (G.armies[t] = 1);
  G.owner[B.capital] = ME;
  G.turn = 2;
  G.cur = 1;
  return x;
}
/** Kette s – a – b: s und a sind Nachbarn, a und b auch, s und b nicht; ohne Hauptstadt */
function kette() {
  const P = S.P!, c = S.G!.battle!.capital, ohne = (t: number) => P.adj[t]!.filter((v) => v !== c);
  for (const s of alive()) for (const a of ohne(s)) for (const b of ohne(a)) if (s !== c && b !== s && !P.adj[s]!.includes(b) && !P.adj[c]!.includes(a) && !P.adj[c]!.includes(b)) return [s, a, b] as const;
  throw new Error('keine Kette');
}
const setze = (L: [number, number, number][]) => L.forEach(([t, p, n]) => ((S.G!.owner[t] = p), (S.G!.armies[t] = n)));
const summe = (L: [number, number][]) => L.reduce((s, x) => s + x[1], 0);

describe('Fraktionen halten ihr Land', () => {
  test('Nachschub: alles wird gesetzt, höchstens rund 70 % an eine Stelle, die Karte bleibt beim Rechnen unverändert', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { G, P } = gefecht(7, seed);
      G.turn = 2;
      for (const p of [1, 2]) for (const n of [2, 4, 6, 9, 15]) {
        const vor = G.armies.slice(), L = aiVerteilung(p, n);
        expect(G.armies).toEqual(vor);
        expect(summe(L)).toBe(n);
        expect(L.every(([t, k]) => G.owner[t] === p && k > 0)).toBe(true);
        // Mehrere Grenzgebiete: der Hauptstapel bekommt nicht alles
        if (terrOf(p).filter((t) => P.adj[t]!.some((v) => G.owner[v] !== p)).length > 1) expect(L.length).toBeGreaterThan(1);
        expect(L[0]![1]).toBeLessThanOrEqual(Math.round(n * AI_HAUPT_ANTEIL) + (L[0]![0] === L.at(-1)![0] ? n : 0));
      }
    }
  });

  test('ein einziges Gebiet bekommt alles, Horde und freie Partie bleiben bei einem Gebiet', () => {
    const { G, B } = leer(), [, a, b] = kette();
    setze([[a, 1, 3]]);
    expect(aiVerteilung(1, 6)).toEqual([[a, 6]]);
    setze([[b, 1, 1]]);
    delete G.battle;
    const real = Math.random;
    try {
      Math.random = () => 0.5;
      expect(aiVerteilung(1, 6)).toEqual([[aiReinforceTarget(1), 6]]);
    } finally {
      Math.random = real;
    }
    G.battle = B;
  });

  test('Gebiete neben einem Stapel werden auf die Garnison aufgefüllt', () => {
    const { G, P, B } = leer(), [s, a] = kette(), nb = P.adj[s]!.filter((v) => v !== B.capital && v !== a);
    setze([[s, ME, 6], [a, 1, 12], ...nb.slice(0, 2).map((t): [number, number, number] => [t, 1, 1])]);
    const L = new Map(aiVerteilung(1, 10));
    for (const t of nb.slice(0, 2)) expect(G.armies[t]! + (L.get(t) ?? 0)).toBeGreaterThanOrEqual(AI_GARNISON);
  });

  test('Garnison nur neben Stapeln von dir oder einer Fraktion, nicht neben Boss, Horde oder kleinen Trupps', () => {
    const { B } = leer(), [s, a] = kette();
    setze([[a, 1, 5], [s, ME, 6]]);
    expect(garnison(a, 1)).toBe(AI_GARNISON);
    for (const [p, n] of [[ME, 2], [B.horde, 20], [B.neutral, 20]] as const) {
      setze([[s, p, n]]);
      expect(garnison(a, 1)).toBe(1);
    }
    setze([[s, 2, 6]]);
    expect(garnison(a, 1)).toBe(AI_GARNISON);
    B.boss = 2;
    expect(garnison(a, 1)).toBe(1);
  });

  test('übermächtiger Stapel: Nachschub versperrt den Weg, wenn er deine Chance unter die Hälfte drückt', () => {
    const { G } = leer(), [s, a, b] = kette();
    setze([[s, ME, 6], [a, 1, 2], [b, 1, 2]]);
    expect(siegChance(s, a)).toBeGreaterThanOrEqual(AI_BLOCK_AB);
    const L = new Map(aiVerteilung(1, 8));
    G.armies[a]! += L.get(a)!;
    expect(siegChance(s, a)).toBeLessThan(AI_BLOCK_AB);
  });

  test('reicht der Nachschub nicht, versperrt ein Stapel dahinter mit der Verschiebung den Weg', () => {
    const { G } = leer(), [s, a, b] = kette();
    setze([[s, ME, 18], [a, 1, 2], [b, 1, 30]]);
    aiFortify(1);
    expect(siegChance(s, a)).toBeLessThan(AI_BLOCK_AB);
    expect(G.armies[a]! + G.armies[b]!).toBe(32);
    expect(G.armies[b]).toBeGreaterThanOrEqual(1);
  });

  test('riesige Stapel in langen Bossgefechten bremsen das Spiel nicht aus', () => {
    leer();
    const [s, a, b] = kette();
    setze([[s, ME, 350], [a, 1, 2], [b, 1, 300]]);
    const t0 = performance.now();
    aiVerteilung(1, 60);
    aiFortify(1);
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  test('lohnt sich die Hauptstadt, greifen sie sie weiter an, auch neben einem übermächtigen Stapel', () => {
    const { G, B, P } = leer(), c = B.capital, a = P.adj[c]!.find((t) => P.adj[t]!.some((v) => v !== c))!, s = P.adj[a]!.find((v) => v !== c)!;
    setze([[c, ME, 2], [a, 1, 12], [s, ME, 60]]);
    expect(aiAttackPick(1, rng(1))).toEqual([a, c]);
    // Und der Stapel bleibt dafür stehen
    G.armies[a] = 12;
    aiFortify(1);
    expect(G.armies[a]).toBe(12);
  });

  for (const boss of ['kriegsherr', 'nebelkoenig', 'zwillinge'] as BossId[]) test(`Bossgefecht ${boss}: Fraktionen ziehen zu Ende, greifen nie den Thron an und setzen genau ihren Nachschub`, async () => {
    const real = Math.random;
    try {
      for (const seed of [1, 2, 3]) {
        Math.random = rng(seed);
        const { G, B } = gefecht(10, seed, boss);
        B.place = [];
        while (!G.over && G.turn <= 8) {
          if (G.cur === ME && !G.busy) {
            // Hauptstadt stark genug, damit das Gefecht weiterläuft
            G.armies[B.capital]! += G.left + 25;
            G.left = 0;
            endTurn();
          } else {
            G.fast = true;
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        expect(G.over || G.turn > 8).toBe(true);
        expect(throne().length).toBeGreaterThan(0);
        const ev = B.rep!.ev;
        expect(ev.some((e) => e.k === 'setzen' && isFaction(e.p))).toBe(true);
        for (const e of ev.filter((x) => x.k === 'nachschub' && isFaction(x.p))) expect(ev.filter((x) => x.k === 'setzen' && x.p === e.p && x.r === e.r).reduce((n, x) => n + (x.d!.n as number), 0)).toBe(e.d!.summe as number);
        expect(ev.some((e) => e.k === 'angriff' && isFaction(e.p) && B.throne!.includes(e.d!.d as number) && e.d!.ziel === B.boss)).toBe(false);
        expect(G.armies.every((n) => n >= 0)).toBe(true);
      }
    } finally {
      Math.random = real;
    }
  }, 30000);
});
