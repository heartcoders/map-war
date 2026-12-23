import { describe, expect, test } from 'bun:test';
import { NEUTRAL_NAME } from '../src/run/data.ts';
import { hauptstadtVerloren, liste, rueckschau, rundenOhneAngriff, staerkerGeworden, ungenutzteArmeen, verpassteGebiete } from '../src/run/rueckschau.ts';
import type { Outcome, RepEv, RepHead, Report } from '../src/run/types.ts';

/**
 * Kleiner Bericht: sechs Gebiete in einer Reihe, 0 = Osador (Hauptstadt).
 * Spieler: 0 Du, 1 Haus Vorrn, 2 Freie Lande. Je Runde Besitzer und Armeen, die letzte Zeile ist der Endstand.
 */
const NAMEN = ['Osador', 'Calond', 'Belond', 'Valan', 'Ralwyn', 'Wenan'];
type Zeile = [number[], number[]];
function bericht(o: { stand: Zeile[]; ziel?: RepHead['ziel']; ev?: RepEv[]; ausgang?: Outcome; nachbarn?: number[][]; hauptstadt?: number }): Report {
  const nb = o.nachbarn ?? NAMEN.map((_, i) => [i - 1, i + 1].filter((x) => x >= 0 && x < NAMEN.length)), end = o.stand[o.stand.length - 1]!;
  const stand = o.stand.slice(0, -1).map(([besitzer, armeen], i): RepEv => ({ r: i + 1, p: -1, k: 'stand', m: '', d: { besitzer, armeen } }));
  return {
    head: {
      n: 1, len: 20, hauptstadt: o.hauptstadt ?? 0, spieler: ['Du', 'Haus Vorrn', NEUTRAL_NAME], werte: { beweglichkeit: 2 }, ziel: o.ziel ?? { id: 'landnahme', anzahl: 4 },
      gebiete: NAMEN.map((name, id) => ({ id, name, region: 0, gelaende: 'flach', kueste: false, nachbarn: nb[id]! })),
    } as unknown as RepHead,
    ev: [...stand, ...(o.ev ?? [])],
    end: { runde: stand.length, ausgang: o.ausgang ?? 'teil', besitzer: end[0], armeen: end[1] } as unknown as Report['end'],
  };
}
const mal = (n: number, z: Zeile): Zeile[] => Array.from({ length: n }, () => z);
const angriff = (r: number, a: number, d: number, p = 0, vorher = [5, 2]): RepEv => ({ r, p, k: 'angriff', m: '', d: { a, d, vorher } });

describe('Rückschau: einzelne Beobachtungen', () => {
  test('Aufzählung von Namen', () => {
    expect([liste([]), liste(['A']), liste(['A', 'B']), liste(['A', 'B', 'C'])]).toEqual(['', 'A', 'A und B', 'A, B und C']);
  });

  test('Hauptstadt verloren: Angreifer, Herkunft und Ankündigung', () => {
    const lage: Zeile = [[0, 1, 1, 2, 2, 2], [3, 9, 2, 2, 2, 2]], plan: RepEv = { r: 2, p: 1, k: 'ankuendigung', m: '', d: { a: 1, d: 0, groesse: 8 } }, fall: RepEv = { r: 3, p: 1, k: 'erobert', m: '', d: { a: 1, d: 0, von: 0 } };
    const o = { stand: [...mal(3, lage), [[1, 1, 1, 2, 2, 2], [6, 1, 2, 2, 2, 2]] as Zeile], ausgang: 'niederlage' as const };
    const b = hauptstadtVerloren(bericht({ ...o, ev: [plan, fall] }))!;
    expect(b.m).toBe('Deine Hauptstadt Osador fiel in Runde 3. Angreifer: Haus Vorrn aus Calond, angekündigt in Runde 2 mit 8 Armeen.');
    expect(b.t).toEqual([0, 1]);
    // Die letzte Ansage galt einem anderen Ziel
    expect(hauptstadtVerloren(bericht({ ...o, ev: [{ ...plan, d: { a: 1, d: 4, groesse: 8 } }, fall] }))!.m).toEndWith('ohne Ankündigung.');
    expect(hauptstadtVerloren(bericht({ stand: mal(4, lage), ausgang: 'niederlage' }))).toBeNull();
  });

  test('schwache Freie Lande nebenan, nie angegriffen, obwohl Land fehlte', () => {
    // Calond und Belond gehören dir, Valan grenzt an; Ralwyn grenzt nicht an
    const lage: Zeile = [[0, 0, 0, 2, 2, 2], [3, 1, 2, 2, 2, 2]], b = verpassteGebiete(bericht({ stand: mal(6, lage) }))!;
    expect(b.m).toBe('Valan grenzte an dein Land und hatte bis zum Ende nur 2 Armeen.');
    expect(b.t).toEqual([3]);
    // Zwei Nachbarn
    const stern = [[1, 2, 3, 4], [0], [0], [0], [0], []];
    expect(verpassteGebiete(bericht({ stand: mal(6, [[0, 0, 0, 2, 2, 2], [3, 1, 2, 2, 1, 2]]), nachbarn: stern }))!.m).toBe('Ralwyn und Valan grenzten an dein Land und hatten bis zum Ende höchstens 2 Armeen.');
    // Angegriffen, zu stark, zu kurz oder Ziel erreicht: keine Beobachtung
    expect(verpassteGebiete(bericht({ stand: mal(6, lage), ev: [angriff(2, 2, 3)] }))).toBeNull();
    expect(verpassteGebiete(bericht({ stand: mal(6, [lage[0], [3, 1, 2, 5, 2, 2]]) }))).toBeNull();
    expect(verpassteGebiete(bericht({ stand: mal(3, lage) }))).toBeNull();
    expect(verpassteGebiete(bericht({ stand: mal(6, lage), ziel: { id: 'landnahme', anzahl: 3 } }))).toBeNull();
    // Mission Region: nur Zielgebiete zählen
    expect(verpassteGebiete(bericht({ stand: mal(6, lage), ziel: { id: 'region', gebiete: [4, 5] } }))).toBeNull();
    expect(verpassteGebiete(bericht({ stand: mal(6, lage), ziel: { id: 'region', gebiete: [2, 3] } }))!.t).toEqual([3]);
  });

  test('Runden ohne Angriff, obwohl der Mission Land fehlte', () => {
    const lage: Zeile = [[0, 0, 1, 1, 2, 2], [3, 3, 5, 5, 2, 2]], b = rundenOhneAngriff(bericht({ stand: mal(6, lage), ev: [angriff(2, 1, 2), angriff(2, 1, 2), angriff(5, 1, 2), angriff(3, 2, 1, 1)] }))!;
    expect(b.m).toBe('Du hast in 3 von 5 Runden nicht angegriffen.');
    expect(rundenOhneAngriff(bericht({ stand: mal(6, lage), ev: [1, 2, 3, 4].map((r) => angriff(r, 1, 2)) }))).toBeNull();
    // Halten braucht kein Land
    expect(rundenOhneAngriff(bericht({ stand: mal(6, lage), ziel: { id: 'halten' } }))).toBeNull();
  });

  test('Zielgebiet war früh schwach und wurde viel stärker', () => {
    const o = [0, 0, 0, 0, 0, 1], ziel = { id: 'region' as const, gebiete: [4, 5] }, z = (a: number): Zeile => [o, [3, 1, 1, 1, 2, a]];
    const b = staerkerGeworden(bericht({ stand: [z(3), z(8), z(8), z(8)], ziel }))!;
    expect(b.m).toBe('Wenan hatte in Runde 1 nur 3 Armeen, ab Runde 2 waren es 8.');
    expect(b.t).toEqual([5]);
    expect(staerkerGeworden(bericht({ stand: [z(2), z(3), z(9), z(11)], ziel }))!.m).toBe('Wenan hatte in Runde 2 nur 3 Armeen, ab Runde 3 waren es mindestens 9.');
    // Wieder schwächer geworden, kaum gewachsen oder in der schwachen Runde angegriffen
    expect(staerkerGeworden(bericht({ stand: [z(3), z(8), z(2), z(3)], ziel }))).toBeNull();
    expect(staerkerGeworden(bericht({ stand: [z(3), z(5), z(5), z(5)], ziel }))).toBeNull();
    expect(staerkerGeworden(bericht({ stand: [z(3), z(8), z(8), z(8)], ziel, ev: [angriff(1, 4, 5)] }))).toBeNull();
  });

  test('ungenutzte Armeen im Hinterland, während die Grenze fiel', () => {
    // Hauptstadt ist Ralwyn, Calond liegt im Hinterland, Belond grenzt an Haus Vorrn
    const nachbarn = [[1], [0, 2], [1, 3, 4], [2], [2], []], vor: Zeile = [[0, 0, 0, 1, 0, 2], [1, 7, 2, 6, 3, 2]], nach: Zeile = [[0, 0, 1, 1, 0, 2], [1, 7, 3, 1, 3, 2]];
    const fall: RepEv[] = [angriff(2, 3, 2, 1, [6, 3]), { r: 2, p: 1, k: 'erobert', m: '', d: { a: 3, d: 2, von: 0 } }];
    const o = { stand: [vor, vor, nach, nach], nachbarn, hauptstadt: 4, ziel: { id: 'halten' as const } };
    const b = ungenutzteArmeen(bericht({ ...o, ev: fall }))!;
    expect(b.m).toBe('In Runde 2 standen 7 Armeen in Calond ohne feindlichen Nachbarn. Belond fiel mit 3 Armeen in derselben Runde.');
    expect(b.t).toEqual([1, 2]);
    // Fällt an die Welle zu Beginn von Runde 3
    const welle: RepEv = { r: 3, p: 0, k: 'welle', m: '', d: { t: 2, groesse: 6, vorher: 2 } };
    expect(ungenutzteArmeen(bericht({ ...o, ev: [welle] }))!.m).toEndWith('Belond fiel mit 2 Armeen an die nächste Welle.');
    // Nichts verloren, oder die Armeen wurden verlegt
    expect(ungenutzteArmeen(bericht(o))).toBeNull();
    expect(ungenutzteArmeen(bericht({ ...o, stand: [vor, vor, [nach[0], [1, 1, 3, 1, 3, 2]], nach], ev: fall }))).toBeNull();
  });
});

describe('Rückschau: Auswahl', () => {
  // Valan ist schwach und grenzt an, Wenan nicht; in keiner Runde wird angegriffen
  const lage: Zeile = [[0, 0, 0, 2, 2, 2], [3, 1, 2, 2, 2, 2]];

  test('höchstens zwei, das Gewichtigere zuerst', () => {
    // Ein Gebiet fehlt: Valan hätte die Lücke geschlossen
    expect(rueckschau(bericht({ stand: mal(6, lage) })).map((b) => b.art)).toEqual(['verpasst', 'passiv']);
    // Viele fehlen: ein einzelnes Gebiet erklärt weniger als fünf Runden ohne Angriff
    expect(rueckschau(bericht({ stand: mal(6, lage), ziel: { id: 'landnahme', anzahl: 6 } })).map((b) => b.art)).toEqual(['passiv', 'verpasst']);
  });

  test('ohne klare Beobachtung und nach einem Sieg bleibt sie leer', () => {
    expect(rueckschau(bericht({ stand: mal(6, lage), ziel: { id: 'halten' } }))).toEqual([]);
    expect(rueckschau(bericht({ stand: mal(6, lage), ausgang: 'sieg' }))).toEqual([]);
    const R = bericht({ stand: mal(6, [[0, 0, 0, 1, 2, 2], [3, 1, 2, 6, 2, 2]]), ev: [1, 2, 3, 4, 5].map((r) => angriff(r, 2, 3)) });
    expect(rueckschau(R)).toEqual([]);
    // Alte Logs ohne Endstand und ohne Ziel
    delete R.end!.besitzer;
    delete R.head.ziel;
    expect(rueckschau(R)).toEqual([]);
  });

  test('sagt nie, dass ein anderer Zug gewonnen hätte', () => {
    for (const b of rueckschau(bericht({ stand: mal(6, lage) }))) expect(b.m).not.toMatch(/hätte|wäre|gewonnen|Fehler|leider/);
  });
});
