import { beforeEach, describe, expect, test } from 'bun:test';
import { bus } from '../src/bus.ts';
import { gTap, endTurn } from '../src/game/rules.ts';
import { ME, defBoni, defGrenze, infoInhalt, infoUmschalten, infoWarnung, infoZu, kampfBoni, modRoll, onBeginTurn, resolve, startBattle, welleChance, zeigeHinweis } from '../src/run/battle.ts';
import { kampfZeile } from '../src/run/anzeige.ts';
import { FESTUNG_DEF, HAUPTSTADT_DEF, volkOf } from '../src/run/data.ts';
import { prozent } from '../src/run/ereignisse.ts';
import { allesFrei, setProfil } from '../src/run/profil.ts';
import { chooseVolk, newRun } from '../src/run/run.ts';
import type { MissionOffer, VolkId } from '../src/run/types.ts';
import { S, alive } from '../src/state.ts';
import { rng } from '../src/util.ts';

function gefecht(volk: VolkId = 'land', n = 3, seed = 5, m: MissionOffer = { id: 'halten' }) {
  setProfil(allesFrei());
  const run = (S.run = newRun(seed));
  chooseVolk(run, volk, rng(seed));
  run.n = n;
  run.mission = m;
  run.stage = 'battle';
  startBattle();
  const G = S.G!, B = G.battle!;
  return { run, G, B, eigen: alive().filter((t) => G.owner[t] === ME && t !== B.capital), fremd: alive().filter((t) => G.owner[t] !== ME) };
}

describe('Info-Karte nur auf Wunsch', () => {
  beforeEach(() => infoZu());

  test('Tipp auf ein Gebiet setzt Armeen, öffnet aber keine Karte', () => {
    const { G, eigen } = gefecht(), t = eigen[0]!, vor = G.armies[t]!;
    const alt = bus.info;
    let gerufen = 0;
    bus.info = () => void gerufen++;
    try {
      gTap(t);
    } finally {
      bus.info = alt;
    }
    expect(G.armies[t]).toBe(vor + 1);
    expect(S.info.offen).toBe(false);
    expect(infoInhalt()).toBeNull();
    expect(gerufen).toBe(0);
  });

  test('offene Karte folgt dem Wählen und Setzen, die Chance gegen die Welle läuft mit', () => {
    const { G, B, eigen } = gefecht(), [a, b] = [eigen[0]!, eigen[1]!];
    B.waves = [b];
    G.left = 9;
    gTap(a);
    infoUmschalten();
    expect(infoInhalt()!.titel).toBe(S.P!.T[a]!.name);
    gTap(b);
    const eins = infoInhalt()!;
    expect(eins.titel).toBe(S.P!.T[b]!.name);
    expect(eins.zeilen.join()).toContain(prozent(welleChance(b)));
    expect(infoWarnung()).toBe(true);
    gTap(b);
    const zwei = infoInhalt()!;
    expect(zwei.zeilen[0]).toContain(`${G.armies[b]} Armeen`);
    expect(zwei.zeilen.join()).toContain(`Mit ${G.armies[b]} Armeen: ${prozent(welleChance(b))}`);
    expect(zwei).not.toEqual(eins);
  });

  test('bleibt auch nach der letzten gesetzten Armee beim Gebiet', () => {
    const { G, eigen } = gefecht(), t = eigen[0]!;
    G.left = 2;
    gTap(t);
    infoUmschalten();
    gTap(t);
    expect(G.phase).toBe('attack');
    expect(infoInhalt()!.titel).toBe(S.P!.T[t]!.name);
  });

  test('offene Karte zeigt beim Verstärken auch fremdes Land, ohne Armeen zu setzen', () => {
    const { G, eigen, fremd } = gefecht(), vor = G.armies.slice();
    infoUmschalten();
    gTap(fremd[0]!);
    expect(infoInhalt()!.titel).toBe(S.P!.T[fremd[0]!]!.name);
    expect(G.armies).toEqual(vor);
    expect(eigen).not.toContain(fremd[0]);
  });

  test('ohne Auswahl die Rundenübersicht mit Mission, Boni und Nachschub', () => {
    gefecht('stein', 3, 5, { id: 'landnahme', target: 6 });
    infoUmschalten();
    const L = infoInhalt()!.zeilen;
    expect(L[0]).toBe('Landnahme 3/6');
    expect(L[1]).toMatch(/^Dein Angriff \+0, deine Verteidigung \+\d$/);
    expect(L[2]).toMatch(/^Nachschub: Basis 3 · noch 3 Gebiete bis \+1 Nachschub$/);
  });

  test('„i“, Tipp daneben und Zugende schließen sie', () => {
    const { G } = gefecht();
    infoUmschalten();
    infoUmschalten();
    expect(S.info.offen).toBe(false);
    infoUmschalten();
    gTap(-1);
    expect(S.info.offen).toBe(false);
    infoUmschalten();
    G.tok++;
    endTurn();
    expect(S.info.offen).toBe(false);
  });
});

describe('Hinweise über dem Hauptknopf', () => {
  test('Bedienhinweise nur im ersten Gefecht oder nach einer Pause, in der freien Partie immer', () => {
    gefecht('land', 1);
    expect(zeigeHinweis(false)).toBe(true);
    const { G } = gefecht('land', 2);
    expect(zeigeHinweis(false)).toBe(false);
    expect(zeigeHinweis(true)).toBe(true);
    delete G.battle;
    expect(zeigeHinweis(false)).toBe(true);
  });
});

/** Grundverteidigung des Steinvolks */
const VOLK_DEF = volkOf('stein').stats.verteidigung;

describe('Schmale Zeile und Boni', () => {
  /** Eigenes Gebiet mit fremdem Nachbarn, je 5 Armeen, in der Angriffsphase */
  function front(volk: VolkId = 'stein') {
    const x = gefecht(volk, 3), { G } = x, a = alive().find((t) => G.owner[t] === ME && S.P!.adj[t]!.some((v) => G.owner[v] !== ME && G.owner[v]! >= 0))!, d = S.P!.adj[a]!.find((v) => G.owner[v] !== ME)!;
    G.phase = 'attack';
    G.sel = a;
    G.tgt = d;
    G.armies[a] = G.armies[d] = 5;
    return { ...x, a, d };
  }
  const summe = (L: number[]) => L.reduce((s, v) => s + v, 0);

  test('Verteidigung: Anzeige, Quellen und Kampf nennen denselben Wert, für Gelände, Bauten und Relikte', () => {
    for (const volk of ['land', 'stein', 'asche'] as VolkId[]) {
      const { run, G, B, a, d } = front(volk), haupt0 = B.capital, def0 = run.stats.verteidigung;
      for (const berg of [false, true]) for (const bau of [false, true]) for (const relikt of [false, true]) for (const haupt of [false, true]) {
        B.terrain[a] = berg ? 'berg' : 'flach';
        B.capital = haupt ? a : haupt0 === a ? -1 : haupt0;
        run.buildings = bau ? [{ id: 'festung', tier: 1, paid: 0 }] : [];
        B.place = bau ? [a] : [];
        B.razed = [false];
        run.stats.verteidigung = def0 + (relikt ? 1 : 0);
        G.tgt = -1;
        const w = defBoni(a).dB, r = modRoll(d, a, resolve([1, 1, 1], volk === 'asche' ? [1] : [1, 1]));
        expect(kampfZeile()!.von.verteidigung).toBe(w);
        expect(r.boni!.d).toBe(w);
        expect(summe(r.dd) - summe(r.roh!.dd)).toBe(w);
        expect(summe(defBoni(a).mods.map((m) => m.v ?? 0))).toBe(w);
        const summe5 = (volk === 'stein' ? VOLK_DEF + (berg ? 1 : 0) : 0) + (haupt ? HAUPTSTADT_DEF : 0) + (bau ? FESTUNG_DEF : 0) + (relikt ? 1 : 0);
        expect(defBoni(a).summe).toBe(summe5);
        expect(w).toBe(Math.min(summe5, defGrenze(volk === 'asche' ? 1 : 2)));
        if (w) {
          S.info = { offen: true, t: a, hinweis: '' };
          expect(infoInhalt()!.zeilen.join()).toContain(w < summe5 ? `Verteidigung ${summe5}, höchstens ${w} wirken` : `Verteidigung +${w}: `);
        }
      }
    }
  });

  test('Angriff: Zeile und Kampf nennen denselben Wert, auch in Unterzahl mit Relikten', () => {
    for (const relikte of [[], ['schleuder'], ['davidskrone'], ['schleuder', 'davidskrone']]) for (const uz of [false, true]) for (const plus of [0, 2]) {
      const { run, G, a, d } = front('land');
      run.relics = relikte.map((id) => ({ id, tier: 1, paid: 0 }));
      run.stats.angriff = plus;
      G.armies[a] = uz ? 4 : 6;
      onBeginTurn(ME);
      const z = kampfZeile()!, k = kampfBoni(a, d), r = modRoll(a, d, resolve([3, 3, 3], [2, 2]));
      expect(z.von.angriff).toBe(k.aB + k.top + k.all);
      expect(r.boni!.a).toBe(z.von.angriff!);
      expect(z.zusatz.includes('Unterzahl')).toBe(uz);
      expect(summe(r.ad) - summe(r.roh!.ad)).toBe(z.von.angriff!);
    }
  }, 30000);

  test('Anzeigen ändert nichts: Todesmut und Auslöser zählen erst im Kampf', () => {
    const { run, B, a, d, G } = front('land');
    run.relics = [{ id: 'schleuder', tier: 1, paid: 0 }];
    B.mut = 1;
    G.armies[a] = 9;
    for (let i = 0; i < 3; i++) expect(kampfZeile()!.zusatz).toContain('Unterzahl');
    expect([B.mut, B.uzAt, B.trig]).toEqual([1, undefined, undefined]);
    modRoll(a, d, resolve([4, 2], [4, 1]));
    expect(B.mut).toBe(0);
    expect(B.trig!.schleuder).toBe(1);
  });

  test('Verschieben, Setzen und freie Partie', () => {
    const { G, a, d } = front('land');
    G.phase = 'fortify';
    expect(kampfZeile()).toMatchObject({ nach: { name: S.P!.T[d]!.name }, zusatz: ['4 verfügbar'] });
    G.phase = 'reinforce';
    G.tgt = -1;
    expect(kampfZeile()!.von.text).toBe('5 Armeen');
    delete G.battle;
    expect(kampfZeile()).toBeNull();
    G.phase = 'attack';
    G.tgt = d;
    expect(kampfZeile()!.zusatz[0]).toMatch(/^Siegchance \d+ %$/);
    G.sel = -1;
    expect(kampfZeile()).toBeNull();
    expect(a).toBeGreaterThanOrEqual(0);
  });
});
