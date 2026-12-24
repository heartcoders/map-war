import { describe, expect, test } from 'bun:test';
import { HORDE_NAME, NEUTRAL_NAME } from '../src/run/data.ts';
import { akkusativ, guteWehr, hauptstadtVerloren, liste, rueckschau, staerkerGeworden, ungenutzteArmeen, verlauf, verpassteGebiete } from '../src/run/rueckschau.ts';
import type { Outcome, RepEv, RepHead, Report } from '../src/run/types.ts';

/**
 * Kleiner Bericht: Gebiete in einer Reihe (oder mit eigenen Nachbarn), 0 ist die Hauptstadt.
 * Spieler: 0 Du, 1 Haus Vorrn, 2 Freie Lande, 3 Grenzhorden. zuege: Stand nach jedem deiner Züge, dann der Endstand.
 * Ereignisse mit p = 0 und k „angriff“ liegen vor dem Zugende ihrer Runde, Wellen und Unruhe vor dem der nächsten.
 */
const NAMEN = ['Osador', 'Calond', 'Belond', 'Valan', 'Ralwyn', 'Wenan', 'Silia', 'Belwyn'];
type Zeile = [number[], number[]];
function bericht(o: { zuege: Zeile[]; ende?: Zeile; ziel?: RepHead['ziel']; ev?: RepEv[]; ausgang?: Outcome; nachbarn?: number[][]; hauptstadt?: number; namen?: string[]; n?: number }): Report {
  const namen = (o.namen ?? NAMEN).slice(0, o.zuege[0]![0].length), nb = o.nachbarn ?? namen.map((_, i) => [i - 1, i + 1].filter((x) => x >= 0 && x < namen.length)), end = o.ende ?? o.zuege[o.zuege.length - 1]!;
  const ev = o.ev ?? [], vor = (e: RepEv) => (e.k === 'angriff' && e.p === 0) || e.k === 'welle' || e.k === 'unruhe';
  return {
    head: {
      n: o.n ?? 4, len: 20, hauptstadt: o.hauptstadt ?? 0, spieler: ['Du', 'Haus Vorrn', NEUTRAL_NAME, HORDE_NAME], werte: { beweglichkeit: 2 }, ziel: o.ziel ?? { id: 'landnahme', anzahl: 4 },
      gebiete: namen.map((name, id) => ({ id, name, region: 0, gelaende: 'flach', kueste: false, nachbarn: nb[id]! })),
    } as unknown as RepHead,
    ev: [...o.zuege.flatMap(([besitzer, armeen], i): RepEv[] => [
      ...ev.filter((e) => e.r === i + 1 && vor(e)),
      { r: i + 1, p: 0, k: 'zugende', m: '', d: { besitzer, armeen } },
      ...ev.filter((e) => e.r === i + 1 && !vor(e)),
    ]), ...ev.filter((e) => e.r > o.zuege.length)],
    end: { runde: o.zuege.length, ausgang: o.ausgang ?? 'teil', besitzer: end[0], armeen: end[1] } as unknown as Report['end'],
  };
}
const mal = (n: number, z: Zeile): Zeile[] => Array.from({ length: n }, () => z);
const angriff = (r: number, a: number, d: number, p = 0, vorher = [5, 2]): RepEv => ({ r, p, k: 'angriff', m: '', d: { a, d, vorher } });
const erobert = (r: number, a: number, d: number): RepEv => ({ r, p: 1, k: 'erobert', m: '', d: { a, d, von: 0 } });
const welle = (r: number, t: number): RepEv => ({ r, p: 0, k: 'welle', m: 'Welle 9 · überrannt', d: { t, groesse: 9, vorher: 1 } });
const aufstand = (r: number, t: number): RepEv => ({ r, p: 0, k: 'unruhe', m: '', d: { t, armeen: 0 } });

describe('Rückschau: einzelne Beobachtungen', () => {
  test('Aufzählung und Namen im 4. Fall', () => {
    expect([liste([]), liste(['A']), liste(['A', 'B']), liste(['A', 'B', 'C'])]).toEqual(['', 'A', 'A und B', 'A, B und C']);
    expect(['Die Sturmmark', 'Der Salzbund', 'Haus Vorrn'].map(akkusativ)).toEqual(['die Sturmmark', 'den Salzbund', 'Haus Vorrn']);
  });

  test('Hauptstadt verloren: an wen, von wo und was nach deinem Zug dort stand', () => {
    const lage: Zeile = [[0, 1, 1, 2, 2, 2], [3, 9, 2, 2, 2, 2]], o = { zuege: mal(3, lage), ende: [[1, 1, 1, 2, 2, 2], [6, 1, 2, 2, 2, 2]] as Zeile, ausgang: 'niederlage' as const };
    const b = hauptstadtVerloren(bericht({ ...o, ev: [erobert(3, 1, 0)] }))!;
    expect(b.m).toBe('Deine Hauptstadt Osador fiel in Runde 3 an Haus Vorrn aus Calond. Nach deinem Zug standen dort 3 Armeen, in Calond 9.');
    expect(b.t).toEqual([0, 1]);
    expect(hauptstadtVerloren(bericht({ zuege: mal(4, lage), ausgang: 'niederlage' }))).toBeNull();
  });

  test('Ziel erreicht und wieder verloren: nennt Stand und Ursachen', () => {
    const voll: Zeile = [[0, 0, 0, 0, 1, 1], [3, 1, 1, 1, 5, 5]], ende: Zeile = [[0, 0, 3, 1, 1, 1], [3, 1, 4, 3, 5, 5]], o = { zuege: [voll, ende], ende };
    expect(verlauf(bericht({ ...o, ev: [welle(2, 2), erobert(2, 4, 3)] }))!.m).toBe('Nach Runde 1 hattest du 4 von 4 Gebieten. Danach gingen 1 an Wellen verloren und 1 an Haus Vorrn.');
    // Fast erreicht zählt auch, weit weg nicht; ohne Verluste danach gibt es nichts zu erklären
    expect(verlauf(bericht({ ...o, ziel: { id: 'landnahme', anzahl: 5 }, ev: [welle(2, 2)] }))!.m).toBe('Nach Runde 1 hattest du 4 von 5 Gebieten. Danach ging 1 an Wellen verloren.');
    expect(verlauf(bericht({ ...o, ziel: { id: 'landnahme', anzahl: 6 }, ev: [welle(2, 2)] }))).toBeNull();
    expect(verlauf(bericht(o))).toBeNull();
    // Mission Region: nur Zielgebiete zählen
    expect(verlauf(bericht({ ...o, ziel: { id: 'region', gebiete: [2, 1] }, ev: [welle(2, 2), erobert(2, 4, 3)] }))!.m).toBe('Nach Runde 1 hattest du 2 von 2 Zielgebieten. Danach ging 1 an Wellen verloren.');
  });

  test('verpasstes Gebiet nur, wenn genug Armeen frei waren', () => {
    // Belond (2) grenzt an Valan (3); links daneben eigenes Land
    const z = (belond: number, valan: number, feind = 2): Zeile => [[0, 0, 0, 2, 2, feind], [3, 1, belond, valan, 2, 2]], b = verpassteGebiete(bericht({ zuege: mal(4, z(6, 2)) }))!;
    expect(b.m).toBe('In Belond standen 6 Armeen ohne starken Feind nebenan. Valan daneben hatte nur 2.');
    expect(b.t).toEqual([2, 3]);
    // Zu wenige Armeen, angegriffen oder Ziel erreicht: keine Beobachtung
    expect(verpassteGebiete(bericht({ zuege: mal(4, z(3, 2)) }))).toBeNull();
    expect(verpassteGebiete(bericht({ zuege: mal(4, z(6, 2)), ev: [angriff(2, 2, 3)] }))).toBeNull();
    expect(verpassteGebiete(bericht({ zuege: mal(4, z(6, 2)), ziel: { id: 'landnahme', anzahl: 3 } }))).toBeNull();
    // Mission Region: nur Zielgebiete zählen
    expect(verpassteGebiete(bericht({ zuege: mal(4, z(6, 2)), ziel: { id: 'region', gebiete: [4, 5] } }))).toBeNull();
    expect(verpassteGebiete(bericht({ zuege: mal(4, z(6, 2)), ziel: { id: 'region', gebiete: [2, 3] } }))!.t).toEqual([2, 3]);
  });

  test('sichtbarer Feind nebenan bindet Armeen, Grenzhorden und Freie Lande nicht', () => {
    // Belond grenzt an Valan (frei, 2) und Ralwyn; dort steht erst Haus Vorrn, dann die Horde
    const nachbarn = [[1], [0, 2], [1, 3, 4], [2], [2]], z = (wer: number): Zeile => [[0, 0, 0, 2, wer], [3, 1, 6, 2, 9]];
    expect(verpassteGebiete(bericht({ zuege: mal(3, z(1)), nachbarn }))).toBeNull();
    expect(verpassteGebiete(bericht({ zuege: mal(3, z(3)), nachbarn }))!.t).toEqual([2, 3]);
    // Viel mehr Armeen als nötig: sagt, wie viele frei waren
    expect(verpassteGebiete(bericht({ zuege: mal(3, [[0, 0, 0, 2, 1], [3, 1, 12, 2, 9]]), nachbarn }))!.m).toBe('In Belond standen 12 Armeen, 4 davon frei. Valan daneben hatte nur 2.');
  });

  test('Zielgebiet war früh schwach und wurde viel stärker', () => {
    const o = [0, 0, 0, 0, 0, 1], ziel = { id: 'region' as const, gebiete: [4, 5] }, z = (a: number, mein = 9): Zeile => [o, [3, 1, 1, 1, mein, a]];
    const b = staerkerGeworden(bericht({ zuege: [z(3), z(8), z(8)], ziel }))!;
    expect(b.m).toBe('Wenan hatte nach deinem Zug in Runde 1 nur 3 Armeen, danach waren es 8.');
    expect(b.t).toEqual([5]);
    // Damals zu wenige freie Armeen, wieder schwächer geworden oder in der schwachen Runde angegriffen
    expect(staerkerGeworden(bericht({ zuege: [z(3, 2), z(8, 2), z(8, 2)], ziel }))).toBeNull();
    expect(staerkerGeworden(bericht({ zuege: [z(3), z(8), z(2)], ziel }))).toBeNull();
    expect(staerkerGeworden(bericht({ zuege: [z(3), z(8), z(8)], ziel, ev: [angriff(1, 4, 5)] }))).toBeNull();
  });

  test('ungenutzte Armeen, auch in der Hauptstadt, während ein Gebiet in der Nähe fiel', () => {
    // Osador ist die Hauptstadt ohne Feind nebenan, Belond grenzt an Haus Vorrn
    const vor: Zeile = [[0, 0, 0, 1], [8, 1, 2, 6]], nach: Zeile = [[0, 0, 1, 1], [8, 1, 3, 1]], o = { zuege: [vor, vor, nach], ziel: { id: 'halten' as const } };
    const b = ungenutzteArmeen(bericht({ ...o, ev: [erobert(2, 3, 2)] }))!;
    expect(b.m).toBe('In Runde 2 standen in Osador 8 Armeen ohne starken Feind nebenan. Belond fiel mit 2 Armeen in derselben Runde.');
    expect(b.t).toEqual([0, 2]);
    expect(ungenutzteArmeen(bericht({ ...o, ev: [welle(3, 2)] }))!.m).toEndWith('Belond fiel mit 2 Armeen an die nächste Welle.');
    expect(ungenutzteArmeen(bericht(o))).toBeNull();
  });

  test('gute Verteidigung der Hauptstadt', () => {
    const z: Zeile = [[0, 0, 1, 2], [4, 1, 9, 2]], b = guteWehr(bericht({ zuege: mal(3, z), nachbarn: [[1, 2], [0], [0], [2]], ev: [angriff(2, 2, 0, 1, [10, 6]), angriff(2, 2, 0, 1, [8, 5])] }))!;
    expect(b.m).toBe('Gut verteidigt: Osador hielt in Runde 2 9 Armeen aus Belond stand, der Feldzug geht weiter.');
    expect(guteWehr(bericht({ zuege: mal(3, z) }))).toBeNull();
  });
});

describe('Rückschau: Auswahl', () => {
  test('Gefecht 4: Ziel erreicht, dann an Wellen und Unruhe verloren', () => {
    // Stern um Osador; nach Runde 1 gehören dir 6 von 6, danach gehen 4 an Wellen und 1 an Unruhe
    const nachbarn = [[1, 2, 3, 4, 5], [0], [0], [0], [0], [0]], voll: Zeile = [[0, 0, 0, 0, 0, 0], [4, 1, 1, 1, 1, 1]], halb: Zeile = [[0, 3, 3, 0, 0, 0], [4, 5, 5, 1, 1, 1]], ende: Zeile = [[0, 3, 3, 3, 3, 2], [4, 5, 5, 6, 6, 2]];
    const L = rueckschau(bericht({ zuege: [voll, halb, ende], nachbarn, ziel: { id: 'landnahme', anzahl: 6 }, ev: [welle(2, 1), welle(2, 2), welle(3, 3), welle(3, 4), aufstand(3, 5)] }));
    expect(L[0]!.m).toBe('Nach Runde 1 hattest du 6 von 6 Gebieten. Danach gingen 4 an Wellen verloren und 1 an Unruhe.');
    expect(L[0]!.t).toEqual([1, 2, 3, 4, 5]);
    expect(L.length).toBeLessThanOrEqual(2);
  });

  test('Elitegefecht 5: 8 ungenutzte Armeen in der Hauptstadt neben Silia, eine Beobachtung statt zwei', () => {
    // 7 = Belwyn (Hauptstadt), 6 = Silia (Haus Vorrn, 3 Armeen); Wenan fiel, während die 8 Armeen standen
    const nachbarn = [[1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 7], [7], [5, 6]], z: Zeile = [[2, 2, 2, 2, 1, 0, 1, 0], [2, 2, 2, 2, 6, 2, 3, 8]], ende: Zeile = [[2, 2, 2, 2, 1, 1, 1, 0], [2, 2, 2, 2, 3, 2, 3, 8]];
    const L = rueckschau(bericht({ zuege: [z, z, ende], hauptstadt: 7, n: 5, nachbarn, ziel: { id: 'landnahme', anzahl: 7 }, ausgang: 'niederlage', ev: [erobert(2, 4, 5)] }));
    expect(L.map((b) => b.m)).toEqual(['In Belwyn standen 8 Armeen ohne starken Feind nebenan. Silia daneben hatte nur 3.']);
    expect(L[0]!.t).toEqual([7, 6]);
  });

  test('nichts erklärt das Ergebnis: leer, auch kein Lob allein; nach einem Sieg immer leer', () => {
    const z: Zeile = [[0, 0, 0, 1, 2, 2], [3, 1, 2, 6, 2, 2]], R = bericht({ zuege: mal(5, z), ev: [angriff(2, 3, 0, 1, [7, 3])] });
    expect(rueckschau(R)).toEqual([]);
    expect(rueckschau(bericht({ zuege: mal(4, [[0, 0, 0, 2, 2, 2], [3, 1, 6, 2, 2, 2]]), ausgang: 'sieg' }))).toEqual([]);
    // Alte Logs ohne Endstand, ohne Ziel und ohne Stand nach deinem Zug
    R.ev = R.ev.filter((e) => e.k !== 'zugende');
    expect(rueckschau(R)).toEqual([]);
    delete R.end!.besitzer;
    delete R.head.ziel;
    expect(rueckschau(R)).toEqual([]);
  });

  test('Lob steht neben einer Erklärung; nirgends steht, dass ein anderer Zug gewonnen hätte', () => {
    const L = rueckschau(bericht({ zuege: mal(4, [[0, 0, 0, 2, 2, 2], [3, 1, 6, 2, 2, 2]]), ev: [angriff(2, 1, 0, 1, [7, 3])] }));
    expect(L.map((b) => b.art)).toEqual(['verpasst', 'wehr']);
    for (const b of L) {
      expect(b.m).not.toMatch(/hätte |wäre|gewonnen|Fehler|leider|nicht angegriffen/);
      expect(b.m.split('. ').length).toBeLessThanOrEqual(2);
    }
  });
});
