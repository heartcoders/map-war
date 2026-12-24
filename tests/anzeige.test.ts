import { beforeEach, describe, expect, test } from 'bun:test';
import { bus } from '../src/bus.ts';
import { gTap, endTurn } from '../src/game/rules.ts';
import { ME, infoInhalt, infoUmschalten, infoWarnung, infoZu, startBattle, welleChance, zeigeHinweis } from '../src/run/battle.ts';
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
    expect(L[2]).toMatch(/^Nachschub: Basis 3 · noch 2 Gebiete bis \+1 Nachschub$/);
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
