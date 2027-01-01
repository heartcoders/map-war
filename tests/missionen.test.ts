import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { aiFortify, aiVerteilung, attackTargets, garnison } from '../src/game/ai.ts';
import { applyMove, conquer, endTurn, fortify, gTap, terrOf } from '../src/game/rules.ts';
import { vorschau } from '../src/run/aufstellung.ts';
import { ME, announceWaves, battleIncome, defBoni, entscheide, frageOffen, infoInhalt, missing, moveDepth, ergaenzeGefecht, finishBattle, isFaction, markInfo, missionDone, missionProgress, onBeginTurn, onRound, rundenInfo, soeldnerPreis, startBattle, zugLimit } from '../src/run/battle.ts';
import { AI_HAUPT_ANTEIL, BLITZ_RABATT, BLITZ_RUNDEN, BUILDINGS, BUILDING_MAX_TIER, BUILDING_SLOTS, ERNTE_NACHSCHUB, GEFECHT_MODS, GENERAL_SLOTS, KARAWANE_ABSTAND, KARAWANE_GOLD_MAX, KARAWANE_SCHRITTE, MISSIONS, MISSION_AB, MISSION_STIL, PLUENDERN_NACHSCHUB, REGION_ANTEIL_MAX, REGION_FEHLT_MIN, SCHLUESSEL_GARNISON, SCHLUESSEL_PUNKTE, SOELDNER_PREIS, STURM_ABSTAND, STURM_DEF, WINTER_WEIT, isBoss, isElite } from '../src/run/data.ts';
import { bekannteThrone, besitzerSicht, gesehen, landVerdeckt, moeglicheOrte, nebel } from '../src/run/boss.ts';
import { distFrom, karten, layoutOf, pickRegion, previewRegion } from '../src/run/mapgen.ts';
import { blitzZiel, karawaneKann, karawaneMuede, karawaneOrt, karawaneZiel, missionAngebot, missionInfo, missionKurz, missionZiel, schluessel, sturmBesatzung, sturmZiel, waehleKarawane, zielGarnison, zielOrte } from '../src/run/missionen.ts';
import { reportFile, reportText } from '../src/run/report.ts';
import { afterResult, chooseMission, chooseVolk, eff, generalPasst, migrateRun, missionFolge, missionLohn, newRun, prepareBattle, rollMissions, rollMod, settle, waehleGeneral } from '../src/run/run.ts';
import type { GefechtModId, MissionId, Run } from '../src/run/types.ts';
import { S, alive, opt, regMembers } from '../src/state.ts';
import { rng } from '../src/util.ts';

const NEU: MissionId[] = ['sturm', 'blitz', 'karawane', 'schluessel'];
const echt = Math.random;
// Eine Karte hängt nur vom Seed ab: jede nur einmal erzeugen, das spart hier fast die ganze Zeit
const erzeugen = karten.neu, speicher = new Map<number, ReturnType<typeof erzeugen>>();
karten.neu = (seed, name) => speicher.get(seed) ?? speicher.set(seed, erzeugen(seed, name)).get(seed)!;
afterAll(() => {
  karten.neu = erzeugen;
});
beforeEach(() => {
  Math.random = rng(7);
});
afterEach(() => {
  Math.random = echt;
});

function runFuer(n: number, seed = 5, volk: 'land' | 'stein' | 'asche' = 'land'): Run {
  opt.dice = 'tray';
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(1));
  run.n = n;
  return run;
}
/** Gefecht n mit dieser Mission, so wie sie angeboten würde */
function gefecht(id: MissionId, n = 6, seed = 5) {
  const run = runFuer(n, seed), m = missionAngebot(run, id)!;
  run.missions = [m];
  chooseMission(run, 0);
  startBattle();
  const G = S.G!, B = G.battle!;
  // Keine KI im Hintergrund: Züge der Gegner spielen die Tests selbst
  G.tok++;
  return { run, G, B, P: S.P!, m };
}
/** Speichern und Laden wie persist.ts: über JSON, dann fehlende Felder ergänzen */
function neuLaden() {
  const v = JSON.parse(JSON.stringify({ G: S.G, run: S.run }));
  S.G = v.G;
  ergaenzeGefecht(rng(1));
  S.run = migrateRun(v.run, S.G!.battle);
  return { G: S.G!, B: S.G!.battle!, run: S.run };
}
/** Du eroberst d von a aus und rückst mit v Armeen nach */
function erobere(a: number, d: number, v = 1) {
  const G = S.G!;
  G.cur = ME;
  G.phase = 'attack';
  G.owner[a] = ME;
  G.armies[a] = Math.max(G.armies[a]!, v + 1);
  conquer(a, d, 1);
  if (!G.over) applyMove(v);
}
/** Spieler p erobert d */
function verliere(d: number, p = 1) {
  const G = S.G!, a = S.P!.adj[d]!.find((v) => v !== G.battle!.capital)!;
  G.owner[a] = p;
  G.armies[a] = 9;
  G.cur = p;
  conquer(a, d, 3);
  if (!G.over) applyMove(3);
  G.cur = ME;
}
/** Bis nach der letzten Runde vorspulen, ohne dass jemand zieht */
function bisLimit() {
  S.G!.turn = zugLimit() + 1;
  S.G!.battle!.waves = [];
  S.G!.battle!.unrest = [];
  expect(onRound()).toBe(true);
}
/** Dein Zug in Runde r beginnt */
function runde(r: number) {
  S.G!.turn = r;
  S.G!.cur = ME;
  onBeginTurn(ME);
}
const weg = (a: number, b: number) => distFrom(S.P!, a)[b]!;
/** Nächster Schritt von t zum Ziel */
const schritt = (t: number, z: number) => S.P!.adj[t]!.find((v) => weg(v, z) < weg(t, z))!;

describe('Neue Missionen: Angebot', () => {
  test('Angebot, Karte und Gefecht nennen dieselben Gebiete, und die Aufstellung ändert sich nicht', () => {
    for (const id of NEU) for (const seed of [1, 2, 3, 4]) {
      const run = runFuer(7, seed), m = missionAngebot(run, id);
      if (!m) continue;
      expect(missionAngebot(run, id)).toEqual(m);
      const vorher = vorschau(run, (_, A) => A);
      run.missions = [structuredClone(m)];
      chooseMission(run, 0);
      startBattle();
      const G = S.G!, B = G.battle!, st = id === 'karawane' ? [] : zielOrte();
      expect(B.mission.orte).toEqual(m.orte);
      for (const o of m.orte ?? []) expect(S.P!.T[o.t]!.name).toBe(o.name);
      expect(G.owner).toEqual(vorher.owner);
      expect(G.armies.filter((_, t) => !st.includes(t))).toEqual(vorher.armies.filter((_, t) => !st.includes(t)));
      expect(missionZiel(m)).not.toMatch(/[{}]|undefined/);
    }
  }, 30000);

  test('Hauptstadtsturm: Hauptstadt der nächsten Fraktion, mit Besatzung und befestigt', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { G, B, m } = gefecht('sturm', 6, seed), t = sturmZiel();
      expect(isFaction(G.owner[t]!)).toBe(true);
      expect(G.players[G.owner[t]!]!.name).toBe(m.wer!);
      expect(weg(B.capital, t)).toBeGreaterThanOrEqual(STURM_ABSTAND);
      expect(G.armies[t]).toBeGreaterThanOrEqual(sturmBesatzung(6));
      expect(defBoni(t).dB).toBe(STURM_DEF);
      expect(defBoni(t).mods[0]!.q).toBe('Befestigte Hauptstadt');
    }
    expect([1, 3, 8].map(sturmBesatzung)).toEqual([5, 7, 12]);
  });

  test('Schlüsselorte: höchstens einer grenzt an dein Startland, beide mit mindestens 3 Armeen', () => {
    for (const n of [1, 2, 4, 7]) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = runFuer(n, seed), m = missionAngebot(run, 'schluessel');
      if (!m) continue;
      run.missions = [m];
      chooseMission(run, 0);
      startBattle();
      const G = S.G!, L = schluessel();
      G.tok++;
      expect(L).toHaveLength(2);
      expect(L.filter((t) => S.P!.adj[t]!.some((v) => G.owner[v] === ME)).length).toBeLessThanOrEqual(1);
      for (const t of L) expect(G.armies[t]).toBeGreaterThanOrEqual(SCHLUESSEL_GARNISON);
    }
  }, 30000);

  test('Karawane: Ziel ist das fernste Gebiet, Start deine Hauptstadt', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      if (!missionAngebot(runFuer(6, seed), 'karawane')) continue;
      const { B } = gefecht('karawane', 6, seed), d = distFrom(S.P!, B.capital), z = karawaneZiel();
      expect(karawaneOrt()).toBe(B.capital);
      expect(d[z]!).toBeGreaterThanOrEqual(KARAWANE_ABSTAND);
      expect(d[z]!).toBe(Math.max(...alive().map((t) => d[t]!)));
    }
  });

  test('Schlüsselorte: zwei fremde Orte, nicht benachbart, etwa gleich weit', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { G, B } = gefecht('schluessel', 2, seed), [a, b] = schluessel(), d = distFrom(S.P!, B.capital);
      expect([a, b].map((t) => G.owner[t!] === ME)).toEqual([false, false]);
      expect(S.P!.adj[a!]!.includes(b!)).toBe(false);
      expect(Math.abs(d[a!]! - d[b!]!)).toBeLessThanOrEqual(1);
    }
  });
});

describe('Hauptstadtsturm', () => {
  test('erobert: sofort erfüllt, bleibt es auch nach dem Verlust, zwei Generäle zur Wahl', () => {
    const { run, G, B, P } = gefecht('sturm'), t = sturmZiel();
    expect(missionDone()).toBe(false);
    erobere(P.adj[t]!.find((v) => v !== B.capital)!, t, 3);
    expect(missionDone()).toBe(true);
    expect(G.over).toBe(false);
    expect(sturmZiel()).toBe(-1);
    expect(missionProgress()).toBe('Hauptstadt erobert');
    const neu = neuLaden();
    verliere(t);
    expect(neu.B.erfuellt).toBeDefined();
    bisLimit();
    expect(neu.B.outcome).toBe('sieg');
    expect(neu.run.result!.bonus).toBe(0);
    expect(new Set(neu.run.generalWahl).size).toBe(2);
    expect(waehleGeneral(neu.run, 1)).toBe(true);
    expect(neu.run.generals).toEqual([{ id: neu.run.result!.general!, tier: 1 }]);
    expect(run.missions[0]!.id).toBe('sturm');
  });

  test('auch von einer anderen Fraktion erobert zählt sie', () => {
    const { G, B, P } = gefecht('sturm'), t = sturmZiel(), p = G.owner[t] === 1 ? 2 : 1;
    G.owner[t] = p;
    expect(sturmZiel()).toBe(t);
    erobere(P.adj[t]!.find((v) => v !== B.capital)!, t);
    expect(missionDone()).toBe(true);
  });

  test('nicht erobert: Teilerfolg, in Elitegefechten Niederlage', () => {
    for (const n of [6, 5]) {
      const { run, B } = gefecht('sturm', n);
      bisLimit();
      expect(B.outcome).toBe(isElite(n, run.length) ? 'niederlage' : 'teil');
      expect(run.generalWahl).toBeNull();
      expect(reportText(B.rep!)).toContain('hast du nie angegriffen');
      if (n === 5) expect(run.result!.reason).toBe('pflicht');
    }
  });

  test('volle Plätze: verkaufen, zusammenlegen oder auslassen', () => {
    const run = runFuer(6);
    run.generals = Array.from({ length: GENERAL_SLOTS }, () => ({ id: 'quartier', tier: 4 }));
    run.generalWahl = ['bogen', 'belagerer'];
    expect(generalPasst(run, 'bogen')).toBe(false);
    expect(waehleGeneral(run, 0)).toBe(false);
    expect(run.generalWahl).toHaveLength(2);
    const gold = run.gold;
    expect(waehleGeneral(run, 0, 2)).toBe(true);
    expect(run.gold).toBeGreaterThan(gold);
    expect(run.generals).toHaveLength(GENERAL_SLOTS);
    expect(run.generals.at(-1)).toEqual({ id: 'bogen', tier: 1 });
    // Ein gleicher General auf Stufe I wird zusammengelegt, dafür braucht es keinen Platz
    run.generalWahl = ['bogen', 'belagerer'];
    expect(waehleGeneral(run, 0)).toBe(true);
    expect(run.generals.at(-1)).toEqual({ id: 'bogen', tier: 2 });
    run.generalWahl = ['bogen', 'belagerer'];
    expect(waehleGeneral(run, -1)).toBe(true);
    expect(run.generalWahl).toBeNull();
    // Weiter ohne Wahl lässt die Belohnung aus
    run.generalWahl = ['bogen', 'belagerer'];
    run.result = { outcome: 'sieg' } as never;
    afterResult(run, rng(1));
    expect(run.generalWahl).toBeNull();
  });

  test('Fraktion hält die Besatzung, füllt sie auf und greift aus ihr nicht an; andere wollen sie', () => {
    const { G, P } = gefecht('sturm', 6, 3), t = sturmZiel(), p = G.owner[t]!, soll = sturmBesatzung(6);
    expect(garnison(t, p)).toBe(soll);
    G.turn = 3;
    G.armies[t] = soll - 3;
    const n = 6, plus = new Map(aiVerteilung(p, n));
    expect(plus.get(t)).toBe(Math.min(3, Math.round(n * AI_HAUPT_ANTEIL)));
    expect([...plus.values()].reduce((a, b) => a + b, 0)).toBe(n);
    G.armies[t] = 40;
    expect(attackTargets(p).some((x) => x.a === t)).toBe(false);
    // Eine andere Fraktion nebenan bewertet sie höher als ohne Mission
    const q = p === 1 ? 2 : 1, a = P.adj[t]![0]!, wert = () => attackTargets(q).find((x) => x.a === a && x.d === t)!.s;
    G.owner[a] = q;
    G.armies[a] = 40;
    G.armies[t] = 5;
    const mit = wert();
    G.battle!.erfuellt = 1;
    expect(mit).toBeGreaterThan(wert());
  });

  test('Bleibt einer Fraktion nur die markierte Hauptstadt, greift sie mit dem Überschuss an und sammelt nicht endlos', () => {
    const { G, P } = gefecht('sturm', 6, 3), t = sturmZiel(), p = G.owner[t]!, soll = sturmBesatzung(6), e = P.adj[t]![0]!;
    for (const x of terrOf(p)) if (x !== t) G.owner[x] = ME;
    for (const x of P.adj[t]!) (G.owner[x] = ME), (G.armies[x] = 30);
    G.turn = 3;
    G.armies[e] = 3;
    G.armies[t] = soll + 2;
    expect(attackTargets(p)).toEqual([]);
    G.armies[t] = soll + 12;
    expect(attackTargets(p).map((x) => x.d)).toEqual([e]);
  });

  test('Wellen landen nie auf der markierten Hauptstadt', () => {
    const { G, B } = gefecht('sturm', 6, 2), t = sturmZiel();
    B.foe = ['spaeher'];
    // Nur sie käme infrage
    alive().forEach((x) => (G.owner[x] = x === t ? 1 : B.horde));
    G.owner[B.capital] = ME;
    announceWaves(rng(1));
    expect(B.waves).toEqual([]);
  });
});

describe('Blitzkrieg', () => {
  test('endet nach Runde 3; geschafft: Gold und billigere Söldner nur im nächsten Gefecht', () => {
    const { run, G, B, m } = gefecht('blitz', 6), ziel = blitzZiel(6);
    expect([B.limit, m.target]).toEqual([BLITZ_RUNDEN, ziel]);
    expect(B.termine!.every((x) => x.r < BLITZ_RUNDEN)).toBe(true);
    G.turn = BLITZ_RUNDEN;
    expect(onRound()).toBe(false);
    neuLaden();
    alive().filter((t) => S.G!.owner[t] !== ME).slice(0, ziel - terrOf(ME).length).forEach((t) => (S.G!.owner[t] = ME));
    bisLimit();
    expect(S.G!.battle!.outcome).toBe('sieg');
    const R = S.run!;
    expect(R.result!.bonus).toBe(Math.round((MISSIONS.blitz.gold + 3) * eff(R).goldMul));
    expect(R.rabatt).toBe(BLITZ_RABATT);
    for (const preis of [SOELDNER_PREIS - BLITZ_RABATT, SOELDNER_PREIS]) {
      R.n++;
      R.mission = { id: 'halten' };
      startBattle();
      S.G!.tok++;
      expect(soeldnerPreis()).toBe(preis);
    }
    expect(run.n).toBe(6);
  });

  test('zu wenig Land: Teilerfolg ohne Gold und ohne Rabatt', () => {
    const { run, B } = gefecht('blitz', 6);
    expect(missionProgress()).toBe(`Blitzkrieg 3/${blitzZiel(6)}`);
    bisLimit();
    expect(B.outcome).toBe('teil');
    expect(run.result!.bonus).toBe(0);
    expect(run.rabatt).toBeUndefined();
  });
});

describe('Karawane', () => {
  test('zieht beim Erobern und Verschieben mit und kommt an: Gold je Armee mit Höchstbetrag', () => {
    const { G, B } = gefecht('karawane', 6, 2), z = karawaneZiel();
    let v = 5;
    // Jeden Zug ein Schritt mit einer Eroberung
    for (let r = 1; karawaneOrt() >= 0 && r < 9; r++) {
      runde(Math.min(r, 4));
      const a = karawaneOrt(), d = schritt(a, z);
      if (r === 2) neuLaden();
      if (d === z) v = 20;
      erobere(a, d, v);
      if (d !== z) expect(karawaneOrt()).toBe(d);
      expect(S.G!.battle!.karawane!.schritte).toBe(KARAWANE_SCHRITTE - 1);
    }
    const b = S.G!.battle!;
    expect(b.mission.ankunft).toBe(20);
    expect(missionProgress()).toBe('Karawane am Ziel');
    verliere(z);
    expect(missionDone()).toBe(true);
    bisLimit();
    expect(b.outcome).toBe('sieg');
    expect(S.run!.result!.bonus).toBe(KARAWANE_GOLD_MAX);
    expect(missionLohn(S.run!, { id: 'karawane', ankunft: 4 }).gold).toBe(4);
    expect(B.mission.id).toBe(G.battle!.mission.id);
  });

  test('Schalter: an, wenn es näher zum Ziel geht, sonst aus; ausgeschaltet bleibt sie stehen', () => {
    const { G, P } = gefecht('karawane', 6, 2), a = karawaneOrt(), z = karawaneZiel(), hin = schritt(a, z), fort = P.adj[a]!.find((v) => weg(v, z) >= weg(a, z));
    runde(1);
    G.owner[hin] = ME;
    waehleKarawane(a, hin);
    expect(G.battle!.karawane!.mit).toBe(true);
    if (fort !== undefined) {
      G.owner[fort] = ME;
      waehleKarawane(a, fort);
      expect(G.battle!.karawane!.mit).toBe(false);
    }
    G.owner[hin] = 1;
    G.armies[a] = 5;
    G.phase = 'attack';
    conquer(a, hin, 1);
    expect(G.battle!.karawane!.mit).toBe(true);
    G.battle!.karawane!.mit = false;
    applyMove(2);
    expect(karawaneOrt()).toBe(a);
  });

  test('höchstens 2 Gebiete je Zug, auch beim Verschieben über zwei Gebiete', () => {
    const { G, B } = gefecht('karawane', 6, 2), z = karawaneZiel(), a = karawaneOrt(), b = schritt(a, z), c = schritt(b, z), d = c === z ? c : schritt(c, z);
    runde(1);
    for (const t of [b, c, d]) (G.owner[t] = ME), (G.armies[t] = 1);
    G.armies[a] = 6;
    expect(karawaneKann(a, c)).toBe(true);
    if (d !== c) expect(karawaneKann(a, d)).toBe(false);
    G.phase = 'fortify';
    B.moves = 2;
    G.sel = G.tgt = -1;
    gTap(a);
    gTap(c);
    expect(B.karawane!.mit).toBe(true);
    G.fv = 4;
    fortify();
    expect(B.karawane!.t).toBe(c);
    expect(B.karawane!.schritte).toBe(0);
    if (c === z) return;
    expect(karawaneMuede(c, d)).toBe(true);
    erobere(c, d);
    expect(karawaneOrt()).toBe(c);
    runde(2);
    expect(karawaneKann(c, d)).toBe(true);
  });

  test('fällt ihr Gebiet, ist die Mission verfehlt: normal Teilerfolg am Ende, Elite sofort Niederlage', () => {
    for (const n of [6, 5]) {
      const { run, G, B } = gefecht('karawane', n, 2), d = schritt(B.capital, karawaneZiel());
      runde(2);
      erobere(B.capital, d);
      expect(karawaneOrt()).toBe(d);
      const neu = neuLaden();
      verliere(d);
      expect(missionProgress()).toBe('Karawane verloren');
      if (n === 5) {
        expect(neu.B.outcome).toBe('niederlage');
        expect(neu.run.result!.reason).toBe('pflicht');
      } else {
        expect(neu.G.over).toBe(false);
        bisLimit();
        expect(neu.B.outcome).toBe('teil');
      }
      expect(reportText(neu.B.rep!)).toMatch(/Was auffiel: Deine Karawane fiel in Runde 2/);
      expect(run.length).toBe(20);
      expect(G.turn).toBe(2);
    }
  });

  test('Aufstand und Welle kosten sie auch', () => {
    const { G, B } = gefecht('karawane', 6, 2), d = schritt(B.capital, karawaneZiel());
    runde(2);
    erobere(B.capital, d);
    G.armies[d] = 1;
    B.unrest = [{ t: d, left: 2 }];
    B.waves = [];
    onRound();
    expect(B.karawane!.verloren).toBe(2);
  });

  test('gehört dir die ganze Karte, kommt sie an', () => {
    const { G, B } = gefecht('karawane', 6, 2), z = karawaneZiel(), a = S.P!.adj[z]!.find((v) => v !== B.capital)!;
    alive().forEach((t) => t !== z && (G.owner[t] = ME));
    G.armies[B.capital] = 3;
    erobere(a, z);
    expect(B.outcome).toBe('sieg');
    expect(S.run!.result!.bonus).toBe(3);
  });

  test('Fraktionen zieht es zu ihrem Gebiet', () => {
    const { G, B, P } = gefecht('karawane', 6, 2), d = schritt(B.capital, karawaneZiel()), a = P.adj[d]!.find((v) => v !== B.capital)!;
    runde(3);
    erobere(B.capital, d);
    alive().forEach((t) => t !== B.capital && t !== d && ((G.owner[t] = B.neutral), (G.armies[t] = 50)));
    Object.assign(G.owner, { [a]: 1 });
    Object.assign(G.armies, { [a]: 9, [d]: 2 });
    const wert = () => attackTargets(1).find((x) => x.d === d)!.s, mit = wert();
    B.karawane!.t = B.capital;
    expect(mit).toBeGreaterThan(wert());
  });
});

describe('Schlüsselorte', () => {
  test('1 Punkt je gehaltenem Ort zu Beginn deines Zuges, bei 5 erfüllt; Belohnung ist ein Bau', () => {
    const { G } = gefecht('schluessel', 6), [a, b] = schluessel() as [number, number];
    G.owner[a] = ME;
    runde(2);
    expect(missionProgress()).toBe(`Schlüsselorte 1/${SCHLUESSEL_PUNKTE}`);
    G.owner[b] = ME;
    runde(3);
    const neu = neuLaden();
    expect(neu.B.punkte).toBe(3);
    runde(4);
    expect(missionDone()).toBe(true);
    neu.G.owner[a] = neu.G.owner[b] = 1;
    bisLimit();
    expect(neu.B.outcome).toBe('sieg');
    expect(neu.run.result!.bau!.tier).toBe(1);
    expect(neu.run.buildings.map((x) => x.id)).toEqual([neu.run.result!.bau!.id]);
    expect(neu.run.result!.bonus).toBe(0);
  });

  test('ein Ort allein reicht nicht: Teilerfolg mit Punkten je Ort in der Rückschau', () => {
    const { G, B } = gefecht('schluessel', 6), [a] = schluessel() as [number, number];
    G.owner[a] = ME;
    for (const r of [2, 3, 4, 5]) runde(r);
    expect(B.punkte).toBe(4);
    bisLimit();
    expect(B.outcome).toBe('teil');
    expect(reportText(B.rep!)).toContain(`brachten 4 von ${SCHLUESSEL_PUNKTE} Punkten: ${S.P!.T[a]!.name} 4 und`);
  });

  test('Bau als Belohnung: Stufe hoch bei vollen Plätzen, Gold, wenn nichts mehr passt', () => {
    const lohn = (tiers: number[]) => {
      const run = runFuer(6);
      run.buildings = BUILDINGS.slice(0, tiers.length).map((b, i) => ({ id: b.id, tier: tiers[i]!, paid: 0 }));
      run.mission = { id: 'schluessel' };
      const gold = run.gold;
      settle(run, 'sieg', 0, true, rng(3));
      return { run, res: run.result!, plus: run.gold - gold };
    };
    const voll = Array(BUILDING_SLOTS).fill(1) as number[], x = lohn(voll);
    expect(x.run.buildings).toHaveLength(BUILDING_SLOTS);
    expect(x.res.bau!.tier).toBe(2);
    const y = lohn(voll.map(() => BUILDING_MAX_TIER));
    expect(y.res.bau).toBeUndefined();
    expect(y.res.bauGold).toBeGreaterThan(0);
    expect(y.plus).toBe(y.res.bauGold! + y.res.sold!);
    expect(y.run.history[0]!.gold).toBe(y.plus);
  });

  test('Fraktionen halten dort eine Garnison und wollen die Orte haben', () => {
    const { G, P } = gefecht('schluessel', 6), [t] = schluessel() as [number, number], a = P.adj[t]![0]!;
    G.owner[t] = 1;
    expect(garnison(t, 1)).toBe(zielGarnison(t, 1));
    expect(zielGarnison(t, 1)).toBeGreaterThan(garnison(a, 2));
    G.owner[a] = 2;
    G.armies[a] = 20;
    G.armies[t] = 2;
    G.turn = 3;
    const wert = () => attackTargets(2).find((x) => x.a === a && x.d === t)!.s, mit = wert();
    G.battle!.erfuellt = 1;
    expect(mit).toBeGreaterThan(wert());
  });
});

describe('Auswahl der Missionen', () => {
  /** Alle Angebote eines Runs, Gefecht für Gefecht, wie leaveShop sie würfelt */
  const angebote = (seed: number) => {
    const run = runFuer(1, seed), r = rng(seed * 31), out: { n: number; ids: MissionId[] }[] = [];
    run.angebote = {};
    for (run.n = 1; run.n <= run.length; run.n++) {
      prepareBattle(run, r);
      out.push({ n: run.n, ids: run.missions.map((m) => m.id) });
    }
    return out;
  };
  const RUNS = [1, 2, 3, 4, 5, 6, 7, 8].map(angebote);

  test('immer eine ruhige und eine gewagte aus dem Pool des Gefechts, vor einem Boss keine', () => {
    for (const L of RUNS) for (const { n, ids } of L) {
      if (isBoss(n, 20)) {
        expect(ids).toEqual([]);
        continue;
      }
      expect(ids.map((id) => MISSION_STIL[id as 'halten'])).toEqual(['ruhig', 'gewagt']);
      for (const id of ids) expect(n).toBeGreaterThanOrEqual(MISSION_AB[id as 'halten']);
      if (n < 3) for (const id of ids) expect(['halten', 'landnahme', 'region', 'schluessel']).toContain(id);
      if (n < 6) expect(ids).not.toContain('karawane');
    }
  });

  test('nichts wiederholt sich im nächsten Gefecht, außer es gibt keine andere', () => {
    for (const [i, L] of RUNS.entries()) {
      const wahl = L.filter((x) => x.ids.length);
      wahl.slice(1).forEach((x, k) => {
        for (const id of x.ids.filter((y) => wahl[k]!.ids.includes(y))) {
          const run = runFuer(x.n, i + 1), andere = (Object.keys(MISSION_STIL) as (keyof typeof MISSION_STIL)[]).filter((y) => y !== id && MISSION_STIL[y] === MISSION_STIL[id as 'halten'] && MISSION_AB[y] <= x.n);
          expect(andere.filter((y) => missionAngebot(run, y))).toEqual([]);
        }
      });
    }
  });

  test('jede Mission, die fünfmal hintereinander möglich ist, wird dabei mindestens einmal angeboten', () => {
    for (const [i, L] of RUNS.entries()) {
      const wahl = L.filter((x) => x.ids.length);
      for (let k = 0; k + 5 <= wahl.length; k++) for (const id of Object.keys(MISSION_STIL) as (keyof typeof MISSION_STIL)[]) {
        const F = wahl.slice(k, k + 5);
        if (F[0]!.n < MISSION_AB[id] || F.some((x) => x.ids.includes(id))) continue;
        expect(F.every((x) => missionAngebot(runFuer(x.n, i + 1), id))).toBe(false);
      }
    }
  });

  test('was auf der Karte nicht geht, wird nicht angeboten', () => {
    let fehlt = 0;
    for (let seed = 1; seed <= 40 && !fehlt; seed++) {
      const run = runFuer(6, seed);
      if (missionAngebot(run, 'karawane')) continue;
      fehlt++;
      run.angebote = { landnahme: 5, region: 4, sturm: 3, blitz: 2 };
      expect(rollMissions(run, rng(1))[1]!.id).toBe('blitz');
    }
    expect(fehlt).toBe(1);
  }, 30000);

  test('alte Spielstände: Angebote bleiben, das Gedächtnis kommt aus dem Verlauf', () => {
    const run = runFuer(4);
    run.missions = [{ id: 'landnahme', target: 6 }, { id: 'halten' }];
    run.history = [1, 2, 3].map((n) => ({ n, outcome: 'sieg', gold: 5, mission: n === 3 ? 'region' : 'halten' }));
    delete run.angebote;
    const alt = migrateRun(JSON.parse(JSON.stringify(run)) as Run);
    expect(alt.missions).toEqual(run.missions);
    expect(alt.angebote).toEqual({ halten: 4, region: 3, landnahme: 4 });
    // Danach kommt, was noch nie dran war
    alt.n = 5;
    const L = rollMissions(alt, rng(2)).map((m) => m.id);
    expect(L[0]).toBe('schluessel');
    expect(['sturm', 'blitz']).toContain(L[1]!);
  });
});

describe('Region muss verdient sein', () => {
  test('höchstens ein Drittel gehört dir zu Beginn, mindestens zwei Gebiete fehlen', () => {
    for (const n of [1, 5]) for (let seed = 1; seed <= 25; seed++) {
      const g = missionAngebot(runFuer(n, seed), 'region')?.region;
      if (!g) continue;
      expect(g.own / g.gebiete.length).toBeLessThanOrEqual(REGION_ANTEIL_MAX);
      expect(g.gebiete.length - g.own).toBeGreaterThanOrEqual(REGION_FEHLT_MIN);
    }
  }, 30000);

  test('passt keine Region, kommt eine andere Mission', () => {
    const { P } = gefecht('region'), alle = P.R.map((_, i) => regMembers(i)).filter((m) => m.length), halb = alle.flatMap((m) => m.slice(0, Math.ceil(m.length / 2)));
    expect(pickRegion(halb)).toBeUndefined();
    expect(pickRegion(halb, true)).toBeDefined();
    // Region wäre am längsten nicht dran, geht aber auf dieser Karte nicht: alle Gebiete liegen in einer Region, die dir zur Hälfte gehört
    const run = runFuer(2, 5), region = P.T.map((t) => t.region), eigene = layoutOf(run, (L) => L.mine);
    run.angebote = { landnahme: 1 };
    expect(rollMissions(run, rng(1))[1]!.id).toBe('region');
    layoutOf(run, (L) => {
      let k = 0;
      L.P.T.forEach((t, i) => !t.dead && (t.region = eigene.includes(i) || k++ < 3 ? 0 : 1));
      // Region 0 gehört dir zur Hälfte, Region 1 wird Stück für Stück mit deinem Land aufgefüllt
      L.mine = L.ids.filter((t) => eigene.includes(t) || (L.P.T[t]!.region === 1 && t % 2 === 0));
    });
    const L = rollMissions(run, rng(1));
    expect(L.map((m) => m.id)).not.toContain('region');
    expect(L[1]!.id).toBe('landnahme');
    P.T.forEach((t, i) => (t.region = region[i]!));
    speicher.clear();
  });

  test('Region aus einem alten Angebot oder laufenden Gefecht bleibt', () => {
    const run = runFuer(5, 3), alt = previewRegion(run, true)!, andere = { ...alt, i: alt.i === 0 ? 1 : 0, name: 'Altes Ziel' };
    run.missions = [{ id: 'region', region: andere }, { id: 'halten' }];
    const R = migrateRun(JSON.parse(JSON.stringify(run)) as Run);
    S.run = R;
    chooseMission(R, 0);
    startBattle();
    S.G!.tok++;
    expect(S.G!.battle!.region).toBe(andere.i);
    neuLaden();
    expect(S.G!.battle!.mission.region!.name).toBe('Altes Ziel');
  });
});

describe('Modifikatoren', () => {
  /** Gefecht mit Modifikator, sonst wie angeboten */
  const mitMod = (mod: GefechtModId, id: MissionId = 'landnahme', seed = 5) => {
    const run = runFuer(6, seed);
    run.missions = [{ ...missionAngebot(run, id)!, mod }];
    chooseMission(run, 0);
    startBattle();
    S.G!.tok++;
    return { run, G: S.G!, B: S.G!.battle!, P: S.P! };
  };

  test('Chance: nie in Gefecht 1, 2 und vor Bossen, 25 % ab Gefecht 3, 50 % ab Gefecht 8', () => {
    const r = rng(3), N = 4000, anteil = (n: number) => Array.from({ length: N }, () => rollMod(n, 20, r)).filter(Boolean).length / N;
    for (const n of [1, 2, 10, 20]) expect(anteil(n)).toBe(0);
    for (const n of [3, 5, 7]) expect(Math.abs(anteil(n) - 0.25)).toBeLessThan(0.03);
    for (const n of [8, 11, 15, 19]) expect(Math.abs(anteil(n) - 0.5)).toBeLessThan(0.03);
    expect(new Set(Array.from({ length: 200 }, () => rollMod(8, 20, r))).size).toBe(4);
  });

  test('beide Angebote würfeln für sich', () => {
    const run = runFuer(9), r = rng(4), L = Array.from({ length: 60 }, () => rollMissions(run, r).map((m) => m.mod));
    expect(L.some(([a, b]) => a && b && a !== b)).toBe(true);
    expect(L.some(([a, b]) => !!a !== !!b)).toBe(true);
  }, 30000);

  test('Nebel: Besitzer sichtbar, Armeen nur neben deinem Land, ohne Boss und ohne Thron', () => {
    const { G, B, P } = mitMod('nebel', 'sturm', 3), fern = alive().find((t) => G.owner[t] !== ME && !P.adj[t]!.some((v) => G.owner[v] === ME))!, nah = P.adj[B.capital]!.find((t) => G.owner[t] !== ME) ?? alive().find((t) => G.owner[t] !== ME && P.adj[t]!.some((v) => G.owner[v] === ME))!;
    expect([nebel(), landVerdeckt()]).toEqual([true, false]);
    expect([gesehen(fern), gesehen(nah), gesehen(B.capital)]).toEqual([false, true, true]);
    expect(besitzerSicht(fern)).toBe(G.owner[fern]!);
    expect([moeglicheOrte(), bekannteThrone()]).toEqual([[], []]);
    G.armies[fern] = 77;
    S.info = { offen: true, t: fern, hinweis: '' };
    const zeilen = infoInhalt()!.zeilen.join(' ');
    expect(zeilen).toContain(G.players[G.owner[fern]!]!.name);
    expect(zeilen).not.toContain('77');
    if (!gesehen(sturmZiel())) expect(missionProgress()).toContain('im Nebel');
    const neu = neuLaden();
    expect(gesehen(fern)).toBe(false);
    neu.G.over = true;
    expect(gesehen(fern)).toBe(true);
  });

  test('Nebel verbirgt fehlende Armeen auch bei der Mission Region', () => {
    const { G } = mitMod('nebel', 'region', 3), fern = missing().filter((t) => !gesehen(t));
    for (const t of fern) G.armies[t] = 77;
    expect(fern.length).toBeGreaterThan(0);
    expect(missionInfo()).not.toContain('77');
  });

  test('Winter: du und die Fraktionen verschieben nur 1 Gebiet weit', () => {
    const { G, run, P } = mitMod('winter');
    run.stats.beweglichkeit = 4;
    expect([moveDepth(ME), moveDepth(1)]).toEqual([WINTER_WEIT, WINTER_WEIT]);
    // Fraktion mit einem Stapel zwei Schritte hinter der Grenze: ohne Winter rückt er ganz vor
    const c = G.battle!.capital, a = P.adj[c]![0]!, b = P.adj[a]!.find((t) => t !== c && !P.adj[c]!.includes(t))!, h = P.adj[b]!.find((t) => t !== a && !P.adj[a]!.includes(t) && !P.adj[c]!.includes(t));
    expect(h).toBeDefined();
    const lauf = (mod?: GefechtModId) => {
      G.battle!.mission.mod = mod;
      alive().forEach((t) => ((G.owner[t] = 1), (G.armies[t] = 1)));
      G.owner[c] = ME;
      G.armies[c] = 1;
      G.armies[h!] = 12;
      G.cur = 1;
      aiFortify(1);
      return alive().filter((t) => G.owner[t] === 1 && G.armies[t]! > 6)[0]!;
    };
    expect([h, ...P.adj[h!]!]).toContain(lauf('winter'));
    expect(P.adj[c]).toContain(lauf());
  });

  test('Reiche Ernte: +2 Nachschub für dich und jede Fraktion, nicht für Horde und Freie Lande', () => {
    const { B } = mitMod('ernte'), alle = [ME, 1, 2, B.horde, B.neutral], mit = alle.map((p) => battleIncome(p)!);
    delete B.mission.mod;
    expect(mit.map((v, i) => v - battleIncome(alle[i]!)!)).toEqual([ERNTE_NACHSCHUB, ERNTE_NACHSCHUB, ERNTE_NACHSCHUB, 0, 0]);
  });

  test('steht im Log, im Bericht und in der Rundenübersicht', () => {
    for (const mod of ['nebel', 'winter', 'ernte'] as const) {
      const { B } = mitMod(mod), t = `${GEFECHT_MODS[mod].name}: ${GEFECHT_MODS[mod].text}`;
      expect(B.log!.map((x) => x.m)).toContain(t);
      expect(rundenInfo()).toContain(t);
      expect(B.rep!.head.mod).toContain(GEFECHT_MODS[mod].name);
    }
  });
});

describe('Neue Missionen: Texte und alte Spielstände', () => {
  test('Fortschritt, Info-Karte, Bericht und Erklärung am Gebiet sind vollständig', () => {
    for (const id of NEU) {
      const { B } = gefecht(id, 6, 2);
      for (const m of [missionProgress(), missionInfo(), ...rundenInfo(), reportFile(B.rep!)]) expect(m).not.toMatch(/undefined|NaN|[{]\w[}]|Infinity/);
      expect(missionProgress().length).toBeLessThan(40);
      for (const o of B.mission.orte ?? []) expect(markInfo(o.t)).toBeTruthy();
      expect(B.rep!.head.mission).toContain(MISSIONS[id].name);
    }
  });

  test('Runs und Gefechte ohne die neuen Felder laufen weiter', () => {
    const { run, G } = gefecht('sturm');
    run.mission = { id: 'halten' };
    G.battle!.mission = { id: 'halten' };
    const alt = JSON.parse(JSON.stringify({ G, run }));
    delete alt.run.generalWahl;
    S.G = alt.G;
    S.run = alt.run;
    const neu = neuLaden();
    expect(neu.run.generalWahl).toBeNull();
    runde(3);
    expect(missionDone()).toBe(true);
    expect(sturmZiel()).toBe(-1);
    endTurn();
    S.G!.tok++;
    finishBattle('sieg');
    expect(neu.run.result!.order).toBeDefined();
  });
});

describe('Missionskarten', () => {
  const kurzTexte = () => {
    const L: [MissionId, string][] = [];
    for (const id of Object.keys(MISSION_STIL) as MissionId[]) for (let seed = 1; seed <= 25; seed++) {
      const m = missionAngebot(runFuer(seed % 2 ? 9 : 19, seed), id);
      if (m) L.push([id, missionKurz(m)]);
    }
    return L;
  };
  test('das Ziel passt in eine Zeile, ohne Lücken im Text', () => {
    for (const [, t] of kurzTexte()) {
      expect(t).not.toMatch(/undefined|NaN|[{]\w[}]/);
      expect(t.length).toBeLessThanOrEqual(50);
    }
  }, 30000);
  test('nichts ist vorausgewählt: die Mission steht erst nach deiner Wahl fest', () => {
    const run = runFuer(5);
    prepareBattle(run, rng(3));
    expect(run.missions.length).toBe(2);
    expect(run.mission).toBeNull();
  });
  test('nur Belagerung beendet in normalen Gefechten den Feldzug, in Elitegefechten jede Mission', () => {
    for (const id of Object.keys(MISSION_STIL) as MissionId[]) {
      expect(/Feldzug/.test(missionFolge(runFuer(6), { id }))).toBe(id === 'halten');
      expect(missionFolge(runFuer(5), { id })).toContain('Der Feldzug endet');
    }
  });
});

describe('Mission früh erfüllt: einfahren oder weiter plündern', () => {
  /** Hauptstadt der Fraktion in Runde 2 erobert, noch nicht nachgerückt */
  function gestuermt(n = 6) {
    const x = gefecht('sturm', n), z = sturmZiel(), a = x.P.adj[z]!.find((v) => v !== x.B.capital)!;
    runde(2);
    x.G.phase = 'attack';
    x.G.owner[a] = ME;
    x.G.armies[a] = 9;
    conquer(a, z, 1);
    return { ...x, z };
  }

  test('gefragt wird erst nach dem Nachrücken und nur in deinem Zug', () => {
    const { G } = gestuermt();
    expect(frageOffen()).toBe(false);
    applyMove(3);
    expect(frageOffen()).toBe(true);
    G.cur = 1;
    expect(frageOffen()).toBe(false);
  });

  test('Sieg einfahren: endet sofort mit voller Belohnung, Gebietsgold und Sold', () => {
    const { G, B, run } = gestuermt();
    applyMove(3);
    entscheide(false);
    expect(B.outcome).toBe('sieg');
    expect(G.over).toBe(true);
    expect(run.generalWahl!.length).toBeGreaterThan(0);
    expect(run.result!.missionDone).toBe(true);
    expect(run.result!.sold).toBeGreaterThan(0);
    expect(run.result!.parts!.land).toBeGreaterThan(0);
    expect(run.result!.parts!.hold).toBeGreaterThan(0);
  });

  test('Weiter plündern: nur die Fraktionen bekommen +2 Nachschub, gefragt wird kein zweites Mal, auch nach dem Laden', () => {
    const { G } = gestuermt();
    applyMove(3);
    const vorher = G.players.map((_, p) => battleIncome(p)!);
    expect(neuLaden().G.over).toBe(false);
    expect(frageOffen()).toBe(true);
    entscheide(true);
    const B = neuLaden().B;
    expect(frageOffen()).toBe(false);
    G.players.forEach((_, p) => expect(battleIncome(p)! - vorher[p]!).toBe(isFaction(p) ? PLUENDERN_NACHSCHUB : 0));
    bisLimit();
    expect(B.outcome).toBe('sieg');
  });

  test('fällt danach die Hauptstadt, endet der Run', () => {
    const { B } = gestuermt();
    applyMove(3);
    entscheide(true);
    verliere(B.capital);
    expect(B.outcome).toBe('niederlage');
  });

  test('Schlüsselorte und Karawane fragen auch, am Ende entschiedene Missionen nie', () => {
    const { G } = gefecht('schluessel', 6);
    for (const t of schluessel()) G.owner[t] = ME;
    for (const r of [2, 3]) runde(r);
    expect(frageOffen()).toBe(false);
    runde(4);
    expect(frageOffen()).toBe(true);
    const k = gefecht('karawane', 6);
    k.B.erfuellt = 3;
    expect(frageOffen()).toBe(true);
    for (const id of ['halten', 'landnahme', 'region', 'blitz'] as const) {
      const run = runFuer(6);
      if (!missionAngebot(run, id)) continue;
      const x = gefecht(id, 6);
      alive().forEach((t) => (x.G.owner[t] = ME));
      expect(missionDone()).toBe(true);
      expect(frageOffen()).toBe(false);
    }
  });
});
