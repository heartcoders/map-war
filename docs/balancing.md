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

## Spätere Pakete (nicht Teil dieses Auftrags)

Reihenfolge: Erst Paket 1 umsetzen und einige Runs testen, bis es sich wirklich schwer anfühlt. Danach kommen die Missionen (Paket 2), weil sie das Spiel schwerer machen. Neue Relikte (Paket 3) kommen zuletzt, sonst wird das Spiel nur noch leichter.

### Paket 2: Missionen mit steigenden Zielen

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
| Eiserne Krone | Verteidigung | Episch | Hauptstadt +2 / +3 / +4 Verteidigung, +1 Nachschub direkt in die Hauptstadt | Beweglichkeit −1 |
| Landvogt | Land | Gewöhnlich | Unruhe braucht 1 / 1 / 2 Armeen weniger zum Niederschlagen; Stufe 2: dauert 1 Runde kürzer | – |
| Grundbuch | Land | Selten | am Gefechtsende +1 / +2 / +3 Gold pro gehaltenem Gebiet | Beute pro Eroberung −1 |
| Banner der Regionen | Land | Episch | +1 Angriff pro komplett gehaltener Region; Regionsbonus +0 / +1 / +2 | Heeresgröße −2 |
| Kopfgeld | Wirtschaft | Gewöhnlich | +2 / +3 / +4 Gold pro zurückgeschlagener Welle oder erobertem Hordengebiet | – |
| Schatzkammer | Wirtschaft | Selten | wächst mit Sparen: +1 Angriff je 15 / 12 / 10 Gold, die du ins Gefecht mitnimmst | Nachschub −1 |
| Söldnervertrag | Wirtschaft | Episch | einmal pro Zug Gold in Armeen tauschen: 3 / 2 / 2 Gold je Armee, höchstens 3 / 4 / 5 | Steuern −2 |
| Blutpakt (gibt es schon) | Masse | Legendär | doppelter / 2,5-facher / dreifacher Nachschub | halbe Heeresgröße, Hauptstadt ohne Befestigung |

Passt zu den Völkern: Steinvolk zu Bergfeste, Wehrturm und Eiserne Krone. Landvolk zu Grundbuch, Landvogt und Banner der Regionen. Steppenreiter (später) zu Kriegsrausch und Blutrausch.

Bestehende Relikte: Die vier gewöhnlichen Werte-Relikte (Kriegstrommel, Rekrutenliste, Steuerbuch, Glücksmünze) bleiben als einfache Grundauswahl. Die übrigen sieben werden durch diese Liste ersetzt oder umgebaut, damit der Pool überschaubar bleibt.

### Weitere Pakete

- **Meta-Fortschritt:** Völker werden über Runs freigeschaltet, etwa durch Erfolge wie „Besiege den ersten Boss mit dem Steinvolk“. Dazu ein Kodex mit allem, was man schon gefunden hat.
- **Builds wie in Brotato:** Volk, Relikte und Generäle sollen sich gegenseitig verstärken. Jedes Volk legt bestimmte Relikte nahe, die erst zusammen richtig wirken.
- **Mehr Bosse, die eine Grundregel brechen:** aus dem Konzept z. B. Nebelkönig (Nebel), Drache, Brutmutter; dazu Ideen wie „der Boss zieht zweimal pro Runde“.
- **Nebenziele:** z. B. „Verliere kein Gebiet“ für Extra-Gold.
- **Mehr Völker:** zuerst Aschenhorde, Totenschwur und Küstenfahrer, weil sie die Grundregeln am stärksten verändern.
- **Endlos-Modus:** Wer Gefecht 20 schafft, darf weiterspielen, mit immer härteren Gefechten, bis er verliert, wie in Balatro nach Ante 8. Der normale Run bleibt das klare Ziel; der Endlos-Modus ist die Bühne für überstarke Builds und eine Bestenliste.
