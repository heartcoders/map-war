import { afterAll, beforeAll, expect, test } from 'bun:test';
import { distFrom, layoutOf, type Layout } from '../src/run/mapgen.ts';
import { aufstellung, type Aufstellung } from '../src/run/aufstellung.ts';
import { ME } from '../src/run/battle.ts';
import { FRAKTION_ARMEEN, FRAKTION_ARMEEN_START, FRAKTION_MIN, KARTEN_MAX, RUN_LENGTH, TWO_FACTIONS_FROM, VOELKER } from '../src/run/data.ts';
import { allesFrei, setProfil } from '../src/run/profil.ts';
import { chooseVolk, eff, newRun } from '../src/run/run.ts';
import type { Run } from '../src/run/types.ts';
import { rng } from '../src/util.ts';

/* Regeln der Startaufstellung auf vielen Karten. Kartenbau ist teuer, deshalb teilen sich mehrere Testdateien die Seeds. */

/** Seeds je Testdatei, mal 20 Gefechte */
const JE_DATEI = 7;

function pruefe(run: Run, L: Layout, A: Aufstellung) {
  const nah = (t: number) => L.P.adj[t]!.some((v) => L.mine.includes(v)), quota = Math.max(2, Math.round(L.ids.length * (A.nFac === 1 ? 0.3 : 0.25)));
  let armeen = 0;
  for (let f = 1; f <= A.nFac; f++) {
    const own = L.ids.filter((t) => A.owner[t] === f);
    expect(own.length).toBeGreaterThanOrEqual(Math.min(FRAKTION_MIN, quota));
    expect(own.some((t) => !nah(t))).toBe(true);
    for (const t of own) expect(A.armies[t]).toBeGreaterThanOrEqual(1);
    // Zusammenhängend: von einem Gebiet sind alle anderen über eigenes Land zu erreichen
    const da = new Set([own[0]!]);
    for (const t of da) for (const v of L.P.adj[t]!) if (A.owner[v] === f) da.add(v);
    expect(da.size).toBe(own.length);
    armeen += own.reduce((s, t) => s + A.armies[t]!, 0);
  }
  const meine = L.ids.filter((t) => A.owner[t] === ME).reduce((s, t) => s + A.armies[t]!, 0);
  expect(meine).toBe(eff(run).heer);
  expect(armeen).toBeGreaterThanOrEqual(meine * (run.n < TWO_FACTIONS_FROM ? FRAKTION_ARMEEN_START : FRAKTION_ARMEEN));
  expect(L.ids.every((t) => A.owner[t]! >= 0 && Number.isFinite(distFrom(L.P, L.capital)[t]!) === Number.isFinite(distFrom(L.P, t)[L.capital]!))).toBe(true);
}

/** Teil i: eigene Seeds, alle Gefechte, alle spielbaren Völker, einmal mit Grundwerten und einmal mit großem Heer */
export function kartenTest(i: number) {
  beforeAll(() => setProfil(allesFrei()));
  afterAll(() => setProfil(null));
  test(`faire Aufstellung in Gefecht 1 bis ${RUN_LENGTH}, Seeds Teil ${i}`, () => {
    let neu = 0, karten = 0;
    for (let s = 0; s < JE_DATEI; s++) for (let n = 1; n <= RUN_LENGTH; n++) {
      const run = newRun(i * 1000 + s * 7919 + 1);
      run.bosses = s % 2 ? ['kriegsherr', 'zwillinge'] : ['zwillinge', 'nebelkoenig'];
      run.n = n;
      for (const v of VOELKER.filter((x) => x.playable)) for (const plus of [0, 40]) {
        run.volk = v.id;
        run.stats = { ...v.stats, heer: v.stats.heer + plus };
        layoutOf(run, (L) => pruefe(run, L, aufstellung(run, L)));
      }
      layoutOf(run, (L) => {
        karten++;
        neu += L.versuch;
        expect(L.versuch).toBeLessThan(KARTEN_MAX / 4);
      });
    }
    // Neu gezogen wird selten, sonst dauert die Vorschau auf Handys zu lange
    expect(neu / karten).toBeLessThan(0.2);
    if (process.env.KK_ZEIGE) console.log(`Karten ${karten}, neu gezogen ${neu}`);
  }, 120000);
}
/** Run vor Gefecht n */
export function vorGefecht(seed: number, n: number): Run {
  const run = newRun(seed);
  chooseVolk(run, 'land', rng(1));
  run.n = n;
  return run;
}
