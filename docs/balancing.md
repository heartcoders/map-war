# Kronenfeldzug: Balancing-Auftrag (Paket 1)

20. Dez. 2026 · Philipp

## Kontext und Ziel

Der Kronenfeldzug soll sich ab Gefecht 3 spürbar schwerer anfühlen und Shop-Entscheidungen erzwingen. In Testspielen ist er zu leicht: Nach dem ersten Verständnis gab es bis Gefecht 3 keine echte Gefahr, und nach jedem Gefecht reichte das Gold für 2–3 Shop-Angebote.

Dieses Dokument ist der Auftrag für das erste Arbeitspaket: Gold, Wellen, Schwierigkeit und sichtbarer Run-Fortschritt. Relikte, Missionen und Völker folgen in späteren Paketen.

Für die Umsetzung: Zuerst `docs/kronenfeldzug.md` lesen (Konzept und Stand im Prototyp). Der Code liegt in `src/run/` (`data.ts` Inhalte und Konstanten, `run.ts` Ablauf und Shop, `battle.ts` Gefechtsregeln), die Anzeige der Wellen in `src/render/renderer.ts` (`battleMarks`), die Bildschirme in `src/ui/run.ts`, Tests in `tests/run.test.ts`. Nur ändern, was hier steht. Wenn eine Zahl im Spiel nicht zur Absicht passt, gilt die Absicht.

## Leitlinie: schwer, aber fair und sichtbar

Der Kronenfeldzug ist ein Solitär-Roguelite wie Balatro: Ein Run soll öfter scheitern als gelingen, besonders die ersten Runs. Alle Änderungen in diesem Auftrag dienen diesem Ziel.

- **Schwer:** Ohne durchdachten Build scheitert man spätestens am ersten Boss in Gefecht 10.
- **Fair:** Jede Gefahr wird vorher angekündigt, mit Stärke und Zeitpunkt: Wellen, Aufstände, Elitegegner, Bosse. Wer verliert, soll wissen, woran es lag.
- **Sichtbar:** Man sieht jederzeit, wo man im Run steht, wann der nächste Boss kommt und was er kann.
- **Fortschritt über Runs** entsteht durch Freischaltungen (Völker, Relikte, Bosse), nicht durch dauerhafte Stärke. Das steht schon so im Konzept und wird in einem späteren Paket umgesetzt.

Risiko bleibt der Kern. Es kommt keine zweite Spielebene dazu, etwa Heerkosten. Relikte, Völker und Modifikatoren biegen die Risiko-Regeln, so wie Balatros Joker die Poker-Regeln biegen. Heerkosten gibt es höchstens als Haken eines einzelnen Relikts.

## Problem 1: Zu viel Gold

Nach einem Gefecht kann man sich 2–3 Shop-Angebote leisten, Ziel ist etwa eines. Dadurch wächst der Build zu schnell, und Neuwürfeln und Sperren werden bedeutungslos.

Ursache im Code. Grobe Rechnung für Gefecht 3 bei normalem Spiel:

| Quelle | Stelle im Code | Gold in Gefecht 3 (geschätzt) |
| --- | --- | --- |
| 1 Gold pro Gebiet am Ende jedes eigenen Zuges, 5 Züge | `onEndTurn` in `battle.ts` | ca. 35–40 |
| 2 Gold Beute pro Eroberung | `onConquer` in `battle.ts` | ca. 15 |
| Missionsbonus (Halten 4, Landnahme 14, Region 6, plus n/2) | `MISSIONS` in `data.ts`, `missionGold` in `run.ts` | 5–15 |
| Steuern × 2 zu Beginn | `startBattle` in `battle.ts` | 0–2 |
| **Summe** | | **ca. 55–70** |

Dem stehen Preise von etwa 9 Gold (gewöhnlich) und 16 Gold (selten) in Gefecht 3 gegenüber (`priceOf`, `RARITY_PRICE`). Der größte Hebel ist das Gebietsgold pro Zug: Es macht mehr als die Hälfte aus.

**Gewünschte Änderung.**

1. Gebietsgold nur noch einmal am Gefechtsende auszahlen (1 Gold pro gehaltenem Gebiet), nicht mehr jeden Zug. Die Zeile im Log am Zugende entfällt oder zeigt nur noch die Vorschau.
2. Beute pro Eroberung von 2 auf 1 senken. Der Brandschatzer (+3 pro Stufe) und die Kriegskasse bleiben, werden dadurch relativ wertvoller.
3. Preise stärker steigen lassen: Faktor pro Gefecht in `priceOf` von 0,08 auf 0,12.
4. Keine Zinsen. Stattdessen ein neues Relikt **Grundbuch** (selten): Am Gefechtsende bringt jedes gehaltene Gebiet 1 Gold zusätzlich, dafür gibt es keine Beute pro Eroberung. So wird viel Land zu einem Build, den man bewusst wählt, statt Standard zu sein.

**Zielkorridor.** Nach einem gut gespielten normalen Gefecht reicht das Gold für etwa ein seltenes oder zwei gewöhnliche Angebote. Für ein episches Angebot muss man 2–3 Gefechte sparen. Die Zahlen oben sind Startwerte; wenn die Simulation (siehe Vorgehen) außerhalb des Korridors liegt, dürfen sie angepasst werden.

## Problem 2: Wellen sind zu schwach und unverständlich

Die Randwellen sollen eine echte Bedrohung sein, die man kommen sieht und auf die man reagiert. Im Moment bemerkt man sie kaum.

**Beobachtung im Spiel.** Ein Gebiet ist mit „Welle“ markiert. Nach der Eroberung bleibt die Markierung stehen, und es ist unklar, was sie bedeutet.

**Wie es im Code funktioniert.** Die Markierung ist eine Ankündigung (`announceWaves`): Zu Beginn der nächsten Runde landet dort eine Welle der Grenzhorden (`landWave`) und kämpft gegen den Besitzer, also auch gegen dich, wenn du das Gebiet inzwischen erobert hast. Das Verhalten ist also gewollt, aber:

- Die Wellen sind winzig: `waveSize` ergibt in Gefecht 3 nur 4 Armeen in Runde 2 und 7 in Runde 5. Gegen einen Verteidiger mit Würfelbonus verpufft das meist.
- Es gibt bis Gefecht 7 nur einen Landepunkt pro Runde.
- Die Markierung zeigt weder Stärke noch Zeitpunkt noch, dass sie dich trifft (`battleMarks` in `renderer.ts` schreibt nur „Welle“).

**Gewünschte Änderung: Wellen.**

1. Die Markierung zeigt Stärke und Zeitpunkt, z. B. „Welle 6 · nächste Runde“. Gehört das Gebiet dir, wird es deutlich als Bedrohung hervorgehoben (z. B. „greift dich an“).
2. Beim Antippen eines markierten Gebiets erklärt ein kurzer Text die Regel: Die Welle landet zu Beginn der nächsten Runde und kämpft gegen den, dem das Gebiet dann gehört.
3. Wellen stärker machen. Startwert: `waveSize = round((2 + 0,7·n + 1,5·(Runde − 1)) · Elite-Faktor)`. Das ergibt über die Runden 2–5 etwa 4–9 Armeen in Gefecht 1, 6–10 in Gefecht 3 und 11–15 in Gefecht 10.
4. Mehr Landepunkte: 1 bis Gefecht 3, 2 ab Gefecht 4, 3 ab Gefecht 10 (bisher ab 8 und 14).

**Neue Mechanik: Unruhe im Hinterland.** Bisher kann man die Grenzen mit großen Stapeln abriegeln und das Hinterland mit je 1 Armee besetzt lassen, weil die Karten klein sind. Unruhe zwingt dazu, auch gehaltene Gebiete abzusichern, und kostet dafür Armeen und Verschiebungen.

1. **Ankündigung:** Zu Beginn jeder Runde ab Runde 2 bricht in eigenen Gebieten mit höchstens 2 Armeen Unruhe aus. In Runde 1 und im ganzen ersten Gefecht (Einstieg) gibt es keine Unruhe, sie kostet also frühestens in Runde 3 eine Armee (`UNREST_FROM_BATTLE = 2`, `UNREST_FROM_ROUND = 2`). Auf der Missionswahl steht ab Gefecht 2 ein Hinweis. Gebiete ohne Grenze zum Gegner (Hinterland) haben Vorrang. Hauptstadt ist nie betroffen. Anzahl: 1 Gebiet bis Gefecht 3, 2 ab Gefecht 4, 3 ab Gefecht 10.
2. **Sichtbar:** Das Gebiet bekommt eine eigene Markierung (z. B. Fackel, gelb statt Wellen-Rot) mit Restdauer und Schwelle, etwa „Unruhe · 3 Runden · braucht 3“. Antippen erklärt die Regel.
3. **Niederschlagen:** Stehen zu Beginn einer Runde mindestens so viele Armeen im Gebiet wie die Schwelle (Startwert 3), endet die Unruhe sofort.
4. **Sonst:** Jede Runde unter Unruhe verliert das Gebiet 1 Armee. Bei 0 Armeen fällt es an die Freien Lande („Aufständische“) mit 2 Armeen. Log und Effekt: „Aufstand in X“.
5. **Ende:** Nach der Dauer (Startwert 3 Runden) endet die Unruhe von selbst, falls das Gebiet bis dahin nicht gefallen ist.
6. Unruhe und Randwellen sind getrennte Mechaniken mit unterschiedlicher Markierung, damit man sie nicht verwechselt.
7. Anzahl, Schwelle und Dauer stehen als Konstanten in `data.ts`.

## Problem 3: Der Modus ist insgesamt zu leicht

Ab Gefecht 3 soll ein Gefecht verloren gehen können, wenn man schlecht plant oder schlecht einkauft. Bisher reicht das Grundprinzip, um ohne Mühe durchzukommen. Laut `docs/kronenfeldzug.md` gewinnt schon ein naiver Spieler ohne jeden Ausbau Gefecht 1 in etwa drei von vier Fällen.

| Ursache | Stelle im Code | Wirkung |
| --- | --- | --- |
| Du ziehst in jeder Runde zuerst | Zugreihenfolge in `rules.ts` | du schlägst immer vor der KI zu |
| Nur 1 KI-Fraktion bis Gefecht 3 | `nFac` in `startBattle` | wenig Druck in den ersten Gefechten |
| Freie Lande haben 1–2 Armeen und ziehen nie | `startBattle`, `skipTurn` | Gratis-Gebiete für Gold und Landnahme |
| KI wird pro Gefecht nur 6 % stärker | `diff` in `startBattle` | Gefecht 10 nur Faktor 1,54 |
| Die KI zielt nicht auf dich | `src/game/ai.ts` ist die allgemeine KI der freien Partie | sie verteilt ihre Angriffe auf Horde und Freie Lande |
| Wellen landen nie in der Hauptstadt, sie hat +1 Verteidigung | `announceWaves`, `modRoll` | Niederlage ist praktisch nur im Bosskampf möglich |

**Gewünschte Änderung.**

1. KI-Skalierung steiler: `diff = 1 + 0,10·(n − 1)` statt 0,06. Elite behält ×1,5.
2. Zwei KI-Fraktionen schon ab Gefecht 3 (bisher ab 4).
3. Freie Lande stärker besetzen: `2 + floor(n / 4)` Armeen statt `1–2 + floor(n / 6)`. Sie bleiben passiv.
4. Die KI im Kronenfeldzug bevorzugt Angriffe auf den Spieler. Gebiete neben deiner Hauptstadt bekommen beim Verstärken Vorrang. Die Änderung gilt nur, wenn `G.battle` gesetzt ist, die freie Partie bleibt unverändert.
5. Die Zugreihenfolge und die Befestigung der Hauptstadt bleiben vorerst, damit wir die Wirkung von 1–4 einzeln sehen.

**Gegner wachsen mit, gegen das Abriegeln.** Auf den kleinen Karten kann man die Grenzen mit großen Stapeln dicht machen, danach hat die KI kein Comeback mehr. Die Gegner sollen deshalb mit dem Fortschritt im Run stärker werden, so wie bei Balatro die geforderte Punktzahl steigt. Absichtlich nicht an deinen Build gekoppelt, damit ein guter Build sich weiterhin gut anfühlt.

- **Durchbruch statt Verteilen:** Im Kronenfeldzug sammelt die KI ihre Armeen an einer Grenze zu einem großen Stapel und greift dort an, wo ihre Übermacht am größten ist, statt gleichmäßig zu verteilen.
- **Gegner-Boni ab Akt 2:** Jedes Gefecht ab Gefecht 11 bekommt einen Bonus für die KI, ab Gefecht 15 zwei. Er wird auf der Missionswahl angekündigt. Startpool: Belagerungstürme (deine Verteidigungsboni zählen 1 weniger), Volle Kriegskasse (+50 % KI-Nachschub), Elitegarde (+1 Angriff für die KI), Späher (Wellen landen auch im Hinterland).
- Beide Punkte gelten nur, wenn `G.battle` gesetzt ist; die freie Partie bleibt unverändert.

## Problem 4: Run-Fortschritt und Bosse sind nicht sichtbar

Wie bei Balatro soll man jederzeit sehen, wo man im Run steht und was als Nächstes kommt. So kann man im Shop gezielt auf den nächsten Boss hinbauen.

**Ist-Zustand.** Die Statusleiste zeigt nur „Gefecht 3/20“ und das Gold (`status` in `src/ui/run.ts`). Ob ein Gefecht Elite oder Boss ist, erfährt man erst auf dessen Missionsbildschirm. Name, Sonderregel und Konter des Bosses (`BOSSES` in `data.ts`) erscheinen nur dort. Im Gefecht stehen Zug und Missionsfortschritt bereits in der Befehlsleiste (`command.ts`).

**Gewünschte Änderung.**

1. **Akte:** Der Run besteht aus zwei Akten, Gefechte 1–10 und 11–20. Jeder Akt endet mit seinem Boss. Nach dem ersten Boss erscheint „Akt 2 beginnt“.
2. **Fortschrittsleiste** auf Missionswahl, Ergebnis, Beförderung und Shop: ein Feld pro Gefecht des aktuellen Akts, das aktuelle hervorgehoben, Elite und Boss mit eigenem Symbol. Darunter ein Satz wie „Boss in 4 Gefechten“.
3. **Boss vorab festlegen und zeigen:** Der Boss eines Akts wird beim Start des Akts ausgelost, im Run gespeichert und ab dann angezeigt: Name, Sonderregel, Konter. Antippen öffnet die Details. Im Moment gibt es nur den Kriegsherrn; die Anzeige soll weitere Bosse ohne Umbau aufnehmen.
4. **Elitegefechte** werden ebenso vorab in der Leiste angezeigt, mit ihrem Bonus (+50 % KI-Stärke, episches Relikt als Belohnung).
5. Alte Spielstände ohne die neuen Felder müssen weiter laden (`src/persist.ts`); fehlende Werte werden beim Laden ergänzt.

## Problem 5: Eine verfehlte Mission kostet fast nichts

Wer die Mission verfehlt, soll es spüren, und Elite- und Bossgefechte sollen echte Prüfungen sein wie die Blinds in Balatro.

**Ist-Zustand.** Hält man die Hauptstadt, verfehlt aber die Mission, ist das ein Teilerfolg (`evaluate` in `battle.ts`). Man verliert nur den Missionsbonus und bekommt trotzdem Beförderung und Shop (`afterResult` in `run.ts`). Vor Bossgefechten gibt es keine Missionswahl, es gilt automatisch „Halten“.

**Gewünschte Änderung.**

1. **Normale Gefechte:** Ein Teilerfolg bringt keinen Missionsbonus und keine Beförderung. Nach dem Ergebnis geht es direkt in den Shop. Gold aus Gebieten und Beute bleibt.
2. **Elitegefechte (5 und 15):** Die Mission ist Pflicht. Wird sie verfehlt, ist das eine Niederlage und der Run endet. Die Missionswahl bleibt, der Bildschirm warnt deutlich: „Pflichtmission: Wer sie verfehlt, verliert den Run.“
3. **Bossgefechte (10 und 20):** Jeder Boss hat eine eigene Pflichtmission, die in `BOSSES` steht und in der Bossvorschau (Problem 4) angezeigt wird. Für den Kriegsherrn: „Vernichte den Stapel des Kriegsherrn bis zum Zuglimit“. Verfehlt heißt Niederlage.
4. Die Fortschrittsleiste markiert Elite- und Bossgefechte als „Pflicht“. Der Ergebnisbildschirm nennt bei einem Teilerfolg die Folge: „Mission verfehlt: keine Beförderung“.
5. **Tests:** Teilerfolg im normalen Gefecht führt direkt in den Shop; verfehlte Mission im Elite- oder Bossgefecht beendet den Run.

## Entscheidungen

| Frage | Entscheidung | Verworfene Alternative |
| --- | --- | --- |
| Gebietsgold | einmal am Gefechtsende | weiter pro Zug, aber nur 1 Gold pro 2 Gebiete |
| Zugreihenfolge | du ziehst weiter zuerst | ab Gefecht 5 zieht die KI zuerst |
| Anzahl Unruhe | Obergrenze gleichzeitig aktiver Unruhen (1/2/3) | so viele neue Ausbrüche pro Runde |

Außerdem entschieden: Unruhe kommt als angekündigte Mechanik mit Schwelle und Armeeverlust (Problem 2). Zinsen gibt es nicht, stattdessen das Relikt Grundbuch (Problem 1). Teilerfolg kostet die Beförderung, in Elite- und Bossgefechten ist die Mission Pflicht (Problem 5).

## Vorgehen

Erst messen, dann ändern, dann wieder messen. Jede Änderung soll einzeln nachvollziehbar sein.

1. **Plan zeigen.** Konzept und genannte Dateien lesen und einen kurzen Umsetzungsplan vorstellen, bevor Code geändert wird. Rückfragen vorher stellen, nicht raten.
2. **Simulation bauen.** `scripts/sim.ts` anlegen (Aufruf `bun scripts/sim.ts`). Sie spielt Gefechte ohne Oberfläche mit einem einfachen Bot für den Spieler (die vorhandene KI aus `ai.ts` als Spieler 0, ohne Shop-Käufe) über mindestens 200 Seeds. Ausgabe je Gefechtsnummer 1, 3, 5 und 10: Anteil Sieg/Teilerfolg/Niederlage und durchschnittliches Gold. Einmal vor den Änderungen laufen lassen und die Zahlen festhalten.
3. **Umsetzen in getrennten Commits:** Gold, Wellenanzeige, Wellenstärke, Unruhe, Relikt Grundbuch, KI-Schwierigkeit, Run-Übersicht mit Akten und Bossvorschau, Pflichtmissionen. Alle neuen Zahlen als benannte Konstanten in `src/run/data.ts`.
4. **Tests ergänzen** in `tests/run.test.ts`: Gebietsgold kommt nur am Gefechtsende; Grundbuch verdoppelt das Gebietsgold; `waveSize` für einige feste Werte; Unruhe trifft nie die Hauptstadt, kostet pro Runde genau 1 Armee, endet bei erreichter Schwelle und lässt das Gebiet bei 0 Armeen abfallen (Zufall über einen übergebenen `rng`, damit der Test deterministisch ist).
5. **Prüfen:** `bun test` und `bun run typecheck` laufen fehlerfrei. Simulation erneut laufen lassen und Vorher/Nachher als Tabelle berichten.
6. **Doku aktualisieren:** Abschnitt „Stand im Prototyp“ in `docs/kronenfeldzug.md`.
7. **Nicht auf `main` pushen, ohne zu fragen:** Jeder Push dort veröffentlicht die Seite sofort. Auf einem eigenen Branch arbeiten.

### Abnahmekriterien

Die ursprünglichen Ziele galten je Gefecht. Das war ein Fehler: Das Überleben multipliziert sich über den Run, sodass Gefecht 5 nur noch in etwa einem von fünf Runs erreicht wurde. Gemessen wird deshalb auf Run-Ebene mit `bun scripts/sim.ts --run`: ganze Runs ab Gefecht 1, Bot mit einfacher Shop-Strategie (billigstes bezahlbares Relikt oder billigster General) und den echten Regeln für die Beförderung.

| Meilenstein | Ziel |
| --- | --- |
| Gefecht 1 überstanden | ≥ 95 % |
| Gefecht 5 erreicht | 60–75 % |
| Elite 5 überstanden | 35–50 % |
| Boss 10 überstanden | 10–20 % |
| Run gewonnen (20) | < 5 % |
| Gold je überstandenem Gefecht in Akt 1 | 12–18 |

Die Schwierigkeit gehört in Akt 2 und zu den Bossen. Der Meta-Fortschritt schaltet nur Inhalte frei, deshalb muss der Grund-Run allein funktionieren. Ergebnisse stehen in `docs/kronenfeldzug.md` unter „Balancing und Simulation“.

## Messung: Bedrohung, Ereignisse, Nachschub, Missionen

Dezember 2026. `bun scripts/sim.ts --run`, 200 Seeds, alles freigeschaltet, kein Merkmal. „Vorher“ ist der Stand vor diesem Umbau, danach je eine Spalte nach Teil 2 (Angriffe ohne Ansage), 3 (Ereignisse), 4 (Land und Söldner) und 5 (Missionen). Die Bots haben jede neue Regel mit dem jeweiligen Teil gelernt: Hauptstadt gegen sichtbare Stapel bewachen, Wellen abwehren, Söldner anheuern, Land holen. **Nichts wurde nachjustiert.** Die Ziele wurden am Landvolk mit dem Bot `halter` eingestellt.

**Landvolk, Bot `halter`**

| | Ziel | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 97 % | 99 % | 95 % | 94 % | 93 % |
| Gefecht 5 erreicht | 60–75 % | 65 % | 90 % | 79 % | 83 % | 75 % |
| Elite 5 überstanden | 35–50 % | 39 % | 65 % | 56 % | 61 % | 45 % |
| Boss 10 überstanden | 10–20 % | 17 % | 25 % | 23 % | 29 % | 17 % |
| Run gewonnen | < 5 % | 4 % | 7 % | 7 % | 10 % | 5 % |
| Gold Akt 1 (Söldner abgezogen) | 12–18 | 18,4 | 19,4 | 29,9 | 20,3 | 18,6 |
| Verloren an Wellen / Unruhe / Gegner | – | 0,94 / 0,31 / 2,59 | 0,86 / 0,22 / 3,36 | 0,25 / 0,02 / 5,00 | 0,25 / 0,01 / 4,78 | 0,22 / 0,02 / 4,60 |
| Angriffe auf dich je Gefecht | – | 3,58 | 4,72 | 6,97 | 6,79 | 6,27 |
| Hauptstadt fällt in Runde 1 / 2 / 3 / 4 / 5 | – | 0,0 % / 0,5 % / 3,9 % / 1,9 % / 2,4 % | 0,0 % / 2,4 % / 0,8 % / 0,7 % / 0,2 % | 0,0 % / 3,2 % / 1,3 % / 0,7 % / 0,1 % | 0,0 % / 2,8 % / 1,0 % / 0,7 % / 0,3 % | 0,0 % / 4,7 % / 1,5 % / 0,9 % / 0,8 % |
| Nachschub in Runde 1 / 2 / 3 / 4 / 5 | – | 6,2 / 6,2 / 6,2 / 6,2 / 6,3 | 5,9 / 5,9 / 5,9 / 5,9 / 6,0 | 6,8 / 6,9 / 6,8 / 6,9 / 7,1 | 6,6 / 7,1 / 7,1 / 7,5 / 8,0 | 5,9 / 6,3 / 6,4 / 6,6 / 7,0 |

**Landvolk, Bot `region`**

| | Ziel | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 88 % | 98 % | 96 % | 96 % | 95 % |
| Gefecht 5 erreicht | 60–75 % | 30 % | 85 % | 89 % | 90 % | 85 % |
| Elite 5 überstanden | 35–50 % | 17 % | 59 % | 63 % | 67 % | 52 % |
| Boss 10 überstanden | 10–20 % | 7 % | 30 % | 26 % | 31 % | 23 % |
| Run gewonnen | < 5 % | 3 % | 8 % | 11 % | 7 % | 8 % |
| Gold Akt 1 (Söldner abgezogen) | 12–18 | 27,0 | 27,0 | 29,4 | 21,2 | 19,0 |
| Verloren an Wellen / Unruhe / Gegner | – | 1,02 / 0,27 / 2,66 | 1,10 / 0,19 / 3,79 | 0,22 / 0,02 / 4,41 | 0,22 / 0,01 / 4,68 | 0,20 / 0,01 / 4,48 |
| Angriffe auf dich je Gefecht | – | 4,18 | 5,43 | 6,50 | 6,53 | 6,42 |
| Hauptstadt fällt in Runde 1 / 2 / 3 / 4 / 5 | – | 0,0 % / 2,3 % / 5,9 % / 4,2 % / 6,7 % | 0,0 % / 2,8 % / 1,4 % / 0,5 % / 0,6 % | 0,0 % / 2,0 % / 1,1 % / 0,9 % / 0,4 % | 0,0 % / 2,9 % / 0,9 % / 0,6 % / 0,5 % | 0,0 % / 2,9 % / 1,3 % / 1,4 % / 0,7 % |
| Nachschub in Runde 1 / 2 / 3 / 4 / 5 | – | 5,6 / 5,6 / 5,7 / 5,8 / 5,9 | 6,8 / 6,9 / 6,9 / 6,9 / 6,9 | 6,8 / 6,9 / 6,9 / 7,1 / 7,3 | 6,6 / 7,0 / 7,1 / 7,3 / 7,8 | 6,0 / 6,4 / 6,5 / 6,7 / 7,1 |

**Landvolk, Bot `ki`**

| | Ziel | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 57 % | 55 % | 48 % | 50 % | 45 % |
| Gefecht 5 erreicht | 60–75 % | 3 % | 2 % | 0 % | 2 % | 1 % |
| Elite 5 überstanden | 35–50 % | 1 % | 1 % | 0 % | 1 % | 1 % |
| Boss 10 überstanden | 10–20 % | 0 % | 1 % | 0 % | 1 % | 1 % |
| Run gewonnen | < 5 % | 0 % | 0 % | 0 % | 0 % | 1 % |
| Gold Akt 1 (Söldner abgezogen) | 12–18 | 24,3 | 28,8 | 30,2 | 35,4 | 35,8 |
| Verloren an Wellen / Unruhe / Gegner | – | 0,76 / 0,52 / 2,03 | 0,76 / 0,39 / 1,76 | 0,05 / 0,06 / 1,90 | 0,07 / 0,10 / 1,89 | 0,05 / 0,09 / 1,76 |
| Angriffe auf dich je Gefecht | – | 2,55 | 2,39 | 2,46 | 2,57 | 2,60 |
| Hauptstadt fällt in Runde 1 / 2 / 3 / 4 / 5 | – | 0,0 % / 10,6 % / 17,3 % / 10,8 % / 12,9 % | 0,0 % / 23,1 % / 13,0 % / 12,5 % / 5,7 % | 0,0 % / 28,5 % / 14,4 % / 9,7 % / 6,2 % | 0,0 % / 28,0 % / 15,1 % / 7,7 % / 6,3 % | 0,0 % / 28,2 % / 17,1 % / 8,1 % / 6,3 % |
| Nachschub in Runde 1 / 2 / 3 / 4 / 5 | – | 3,7 / 3,8 / 3,8 / 3,8 / 3,9 | 3,8 / 3,8 / 3,9 / 4,1 / 4,1 | 3,6 / 3,6 / 3,8 / 4,1 / 4,8 | 3,6 / 4,2 / 4,7 / 5,7 / 7,6 | 3,8 / 4,3 / 5,0 / 6,4 / 8,3 |

**Steinvolk, Bot `halter`**

| | Ziel | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 100 % | 99 % | 99 % | 100 % | 100 % |
| Gefecht 5 erreicht | 60–75 % | 97 % | 97 % | 99 % | 99 % | 98 % |
| Elite 5 überstanden | 35–50 % | 72 % | 70 % | 78 % | 83 % | 80 % |
| Boss 10 überstanden | 10–20 % | 45 % | 50 % | 55 % | 63 % | 60 % |
| Run gewonnen | < 5 % | 25 % | 26 % | 30 % | 39 % | 35 % |
| Gold Akt 1 (Söldner abgezogen) | 12–18 | 31,3 | 33,4 | 49,6 | 31,1 | 29,8 |
| Verloren an Wellen / Unruhe / Gegner | – | 0,74 / 0,70 / 1,64 | 0,79 / 0,67 / 2,04 | 0,18 / 0,04 / 2,69 | 0,18 / 0,03 / 2,75 | 0,17 / 0,03 / 2,66 |
| Angriffe auf dich je Gefecht | – | 4,58 | 5,96 | 7,53 | 7,27 | 7,42 |
| Hauptstadt fällt in Runde 1 / 2 / 3 / 4 / 5 | – | 0,0 % / 0,1 % / 0,1 % / 0,3 % / 0,2 % | 0,0 % / 0,6 % / 0,2 % / 0,0 % / 0,0 % | 0,0 % / 0,6 % / 0,1 % / 0,1 % / 0,1 % | 0,0 % / 0,6 % / 0,1 % / 0,1 % / 0,0 % | 0,0 % / 0,7 % / 0,1 % / 0,1 % / 0,1 % |
| Nachschub in Runde 1 / 2 / 3 / 4 / 5 | – | 7,7 / 7,7 / 7,8 / 7,9 / 7,9 | 8,0 / 8,1 / 8,1 / 8,2 / 8,3 | 8,5 / 8,6 / 8,7 / 9,0 / 9,4 | 8,5 / 9,3 / 9,8 / 11,0 / 12,2 | 8,4 / 9,1 / 9,5 / 10,7 / 12,0 |

**Steinvolk, Bot `region`**

| | Ziel | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 100 % | 99 % | 100 % | 100 % | 100 % |
| Gefecht 5 erreicht | 60–75 % | 93 % | 98 % | 99 % | 99 % | 98 % |
| Elite 5 überstanden | 35–50 % | 74 % | 79 % | 81 % | 88 % | 88 % |
| Boss 10 überstanden | 10–20 % | 56 % | 62 % | 60 % | 65 % | 65 % |
| Run gewonnen | < 5 % | 35 % | 41 % | 39 % | 43 % | 42 % |
| Gold Akt 1 (Söldner abgezogen) | 12–18 | 41,5 | 39,8 | 45,6 | 29,7 | 29,0 |
| Verloren an Wellen / Unruhe / Gegner | – | 0,98 / 0,50 / 1,54 | 0,78 / 0,59 / 1,88 | 0,14 / 0,04 / 2,27 | 0,17 / 0,03 / 2,55 | 0,16 / 0,03 / 2,53 |
| Angriffe auf dich je Gefecht | – | 5,02 | 6,06 | 7,04 | 7,04 | 7,19 |
| Hauptstadt fällt in Runde 1 / 2 / 3 / 4 / 5 | – | 0,0 % / 0,2 % / 0,4 % / 0,8 % / 0,3 % | 0,0 % / 0,5 % / 0,0 % / 0,1 % / 0,1 % | 0,0 % / 0,5 % / 0,2 % / 0,1 % / 0,0 % | 0,0 % / 0,6 % / 0,0 % / 0,1 % / 0,1 % | 0,0 % / 0,6 % / 0,1 % / 0,1 % / 0,0 % |
| Nachschub in Runde 1 / 2 / 3 / 4 / 5 | – | 8,4 / 8,5 / 8,6 / 8,8 / 9,0 | 8,4 / 8,4 / 8,5 / 8,6 / 8,8 | 8,6 / 8,7 / 8,8 / 9,2 / 9,7 | 8,5 / 9,2 / 9,6 / 10,6 / 11,8 | 8,5 / 9,1 / 9,5 / 10,5 / 11,6 |

**Steinvolk, Bot `ki`**

| | Ziel | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 89 % | 85 % | 83 % | 83 % | 78 % |
| Gefecht 5 erreicht | 60–75 % | 35 % | 18 % | 23 % | 34 % | 27 % |
| Elite 5 überstanden | 35–50 % | 20 % | 11 % | 16 % | 22 % | 16 % |
| Boss 10 überstanden | 10–20 % | 13 % | 10 % | 14 % | 17 % | 12 % |
| Run gewonnen | < 5 % | 6 % | 6 % | 7 % | 10 % | 7 % |
| Gold Akt 1 (Söldner abgezogen) | 12–18 | 40,4 | 38,7 | 51,4 | 55,2 | 54,9 |
| Verloren an Wellen / Unruhe / Gegner | – | 0,78 / 2,05 / 1,22 | 0,67 / 1,96 / 1,17 | 0,09 / 0,30 / 1,12 | 0,13 / 0,30 / 1,29 | 0,12 / 0,30 / 1,21 |
| Angriffe auf dich je Gefecht | – | 4,03 | 4,60 | 5,08 | 5,19 | 4,66 |
| Hauptstadt fällt in Runde 1 / 2 / 3 / 4 / 5 | – | 0,0 % / 5,3 % / 4,2 % / 3,5 % / 3,1 % | 0,0 % / 8,0 % / 5,6 % / 4,0 % / 3,9 % | 0,0 % / 8,8 % / 4,0 % / 3,4 % / 2,2 % | 0,0 % / 8,5 % / 3,3 % / 2,5 % / 1,3 % | 0,0 % / 9,9 % / 4,6 % / 2,8 % / 2,4 % |
| Nachschub in Runde 1 / 2 / 3 / 4 / 5 | – | 6,4 / 6,6 / 6,6 / 6,8 / 6,8 | 6,1 / 6,3 / 6,4 / 6,7 / 6,7 | 6,9 / 7,1 / 7,5 / 8,3 / 9,3 | 7,1 / 8,2 / 9,5 / 11,4 / 13,4 | 7,0 / 8,2 / 9,5 / 11,4 / 13,5 |

**Missionen in ganzen Runs** (Erfolg / Missionsgold im Schnitt / Hauptstadt verloren)

| Volk, Bot | Mission | vorher | Teil 2 | Teil 3 | Teil 4 | Teil 5 |
| --- | --- | --- | --- | --- | --- | --- |
| Landvolk, `halter` | Belagerung (früher Halten) | 91 % / 5,9 / 9 % | 96 % / 6,4 / 4 % | 95 % / 6,5 / 5 % | 96 % / 6,7 / 4 % | 86 % / 5,6 / 14 % |
| Landvolk, `halter` | Landnahme | 13 % / 1,5 / 8 % | 14 % / 1,7 / 4 % | 34 % / 4,4 / 5 % | 42 % / 5,6 / 2 % | 38 % / 4,7 / 3 % |
| Landvolk, `halter` | Region | 2 % / 0,2 / 10 % | 2 % / 0,2 / 2 % | 11 % / 1,0 / 5 % | 15 % / 1,4 / 5 % | 13 % / 1,1 / 5 % |
| Landvolk, `region` | Belagerung (früher Halten) | 78 % / 4,8 / 22 % | 95 % / 6,6 / 5 % | 96 % / 6,8 / 4 % | 96 % / 6,7 / 4 % | 88 % / 6,0 / 12 % |
| Landvolk, `region` | Landnahme | 31 % / 3,9 / 22 % | 27 % / 3,6 / 6 % | 38 % / 5,2 / 4 % | 39 % / 5,1 / 4 % | 39 % / 5,0 / 2 % |
| Landvolk, `region` | Region | 27 % / 2,1 / 15 % | 20 % / 1,7 / 3 % | 32 % / 2,8 / 2 % | 32 % / 2,7 / 5 % | 29 % / 2,3 / 2 % |
| Landvolk, `ki` | Belagerung (früher Halten) | 42 % / 1,9 / 58 % | 42 % / 1,9 / 58 % | 38 % / 1,6 / 63 % | 39 % / 1,7 / 61 % | 30 % / 1,4 / 70 % |
| Landvolk, `ki` | Landnahme | 29 % / 3,0 / 47 % | 25 % / 2,6 / 54 % | 40 % / 4,1 / 56 % | 42 % / 4,5 / 56 % | 43 % / 4,6 / 56 % |
| Landvolk, `ki` | Region | 8 % / 0,4 / 49 % | 2 % / 0,1 / 51 % | 22 % / 1,1 / 57 % | 29 % / 1,6 / 55 % | 31 % / 2,0 / 53 % |
| Steinvolk, `halter` | Belagerung (früher Halten) | 99 % / 7,6 / 1 % | 99 % / 7,7 / 1 % | 99 % / 8,0 / 1 % | 99 % / 8,2 / 1 % | 98 % / 8,0 / 2 % |
| Steinvolk, `halter` | Landnahme | 42 % / 5,8 / 1 % | 46 % / 6,4 / 1 % | 74 % / 10,6 / 0 % | 78 % / 11,2 / 1 % | 77 % / 10,9 / 1 % |
| Steinvolk, `halter` | Region | 11 % / 1,2 / 1 % | 13 % / 1,1 / 1 % | 33 % / 3,2 / 1 % | 44 % / 4,3 / 1 % | 44 % / 4,2 / 1 % |
| Steinvolk, `region` | Belagerung (früher Halten) | 98 % / 8,1 / 2 % | 99 % / 8,2 / 1 % | 99 % / 8,1 / 1 % | 98 % / 8,2 / 2 % | 99 % / 8,3 / 1 % |
| Steinvolk, `region` | Landnahme | 69 % / 9,8 / 2 % | 65 % / 9,4 / 1 % | 77 % / 11,1 / 1 % | 79 % / 11,4 / 0 % | 79 % / 11,4 / 1 % |
| Steinvolk, `region` | Region | 59 % / 6,0 / 1 % | 48 % / 4,7 / 0 % | 65 % / 6,3 / 1 % | 65 % / 6,2 / 1 % | 67 % / 6,4 / 0 % |
| Steinvolk, `ki` | Belagerung (früher Halten) | 82 % / 5,2 / 18 % | 77 % / 5,0 / 23 % | 79 % / 5,3 / 21 % | 82 % / 5,9 / 18 % | 70 % / 4,9 / 30 % |
| Steinvolk, `ki` | Landnahme | 59 % / 7,5 / 18 % | 62 % / 7,9 / 25 % | 79 % / 10,5 / 18 % | 83 % / 11,2 / 14 % | 84 % / 10,9 / 15 % |
| Steinvolk, `ki` | Region | 17 % / 1,2 / 14 % | 18 % / 1,3 / 18 % | 53 % / 4,4 / 18 % | 54 % / 4,5 / 17 % | 58 % / 4,8 / 14 % |

**Was die Zahlen sagen**

- **Landvolk, `halter`:** Gefecht 5, Elite 5 und Boss 10 liegen im Ziel. Knapp daneben: Gefecht 1 mit 93 % (Ziel 95 %), Run gewonnen mit 5 % (Ziel darunter) und Gold mit 18,6 (Ziel 12–18).
- **Mehr Angriffe, trotzdem kein härteres Spiel nach Teil 2:** Die Gegner nehmen mehr Land, verteilen ihre Stapel aber dabei, deshalb fällt die Hauptstadt seltener. Erst die Belagerung (Teil 5) holt die Schwierigkeit zurück.
- **Ereignisse:** Wellen und Unruhe kosten nur noch etwa ein Fünftel des Landes von vorher. Unruhe ist fast verschwunden (Landvolk 0,02 Gebiete je Gefecht), weil selten ein schwaches Gebiet ohne Gegner nebenan existiert.
- **Steinvolk** bleibt mit 35–42 % gewonnenen Runs weit über dem Ziel. Das war vorher schon so (25–35 %) und ist etwas stärker geworden.

**Regel oder Spielweise?** Dieselben Regeln nach Teil 5 mit Bots, die die neuen Regeln nicht kennen (`--alt`):

| | Landvolk `halter` neu / alt | Landvolk `region` neu / alt | Steinvolk `halter` neu / alt | Steinvolk `region` neu / alt |
| --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | 93 % / 93 % | 95 % / 66 % | 100 % / 99 % | 100 % / 91 % |
| Gefecht 5 erreicht | 75 % / 76 % | 85 % / 5 % | 98 % / 98 % | 98 % / 50 % |
| Elite 5 überstanden | 45 % / 45 % | 52 % / 2 % | 80 % / 77 % | 88 % / 32 % |
| Boss 10 überstanden | 17 % / 20 % | 23 % / 2 % | 60 % / 55 % | 65 % / 20 % |
| Run gewonnen | 5 % / 5 % | 8 % / 1 % | 35 % / 30 % | 42 % / 13 % |
| Gold Akt 1 (Söldner abgezogen) | 18,6 / 30,1 | 19,0 / 29,8 | 29,8 / 50,9 | 29,0 / 46,2 |

Der alte Bot `region` bewacht die Hauptstadt nur gegen Ansagen. Ohne Ansagen erreicht er mit dem Landvolk Gefecht 5 in 5 % statt 85 % der Runs. Wer auf die sichtbaren Stapel nebenan achtet, überlebt also; wer es nicht tut, verliert. Söldner senken das Gold in Akt 1 um rund 11 bis 21, am Überleben ändern sie bei `halter` fast nichts.

### Wie oft halten 3 / 4 / 5 Verteidiger eine Welle?

Ohne Bau, Merkmal und Gelände. Landvolk hat Bonus 0, Steinvolk +2. E = Elite.

| Gefecht | Größe bei Landung in Runde 2 / 3 / 4 | Landvolk: Runde 2 · 3 · 4 | Steinvolk: Runde 2 · 3 · 4 |
| --- | --- | --- | --- |
| 2 | 5 / 6 / 8 | 23 / 36 / 49 % · 14 / 26 / 36 % · 5 / 11 / 18 % | 63 / 77 / 87 % · 52 / 69 / 80 % · 35 / 51 / 65 % |
| 3 | 6 / 7 / 9 | 14 / 26 / 36 % · 9 / 17 / 26 % · 3 / 7 / 13 % | 52 / 69 / 80 % · 43 / 59 / 73 % · 28 / 43 / 58 % |
| 4 | 6 / 8 / 9 | 14 / 26 / 36 % · 5 / 11 / 18 % · 3 / 7 / 13 % | 52 / 69 / 80 % · 35 / 51 / 65 % · 28 / 43 / 58 % |
| 5 E | 9 / 11 / 13 | 3 / 7 / 13 % · 1 / 3 / 6 % · 0 / 1 / 2 % | 28 / 43 / 58 % · 18 / 30 / 43 % · 11 / 20 / 31 % |
| 6 | 8 / 9 / 11 | 5 / 11 / 18 % · 3 / 7 / 13 % · 1 / 3 / 6 % | 35 / 51 / 65 % · 28 / 43 / 58 % · 18 / 30 / 43 % |
| 7 | 8 / 10 / 11 | 5 / 11 / 18 % · 2 / 5 / 8 % · 1 / 3 / 6 % | 35 / 51 / 65 % · 22 / 36 / 50 % · 18 / 30 / 43 % |
| 8 | 9 / 11 / 12 | 3 / 7 / 13 % · 1 / 3 / 6 % · 1 / 2 / 4 % | 28 / 43 / 58 % · 18 / 30 / 43 % · 14 / 25 / 37 % |
| 9 | 10 / 11 / 13 | 2 / 5 / 8 % · 1 / 3 / 6 % · 0 / 1 / 2 % | 22 / 36 / 50 % · 18 / 30 / 43 % · 11 / 20 / 31 % |
| 10 | 11 / 12 / 14 | 1 / 3 / 6 % · 1 / 2 / 4 % · 0 / 1 / 2 % | 18 / 30 / 43 % · 14 / 25 / 37 % · 8 / 16 / 26 % |
| 11 | 11 / 13 / 14 | 1 / 3 / 6 % · 0 / 1 / 2 % · 0 / 1 / 2 % | 18 / 30 / 43 % · 11 / 20 / 31 % · 8 / 16 / 26 % |
| 12 | 12 / 13 / 15 | 1 / 2 / 4 % · 0 / 1 / 2 % · 0 / 0 / 1 % | 14 / 25 / 37 % · 11 / 20 / 31 % · 6 / 13 / 22 % |
| 13 | 13 / 14 / 16 | 0 / 1 / 2 % · 0 / 1 / 2 % · 0 / 0 / 1 % | 11 / 20 / 31 % · 8 / 16 / 26 % · 5 / 10 / 18 % |
| 14 | 13 / 15 / 16 | 0 / 1 / 2 % · 0 / 0 / 1 % · 0 / 0 / 1 % | 11 / 20 / 31 % · 6 / 13 / 22 % · 5 / 10 / 18 % |
| 15 E | 18 / 20 / 22 | 0 / 0 / 0 % · 0 / 0 / 0 % · 0 / 0 / 0 % | 3 / 6 / 12 % · 2 / 4 / 8 % · 1 / 2 / 5 % |
| 16 | 15 / 16 / 18 | 0 / 0 / 1 % · 0 / 0 / 1 % · 0 / 0 / 0 % | 6 / 13 / 22 % · 5 / 10 / 18 % · 3 / 6 / 12 % |
| 17 | 15 / 17 / 18 | 0 / 0 / 1 % · 0 / 0 / 0 % · 0 / 0 / 0 % | 6 / 13 / 22 % · 4 / 8 / 15 % · 3 / 6 / 12 % |
| 18 | 16 / 18 / 19 | 0 / 0 / 1 % · 0 / 0 / 0 % · 0 / 0 / 0 % | 5 / 10 / 18 % · 3 / 6 / 12 % · 2 / 5 / 10 % |
| 19 | 17 / 18 / 20 | 0 / 0 / 0 % · 0 / 0 / 0 % · 0 / 0 / 0 % | 4 / 8 / 15 % · 3 / 6 / 12 % · 2 / 4 / 8 % |
| 20 | 18 / 19 / 21 | 0 / 0 / 0 % · 0 / 0 / 0 % · 0 / 0 / 0 % | 3 / 6 / 12 % · 2 / 5 / 10 % · 1 / 3 / 6 % |

4 Verteidiger halten bei Bonus 0 / +1 / +2 / +3:

| Wellengröße | 0 | +1 | +2 | +3 |
| --- | --- | --- | --- | --- |
| 3 | 69 % | 84 % | 92 % | 98 % |
| 4 | 52 % | 72 % | 86 % | 95 % |
| 5 | 36 % | 58 % | 77 % | 91 % |
| 6 | 26 % | 46 % | 69 % | 86 % |
| 7 | 17 % | 34 % | 59 % | 80 % |
| 8 | 11 % | 26 % | 51 % | 74 % |
| 9 | 7 % | 19 % | 43 % | 68 % |
| 10 | 5 % | 14 % | 36 % | 62 % |
| 11 | 3 % | 10 % | 30 % | 56 % |
| 12 | 2 % | 7 % | 25 % | 50 % |
| 13 | 1 % | 5 % | 20 % | 44 % |
| 14 | 1 % | 3 % | 16 % | 39 % |

**Vorschlag:** Ohne Bonus halten 4 Verteidiger etwa jede zweite Welle der **Größe 4**, mit +1 Größe 5–6, mit +2 Größe 8. Heute kommt schon in Gefecht 2 Größe 5–8. Passen würde Größe ≈ 2,5 + 0,2·n + 0,5·(Runde − 1), also 3–4 in Gefecht 2 und 5–6 in Gefecht 10; Elite ×1,3 bleibt. Für das Steinvolk wären diese Wellen leicht. Eine Größe, die für beide passt, gibt es nicht.

### Missionen im Vergleich

`bun scripts/sim.ts --missionen`, 200 Gefechte je Zeile, gleiche Seeds für alle Missionen. „Belohnung“ und „Gesamt“ zählen Gold plus Befehlskarte und Relikt zum Shoppreis; eine Niederlage zählt bei „Gesamt“ 0. Die schlechtere Beförderung nach einem Teilerfolg ist nicht eingerechnet. Werte: Bot `region` / Bot `halter`.

| Volk | Gefechte | Mission | Erfolg | Run zu Ende | Belohnung | Gesamt |
| --- | --- | --- | --- | --- | --- | --- |
| Landvolk | 1–4 | Belagerung | 85 % / 86 % | 15 % / 14 % | 10,8 / 10,8 | 18,5 / 18,3 |
| Landvolk | 1–4 | Landnahme | 24 % / 23 % | 6 % / 6 % | 2,5 / 2,4 | 12,1 / 11,4 |
| Landvolk | 1–4 | Region | 18 % / 6 % | 6 % / 7 % | 3,8 / 1,3 | 12,1 / 10,7 |
| Landvolk | 6–9 | Belagerung | 78 % / 80 % | 22 % / 21 % | 16,1 / 16,2 | 20,4 / 19,9 |
| Landvolk | 6–9 | Landnahme | 4 % / 2 % | 8 % / 8 % | 0,5 / 0,2 | 6,8 / 5,6 |
| Landvolk | 6–9 | Region | 5 % / 1 % | 8 % / 9 % | 1,9 / 0,2 | 8,2 / 5,2 |
| Steinvolk | 1–4 | Belagerung | 98 % / 98 % | 2 % / 2 % | 12,3 / 12,2 | 26,3 / 25,8 |
| Steinvolk | 1–4 | Landnahme | 61 % / 60 % | 0 % / 0 % | 6,6 / 6,5 | 23,1 / 22,5 |
| Steinvolk | 1–4 | Region | 40 % / 14 % | 0 % / 0 % | 8,8 / 3,3 | 21,3 / 19,4 |
| Steinvolk | 6–9 | Belagerung | 98 % / 98 % | 2 % / 2 % | 20,2 / 20,0 | 31,6 / 30,3 |
| Steinvolk | 6–9 | Landnahme | 24 % / 22 % | 1 % / 1 % | 3,2 / 3,0 | 17,4 / 15,6 |
| Steinvolk | 6–9 | Region | 22 % / 6 % | 0 % / 0 % | 8,6 / 2,3 | 20,0 / 15,5 |
| Aschenhorde | 1–4 | Belagerung | 91 % / 92 % | 9 % / 8 % | 11,6 / 11,7 | 28,0 / 27,7 |
| Aschenhorde | 1–4 | Landnahme | 56 % / 56 % | 5 % / 4 % | 5,9 / 5,9 | 25,8 / 25,6 |
| Aschenhorde | 1–4 | Region | 45 % / 17 % | 3 % / 5 % | 10,0 / 3,7 | 23,8 / 22,3 |
| Aschenhorde | 6–9 | Belagerung | 89 % / 92 % | 12 % / 9 % | 18,2 / 19,0 | 29,1 / 29,4 |
| Aschenhorde | 6–9 | Landnahme | 17 % / 14 % | 8 % / 5 % | 2,3 / 2,0 | 17,6 / 15,4 |
| Aschenhorde | 6–9 | Region | 22 % / 5 % | 3 % / 4 % | 8,6 / 1,8 | 21,6 / 15,6 |

**Die Belagerung ist für jedes Volk und in beiden Abschnitten die beste Wahl.** Im Spieltest war es vorher die Landnahme, das Verhältnis hat sich also umgekehrt. Für die Gefechte 1–4 ist der Abstand bei Steinvolk und Aschenhorde kleiner (8–15 %), in 6–9 groß. Dort liegt es vor allem an Landnahme und Region, die fast nie gelingen (Landvolk 1–5 %). Beim Landvolk endet der Run mit der Belagerung dafür zwei- bis dreimal so oft (14–22 % statt 6–9 %). Menschen dürften Landnahme und Region besser spielen als die Bots, die Richtung sollte ein Spieltest bestätigen.

### Was durch weniger Ereignisse schwach wird

| Inhalt | Lage | Vorschlag |
| --- | --- | --- |
| Merkmal **Wachsam** | Stärke fast wertlos: Unruhe kostet nur noch 0,01–0,04 Gebiete je Gefecht, der Nachteil −1 Nachschub bleibt | andere Stärke, z. B. „+2 Verteidigung gegen Wellen“ oder Wellen zwei Runden vorher sehen |
| Gegner-Bonus **Schleichpfade** | wirkt höchstens zweimal je Gefecht, und Küste gibt es ohnehin genug | Wellen zusätzlich um 30 % größer |
| General **Sturmrufer** | hält Wellen nie auf: Der Schutz endet mit der Runde, die Welle landet zu Beginn der nächsten. Das war schon vorher so | Schutz bis zum Beginn deines nächsten Zuges |
| Bau **Festung**, Merkmal **Verschanzt** | der Zusatz „auch gegen Wellen“ zählt selten, gegen die häufigeren Angriffe der Fraktionen sind beide mehr wert | so lassen |
| Gegner-Bonus **Belagerungstürme** | wirkt gegen Angriffe und Wellen, bleibt stark | so lassen |
| Karte **Waffenruhe** | löscht keinen angesagten Angriff mehr, setzt aber weiter einen ganzen Zug aus; bei der Belagerung besonders wertvoll | so lassen |
| **Elitewellen** (×1,3) | seltener, dafür für das Landvolk mit 4 Armeen kaum zu halten (1–7 %) | mit der Wellengröße oben lösen |
| Drei Ereignisse ab Gefecht 11 | passen nur als Welle, Unruhe, Welle in die Runden 1–3; findet die Unruhe kein Gebiet, bleiben zwei | Zeitplan ab Gefecht 11 auf zwei Ereignisse senken, dann variiert er wieder |

### Offene Vorschläge (nicht umgesetzt)

1. Wellen kleiner machen (Formel oben).
2. Landnahme ab Gefecht 6 erreichbarer machen: Ziel bei 6 Gebieten lassen, statt es alle 5 Gefechte um 1 zu erhöhen.
3. Belagerung etwas härter oder karger: `SIEGE_INCOME` 1,25 → 1,4 oder 2 statt 4 Gold.
4. Wachsam, Schleichpfade und Sturmrufer wie in der Tabelle.
5. Steinvolk gesondert einstellen, es liegt in allen Meilensteinen weit über den Zielen.

## Messung: Verteidigung, Gold und Fraktionen (C1 bis C7)

Dezember 2026. `bun scripts/sim.ts --run`, je 200 Seeds, alles freigeschaltet, kein Merkmal, keine Abbrüche. Jede Zelle nennt Bot `halter` / Bot `region`. Bei 200 Seeds schwankt ein Wert um etwa ±3 bis 7 Prozentpunkte.

| Schritt | Änderung | Konstanten |
| --- | --- | --- |
| C1 | Verteidigung wirkt höchstens mit 3 je Wurf und 2 je Würfel | `DEF_MAX`, `DEF_MAX_WUERFEL` |
| C2 | Steinvolk beginnt mit Verteidigung 1 statt 2 | `VOELKER` |
| C3 | Besatzungssold höchstens 4 Gold je Gefecht, Gebiete 1 Gold je 2 | `OCCUPY_MAX`, `LAND_JE_GOLD` |
| C4 | Schwere Rüstung kostet 2 Heer je fehlendem Punkt Bewegung | `BEWEG_ERSATZ_HEER` |
| C5 | Fraktionen greifen ab 55 % echter Siegchance an und brechen unter 30 % ab | `AI_ANGRIFF_AB`, `AI_ABBRUCH_UNTER` |
| C6 | Landbonus auf den Nachschub +1 je 3 statt je 2 Gebiete über 3 | `NACH_LAND_JE` |
| C7 | Scheidet eine Fraktion aus, bekommt die stärkste übrige +1 Nachschub | `AI_NACHRUECKEN` |

| Volk | | Ziel | vorher | C1 | C2 | C3 | C4 | C5 | C6 | C7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Landvolk** | Gefecht 5 erreicht | 60–85 % | 75 / 85 % | 75 / 85 % | 75 / 85 % | 78 / 83 % | 78 / 83 % | 93 / 95 % | 91 / 95 % | 91 / 95 % |
|  | Elite 5 überstanden | 35–60 % | 45 / 52 % | 45 / 52 % | 45 / 52 % | 43 / 48 % | 43 / 48 % | 62 / 68 % | 59 / 65 % | 59 / 65 % |
|  | Boss 10 überstanden | 10–30 % | 17 / 23 % | 18 / 20 % | 18 / 20 % | 14 / 17 % | 14 / 17 % | 24 / 26 % | 26 / 24 % | 26 / 23 % |
|  | Run gewonnen | < 10 % | 5 / 8 % | 1 / 3 % | 1 / 3 % | 0 / 2 % | 0 / 2 % | 4 / 4 % | 2 / 5 % | 3 / 5 % |
|  | Gold Akt 1 | 12–18 | 18,6 / 19,0 | 18,3 / 18,6 | 18,3 / 18,6 | 13,5 / 15,2 | 13,5 / 15,2 | 12,9 / 14,3 | 12,6 / 13,0 | 12,5 / 13,0 |
| **Steinvolk** | Gefecht 5 erreicht | 60–85 % | 98 / 98 % | 96 / 95 % | 95 / 92 % | 93 / 95 % | 93 / 95 % | 98 / 98 % | 99 / 99 % | 99 / 99 % |
|  | Elite 5 überstanden | 35–60 % | 80 / 88 % | 73 / 72 % | 63 / 61 % | 62 / 63 % | 64 / 62 % | 70 / 72 % | 72 / 74 % | 71 / 73 % |
|  | Boss 10 überstanden | 10–30 % | 60 / 65 % | 48 / 44 % | 34 / 35 % | 33 / 34 % | 34 / 32 % | 40 / 38 % | 39 / 39 % | 38 / 38 % |
|  | Run gewonnen | < 10 % | 35 / 42 % | 4 / 6 % | 4 / 4 % | 2 / 2 % | 2 / 2 % | 10 / 9 % | 9 / 10 % | 8 / 11 % |
|  | Gold Akt 1 | 12–18 | 29,8 / 29,0 | 26,4 / 26,3 | 24,7 / 24,6 | 18,5 / 19,4 | 18,7 / 19,2 | 17,8 / 18,3 | 16,5 / 18,0 | 16,4 / 17,8 |
| **Aschenhorde** | Gefecht 5 erreicht | 60–85 % | 85 / 85 % | 84 / 85 % | 84 / 85 % | 87 / 85 % | 87 / 85 % | 94 / 92 % | 94 / 92 % | 94 / 92 % |
|  | Elite 5 überstanden | 35–60 % | 62 / 61 % | 61 / 60 % | 61 / 60 % | 64 / 56 % | 64 / 56 % | 74 / 71 % | 69 / 68 % | 69 / 68 % |
|  | Boss 10 überstanden | 10–30 % | 46 / 44 % | 43 / 39 % | 43 / 39 % | 37 / 32 % | 37 / 32 % | 49 / 44 % | 41 / 43 % | 41 / 43 % |
|  | Run gewonnen | < 10 % | 27 / 29 % | 7 / 7 % | 7 / 7 % | 7 / 4 % | 7 / 4 % | 8 / 7 % | 7 / 7 % | 7 / 6 % |
|  | Gold Akt 1 | 12–18 | 31,2 / 28,9 | 31,0 / 28,5 | 31,0 / 28,5 | 23,7 / 23,2 | 23,8 / 23,2 | 23,5 / 22,8 | 23,3 / 22,6 | 23,1 / 22,7 |

**Was die Zahlen sagen**

- **C1 bis C4** wirken wie gewünscht: Das Landvolk liegt danach in allen Zielbereichen, Steinvolk und Aschenhorde nur noch knapp darüber.
- **C5 macht das Spiel für alle leichter.** Fraktionen lassen aussichtslose Angriffe jetzt sein. Vorher haben sie auch schlechte Angriffe gewagt und dabei Land und Armeen gekostet.
- **C6 und C7** holen das nicht zurück. C7 wirkt kaum, weil in fünf Runden selten eine Fraktion ausscheidet und noch jemand übrig bleibt.
- **Nach C7 über dem Ziel:** „Gefecht 5 erreicht“ und „Elite 5“ bei allen Völkern (Landvolk, Bot `halter`, bei Elite 5 mit 59 % gerade noch darin), „Boss 10“ bei Steinvolk und Aschenhorde, das Gold der Aschenhorde.
- Kein Wert des Landvolks liegt unter seinem Ziel.


### Haken ohne volle Wirkung

Beim Durchrechnen aller Relikte, Merkmale und Karten gefunden. Geändert ist nur die Schwere Rüstung (C4), der Rest ist eine Liste für später.

- **Kriegskasse** (−1 Steuern): für das Landvolk kostenlos, weil es 0 Steuern hat. Für die anderen bleibt es auch ab Stufe II bei −1.
- **Banner der Krone** Stufe II und III: Der Nachschub sinkt nur um 2 statt um 4 oder 6 (Aschenhorde Stufe III: um 4), weil er ein Minimum hat.
- **Goldene Waage** Stufe III: −2 statt −3 für Landvolk und Steinvolk.
- **Grundbuch** Stufe II und III: kein weiterer Verlust, die Grundbeute ist schon 0.
- **Siebenmeilenstiefel** Stufe III: −5 statt −6 für das Landvolk.
- **Blutpakt** Stufe II und III enden beide bei Heer 3.
- **Tollkühn** und **Blutbanner** (−1 Verteidigung): kostenlos, solange die Verteidigung über der Obergrenze liegt.
- **Belagerungsmeister:** Der Text sagt „auf den höchsten Würfel“, die Regel verteilt den Bonus auf alle Würfel. Text oder Regel sollte angepasst werden.

## Messung: Bosse mit Thron (D1 bis D6)

Dezember 2026. `bun scripts/sim.ts --run --boss …`, je 200 Seeds, alles freigeschaltet, kein Merkmal. Jede Zelle nennt Bot `halter` / Bot `region`. `--boss` erzwingt denselben Boss in beiden Akten. Gefecht 20 erreichen nur wenige Runs, dort sind die Werte grob.

| Boss | Volk | Gefecht | Gefechte | Siege | Runden im Schnitt | bei Sieg | verloren an Boss | an Fraktion | über 40 Runden |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kriegsherr | Landvolk | 10 | 111 / 118 | 62 / 67 % | 6,0 / 5,0 | 4,2 / 4,0 | 34 / 25 % | 4 / 8 % | 0 / 0 |
| Kriegsherr | Landvolk | 20 | 21 / 21 | 67 / 48 % | 6,6 / 5,6 | 6,9 / 8,4 | 5 / 5 % | 29 / 48 % |  |
| Kriegsherr | Steinvolk | 10 | 137 / 142 | 76 / 85 % | 6,7 / 4,8 | 5,1 / 4,1 | 20 / 11 % | 4 / 4 % | 2 / 1 |
| Kriegsherr | Steinvolk | 20 | 31 / 46 | 61 / 61 % | 7,8 / 4,4 | 10,9 / 4,8 | 3 / 2 % | 35 / 37 % |  |
| Kriegsherr | Aschenhorde | 10 | 131 / 132 | 93 / 92 % | 3,2 / 3,3 | 3,1 / 3,3 | 5 / 8 % | 2 / 0 % | 0 / 0 |
| Kriegsherr | Aschenhorde | 20 | 27 / 24 | 85 / 67 % | 2,5 / 2,4 | 2,6 / 2,6 | 0 / 0 % | 15 / 33 % |  |
| Nebelkönig | Landvolk | 10 | 107 / 117 | 59 / 68 % | 11,8 / 10,4 | 5,9 / 6,6 | 28 / 26 % | 13 / 7 % | 4 / 1 |
| Nebelkönig | Landvolk | 20 | 16 / 24 | 31 / 67 % | 3,9 / 5,6 | 4,6 / 6,4 | 0 / 0 % | 69 / 33 % |  |
| Nebelkönig | Steinvolk | 10 | 136 / 143 | 73 / 85 % | 10,6 / 7,1 | 5,2 / 5,3 | 20 / 9 % | 7 / 6 % | 3 / 0 |
| Nebelkönig | Steinvolk | 20 | 24 / 48 | 63 / 65 % | 2,5 / 5,5 | 2,1 / 6,0 | 0 / 2 % | 38 / 33 % |  |
| Nebelkönig | Aschenhorde | 10 | 131 / 132 | 96 / 94 % | 3,1 / 3,6 | 2,6 / 2,9 | 2 / 5 % | 2 / 1 % | 0 / 0 |
| Nebelkönig | Aschenhorde | 20 | 32 / 28 | 81 / 89 % | 2,6 / 1,9 | 2,5 / 1,8 | 0 / 0 % | 19 / 11 % |  |
| Zwillingskönige | Landvolk | 10 | 101 / 117 | 17 / 18 % | 18,3 / 17,1 | 5,8 / 6,8 | 72 / 75 % | 11 / 7 % | 10 / 1 |
| Zwillingskönige | Landvolk | 20 | 8 / 9 | 25 / 11 % | 8,5 / 14,0 | 15,5 / 5,0 | 13 / 22 % | 63 / 67 % |  |
| Zwillingskönige | Steinvolk | 10 | 128 / 137 | 20 / 25 % | 21,9 / 17,2 | 9,9 / 6,9 | 76 / 69 % | 4 / 6 % | 11 / 6 |
| Zwillingskönige | Steinvolk | 20 | 7 / 15 | 29 / 40 % | 9,0 / 9,5 | 10,0 / 11,5 | 14 / 13 % | 57 / 47 % |  |
| Zwillingskönige | Aschenhorde | 10 | 121 / 127 | 28 / 24 % | 18,1 / 17,1 | 6,3 / 5,0 | 69 / 73 % | 2 / 2 % | 10 / 5 |
| Zwillingskönige | Aschenhorde | 20 | 4 / 8 | 25 / 25 % | 15,8 / 7,4 | 6,0 / 6,0 | 75 / 25 % | 0 / 50 % |  |

Abgebrochene Gefechte (über 40 Runden) sind in Siegen, Runden und Niederlagen nicht enthalten; ihre Zahl gilt für beide Gefechte zusammen. An Wellen ging kein Bossgefecht verloren.

**Boss 10 überstanden, auf alle Runs gerechnet** (Ziel 10–30 %)

| Volk | Kriegsherr | Nebelkönig | Zwillingskönige |
| --- | --- | --- | --- |
| Landvolk | 35 / 40 % | 32 / 40 % | 9 / 11 % |
| Steinvolk | 53 / 60 % | 50 / 61 % | 14 / 18 % |
| Aschenhorde | 61 / 61 % | 63 / 62 % | 18 / 16 % |

**Was die Zahlen sagen**

- **Kriegsherr und Nebelkönig sind zu leicht, die Zwillingskönige deutlich schwerer.** Wer gewinnt, gewinnt meist früh, bei Kriegsherr und Nebelkönig in Gefecht 10 im Schnitt in Runde 3 bis 7.
- **In Gefecht 10 besiegt dich meist der Boss, in Gefecht 20 meist eine Fraktion.** Dort ist der Nachschub der Fraktionen gefährlicher als der Boss.
- **Die 40-Runden-Grenze sollte nie erreicht werden, wird es aber:** 54-mal bei rund 2700 Bossgefechten (2 %), davon 43-mal gegen die Zwillingskönige. Der Zorn wächst dafür zu langsam.
- Wer nur wartet, verliert immer (eigener Test mit allen drei Bossen, spätestens in Runde 44).

### Vorschläge, nicht umgesetzt

Alle Varianten sind nur gemessen, im Code gelten weiter die alten Werte. Boss-Varianten: Bot `halter`, 100 Seeds; Vergleich mit 200 Seeds.

| Vorschlag | Änderung | Wirkung |
| --- | --- | --- |
| Zorn doppelt so schnell | +2, +4, +6 … statt +1, +2, +3 … ab Runde 6 | über 40 Runden 6-mal statt umgerechnet 20-mal je 100 Seeds, Siegquoten fast gleich |
| Stärkerer Thron des Kriegsherrn | `thron` [4, 0.4] → [10, 1], also 20 / 30 | Boss 10 überstanden: Landvolk 35 → 27 %, Steinvolk 53 → 48 %, Aschenhorde 61 → 60 % |
| Schwächere Zwillingsthrone | `thron` [8, 0.6] → [5, 0.5], also 10 / 15 | Boss 10 überstanden: Landvolk 9 → 13 %, Steinvolk 14 → 21 %, Aschenhorde 18 → 30 % |

Der doppelte Zorn allein erreicht „nie“ noch nicht. Sicher geht es nur mit noch schnellerem Wachstum oder einer festen Regel für sehr lange Gefechte.

Gegen die zu hohen Werte nach C7 (Bots `halter` / `region`, 200 Seeds):

| Volk | Wert | nach C7 | Angriff ab 45 %, Abbruch unter 20 % | `AI_INCOME_MIN` 5 | `AI_START_PER_N` 0,3 |
| --- | --- | --- | --- | --- | --- |
| Landvolk | Gefecht 5 erreicht | 91 / 95 % | 83 / 91 % | 91 / 95 % | 92 / 92 % |
|  | Elite 5 überstanden | 59 / 65 % | 55 / 62 % | 56 / 60 % | 60 / 61 % |
|  | Boss 10 überstanden | 26 / 23 % | 20 / 23 % | 24 / 26 % | 21 / 19 % |
|  | Gold Akt 1 | 12,5 / 13,0 | 12,7 / 14,4 | 11,5 / 12,0 | 10,9 / 12,2 |
| Steinvolk | Elite 5 überstanden | 71 / 73 % | 71 / 76 % | 70 / 71 % | 72 / 71 % |
|  | Boss 10 überstanden | 38 / 38 % | 38 / 44 % | 32 / 35 % | 38 / 35 % |
| Aschenhorde | Elite 5 überstanden | 69 / 68 % | 62 / 65 % | 67 / 64 % | 71 / 67 % |
|  | Boss 10 überstanden | 41 / 43 % | 39 / 42 % | 39 / 40 % | 44 / 40 % |

Diese Werte stammen noch vom alten Boss. Am meisten hilft `AI_ANGRIFF_AB` 0,45 mit `AI_ABBRUCH_UNTER` 0,2: Das Landvolk rückt näher an seine Ziele, ohne dass sein Gold unter 12 fällt. Die beiden anderen Varianten drücken das Gold des Landvolks unter 12. Steinvolk und Aschenhorde brauchen eigene Werte, keine der Varianten bringt sie in die Zielbereiche.

## Messung: Gegner halten mit (Schritte 1 bis 5)

Dezember 2026. `bun scripts/sim.ts --run`, je 200 Seeds, alles freigeschaltet, kein Merkmal. Jede Zelle nennt Bot `halter` / Bot `region`. Bei 200 Seeds schwankt ein Wert um etwa ±3 bis 7 Prozentpunkte. Abgebrochen wurden 3 bis 14 Bossgefechte je 200 Runs, weil sie über 40 Runden dauerten.

| Schritt | Änderung | Konstanten |
| --- | --- | --- |
| 1 | Simulation misst Nachschub je Runde für dich und die stärkste Fraktion, die längste Eroberungskette in einem Zug, das Gold und die Ergebnisse je Boss | – |
| 2 | Fraktionen bekommen den Landbonus wie du, statt Gebiete / 3. Das +1 nach einem Ausscheiden (C7) ist entfernt | `NACH_LAND_AB`, `NACH_LAND_JE` |
| 3 | Fraktionen lassen an bedrohten Grenzen 2 Armeen stehen, setzen höchstens 70 % des Nachschubs auf den Hauptstapel und versperren übermächtigen Stapeln den Weg | `AI_GARNISON`, `AI_STAPEL_AB`, `AI_HAUPT_ANTEIL`, `AI_UEBERMACHT`, `AI_BLOCK_AB` |
| 4 | Jeder Bau nur einmal, mit Stufen I bis III; 2 statt 3 Plätze | `BUILDING_SLOTS`, `BUILDING_MAX_TIER`, `MINE_GOLD`, `HELDENMAL_ATK`, `FESTUNG_ARMEEN` |
| 5 | nur Vorschlag, nicht im Code | `AI_GROWTH` |

| Volk | | Ziel | vorher | Schritt 2 | Schritt 3 | Schritt 4 | mit `AI_GROWTH` 0,09 (Vorschlag) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Landvolk** | Gefecht 5 erreicht | 60–85 % | 90 / 94 % | 89 / 93 % | 93 / 95 % | 93 / 95 % | 91 / 92 % |
|  | Elite 5 überstanden | 35–60 % | 58 / 64 % | 57 / 61 % | 64 / 61 % | 64 / 62 % | 58 / 57 % |
|  | Boss 10 überstanden | 10–30 % | 26 / 27 % | 26 / 28 % | 31 / 28 % | 32 / 29 % | 20 / 23 % |
|  | Run gewonnen | < 10 % | 2 / 4 % | 2 / 2 % | 3 / 6 % | 4 / 6 % | 1 / 2 % |
|  | Gold Akt 1 | 12–18 | 12,6 / 13,3 | 12,0 / 13,2 | 12,8 / 13,9 | 13,1 / 14,4 | 9,7 / 11,2 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,15 / 1,15 | 1,10 / 1,09 | 1,10 / 1,11 | 1,11 / 1,11 | 0,94 / 0,96 |
|  | Ketten ab 4 Eroberungen | < 5 % | 2 / 1 % | 2 / 1 % | 2 / 2 % | 2 / 2 % | 1 / 1 % |
|  | Höchstes Minengold | 6 | 6 / 9 | 6 / 9 | 9 / 9 | 6 / 6 | 6 / 6 |
| **Steinvolk** | Gefecht 5 erreicht | 60–85 % | 99 / 99 % | 98 / 98 % | 99 / 98 % | 99 / 98 % | 98 / 96 % |
|  | Elite 5 überstanden | 35–60 % | 69 / 72 % | 69 / 73 % | 73 / 73 % | 72 / 73 % | 69 / 67 % |
|  | Boss 10 überstanden | 10–30 % | 39 / 46 % | 38 / 41 % | 45 / 48 % | 42 / 46 % | 36 / 34 % |
|  | Run gewonnen | < 10 % | 6 / 7 % | 5 / 4 % | 9 / 10 % | 9 / 12 % | 3 / 3 % |
|  | Gold Akt 1 | 12–18 | 16,6 / 18,3 | 16,4 / 17,4 | 17,8 / 18,3 | 17,9 / 18,4 | 15,0 / 15,0 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,23 / 1,24 | 1,21 / 1,21 | 1,19 / 1,17 | 1,18 / 1,18 | 1,02 / 1,02 |
|  | Ketten ab 4 Eroberungen | < 5 % | 4 / 3 % | 4 / 3 % | 4 / 2 % | 4 / 2 % | 2 / 1 % |
|  | Höchstes Minengold | 6 | 9 / 9 | 9 / 9 | 6 / 9 | 6 / 6 | 6 / 6 |
| **Aschenhorde** | Gefecht 5 erreicht | 60–85 % | 94 / 92 % | 94 / 91 % | 93 / 95 % | 93 / 95 % | 92 / 93 % |
|  | Elite 5 überstanden | 35–60 % | 68 / 68 % | 67 / 69 % | 67 / 70 % | 67 / 69 % | 62 / 65 % |
|  | Boss 10 überstanden | 10–30 % | 45 / 49 % | 45 / 47 % | 49 / 44 % | 50 / 43 % | 38 / 44 % |
|  | Run gewonnen | < 10 % | 4 / 6 % | 5 / 6 % | 11 / 5 % | 8 / 7 % | 2 / 4 % |
|  | Gold Akt 1 | 12–18 | 23,3 / 23,0 | 23,3 / 22,5 | 22,8 / 22,0 | 23,2 / 22,5 | 20,8 / 20,8 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 2,19 / 2,15 | 2,20 / 2,10 | 2,14 / 2,10 | 2,13 / 2,09 | 1,86 / 1,78 |
|  | Ketten ab 4 Eroberungen | < 5 % | 12 / 7 % | 12 / 8 % | 11 / 7 % | 10 / 8 % | 8 / 5 % |
|  | Höchstes Minengold | 6 | 9 / 9 | 9 / 9 | 9 / 9 | 6 / 6 | 6 / 6 |

„Nachschub du / stärkste Fraktion“ gilt über ein ganzes Gefecht, gemittelt über alle Gefechte ohne Bosse. „Ketten“ ist der Anteil dieser Gefechte, in denen ein Stapel in einem Zug mindestens 4 Gebiete nacheinander erobert.

**Siege gegen den Boss in Gefecht 10** (in Klammern: Zahl der Gefechte)

| Volk | Boss | vorher | Schritt 2 | Schritt 3 | Schritt 4 | `AI_GROWTH` 0,09 |
| --- | --- | --- | --- | --- | --- | --- |
| **Landvolk** | Kriegsherr | 61 (38) / 55 (40) % | 62 (37) / 66 (38) % | 65 (37) / 54 (39) % | 68 (38) / 63 (40) % | 51 (37) / 58 (36) % |
|  | Nebelkönig | 67 (33) / 68 (38) % | 62 (37) / 63 (38) % | 67 (43) / 71 (35) % | 67 (46) / 66 (35) % | 44 (36) / 56 (36) % |
|  | Zwillingskönige | 18 (34) / 15 (39) % | 18 (34) / 15 (40) % | 19 (32) / 23 (39) % | 16 (31) / 24 (41) % | 14 (29) / 14 (28) % |
| **Steinvolk** | Kriegsherr | 73 (41) / 82 (45) % | 81 (42) / 74 (43) % | 77 (47) / 85 (46) % | 76 (46) / 85 (47) % | 74 (42) / 64 (44) % |
|  | Nebelkönig | 73 (49) / 85 (48) % | 71 (45) / 87 (45) % | 80 (49) / 81 (54) % | 76 (45) / 78 (51) % | 64 (44) / 72 (47) % |
|  | Zwillingskönige | 21 (42) / 24 (45) % | 17 (42) / 19 (48) % | 28 (40) / 29 (42) % | 24 (41) / 24 (41) % | 22 (36) / 13 (38) % |
| **Aschenhorde** | Kriegsherr | 95 (42) / 93 (41) % | 95 (42) / 93 (42) % | 93 (41) / 88 (40) % | 95 (42) / 88 (40) % | 85 (40) / 90 (41) % |
|  | Nebelkönig | 95 (42) / 94 (48) % | 88 (43) / 96 (47) % | 90 (48) / 90 (49) % | 89 (47) / 88 (49) % | 84 (37) / 88 (43) % |
|  | Zwillingskönige | 20 (41) / 33 (40) % | 20 (40) / 22 (41) % | 34 (38) / 18 (40) % | 38 (37) / 18 (40) % | 21 (33) / 28 (32) % |

**Was die Zahlen sagen**

- **Die Schritte 2 bis 4 machen das Spiel nicht schwerer.** Fast alle Werte bleiben in der Schwankung, einige steigen leicht. Der gewünschte Gegendruck muss aus Schritt 5 kommen.
- **Schritt 2 wirkt klein, weil Fraktionen selten viel Land halten.** Der Nachschub der stärksten Fraktion steigt in Runde 5 um höchstens 0,7. Das +1 nach einem Ausscheiden änderte daneben fast nichts und ist deshalb weg.
- **Schritt 3 beseitigt die leeren Gebiete, nicht die Siege.** Von Fraktionen erobertes Land mit nur 1 Armee sinkt beim Landvolk von 64 / 59 auf 36 / 32 %, beim Steinvolk von 55 / 50 auf 31 / 28 %, bei der Aschenhorde von 51 / 47 auf 31 / 28 %. Dafür greifen die Fraktionen etwas schwächer an.
- **Zurückziehen ist nicht eingebaut.** Im Versuch verschenkten die Fraktionen damit Land: Das Landvolk verlor 4,5 statt 3,2 Gebiete je Gefecht. Sie versperren den Weg, beim Verstärken und mit ihrer Verschiebung.
- **Schritt 4:** Minen zahlen höchstens 6 statt 9 Gold.

### Vorschlag für die Gegnerstärke (nicht umgesetzt)

**`AI_GROWTH` von 0,03 auf 0,09.** Alle Werte unten sind in Kopien außerhalb des Projekts gemessen, im Code gilt weiter 0,03.

| Volk | | Ziel | heute (0,03) | `AI_GROWTH` 0,05 | 0,07 | **0,09** | 0,12 | 0,18 | `AI_INCOME_MIN` 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Landvolk** | Gefecht 5 erreicht | 60–85 % | 93 / 95 % | 92 / 93 % | 92 / 94 % | 91 / 92 % | 91 / 90 % | 90 / 90 % | 93 / 95 % | 93 / 95 % |
|  | Elite 5 überstanden | 35–60 % | 64 / 62 % | 62 / 60 % | 59 / 62 % | 58 / 57 % | 58 / 55 % | 57 / 55 % | 62 / 62 % | 62 / 62 % |
|  | Boss 10 überstanden | 10–30 % | 32 / 29 % | 27 / 26 % | 21 / 21 % | 20 / 23 % | 16 / 21 % | 11 / 15 % | 28 / 30 % | 25 / 23 % |
|  | Run gewonnen | < 10 % | 4 / 6 % | 2 / 1 % | 1 / 2 % | 1 / 2 % | 0 / 1 % | 0 / 0 % | 2 / 2 % | 1 / 2 % |
|  | Gold Akt 1 | 12–18 | 13,1 / 14,4 | 11,5 / 13,2 | 10,8 / 12,4 | 9,7 / 11,2 | 8,9 / 10,3 | 7,9 / 9,0 | 12,1 / 13,7 | 11,2 / 12,2 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,11 / 1,11 | 1,02 / 1,05 | 0,99 / 1,05 | 0,94 / 0,96 | 0,92 / 0,93 | 0,88 / 0,91 | 1,00 / 1,02 | 0,96 / 1,00 |

Mit 0,09 liegt das Landvolk bei Elite 5, Boss 10 und Siegen im Ziel. Zwei Lücken bleiben:

- **„Gefecht 5 erreicht“ bleibt bei rund 91 %.** Keiner der getesteten Werte bringt es unter 85 %: `AI_INCOME_MIN` greift erst ab Gefecht 5, und `AI_GROWTH` ist in den ersten Gefechten fast wirkungslos. Dafür wäre `AI_INCOME_MIN_START` der Hebel, aber der kostet zu viel Gold (Tabelle unten). Einfacher ist es, das Ziel für Gefecht 5 anzuheben.
- **Das Gold des Landvolks fällt unter 12.** Wer das vermeiden will, nimmt 0,05: Dann liegt Elite 5 mit 62 / 60 % knapp über dem Ziel.

| Volk | | Ziel | nur 0,09 | dazu `AI_INCOME_MIN_START` 3 |
| --- | --- | --- | --- | --- |
| **Landvolk** | Gefecht 5 erreicht | 60–85 % | 91 / 92 % | 84 / 88 % |
|  | Elite 5 überstanden | 35–60 % | 58 / 57 % | 55 / 57 % |
|  | Boss 10 überstanden | 10–30 % | 20 / 23 % | 12 / 13 % |
|  | Run gewonnen | < 10 % | 1 / 2 % | 0 / 0 % |
|  | Gold Akt 1 | 12–18 | 9,7 / 11,2 | 6,0 / 6,6 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 0,94 / 0,96 | 0,60 / 0,60 |

**Steinvolk**, Vorschlag: Grundwert Verteidigung 0 statt 1, der Bergbonus bleibt. Boss 10 und Siege liegen dann im Ziel, Elite 5 bleibt 5 Punkte darüber.

| Volk | | Ziel | nur 0,09 | **Grundwert Verteidigung 0** | Heer 7 | Nachschub 2 | ohne Bergbonus |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Steinvolk** | Gefecht 5 erreicht | 60–85 % | 98 / 96 % | 94 / 95 % | 99 / 99 % | 99 / 99 % | 98 / 97 % |
|  | Elite 5 überstanden | 35–60 % | 69 / 67 % | 65 / 65 % | 68 / 70 % | 68 / 69 % | 68 / 67 % |
|  | Boss 10 überstanden | 10–30 % | 36 / 34 % | 27 / 27 % | 30 / 32 % | 15 / 22 % | 34 / 34 % |
|  | Run gewonnen | < 10 % | 3 / 3 % | 2 / 2 % | 3 / 1 % | 1 / 1 % | 5 / 2 % |
|  | Gold Akt 1 | 12–18 | 15,0 / 15,0 | 12,5 / 12,8 | 12,6 / 13,0 | 8,4 / 9,5 | 14,3 / 14,4 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,02 / 1,02 | 0,98 / 1,00 | 0,97 / 0,93 | 0,69 / 0,70 | 1,01 / 1,01 |
|  | Ketten ab 4 Eroberungen | < 5 % | 2 / 1 % | 2 / 1 % | 1 / 1 % | 1 / 0 % | 2 / 1 % |

**Aschenhorde**, Vorschlag: Nachschub ×1,2 statt ×1,5 (`nachMul`, der Text „+50 % Nachschub“ muss dann mit). Alles außer „Gefecht 5 erreicht“ liegt dann im Ziel, auch der Nachschub gegenüber der stärksten Fraktion.

| Volk | | Ziel | nur 0,09 | ×1,3 | **×1,2** |
| --- | --- | --- | --- | --- | --- |
| **Aschenhorde** | Gefecht 5 erreicht | 60–85 % | 92 / 93 % | 93 / 92 % | 90 / 90 % |
|  | Elite 5 überstanden | 35–60 % | 62 / 65 % | 59 / 59 % | 57 / 58 % |
|  | Boss 10 überstanden | 10–30 % | 38 / 44 % | 35 / 34 % | 29 / 26 % |
|  | Run gewonnen | < 10 % | 2 / 4 % | 2 / 1 % | 1 / 1 % |
|  | Gold Akt 1 | 12–18 | 20,8 / 20,8 | 17,4 / 17,5 | 16,0 / 16,4 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,86 / 1,78 | 1,44 / 1,43 | 1,37 / 1,38 |
|  | Ketten ab 4 Eroberungen | < 5 % | 8 / 5 % | 4 / 2 % | 3 / 2 % |

**Lange Eroberungsketten** sind nur noch bei der Aschenhorde ein Problem (10 / 8 % der Gefechte, mit 0,09 noch 8 / 5 %). Mit Nachschub ×1,2 verschwindet es (3 / 2 %), dann braucht es keine Grenze. Bleibt sie bei ×1,5, wäre eine Möglichkeit: Ein Stapel erobert höchstens 3 Gebiete je Zug. Das ist nicht gemessen und würde angekündigt werden müssen. Die Bots spielen vorsichtiger als ein Mensch, echte Ketten können häufiger sein.

## Messung: Mehr Missionen (Schritte 1 bis 6)

Dezember 2026. `bun scripts/sim.ts --run`, je 200 Seeds, alles freigeschaltet, kein Merkmal, Bot `halter` / Bot `region`. Bei 200 Seeds schwankt ein Wert um etwa ±3 bis 7 Prozentpunkte. „Vorher“ ist der Stand vor diesem Umbau mit denselben Seeds. Beide Bots spielen die neuen Missionen gezielt und nutzen nur, was ein Mensch sieht, auch im Nebel.

| Volk | | Ziel | vorher | **jetzt** | Vorschläge 1 und 2 |
| --- | --- | --- | --- | --- | --- |
| **Landvolk** | Gefecht 5 erreicht | 60–85 % | 93 / 95 % | 93 / 91 % | 93 / 92 % |
|  | Elite 5 überstanden | 35–60 % | 64 / 62 % | 52 / 50 % | 51 / 51 % |
|  | Boss 10 überstanden | 10–30 % | 32 / 29 % | 30 / 26 % | 31 / 26 % |
|  | Run gewonnen | < 10 % | 4 / 6 % | 4 / 5 % | 3 / 4 % |
|  | Gold Akt 1 | 12–18 | 13,1 / 14,4 | 14,3 / 14,6 | 14,6 / 14,6 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,11 / 1,11 | 1,18 / 1,22 | 1,19 / 1,21 |
|  | Ketten ab 4 Eroberungen | < 5 % | 2 / 2 % | 5 / 5 % | 5 / 5 % |
| **Steinvolk** | Gefecht 5 erreicht | 60–85 % | 99 / 98 % | 99 / 98 % | 99 / 99 % |
|  | Elite 5 überstanden | 35–60 % | 72 / 73 % | 63 / 66 % | 64 / 67 % |
|  | Boss 10 überstanden | 10–30 % | 42 / 46 % | 40 / 46 % | 41 / 47 % |
|  | Run gewonnen | < 10 % | 9 / 12 % | 5 / 6 % | 4 / 3 % |
|  | Gold Akt 1 | 12–18 | 17,9 / 18,4 | 17,5 / 18,9 | 17,7 / 19,0 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,18 / 1,18 | 1,24 / 1,26 | 1,24 / 1,26 |
|  | Ketten ab 4 Eroberungen | < 5 % | 4 / 2 % | 8 / 7 % | 8 / 8 % |
| **Aschenhorde** | Gefecht 5 erreicht | 60–85 % | 93 / 95 % | 98 / 95 % | 98 / 97 % |
|  | Elite 5 überstanden | 35–60 % | 67 / 69 % | 72 / 70 % | 75 / 71 % |
|  | Boss 10 überstanden | 10–30 % | 50 / 43 % | 53 / 49 % | 56 / 48 % |
|  | Run gewonnen | < 10 % | 8 / 7 % | 8 / 6 % | 7 / 4 % |
|  | Gold Akt 1 | 12–18 | 23,2 / 22,5 | 23,6 / 23,1 | 23,6 / 24,1 |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 2,13 / 2,09 | 2,18 / 2,15 | 2,15 / 2,19 |
|  | Ketten ab 4 Eroberungen | < 5 % | 10 / 8 % | 18 / 16 % | 18 / 17 % |

- **Landvolk** liegt jetzt bei Elite 5, Boss 10 und Gold im Ziel, vorher lag Elite 5 darüber. „Gefecht 5 erreicht“ bleibt mit gut 90 % zu hoch.
- **Steinvolk und Aschenhorde** sind weiter zu stark, vor allem gegen den Boss in Gefecht 10. Die Vorschläge dazu stehen unter „Gegner halten mit“.
- **Lange Ketten** kommen öfter vor als vorher. Die Bots ziehen für die neuen Missionen mit einem großen Stapel auf ein Ziel zu, vorher verteilten sie sich mehr.

### Angebot, Erfolg und Wert je Mission

Normale Gefechte, ohne Elite. „Angeboten“ ist der Anteil an den Gefechten, ab denen es die Mission gibt. „Wert“ ist Gold plus Waren zum Shop-Preis, der Söldner-Rabatt ist nicht enthalten.

| Mission | angeboten | Erfolg Landvolk | Steinvolk | Aschenhorde | Wert je Versuch Landvolk | Steinvolk | Aschenhorde | Wert bei Erfolg |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Belagerung | 49–50 % | 99 / 98 % | 99 / 99 % | 96 / 95 % | 17,9 / 17,1 | 19,0 / 19,0 | 19,1 / 18,6 | 18–20 |
| Schlüsselorte | 50–51 % | 36 / 38 % | 52 / 54 % | 74 / 78 % | 6,2 / 6,5 | 9,9 / 9,7 | 13,3 / 13,7 | 17–19 |
| Landnahme | 23–24 % | 37 / 35 % | 51 / 54 % | 67 / 64 % | 4,3 / 3,9 | 5,9 / 6,3 | 8,3 / 7,9 | 11–12 |
| Region | 23–25 % | 6 / 27 % | 9 / 35 % | 29 / 49 % | 1,6 / 7,5 | 2,6 / 11,4 | 9,1 / 14,9 | 27–33 |
| Hauptstadtsturm | 25–27 % | 34 / 37 % | 48 / 51 % | 79 / 82 % | 8,7 / 10,0 | 13,6 / 13,5 | 20,4 / 21,7 | 26–28 |
| Blitzkrieg | 25–27 % | 19 / 16 % | 32 / 38 % | 54 / 55 % | 2,0 / 1,7 | 3,5 / 4,1 | 6,0 / 6,0 | 10–11 |
| Karawane | 23–25 % | 68 / 61 % | 74 / 72 % | 77 / 76 % | 5,0 / 4,8 | 5,5 / 6,1 | 8,2 / 7,6 | 7–11 |

- **Region:** Sie muss jetzt verdient werden. Seit vorher ist der Erfolg kaum gefallen (Landvolk 8 / 22 % → 6 / 27 %, Steinvolk 12 / 34 % → 8 / 35 %, Aschenhorde 22 / 42 % → 29 / 49 %; Anteile über alle Gefechte samt Elite), das geschenkte Relikt gibt es nicht mehr.
- **Söldner-Rabatt des Blitzkriegs:** bringt im nächsten Gefecht im Schnitt 2 bis 4,5 Gold.
- **Modifikatoren** ändern den Erfolg der Bots kaum. Nebel, Winter und Reiche Ernte liegen meist innerhalb von 10 Prozentpunkten um den Wert ohne Modifikator. Nebel trifft die Bots nicht, weil sie ohnehin nur auf Nachbarn schauen; einen Menschen trifft er stärker.

### Elitegefechte

Erfolg in den Elitegefechten 5 und 15, in Klammern die Zahl der Versuche. Der Bot nimmt dort die Belagerung, wenn sie angeboten wird, sonst die Mission mit weniger Kronen.

| Mission | Landvolk | Steinvolk | Aschenhorde |
| --- | --- | --- | --- |
| Belagerung | 95 % (101) / 91 % (105) | 98 % (113) / 98 % (118) | 94 % (126) / 92 % (119) |
| Schlüsselorte | 15 % (116) / 16 % (112) | 22 % (134) / 26 % (137) | 46 % (129) / 50 % (121) |
| Hauptstadtsturm | 43 % (7) / 0 % (3) | 11 % (9) / 50 % (10) | 83 % (6) / 69 % (13) |

**Das ist das wichtigste Ergebnis:** Ob ein Run das Elitegefecht übersteht, hängt fast nur davon ab, welche ruhige Mission angeboten wird. Mit der Belagerung ist es fast sicher, mit Schlüsselorten übersteht es das Landvolk nur in etwa jedem siebten Versuch. Der Durchschnitt liegt im Ziel, aber das Los entscheidet, nicht das Spiel.

### Schwierigkeit in Kronen

Die Schwellen der vier neuen Missionen (`KRONEN_AB`) sind nach den Erfolgsquoten gesetzt, das ändert nur die Anzeige. Bot `halter`, alle drei Völker, Gefechte 1 bis 14, ohne Shop:

| Mission | 1 Krone | 2 Kronen | 3 Kronen |
| --- | --- | --- | --- |
| Hauptstadtsturm | 49 % | 18 % | 6 % |
| Blitzkrieg | 34 % | 28 % | 2 % |
| Karawane | 70 % | 41 % | 19 % |
| Schlüsselorte | 36 % | 23 % | 5 % |

### Vorschläge, nicht umgesetzt

1. **Karawane lohnt sich zu wenig:** Sie gelingt oft, bringt aber nur 7 bis 11 Gold. Mit `KARAWANE_GOLD` 1 → 2 und `KARAWANE_GOLD_MAX` 12 → 20 sind es 13 bis 18. Die Run-Ziele ändern sich kaum (Spalte „Vorschläge 1 und 2“; dort war auch `STURM_PER_N` 1,5 eingestellt, siehe 4).
2. **Blitzkrieg ist für Landvolk zu schwer und zu billig:** Mit `BLITZ_ZIEL` 5 → 4 steigt der Erfolg beim Landvolk von 19 / 16 auf 31 / 27 %, beim Steinvolk von 32 / 38 auf 45 / 52 %.
3. **Elite und Belagerung:** Die Belagerung ist fast geschenkt und bringt trotzdem 17 bis 20 Gold an Wert. Zwei Wege sind gemessen und lösen es nicht:
   - In Elitegefechten immer die Belagerung anbieten: Elite 5 steigt auf 85 bis 99 %, Boss 10 auf 41 bis 70 %. Viel zu leicht.
   - `SIEGE_INCOME` 1,25 → 1,75: Die Belagerung gelingt in normalen Gefechten weiter in 93 bis 99 %.

   Offen und nicht gemessen: in Elitegefechten 4 statt 5 Punkte für die Schlüsselorte, und eine Belagerung, bei der auch die Nachbargebiete der Hauptstadt zählen.
4. **Hauptstadtsturm so lassen:** `STURM_PER_N` 1 → 1,5 bremst die Aschenhorde kaum (79 / 82 → 71 / 72 %), trifft aber Landvolk (34 / 37 → 26 / 24 %) und Steinvolk (48 / 51 → 29 / 33 %) hart.

## Messung: Faire Starts und früher Sieg

Januar 2027. `bun scripts/sim.ts --run`, je 200 Seeds, alles freigeschaltet, kein Merkmal, Bot `halter` / Bot `region`. Bei 200 Seeds schwankt ein Wert um etwa ±3 bis 7 Prozentpunkte. „Vorher“ ist der Stand vor diesem Umbau mit denselben Seeds. Im Endstand fahren die Bots einen frühen Sieg sofort ein; die letzte Spalte (`--pluendern`) spielt immer bis zum Zuglimit weiter.

| Volk | | Ziel | vorher | faire Starts | + Orte, letzte Fraktion | **Endstand** | weiter plündern |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Landvolk** | Gefecht 5 erreicht | 60–85 % | 93 / 91 % | 96 / 92 % | 95 / 92 % | 94 / 92 % | 95 / 93 % |
|  | Elite 5 überstanden | 35–60 % | 52 / 50 % | 57 / 52 % | 54 / 54 % | 55 / 52 % | 55 / 54 % |
|  | Boss 10 überstanden | 10–30 % | 30 / 26 % | 34 / 30 % | 31 / 29 % | 31 / 28 % | 33 / 27 % |
|  | Run gewonnen | < 10 % | 4 / 5 % | 3 / 2 % | 2 / 4 % | 2 / 1 % | 1 / 3 % |
|  | Gold Akt 1 | 12–18 | 14,3 / 14,6 | 14,7 / 14,5 | 14,2 / 15,0 | 14,3 / 14,6 | 14,4 / 15,0 |
|  | Angriffe auf dich je Gefecht |  | 5,7 / 5,6 | 5,7 / 5,4 | 5,5 / 5,6 | 4,8 / 4,9 | 5,5 / 5,6 |
|  | Gefechte mit Ausfall in Runde 1 | 0 | 1,7 / 1,6 % | 0,5 / 0,4 % | 0,3 / 0,4 % | 0,5 / 0,3 % | 0,2 / 0,4 % |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,18 / 1,22 | 1,15 / 1,17 | 1,17 / 1,19 | 1,17 / 1,18 | 1,14 / 1,16 |
| **Steinvolk** | Gefecht 5 erreicht | 60–85 % | 99 / 98 % | 99 / 99 % | 99 / 98 % | 99 / 99 % | 99 / 98 % |
|  | Elite 5 überstanden | 35–60 % | 63 / 66 % | 63 / 65 % | 61 / 66 % | 58 / 62 % | 60 / 66 % |
|  | Boss 10 überstanden | 10–30 % | 40 / 46 % | 43 / 45 % | 38 / 44 % | 38 / 41 % | 40 / 43 % |
|  | Run gewonnen | < 10 % | 5 / 6 % | 3 / 6 % | 6 / 7 % | 6 / 6 % | 6 / 7 % |
|  | Gold Akt 1 | 12–18 | 17,5 / 18,9 | 18,0 / 19,1 | 17,6 / 18,7 | 17,3 / 18,4 | 17,5 / 18,1 |
|  | Angriffe auf dich je Gefecht |  | 5,7 / 5,6 | 5,7 / 5,7 | 5,6 / 5,8 | 4,7 / 4,8 | 5,7 / 5,7 |
|  | Gefechte mit Ausfall in Runde 1 | 0 | 2,1 / 2,7 % | 0,5 / 0,8 % | 0,4 / 0,5 % | 0,6 / 0,6 % | 0,6 / 0,3 % |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,24 / 1,26 | 1,23 / 1,26 | 1,23 / 1,24 | 1,22 / 1,23 | 1,16 / 1,18 |
| **Aschenhorde** | Gefecht 5 erreicht | 60–85 % | 98 / 95 % | 98 / 98 % | 96 / 97 % | 97 / 97 % | 95 / 96 % |
|  | Elite 5 überstanden | 35–60 % | 72 / 70 % | 75 / 74 % | 68 / 71 % | 71 / 73 % | 72 / 74 % |
|  | Boss 10 überstanden | 10–30 % | 53 / 49 % | 62 / 52 % | 50 / 49 % | 54 / 51 % | 53 / 52 % |
|  | Run gewonnen | < 10 % | 8 / 6 % | 8 / 6 % | 8 / 5 % | 12 / 8 % | 8 / 9 % |
|  | Gold Akt 1 | 12–18 | 23,6 / 23,1 | 23,9 / 23,8 | 23,4 / 23,4 | 22,3 / 22,3 | 22,7 / 23,2 |
|  | Angriffe auf dich je Gefecht |  | 7,6 / 7,3 | 7,9 / 7,3 | 7,5 / 7,3 | 6,2 / 5,9 | 7,8 / 7,7 |
|  | Gefechte mit Ausfall in Runde 1 | 0 | 4,8 / 4,5 % | 2,2 / 2,8 % | 1,5 / 2,4 % | 1,9 / 2,2 % | 1,9 / 2,3 % |
|  | Nachschub du / stärkste Fraktion | ≤ 1,5 | 2,18 / 2,15 | 2,10 / 2,15 | 2,15 / 2,15 | 2,03 / 2,08 | 1,98 / 1,98 |

- **Die Run-Ziele verschieben sich kaum.** Die Unterschiede zwischen „vorher“ und Endstand liegen in der Schwankung. Erwartet war, dass die faireren Starts den Feldzug schwerer machen; das zeigt sich nicht.
- **Ausfälle in Runde 1** gehen auf ein Fünftel bis die Hälfte zurück, aber **nicht auf 0**. Übrig sind Ketten von 3 bis 5 Eroberungen in einem Zug, meist mit der Aschenhorde, manchmal nimmt auch eine andere Fraktion das letzte Gebiet.
- **Weniger Angriffe im Endstand** kommen daher, dass Gefechte nach einem frühen Sieg sofort enden. Wer weiter plündert, wird so oft angegriffen wie vorher.
- **Weiter plündern lohnt sich für die Bots kaum:** höchstens 0,9 Gold mehr in Akt 1, bei gleicher Überlebensquote.

### Kartenprüfung

`tests/aufstellung1–4.test.ts` prüfen 560 Karten (Gefechte 1–20 mit Bossen, drei Völker, normales und um 40 größeres Heer). Alle Regeln halten. 32 Karten (5,7 %) brauchten einen neuen Entwurf, `KARTEN_MAX` = 20 wird nie erreicht. Ohne die neue Auswahl verletzten 29 % der Karten mindestens eine Regel. Mit vierfach gebremster CPU dauert eine Karte meist 0,5 bis 0,9 Sekunden, zwei von zwölf 1,3 bis 1,4 Sekunden.

### Vorschlag, nicht umgesetzt

**Kein Ausfall in Runde 1:** Das letzte Gebiet einer Fraktion lässt sich in Runde 1 nicht angreifen, auf der Karte sichtbar markiert. Nur damit wird der Wert sicher 0; mehr Armeen oder Gebiete zum Start machen ihn bloß seltener.

## Messung: Nützliche Angebote

Januar 2027. `bun scripts/sim.ts --run`, je 200 Seeds, alles freigeschaltet, kein Merkmal, Bot `halter` / Bot `region`. „Vorher“ ist der Stand nach „Mehr Missionen“ mit denselben Seeds. Shop, Beförderung und Belohnungen bieten nichts doppelt und nichts Nutzloses mehr an. Faire Starts und früher Sieg sind hier nicht enthalten, sie sind getrennt gemessen.

| | Ziel | Landvolk vorher → jetzt | Steinvolk vorher → jetzt | Aschenhorde vorher → jetzt |
| --- | --- | --- | --- | --- |
| Gefecht 5 erreicht | 60–85 % | 93 / 91 → 93 / 90 % | 99 / 98 → 100 / 98 % | 98 / 95 → 98 / 96 % |
| Elite 5 überstanden | 35–60 % | 52 / 50 → 49 / 47 % | 63 / 66 → 62 / 65 % | 72 / 70 → 73 / 68 % |
| Boss 10 überstanden | 10–30 % | 30 / 26 → 31 / 27 % | 40 / 46 → 40 / 44 % | 53 / 49 → 53 / 47 % |
| Run gewonnen | < 10 % | 4 / 5 → 5 / 3 % | 5 / 6 → 5 / 7 % | 8 / 6 → 12 / 6 % |
| Gold Akt 1 | 12–18 | 14,3 / 14,6 → 14,9 / 15,0 | 17,5 / 18,9 → 17,8 / 19,3 | 23,6 / 23,1 → 24,2 / 24,4 |
| Nachschub du / stärkste Fraktion | ≤ 1,5 | 1,18 / 1,22 → 1,19 / 1,22 | 1,24 / 1,26 → 1,26 / 1,27 | 2,18 / 2,15 → 2,21 / 2,18 |

- **Die Run-Ziele ändern sich nicht messbar.** Alle Unterschiede liegen in der Schwankung. Der Filter greift selten: In ausgelosten Ständen wären sonst etwa 2 % der Angebote nutzlos gewesen.
- **Ausnahmen:** In 2.000 ausgelosten Shops kam mit allem freigeschaltet kein nutzloses Angebot mehr, mit neuem Profil in 0,1 % der Angebote. Dass in einer Seltenheit alles schon daliegt und die nächste nachrückt, kann mit allem freigeschaltet in höchstens 0,2 % der Shops vorkommen, mit neuem Profil in höchstens 3 %. Dort gibt es nur zwei epische Relikte.

## Spätere Pakete (nicht Teil dieses Auftrags)

Reihenfolge: Erst Paket 1 umsetzen und einige Runs testen, bis es sich wirklich schwer anfühlt. Danach kommen die Missionen (Paket 2), weil sie das Spiel schwerer machen. Neue Relikte (Paket 3) kommen zuletzt, sonst wird das Spiel nur noch leichter.

### Paket 2: Missionen mit steigenden Zielen

> **Teilweise ersetzt (Dezember 2026).** Hauptstadtsturm, Blitzkrieg, Karawane, Schlüsselorte, die Auswahl und die Modifikatoren Nebel, Winter und Reiche Ernte sind umgesetzt, mit anderen Zahlen als in diesem Entwurf: Besatzung 4 + Gefecht statt 8 + 3·n, eigener Pool und eigene Chancen. Es gilt „Stand im Prototyp“ in [kronenfeldzug.md](kronenfeldzug.md), gemessen unter „Mehr Missionen“ oben. Offen bleiben Thronsturz, Ausbruch, Vorhut, Sturmflut und Hungersnot.

Jede Mission hat ein Ziel, das mit der Gefechtsnummer wächst. Das ersetzt die steigende Punktzahl aus Balatro. Das Ziel steht vor der Wahl als Zahl da, z. B. „Hauptstadt von Haus Vorrn: 23 Armeen“.

**Feindliche Hauptstädte.** Jede KI-Fraktion bekommt eine Hauptstadt mit Kronen-Symbol und +1 Verteidigung, wie deine. Ihre Besatzung wächst mit dem Gefecht: Startwert 8 + 3·n Armeen, also 23 in Gefecht 5 und 38 in Gefecht 10. Um dort durchzukommen, braucht man einen passenden Build. Fällt eine feindliche Hauptstadt, verliert diese Fraktion die Hälfte ihres Nachschubs.

| Mission | Ziel | Was wächst | Belohnung |
| --- | --- | --- | --- |
| Halten (gibt es) | Hauptstadt bis zum Zuglimit halten | Wellen und Unruhe | wenig Gold |
| Landnahme (gibt es) | am Ende mindestens X Gebiete | X steigt mit dem Gefecht | viel Gold |
| Region (gibt es) | eine Bonus-Region komplett besitzen | Besatzung der Region | seltenes Relikt |
| Hauptstadtsturm (neu) | die Hauptstadt einer bestimmten Fraktion einnehmen | Besatzung der Hauptstadt | episches Angebot im Shop |
| Thronsturz (neu) | alle feindlichen Hauptstädte einnehmen | Zahl der Fraktionen und Besatzung | Relikt nach Wahl aus drei |
| Blitzkrieg (neu) | eine Landnahme schon nach 3 statt 5 Zügen erfüllen | Zahl der Gebiete | doppelter Missionsbonus |
| Karawane (Konzept) | einen Stapel quer über die Karte bis zu einem Zielgebiet bringen; die Gegner versuchen ihn abzufangen | Entfernung und Gegner unterwegs | Gold je ankommender Armee |
| Ausbruch (Konzept) | du startest eingekesselt in der Kartenmitte und musst mit möglichst vielen Armeen den Kartenrand erreichen | Zahl der Armeen, die ankommen müssen | Bonus-Beförderung |

**Feste Struktur, zufälliger Inhalt**, wie bei Balatro. Der Ablauf eines Akts steht fest: vier normale Gefechte, Elite, vier normale Gefechte, Boss. Zufällig ist nur, welche Missionen, Modifikatoren und Bosse kommen. So ist jeder Run anders, aber man kann planen und auf etwas hinbauen.

- **Zwei zur Wahl:** Vor jedem normalen Gefecht werden zwei verschiedene Missionen aus dem aktuellen Pool gezogen. Eine davon stammt immer aus dem Grundpool (Halten, Landnahme, Region), damit ein Build nie in eine unpassende Mission gezwungen wird.
- **Pool wächst:** Gefecht 1–4 Halten, Landnahme, Region, Hauptstadtsturm. Ab Gefecht 6 kommen Karawane und Blitzkrieg dazu, ab Gefecht 11 Thronsturz und Ausbruch.
- **Elite und Boss** bleiben an festen Stellen (5, 10, 15, 20) und haben eine Pflichtmission (Paket 1, Problem 5). Welche Elite-Mission und welcher Boss kommt, wird ausgelost und vorab angezeigt.

**Gefechtsmodifikatoren** wie die Boss-Blinds in Balatro. Sie greifen den Build an statt nur die Zahlen: Eine dichte Grenze hilft nichts, wenn man nicht weiß, wo der Angriff kommt. Jede angebotene Mission kann zufällig einen Modifikator tragen, sichtbar vor der Wahl. Chance: 25 % ab Gefecht 2, 50 % ab Gefecht 8, immer ab Gefecht 14.

- **Nebel:** feindliche Armeen sind nur neben eigenen Gebieten sichtbar.
- **Winter:** Verschieben nur 1 Gebiet weit.
- **Vorhut:** die Gegner ziehen in jeder Runde vor dir.
- **Sturmflut:** doppelt so viele Landepunkte für Wellen.
- **Hungersnot:** −2 Nachschub pro Zug.

### Paket 3: Relikte (Entscheidungen bisher)

- **Reliktleiste mit 5 Plätzen**, sichtbar im Gefecht und im Shop, jedes Relikt mit Name, Stufe und Wirkung. Bisher stehen Relikte nur als Namen unter „Heer ansehen“.
- **Verkaufen wie in Balatro:** Jedes Relikt lässt sich für den halben Kaufpreis verkaufen. Ist die Leiste voll, muss man vor dem Kauf oder bei einer Belohnung (Region, Elite) eins verkaufen oder auf das neue verzichten.
- **Aufleveln wie in Vampire Survivors:** Kauft man ein Relikt, das man schon hat, steigt es eine Stufe und braucht keinen zweiten Platz. Bisher landen Doppelte einfach mehrfach in der Liste. Höchststufe vorerst 3.
- **Neue Art von Relikten wie Balatro-Joker:** statt flacher Werte-Boni Bedingungen, Wachstum und klare Haken, z. B. „+1 Angriff pro komplett gehaltener Region“, „wird mit jeder Eroberung dauerhaft stärker“, „doppelter Nachschub, aber die Hauptstadt verliert ihre Befestigung“.

#### Entwurf: neue Relikte

Vierzehn Relikte in vier Spielstilen. Jedes hat eine Bedingung oder wächst; ab „Selten“ hat jedes einen Haken. Die Werte gelten für Stufe 1 / 2 / 3.

| Relikt | Spielstil | Seltenheit | Wirkung (Stufe 1 / 2 / 3) | Haken |
| --- | --- | --- | --- | --- |
| Kriegshorn | Angriff | Gewöhnlich | dein erster Angriff in jedem Zug: +1 / +2 / +3 Angriff | – |
| Blutrausch | Angriff | Selten | +1 Angriff pro Eroberung in diesem Zug, höchstens 2 / 3 / 4 | −1 Verteidigung |
| Trophäenwand | Angriff | Episch | wächst: dauerhaft +1 Angriff je 10 / 7 / 5 Eroberungen im Run | Startarmee −2 |
| Kriegsrausch | Angriff | Legendär | Angreifen auch nach dem Verschieben erlaubt; Stufe 2/3: zweimal verschieben | Unruhe bricht doppelt so oft aus |
| Wehrturm | Verteidigung | Gewöhnlich | Gebiete mit mindestens 5 / 4 / 3 Armeen: +1 Verteidigung | – |
| Bergfeste | Verteidigung | Selten | Berggebiete +1 / +2 / +3 Verteidigung | Flachland −1 Verteidigung |
| Eiserne Krone | Verteidigung | Episch | Hauptstadt +2 / +3 / +4 Verteidigung, +1 Nachschub direkt in die Hauptstadt | Bewegung −1 |
| Landvogt | Land | Gewöhnlich | Unruhe braucht 1 / 1 / 2 Armeen weniger zum Niederschlagen; Stufe 2: dauert 1 Runde kürzer | – |
| Grundbuch | Land | Selten | am Gefechtsende +1 / +2 / +3 Gold pro gehaltenem Gebiet | Beute pro Eroberung −1 |
| Banner der Regionen | Land | Episch | +1 Angriff pro komplett gehaltener Region; Regionsbonus +0 / +1 / +2 | Heer −2 |
| Kopfgeld | Wirtschaft | Gewöhnlich | +2 / +3 / +4 Gold pro zurückgeschlagener Welle oder erobertem Hordengebiet | – |
| Schatzkammer | Wirtschaft | Selten | wächst mit Sparen: +1 Angriff je 15 / 12 / 10 Gold, die du ins Gefecht mitnimmst | Nachschub −1 |
| Söldnervertrag | Wirtschaft | Episch | einmal pro Zug Gold in Armeen tauschen: 3 / 2 / 2 Gold je Armee, höchstens 3 / 4 / 5 | Steuern −2 |
| Blutpakt (gibt es schon) | Masse | Legendär | doppelter / 2,5-facher / dreifacher Nachschub | halbes Heer, Hauptstadt ohne Befestigung |

Passt zu den Völkern: Steinvolk zu Bergfeste, Wehrturm und Eiserne Krone. Landvolk zu Grundbuch, Landvogt und Banner der Regionen. Steppenreiter (später) zu Kriegsrausch und Blutrausch.

Bestehende Relikte: Die vier gewöhnlichen Werte-Relikte (Kriegstrommel, Rekrutenliste, Steuerbuch, Glücksmünze) bleiben als einfache Grundauswahl. Die übrigen sieben werden durch diese Liste ersetzt oder umgebaut, damit der Pool überschaubar bleibt.

### Weitere Pakete

- **Meta-Fortschritt:** Völker werden über Runs freigeschaltet, etwa durch Erfolge wie „Besiege den ersten Boss mit dem Steinvolk“. Dazu ein Kodex mit allem, was man schon gefunden hat.
- **Builds wie in Brotato:** Volk, Relikte und Generäle sollen sich gegenseitig verstärken. Jedes Volk legt bestimmte Relikte nahe, die erst zusammen richtig wirken.
- **Mehr Bosse, die eine Grundregel brechen:** aus dem Konzept z. B. Nebelkönig (Nebel), Drache, Brutmutter; dazu Ideen wie „der Boss zieht zweimal pro Runde“.
- **Nebenziele:** z. B. „Verliere kein Gebiet“ für Extra-Gold.
- **Mehr Völker:** zuerst Aschenhorde, Totenschwur und Küstenfahrer, weil sie die Grundregeln am stärksten verändern.
- **Endlos-Modus:** Wer Gefecht 20 schafft, darf weiterspielen, mit immer härteren Gefechten, bis er verliert, wie in Balatro nach Ante 8. Der normale Run bleibt das klare Ziel; der Endlos-Modus ist die Bühne für überstarke Builds und eine Bestenliste.
