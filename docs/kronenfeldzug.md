# Kronenfeldzug – Konzept für ein Risiko-Roguelite

20. Dez. 2026 · Philipp

> Stand der Umsetzung: siehe [Stand im Prototyp](#stand-im-prototyp) am Ende.

## Vision und Kern-Loop

Kronenfeldzug ist ein Risiko-Roguelite fürs Handy: Ein Run besteht aus 20 kurzen Gefechten auf immer neuen Karten. Zwischen den Gefechten baust du dein Heer wie in Brotato über Beförderungen und einen Shop aus.

Der Kern-Loop in einem Satz: **Gefecht überleben und Gold erbeuten, Beförderung wählen, im Shop einkaufen, nächstes, härteres Gefecht.**

## Design-Säulen

- **Kurz statt endlos:** Ein Gefecht dauert 2–3 Minuten (etwa 5 Züge). Ein ganzer Run dauert unter einer Stunde.
- **Build statt Würfelglück:** Was über Sieg und Niederlage entscheidet, sind deine Generäle, Relikte und Werte. Die Würfel sorgen nur für Spannung.
- **Jede Karte neu:** Weil jedes Gefecht auf einer frischen Karte beginnt, gibt es keinen Schneeball-Effekt wie im klassischen Risiko. Stärke wächst nur über den Build.
- **Völker mit klaren Trade-offs:** Jedes Volk kann etwas sehr gut und etwas sehr schlecht. Das zwingt zu unterschiedlichen Builds.
- **Eigene Welt:** Eigenes Fantasy-Setting ohne Tolkien-Namen, damit das Spiel veröffentlicht werden kann.

## Run-Struktur

Ein Run hat 20 Gefechte, und jedes Gefecht entspricht einer Welle in Brotato. Nach jedem Gefecht folgen immer Beförderung und Shop, danach wird es härter.

```
Missionswahl → Gefecht → Beförderung → Shop → nächstes Gefecht
```

| Gefecht | Besonderheit |
| --- | --- |
| 1–4 | normale Gefechte, 1 KI-Fraktion |
| 5 | Elitegegner mit eigener Belohnung |
| 6–9 | normale Gefechte, 2 KI-Fraktionen |
| 10 | Zwischenboss, keine Missionswahl |
| 11–14 | normale Gefechte |
| 15 | Elitegegner mit eigener Belohnung |
| 16–19 | normale Gefechte |
| 20 | Endboss, keine Missionswahl |

## Beförderung (Level-up)

Nach jedem Gefecht wählst du 1 von 4 zufälligen Werte-Verbesserungen. Die Werte sind:

- **Heer:** Armeen beim Start eines Gefechts
- **Nachschub:** Armeen pro Zug
- **Angriff und Verteidigung:** Bonus auf die Würfel
- **Bewegung:** wie weit du verschieben darfst
- **Glück:** bessere Shop-Angebote und Neuwürfe
- **Steuern:** Gold zu Beginn jedes Gefechts

## Gefechtsregeln auf der Karte

Ein Gefecht ist ein Risiko-Spiel im Kleinformat mit Zuglimit: Du musst deine Hauptstadt bis zum letzten Zug halten und dabei die Mission erfüllen. Das Zuglimit übernimmt die Rolle des Wellen-Timers aus Brotato. Bossgefechte haben kein Zuglimit, dort endet das Gefecht mit dem Fall des Throns.

### Karte

- 12–20 Gebiete, zufällig erzeugt, in 2–3 Regionen mit kleinem Bonus.
- Du startest mit deiner Hauptstadt und 2–3 Gebieten. Die Startarmee hängt vom Wert Heer ab.
- Gegner sind 1–2 KI-Fraktionen. Zusätzlich tauchen jeden Zug neue Feinde an den Kartenrändern auf, wie die Monsterwellen in Brotato.

### Ablauf eines Zuges (wie im klassischen Risiko)

1. **Verstärken:** Nachschub setzen, Befehlskarten spielen.
2. **Angreifen:** beliebig oft, Würfel 3 gegen 2.
3. **Verschieben:** einmal Armeen zwischen verbundenen Gebieten bewegen.

### Würfel und Werte

- Grundlage sind die Risiko-Würfel. Deine Werte und Generäle verändern sie gezielt, z. B. +1 auf den höchsten Würfel oder ein Neuwurf pro Kampf.
- Jedes gehaltene Gebiet bringt am Zugende Gold. Jede Eroberung bringt zusätzlich Beute.

### Sieg und Niederlage

- **Sieg:** Das Zuglimit (Standard 5 Züge) ist erreicht, deine Hauptstadt steht und die Mission ist erfüllt. Gegen einen Boss gewinnst du sofort, wenn du seinen Thron eroberst.
- **Teilerfolg:** Die Hauptstadt steht, aber die Mission ist nicht erfüllt. Du kommst weiter, bekommst aber weniger Gold.
- **Niederlage:** Deine Hauptstadt fällt. Dann ist der Run vorbei.

## Shop und Wirtschaft

Nach jedem Gefecht öffnet der Shop mit 4 zufälligen Angeboten. Gold ist die einzige Währung, und was du nicht ausgibst, nimmst du ins nächste Gefecht mit.

### Regeln wie in Brotato

- **Neu würfeln:** Das erste Neuwürfeln kostet wenig, jedes weitere im selben Shop wird teurer.
- **Sperren:** Ein Angebot lässt sich sperren und bleibt dann für den nächsten Shop liegen.
- **Preise steigen:** Mit jedem Gefecht werden alle Angebote etwas teurer.
- **Zusammenlegen:** Zwei gleiche Generäle derselben Stufe werden zu einem General der nächsten Stufe.

### Seltenheitsstufen

| Stufe | Ab Gefecht | Wirkung |
| --- | --- | --- |
| Gewöhnlich | 1 | kleiner, sicherer Bonus |
| Selten | 3 | Bonus mit leichtem Nachteil |
| Episch | 8 | starker Effekt, verändert den Build |
| Legendär | 12 | baut den Run um, mit klarem Preis |

Der Wert Glück erhöht die Chance auf höhere Stufen.

### Woher das Gold kommt

- Gehaltene Gebiete am Zugende (planbar).
- Eroberungen als Beute (riskant, aber lohnend).
- Missionsbonus am Ende des Gefechts.
- Der Wert Steuern gibt Gold zu Beginn jedes Gefechts, so wie Harvesting in Brotato.

## Völker

Völker sind die Charaktere aus Brotato: Jedes hat eine große Stärke, eine spürbare Schwäche und einen Spielstil, der sich deutlich von den anderen unterscheidet. Zu Beginn sind 2 Völker spielbar, die übrigen schaltest du frei.

| Volk | Stärke | Schwäche | Spielstil |
| --- | --- | --- | --- |
| Landvolk | +1 Auswahl bei jeder Beförderung | alle Werte leicht unter Durchschnitt | Allrounder, Einstieg |
| Steinvolk | +1 Verteidigung, in Bergen noch +1 | Verschieben nur 1 Gebiet weit | Igel: halten, kontern |
| Steppenreiter | Angriff nach Verschieben erlaubt, +1 Angriff im Flachland | −1 Verteidigung überall | schnelle Vorstöße |
| Aschenhorde | +50 % Nachschub | Verteidiger würfeln mit nur 1 Würfel | Masse, Druck, Verluste egal |
| Hainhüter | jede Armee zählt im Wald doppelt | −50 % Nachschub | wenige, starke Stapel |
| Silberbund | +30 % Gold, Söldner 50 % billiger | −1 Angriff mit eigenen Armeen | Wirtschaft, Söldner-Builds |
| Totenschwur | besiegte Gegner werden zu eigenen Armeen | kein normaler Nachschub | Schneeball innerhalb des Gefechts |
| Küstenfahrer | Angriffe über Seewege, Küste +1 Verteidigung | Binnengebiete −1 Verteidigung | Inselspringen, Flanken |

## Missionstypen

Vor jedem normalen Gefecht wählst du eine von 2 angebotenen Missionen. So entscheidest du selbst zwischen sicherem Gold und hohem Risiko. Die Hauptstadt muss bei jeder Mission stehen bleiben.

| Mission | Ziel | Extra-Belohnung |
| --- | --- | --- |
| Belagerung | Hauptstadt bis zum Zuglimit gegen stärkere Angriffe halten | Gold und eine Befehlskarte |
| Landnahme | am Ende mindestens X Gebiete besitzen | viel Gold |
| Region | eine Bonus-Region am Ende komplett besitzen | seltenes Relikt |
| Schlüsselorte | zwei markierte Orte halten und dort 5 Punkte sammeln | ein zufälliger Bau |
| Hauptstadtsturm | die markierte Hauptstadt einer Fraktion erobern | einer von 2 Generälen |
| Blitzkrieg | schon nach Runde 3 X Gebiete besitzen | Gold und billigere Söldner im nächsten Gefecht |
| Karawane | die Karawane quer über die Karte bringen | Gold je ankommender Armee |
| Königsmord (Idee) | den gegnerischen General-Stapel vernichten | General-Angebot im Shop |
| Festung erobern (Idee) | eine stark befestigte Festung einnehmen | Episch-Angebot im Shop |
| Ausbruch (Idee) | mit möglichst vielen Armeen den Kartenrand erreichen | Bonus-Beförderung |

Optional kann es Nebenziele geben, z. B. „Verliere kein Gebiet“, die zusätzliches Gold bringen.

## Bosse

Jeder Boss bricht eine Grundregel von Risiko, sodass ein Build, der bis dahin gut lief, plötzlich angepasst werden muss. In Gefecht 10 kommt ein Zwischenboss, in Gefecht 20 der Endboss, beide zufällig aus einem Pool und nie zweimal derselbe. Das Ziel ist immer, seinen Thron zu erobern; ein Zuglimit gibt es nicht, dafür wächst ab Runde 6 sein Zorn.

| Boss | Sonderregel | Konter |
| --- | --- | --- |
| Die Brutmutter | jedes ihrer Gebiete setzt jeden Zug +1 Armee in leere Nachbargebiete | Brutkammern früh zerstören, Angriff |
| Der Kriegsherr | ein einzelner Stapel von 40 Armeen zieht auf deine Hauptstadt zu, sein Thron ist schwach besetzt | ausweichen, den Thron nehmen |
| Der Nebelkönig | du siehst nur Gebiete neben deinen eigenen, sein Thron steht an einem von drei Orten | früh ausbreiten, das lichtet den Nebel |
| Der Drache | kündigt jeden Zug ein Gebiet an und zerstört es im nächsten | Armeen rechtzeitig abziehen, Bewegung |
| Der Usurpator | spiegelt dein Volk und deine Generäle | Schwächen des eigenen Builds kennen |
| Die Zwillingskönige | zwei Throne, die kurz nacheinander fallen müssen | vor beiden Armeen bereitstellen, dann zuschlagen |

## Generäle, Relikte und Befehlskarten

Aus diesen drei Bausteinen entsteht der Build. Generäle übernehmen die Rolle der Waffen in Brotato, Relikte die der Items, und Befehlskarten ersetzen die Kartensets aus Risiko.

### Generäle (maximal 6 Plätze)

- Jeder General gehört zu einer Klasse: Ritter, Schützen, Taktiker, Plünderer oder Magier.
- Mit 2, 4 oder 6 Generälen derselben Klasse wird ein Set-Bonus aktiv.
- Generäle gibt es in den Stufen I bis IV. Zwei gleiche Generäle derselben Stufe ergeben einen der nächsten Stufe.

| General | Klasse | Wirkung (Stufe I) |
| --- | --- | --- |
| Belagerungsmeister | Ritter | +1 auf den höchsten Würfel gegen Gebiete mit 5 oder mehr Armeen |
| Bogenhauptmann | Schützen | vor jedem Angriff verliert der Verteidiger 1 Armee bei einer 6 |
| Quartiermeister | Taktiker | +2 Nachschub pro Zug |
| Brandschatzer | Plünderer | +3 Gold pro Eroberung |
| Sturmrufer | Magier | einmal pro Gefecht: ein Gebiet für 1 Zug unangreifbar |

### Relikte

Relikte verändern dauerhaft deine Werte, sind stapelbar und haben ab „Selten“ einen Haken. Beispiele: Blutbanner gibt +1 Angriff und −1 Verteidigung, Goldene Waage +20 % Gold und −1 Nachschub, Alte Karte einen Neuwurf pro Zug.

### Befehlskarten

Befehlskarten sind Einmal-Effekte für das nächste Gefecht, die du im Shop kaufst oder als Beute bekommst. Beispiele: Gewaltmarsch erlaubt zweimal Verschieben, Hinterhalt lässt den nächsten Angreifer mit nur einem Würfel angreifen, Waffenruhe hält eine Fraktion 1 Zug lang still.

## Meta-Fortschritt und Gefahrenstufen

Der Fortschritt über mehrere Runs hinweg schaltet neue Inhalte frei, macht dich aber nicht dauerhaft stärker. Wie in Brotato wird das Spiel nur abwechslungsreicher, nicht leichter.

### Freischaltungen

- Völker über Erfolge, z. B. „Gewinne einen Run mit dem Landvolk“ oder „Halte 10 Gebiete gleichzeitig“.
- Neue Generäle, Relikte und Bosse kommen über Erfolge in den Pool.
- Ein Kodex sammelt alles, was du schon gefunden hast.

### Gefahrenstufen 0–5 (pro Volk einzeln freigeschaltet)

| Stufe | Veränderung |
| --- | --- |
| 0 | Grundspiel |
| 1 | Gegner erhalten +25 % Nachschub |
| 2 | Elitegefechte kommen häufiger |
| 3 | Shop-Preise steigen schneller |
| 4 | zwei Zwischenbosse statt einem |
| 5 | Endboss mit doppelter Armee, beide Bosse kämpfen gemeinsam |

**Endlos-Modus:** Nach einem Sieg in Gefecht 20 kann der Run weiterlaufen, mit immer stärkeren Wellen. Das ist ideal für Bestenlisten.

## Offene Fragen

- 20 oder 15 Gefechte pro Run? Auf dem Handy könnten 15 angenehmer sein.
- Würfel behalten oder ohne Zufall entscheiden, so wie War.app es standardmäßig macht?
- Sollen überlebende Armeen ins nächste Gefecht übergehen, oder fängt man jedes Mal frisch an?
- Ziehen alle gleichzeitig (schneller) oder nacheinander (klassisch)?
- Bezahlmodell: einmal kaufen wie Brotato, oder kostenlos mit Kosmetik?

## Nächste Schritte

- [x] Prototyp eines einzelnen Gefechts mit Zuglimit und Randwellen
- [x] Shop mit 20 Angeboten und den Brotato-Regeln (Neu würfeln, Sperren, Zusammenlegen)
- [x] 2 Völker und 1 Boss zum Testen
- [ ] Ersten Run mit 3–5 Testspielern durchspielen und die Gefechtsdauer messen

---

## Stand im Prototyp

Der Kronenfeldzug ist als eigener Modus neben der freien Partie eingebaut („Kronenfeldzug starten“ auf dem Titelbild). Code: `src/run/` (Logik ohne DOM) und `src/ui/run.ts` (Bildschirme), Tests in `tests/run.test.ts`.

### Annahmen zu den offenen Fragen

| Frage | Im Prototyp |
| --- | --- |
| Run-Länge | 20 Gefechte, als Konstante `RUN_LENGTH` in `src/run/data.ts` einstellbar; Elite und Boss wandern mit |
| Würfel | bleiben; Werte verändern die Augen (höchstens 6, mindestens 1) |
| Armeen zwischen Gefechten | jedes Gefecht beginnt frisch mit dem Wert Heer |
| Zugreihenfolge | nacheinander, du ziehst in jeder Runde zuerst |
| Gebietsgold | einmal am Gefechtsende statt nach jedem Zug |
| Bezahlmodell | offen |

### Umgesetzt

- **Karten:** jede Gefechtskarte wird neu erzeugt (12–20 Gebiete, 2–3 Regionen, Gelände Berge/Wald/Flachland, Küste). Die Hauptstadt liegt im Inland und ist befestigt (+1 Verteidigung).
- **Gegner:** 1 KI-Fraktion in Gefecht 1–2, ab Gefecht 3 zwei; der Rest der Karte sind passive „Freie Lande“ mit 2 + n/4 Armeen. Der KI-Nachschub wächst um 3 % je Gefecht, in Akt 2 um weitere 30 % je Gefecht; Elite (5/15) bekommt +20 %. Im Einstieg steigt der Mindest-Nachschub der KI von 1 (Gefecht 1) bis 4 (ab Gefecht 4). Im Kronenfeldzug sammeln die KI-Fraktionen ihre Armeen an einer Durchbruchstelle an deiner Grenze, Gebiete neben deiner Hauptstadt mit Vorrang.
- **Faire Starts** (`src/run/aufstellung.ts`): Jede Fraktion beginnt mit mindestens 3 Gebieten (`FRAKTION_MIN`, auf kleinen Karten mit ihrem vollen Anteil), eins davon liegt nicht neben deinem Land. Alle Fraktionen zusammen haben mindestens 1,3-mal so viele Armeen wie du (`FRAKTION_ARMEEN`), in Gefecht 1 und 2 mindestens gleich viele (`FRAKTION_ARMEEN_START`). Geht das auf einer Karte nicht, kommt eine neue, Vorschau und Gefecht nutzen dieselbe. Laufende Gefechte alter Spielstände behalten ihre Aufstellung, Angebote für noch nicht begonnene werden neu berechnet.
- **Die letzte Fraktion handelt:** Ist nur eine Fraktion übrig und hat sie dich zwei Runden nicht angegriffen (`AI_RUHE_RUNDEN`), greift sie schon ab 45 % Siegchance an (`AI_ANGRIFF_AB_LETZTE`) und zieht dich Freien Landen vor.
- **Angriffe ohne Ansage:** Fraktionen ziehen in der Reihenfolge angreifen, verstärken, verschieben (`aiTurn`). Jeder Angriff kommt also von einem Stapel, den du in deinem Zug schon gesehen hast. Sie greifen mehrmals je Zug an, wo es sich lohnt: ab 55 % echter Siegchance mit Würfelzahl und Boni (`siegChance`, `AI_ANGRIFF_AB`), unter 30 % brechen sie ab (`AI_ABBRUCH_UNTER`), lohnt sich nichts, sammeln sie Armeen. Die Karte Hinterhalt rechnen sie nicht ein. Ziele sind auch die Hauptstadt und andere Fraktionen; schwach besetzte Hauptstädte ziehen sie an (`AI_CAPITAL_LUST`). Unter ähnlich guten Zielen entscheidet der Zufall (`AI_ZIEL_STREUUNG`). Tippst du ein eigenes Gebiet an, steht dort nur, was sichtbar ist: „Feindliche Armeen nebenan: 13 (Silrim)“. Wellen, Unruhe und die Schritte der Bosse bleiben angesagt.
- **Relikt Späher (selten, Id `kundschafter`):** zeigt je Fraktion das wahrscheinlichste Ziel, je Stufe eins mehr. Der Gegner-Bonus mit der alten Id `spaeher` heißt jetzt „Schleichpfade“.
- **Schonrunde:** in Runde 1 greift niemand deine Hauptstadt (`CAPITAL_GRACE_ROUNDS`) oder deine übrigen Gebiete (`LAND_GRACE_ROUNDS`) an.
- **Letzte Runde:** in deinem letzten Zug steht durchgehend, wer danach noch zieht („Letzte Runde · nach dir noch Vorrn, Sturmmark“); ist ein Gebiet gewählt, steht „Letzte Runde“ vorn in der schmalen Zeile.
- **Gegner-Boni ab Akt 2:** ab Gefecht 11 einer, ab Gefecht 15 zwei, angekündigt auf der Missionswahl: Belagerungstürme, Volle Kriegskasse, Elitegarde, Schleichpfade.
- **Zeitplan für Ereignisse** (`src/run/ereignisse.ts`): Wellen und Unruhe teilen sich einen Plan, der beim Start des Gefechts ausgelost wird. Je Runde beginnt höchstens ein Ereignis, nie zwei Wellen in Folgerunden, höchstens eine Unruhe gleichzeitig. Gefecht 1 hat keins, ab Gefecht 2 eins, ab 5 zwei, ab 11 drei (`EVENT_BUDGET_FROM`). Nach dem Zug der letzten Ansage bleiben noch zwei Züge (`EVENT_REST`), bei 5 Zügen kommt sie also spätestens in Runde 3. Bei der Mission Region trifft höchstens ein Ereignis je Gefecht die Zielregion.
- **Randwellen:** die „Grenzhorden“ ziehen nicht selbst, sie landen eine Runde nach der Ansage an einem Küstengebiet und kämpfen sofort gegen den Besitzer, nie auf Land der Horden und mit wechselnden Besitzern. Größe (2 + 0,7·n + 1,5·(Runde − 1)), Elite ×1,3. Antippen erklärt, dass man sie abwehren kann, und nennt die echte Chance jetzt und mit mehr Armeen („Mit 1 Armee: 19 % · mit 3: 52 %“), beim Setzen läuft sie mit. Am Etikett steht ein Schild: rot mit Riss unter 35 %, gelb bis 65 %, grün und gefüllt darüber (`WELLE_CHANCE`). Danach steht „Welle abgewehrt!“ oder „Tharrgard überrannt“ auf der Karte, die dorthin fährt. Die erste Welle auf dich zeigt einmalig einen Hinweis (`Profil.hinweise`).
- **Unruhe im Hinterland:** in eigenen Gebieten mit höchstens 2 Armeen, nie in der Hauptstadt und nie neben Fraktionen, Boss oder Grenzhorden (Freie Lande zählen nicht, sie ziehen nie). Mit 3 Armeen endet sie sofort („Es fehlen noch 2“), sonst −1 Armee pro Runde, bei 0 fällt das Gebiet an Aufständische; nach 3 Runden legt sie sich. Passt kein Gebiet, kommt eine Welle, wenn der Plan sie zulässt, sonst nichts. Gelbe Markierung mit Fackel.
- **Gefecht:** 5 Züge (Bossgefechte ohne Limit), Sieg / Teilerfolg / Niederlage. Gold: 1 je 2 gehaltene Gebiete einmal am Gefechtsende, 1 Beute je Eroberung, 1 Besatzungssold je Eroberung, die zu Beginn deines nächsten Zuges (oder am Gefechtsende) noch dir gehört (`OCCUPY_GOLD`, höchstens `OCCUPY_MAX` = 4 je Gefecht), 1 je Punkt Steuern zu Beginn, dazu Sold für jedes überstandene Gefecht (1 + n/5).
- **Verteidigung mit Obergrenze:** Volk, Beförderungen, Relikte, Berge, Hauptstadt, Festung und Verschanzt zählen zusammen, aber je Wurf wirken höchstens 3 Punkte (`DEF_MAX`) und höchstens 2 auf einem Würfel (`DEF_MAX_WUERFEL`), der Rest verfällt. Das gilt auch gegen Wellen und für ihre angezeigte Chance. Eine einzelne Armee hat nur einen Würfel, bei ihr wirken also höchstens 2. Belagerungstürme ziehen 1 von dem ab, was wirkt. Shop, Beförderung und „Heer ansehen“ sagen, wenn mehr Verteidigung nichts bringt.
- **Schwere Rüstung ohne Schlupfloch:** Fehlt die Bewegung, die sie kosten soll (Minimum 1), zahlst du stattdessen je fehlendem Punkt 2 Heer (`BEWEG_ERSATZ_HEER`). Das Angebot nennt den Haken, der wirklich gilt.
- **Fraktionen halten ihr Land** (`src/game/ai.ts`): Neben einem feindlichen Stapel ab 3 Armeen (`AI_STAPEL_AB`) lassen sie 2 stehen (`AI_GARNISON`), auch nach einer Eroberung. Höchstens 70 % des Nachschubs gehen auf den Hauptstapel (`AI_HAUPT_ANTEIL`), der Rest an bedrohte Grenzen. Ist dein Stapel nebenan mindestens doppelt so groß (`AI_UEBERMACHT`), versperren sie ihm den Weg, wenn deine Siegchance dadurch unter 50 % fällt (`AI_BLOCK_AB`), sonst geben sie das Gebiet auf. Der Boss zählt nicht als Bedrohung.
- **Nachschub durch Land:** +1 je 3 Gebiete über 3 (`NACH_LAND_AB`, `NACH_LAND_JE`), nach allen Faktoren dazugezählt, für dich und die Fraktionen gleich. Im Log steht der Posten als „Land“. Eigene Zeile mit dem nächsten Schritt: „Basis 3, Land +1 · noch 1 Gebiet bis +1 Nachschub“.
- **Söldner:** beim Verstärken Armeen für Gold anheuern, die erste im Gefecht für 3, jede weitere +1, höchstens 3 je Runde (`SOELDNER_…`). Du setzt sie wie normale Armeen, das Log nennt sie.
- **Missionen:** Belagerung (4 Gold und eine zufällige Befehlskarte, intern weiter `halten`), Landnahme (10 Gold), Region (5 Gold und ein seltenes Relikt), Gold jeweils + n/2. Bei der Belagerung zielen die Fraktionen bevorzugt auf deine Hauptstadt (`SIEGE_LUST`) und bekommen +25 % Nachschub (`SIEGE_INCOME`). Die Schwierigkeit in 1–3 Kronen kommt aus der echten Karte (`src/run/kronen.ts`): fehlende Gebiete, Verteidiger im Weg, Stapel nahe der Hauptstadt. Teilerfolg bringt keinen Missionsbonus und eine Beförderung mit nur 2 Optionen (Landvolk 3). In Elite- und Bossgefechten ist die Mission Pflicht: verfehlt heißt Niederlage.
- **Zielregion:** die Mission Region hat ein festes Ziel, das schon beim Angebot mit Name, Größe, Bonus und Gebieten feststeht (`previewRegion`). Sie muss verdient sein: Zu Beginn gehört dir höchstens ein Drittel (`REGION_ANTEIL_MAX`), und mindestens 2 Gebiete fehlen (`REGION_FEHLT_MIN`). Unter diesen Regionen ist es die mit den wenigsten fehlenden Gebieten. Passt keine, kommt eine andere Mission. Nur sie zählt, das ganze Gefecht lang. Auf der Karte hat sie einen dünnen gestrichelten Goldumriss und eine sehr leichte goldene Schraffur mit langsamem Schimmer (bei reduzierter Bewegung still). Die Missionszeile („Fenien 2/7“) listet beim Antippen, was fehlt, und hebt es hervor; Wellen dorthin sagen „liegt in deiner Zielregion“; das Ergebnis nennt die fehlenden Gebiete. Der Kartenschalter „Regionen“ färbt die Karte nach Regionen statt nach Besitzern und zeigt je Region Name, Bonus und deinen Anteil („+3 · 2/6“) statt der Gebietsnamen; Wappen und Armeen bleiben, das Gefecht läuft normal weiter. Außerdem nennt jeder Tipp auf ein Gebiet Region, Bonus und deinen Anteil.
- **Vier neue Missionen** (`src/run/missionen.ts`). Die markierten Orte stehen schon beim Angebot fest, Karte und Gefecht nutzen dieselben. Fortschritt mit Einzelheiten beim Antippen, Markierungen auf der Karte, Log, Export und Rückschau gehören dazu.
  - **Hauptstadtsturm** (ab Gefecht 3): Hauptstadt der nächsten Fraktion, mindestens 2 Schritte entfernt, Besatzung 4 + Gefecht (`STURM_BASIS`, `STURM_PER_N`), +1 Verteidigung. Erobern genügt, halten musst du sie nicht. Die Fraktion füllt die Besatzung auf und greift aus ihr nur an, wenn ihr sonst nichts gehört. Andere Fraktionen wollen sie auch. Belohnung: einer von 2 Generälen; sind alle Plätze voll, verkaufst du einen oder verzichtest.
  - **Blitzkrieg** (ab Gefecht 3): 5 + ein Fünftel der Gefechtsnummer Gebiete nach Runde 3 (`BLITZ_…`), dann endet das Gefecht. Die Gegner ziehen in Runde 3 noch. Belohnung: 8 Gold + n/2, und jeder Söldner kostet im nächsten Gefecht 1 Gold weniger.
  - **Karawane** (ab Gefecht 6): von deiner Hauptstadt zum fernsten Gebiet, mindestens 3 Schritte. Sie zieht mit, wenn du aus ihrem Gebiet eroberst oder verschiebst, höchstens 2 Gebiete je Zug. Der Schalter „Karawane zieht mit“ ist an, wenn der Schritt näher zum Ziel führt. Fällt ihr Gebiet, ist die Mission verfehlt, ein Elitegefecht endet dann sofort. Belohnung: 1 Gold je ankommender Armee, höchstens 12 (`KARAWANE_…`).
  - **Schlüsselorte** (ab Gefecht 1): zwei Orte, jeder bringt zu Beginn deines Zuges 1 Punkt, 5 Punkte genügen (`SCHLUESSEL_…`). Höchstens einer liegt neben deinem Startland, beide sind zu Beginn mit mindestens 3 Armeen besetzt (`SCHLUESSEL_GARNISON`). Belohnung: ein zufälliger Bau oder eine Stufe mehr; passt keiner mehr, die Hälfte seines Preises in Gold.
- **Mission früh erfüllt:** Nach dem Nachrücken fragt das Spiel einmal. „Sieg einfahren“ beendet das Gefecht mit voller Belohnung. „Weiter plündern“ spielt bis zum Zuglimit, jede Fraktion bekommt ab dann +2 Nachschub (`PLUENDERN_NACHSCHUB`), und fällt deine Hauptstadt, endet der Feldzug. Die Frage übersteht das Neuladen.
- **Missionswahl:** immer eine ruhige (Belagerung, Schlüsselorte) und eine gewagte Mission (alle anderen, `MISSION_STIL`), nur was auf der Karte des Gefechts möglich ist. Es kommt die, die am längsten nicht angeboten wurde (`run.angebote`): Nichts wiederholt sich im nächsten Gefecht, solange es eine andere gibt, und jede mögliche Mission kommt in 5 Gefechten mindestens einmal.
- **Modifikatoren** (`GEFECHT_MODS`, je Angebot ausgelost, 25 % ab Gefecht 3, 50 % ab Gefecht 8, nie vor Bossen): **Nebel** zeigt gegnerische Armeen nur neben deinem Land, Besitzer bleiben sichtbar. **Winter:** alle verschieben nur 1 Gebiet weit. **Reiche Ernte:** +2 Nachschub für dich und jede Fraktion.
- **Missionskarten:** Name, Kronen, Ziel in einer Zeile, Belohnung und Modifikator. „Mehr“ öffnet, was sie schwer macht, die Gebiete, die Folge, die genaue Regel des Modifikators und die Ereignisse. Beendet Scheitern den Feldzug, steht das rot auf der Karte, in Elitegefechten einmal darüber. Beide Karten und der Startknopf passen auf 390×844 ohne Scrollen. Nichts ist vorausgewählt. Regel und Konter des Bosses öffnen sich dort per Tipp auf seinen Namen.
- **Namen:** Sperrliste (`NAME_BLOCK` in `src/util.ts`) gegen Namen aus fremden Welten, gesperrte werden neu gewürfelt. Gilt auch für neue Karten der freien Partie.
- **Run-Übersicht:** zwei Akte (1–10, 11–20), jeder endet mit seinem Boss, der beim Start des Akts ausgelost wird, in Akt 2 immer ein anderer als in Akt 1. Fortschrittsleiste auf Missionswahl, Ergebnis, Beförderung und Shop mit Elite und Boss („Pflicht“), „Boss in X Gefechten“ und Bossvorschau zum Antippen.
- **Beförderung:** 1 aus 4 Werten nach einem Sieg, 1 aus 2 nach einem Teilerfolg (Landvolk je 1 mehr).
- **Shop:** 4 Angebote aus einem Pool von 29 (5 Generäle, 18 Relikte, 3 Befehlskarten, 3 Bauten), Seltenheit ab Gefecht 1/3/8/12 mit Glück als Gewicht, Preise +18 % je Gefecht, Neuwürfeln mit steigenden Kosten, Sperren, automatisches Zusammenlegen, General, Relikt und Bau verkaufen in „Heer ansehen“.
- **Nützliche Angebote:** Nichts liegt doppelt im Shop, auch nicht neben einem gesperrten Angebot. Was dir nichts bringt (`bringtNichts`), kommt nur, wenn die ausgeloste Seltenheit sonst nichts hergibt: höchste Stufe, kein Platz für General oder Bau, voller Schild oder kein Wert, der steigt. Die Seltenheit wird wie vorher ausgelost. Erst wenn in ihr alles schon daliegt, rückt die nächstniedrigere nach. Eine volle Reliktleiste zählt nicht als nutzlos, du kannst tauschen. Dieselbe Prüfung gilt für Beförderungen und Belohnungen.
- **Kurze Karten:** Jede Wirkung steht als Zeile aus Symbol, Wert und kurzer Bedingung da, höchstens 3 Zeilen mit 28 Zeichen. Die Daten kommen aus `src/run/wirkung.ts` und rechnen mit denselben Konstanten und `eff()` wie das Gefecht, `src/ui/wirkung.ts` zeichnet sie. Jeder Wert hat überall dasselbe Symbol, Vorleseprogramme hören ganze Wörter („Verteidigung von plus 1 auf plus 2“). Verbesserungen zeigen „I → II“ und „+1 → +2“, Nachteile nur, was du wirklich zahlst, und an der Obergrenze steht „Schild voll (3/3)“. Die langen Erklärungen stehen in der Detailansicht (Karte antippen oder „Mehr“), bei Bedarf mit „Bei dir: …“.
- **Shop auf dem Handy:** vier gleich hohe Karten 2×2, auf 390×844 ohne Scrollen. Die Reliktleiste zeigt dort nur Symbol und Stufe, die Hinweise stehen hinter „i“, und was zu teuer ist, lässt sich nicht kaufen.
- **Reliktleiste:** 5 Plätze (`RELIC_SLOTS`), Stufen I–III (`RELIC_MAX_TIER`). Ein zweites Exemplar hebt die Stufe statt einen Platz zu belegen; einfache Relikte wirken mal Stufe, samt Nachteil. Verkaufen bringt die Hälfte dessen, was das Relikt gekostet hat (Belohnungen zählen mit ihrem Shoppreis). Bei voller Leiste fragt der Shop, welches Relikt du dafür verkaufst; ein Belohnungs-Relikt wartet auf dem Ergebnis, bis du eins verkaufst oder es auslässt. Im Gefecht zeigt der Knopf „Relikte“ in der Kopfleiste die Leiste. Alte Spielstände legen doppelte Relikte zu Stufen zusammen.
- **Relikt Grundbuch (selten):** doppeltes Gebietsgold (1 je Gebiet), dafür keine Grundbeute bei Eroberungen.
- **Unterzahl:** greifst du mit weniger Armeen an, als der Verteidiger hat, gilt der ganze Angriff bis zur Eroberung als Unterzahl (einmal zu Beginn festgestellt, die Zeile über dem Hauptknopf zeigt „Unterzahl“). Relikte dafür: Schleuder (gewöhnlich, +1 auf den höchsten Würfel, ab Stufe II +1/+2 auf alle), Heldenlied (selten, jede Eroberung in Unterzahl bringt dauerhaft +1 Gold je Gefecht bis 5/8/12, −1 Nachschub), Todesmut (episch, nach einer Eroberung in Unterzahl zählt der nächste Angriff im Zug auch als Unterzahl, −2 Heer), Davids Krone (legendär, in Unterzahl gewinnst du Gleichstände, sonst −1 Angriff). Jeder Auslöser zeigt einen schwebenden Text.
- **Bauten:** 2 Plätze (`BUILDING_SLOTS`), jeder Bau nur einmal. Ein zweiter Kauf hebt die Stufe bis III (`BUILDING_MAX_TIER`) und braucht keinen Platz, Verkaufen bringt die Hälfte dessen, was er gekostet hat. Heldenmal (gewöhnlich, +1 / +2 / +3 Angriff bei Angriffen in Unterzahl von dort), Mine (gewöhnlich, +3 / +5 / +6 Gold am Gefechtsende, wenn das Gebiet noch dir gehört), Festung (selten, +2 Verteidigung dort, auch gegen Wellen, ab Stufe II dazu 2 und ab III 3 Armeen beim Setzen). Alte Spielstände legen doppelte Bauten zu Stufen zusammen, auch im laufenden Gefecht; ein viertes Exemplar bringt den halben Preis, drei verschiedene Bauten bleiben. Zu Beginn jedes Gefechts setzt du sie auf eigene Gebiete (Tipp oder „Automatisch“: Festung in die Hauptstadt, sonst an die bedrohtesten Grenzen). Fällt das Gebiet, ist der Bau für den Rest des Gefechts verloren und steht im nächsten wieder. Kürzel H/M/F am Abzeichen, ab Stufe II mit Ziffer („M2“), Antippen erklärt die Wirkung.
- **Anzeige im Gefecht:** Die Karte bekommt den Platz, dauerhaft steht nur da, was für den nächsten Tipp nötig ist.
  - **Seitenleiste** rechts (`src/ui/side.ts`): gleich große Symbole (44 px) ohne Text für Info, Rückblick (mit Zahl der verlorenen Gebiete), Pfeile, Regionen und Karte einpassen. Schalter zeigen „aus“ durchgestrichen, „an“ mit Balken. Langes Drücken nennt den Namen, am Rechner ein Tooltip. + und − gibt es nur mit Maus, auf Touch zoomen zwei Finger. Die freie Partie hat dieselbe Leiste ohne Info und Regionen.
  - **Info-Karte** nur über „i“: zum gewählten Gebiet (Boni mit Quellen, Welle mit Chance, Unruhe, Nachbarn, Bau, Region), ohne Auswahl die Rundenübersicht (Mission, Boni, Nachschub nach Quelle). Sie folgt der Auswahl und läuft beim Setzen mit; „i“, ein Tipp ins Leere, Würfeln oder Zugende schließen sie. Ein Punkt am „i“ warnt vor Welle oder Unruhe im gewählten Gebiet.
  - **Eine Zeile** über dem Hauptknopf (`src/run/anzeige.ts`): „Artal 5 ⚔+1 → Lorrim 2 · Unterzahl“, „Belith 5 Armeen · 🛡+3“ oder „Artal → Lorrim · 4 verfügbar“. Lange Namen werden gekürzt. Bedienhinweise stehen nur im ersten Gefecht (`HINWEIS_BIS`) oder nach 8 Sekunden Pause (`HINWEIS_NACH_MS`).
  - **Auf der Karte** hat der Angreifer einen durchgezogenen, das Ziel einen gestrichelten Rand, dazwischen ein dünner Pfeil.
  - **Würfel** zeigen erst die gewürfelte, dann die gewertete Zahl („4 → 6“) mit Quelle („Verteidigung +2“), auch bei Angriffen auf dich und im kompakten Kasten. Alle Zahlen kommen aus `kampfBoni` und `defBoni`, mit denen auch der Kampf rechnet.
  - **Kamera** (`src/render/sicht.ts`): hält gewähltes Gebiet und Ziel samt Wappen frei von Leisten, zoomt nur heraus, wenn beide sonst nicht passen. Im Querformat auf dem Handy stehen die Befehle links.
  - Ruhige Daueranimationen zeichnen die Karte nur etwa 12-mal pro Sekunde neu (`AMBIENT_MS`). Die Zeichenschleife nutzt dieselbe Uhr wie die Effekte (`performance.now()`), sonst bricht sie auf langsamen Geräten beim Gefechtsstart ab.
- **Sichere Ränder (iPhone):** `env(safe-area-inset-*)` steht nur einmal, als `--sat`, `--sar`, `--sab`, `--sal` auf `:root` in `app.css`. Alles am Rand rechnet mit diesen Variablen, die Karte geht über den ganzen Bildschirm. Ein Test verhindert einzelne Abfragen.
- **Ergebnis:** die Auszahlung zählt Posten für Posten hoch (Gebiete, Beute, Sold, Steuern, Heldenlied, Minen, Missionsbonus, Summe), Tipp zeigt alles sofort. Dazu der Missionsstand. Gemeinsame Detailansicht für Generäle, Relikte, Befehlskarten, Bauten, Völker und Merkmale in Shop, Ergebnis, Heer, Kodex und Endbildschirm; alle Texte kommen aus `src/run/info.ts`.
- **Rückschau „Was auffiel“:** nach Teilerfolg oder Niederlage nennt das Ergebnis höchstens zwei Tatsachen (`src/run/rueckschau.ts`), nie Vorwürfe und nie, dass ein anderer Zug gewonnen hätte; erklärt nichts das Ergebnis, steht dort nichts. Grundlage ist der Stand nach jedem deiner Züge. Zuerst die Ursache: Hauptstadt gefallen (an wen, von wo, wie viele Armeen dort standen) oder Ziel erreicht oder fast erreicht und wieder verloren („Nach Runde 1 hattest du 6 von 6 Gebieten. Danach gingen 4 an Wellen verloren und 1 an Unruhe.“). Dann verpasste Gebiete, aber nur, wenn daneben genug Armeen frei waren; Armeen, die einen sichtbaren Stapel abhalten, zählen nicht („In Belwyn standen 8 Armeen ohne starken Feind nebenan. Silia daneben hatte nur 3.“). Dazu ein Zielgebiet, das früh schwach und später stark war, ungenutzte Armeen, während ein Gebiet fiel, und ein Satz zu guter Verteidigung, wenn sie zählte. Antippen zeigt die Gebiete auf einer kleinen Karte; die Sätze stehen auch im exportierten Log. Der „Rückblick“ im Gefecht spielt weiterhin nur die Gegnerzüge nach.
- **Bildschirme auf dem Handy:** alle Run-Bildschirme und Dialoge scrollen auch auf iOS Safari (kein `pointer-events:none` auf dem Scrollbereich, sonst ignoriert iOS das Wischen). Die Hauptaktion klebt in einer Fußleiste und ist immer sichtbar; Mission und Beförderung wählst du erst an und bestätigst dann. Die Fortschrittsleiste zeigt alle 10 Gefechte ab 360 px Breite in einer Zeile.
- **Gefechtslog:** kurz im Spiel, vollständig im Export (`src/run/report.ts`). „Log kopieren“ und „Log speichern“ enthalten den Kopf (Version, Seeds, Werte, Ausrüstung, Mission, Karte mit Nachbarn), den Stand aller Gebiete zu Beginn jeder Runde, jedes Ereignis mit Zahlen (Nachschub nach Quelle, gesetzte Armeen, Würfel vor und nach Boni samt Quelle, KI-Entscheidungen mit Wertung, Wellen, Unruhe, Gold) und das Ende mit Grund, Missionsauswertung und Auszahlung. Eine Zeile je Ereignis (`R3 · …`); die Datei enthält danach dieselben Daten als JSON. Die Logs der letzten 5 Gefechte (`LOG_KEEP`) bleiben im Run gespeichert, Menü „Logs früherer Gefechte“.
- **Generäle:** alle 5 aus der Tabelle mit Stufen I–IV und Set-Boni (Ritter +Angriff, Schützen +Verteidigung, Taktiker +Nachschub, Plünderer +Gold, Magier +Sturm).
- **Völker:** Landvolk und Steinvolk von Anfang an, Aschenhorde nach dem ersten besiegten Boss (Nachschub ×1,5, verteidigt überall mit nur einem Würfel, auch gegen Wellen und in der Hauptstadt). Die übrigen 5 stehen im Kodex als „noch nicht verfügbar“.
- **Merkmale:** Vor dem Run wählst du eins von drei Paaren aus Volk und Merkmal, z. B. „Berittenes Steinvolk“ oder „Tollkühne Aschenhorde“ (`MERKMALE`, `paarName` in `data.ts`). Es gilt für den ganzen Run. Die drei Paare haben drei verschiedene Merkmale und mindestens zwei Völker, bestehen nur aus Freigeschaltetem und liegen im Run, Neuladen würfelt sie also nicht neu (`rollPaare`). Steinvolk + Verschanzt gibt es nicht, weil der Nachteil dort wirkungslos wäre (`PAAR_NIE`).
  - Beritten: eine Verschiebung mehr pro Zug, −2 Heer
  - Plündernd: doppelte Beute je Eroberung, dafür kein Gebietsgold am Gefechtsende, auch nicht mit Grundbuch; der Besatzungssold bleibt
  - Tollkühn: in Unterzahl +1 auf den höchsten Würfel, −1 Verteidigung
  - Wachsam: Unruhe bricht nie aus, −1 Nachschub
  - Verschanzt: Gebiete, die in deinem Zug nicht angegriffen haben, bekommen +1 Verteidigung bis zu deinem nächsten Zug, auch gegen Wellen; −1 Bewegung
  - Baumeisterlich: beginnt mit einem zufälligen Bau (steht schon auf der Karte bei der Wahl), +1 Platz für Bauten, 1 Platz weniger für Relikte
- **Freischaltungen:** Ein Profil neben dem Run (`src/run/profil.ts`, eigener Speicherplatz `kk-profil`) zählt Lebenszeit-Werte und schaltet Inhalte frei, nie dauerhafte Stärke. Ein beschädigtes Profil wird beiseitegelegt, dann beginnt ein neues. Alle Bedingungen stehen in `UNLOCKS` in `data.ts`:

  | Bedingung | Schaltet frei |
  | --- | --- |
  | ersten Feldzug beenden, egal wie | Relikt Alte Karte |
  | 5 / 10 Eroberungen in Unterzahl | Merkmal Tollkühn / Relikt Davids Krone |
  | 25 Eroberungen | Relikt Blutbanner |
  | 5 Missionen erfüllt | Relikt Banner der Krone |
  | 10 Gefechte überstanden | Merkmal Verschanzt |
  | Gefecht 5 erreicht | Bau Festung, Merkmal Baumeisterlich |
  | Elitegegner besiegt | Relikt Blutpakt |
  | ersten Boss besiegt | Volk Aschenhorde |

  Freischaltungen gelten sofort, auch im laufenden Run. Gesperrtes kommt nie in Shop, Belohnung oder Wahl; ist eine Seltenheit leer, rückt die nächstniedrigere nach. Ein neues Profil hat 12 gewöhnliche, 9 seltene und 2 epische Angebote. Der Endbildschirm zeigt, was neu ist, und die nächsten 2 Ziele mit Fortschritt; jeder Eintrag nennt seine Wirkung und öffnet die Detailansicht mit allen Stufen, Nachteil und Bedingung. Im Verlauf unterscheiden sich Sieg, Teilerfolg und Niederlage durch Form, Füllung und Zeichen; Antippen nennt Gefecht, Mission und Ergebnis. „Feldzug aufgeben“ zählt nicht als beendeter Run. Beim Laden gilt alles als freigeschaltet, was ein gespeicherter Run schon enthält.
- **Kodex:** auf dem Titelbild und bei der Wahl vor dem Run. Alle Völker, Merkmale, Relikte, Bauten und Generäle; Gesperrtes mit Name, Bedingung und Fortschritt.
- **Bosse** (`src/run/boss.ts`, Texte und Zahlen in `BOSSES`): Kriegsherr, Nebelkönig und Zwillingskönige, in Gefecht 10 und 20. Pflichtmission ist immer, den Boss über seinen Thron zu vernichten. Es gibt kein Zuglimit; fällt der Thron, ist das Gefecht sofort gewonnen. Vor dem Gefecht nennt eine Einführung Regel, Konter und Ziel in höchstens 3 Zeilen.

  | Boss | Beginnt mit (Gefecht 10 / 20) | Besonderheit |
  | --- | --- | --- |
  | Der Kriegsherr | Stapel 40 / 60, Thron 8 / 12 | Der Stapel zieht zur Hauptstadt. Hast du neben dem Thron mindestens 40 % Siegchance (`UMKEHR_AB`) und liegt der Thron für ihn näher als deine Hauptstadt, kehrt er um. |
  | Der Nebelkönig | Thron 20 / 30 | Besitzer und Armeen siehst du nur auf und neben deinem Land. Der Thron steht an einem von 3 markierten Orten (`NEBEL_ORTE`). Von seinem Ausfall wird nur das Ziel angesagt. |
  | Die Zwillingskönige | zwei Throne mit je 14 / 20 | Nach dem ersten Thron muss der zweite bis zum Ende deines nächsten Zuges fallen (`ZWILLING_ZUEGE`). Sonst besetzt der Boss den ersten mit halber Besatzung wieder (`ZWILLING_RUECKKEHR`), deine Armeen dort weichen in ein eigenes Nachbargebiet zurück und sind nur verloren, wenn es keins gibt. |

  - **Thron:** Verteidigung +1 (`THRON_DEF`). Fraktionen und Wellen greifen ihn nie an, beim Nebelkönig auch keinen der möglichen Orte.
  - **Ausfall:** Stehen mindestens 6 Armeen über der Startbesatzung auf einem Thron (`AUSFALL_MIN`), ziehen sie als Stapel zur Hauptstadt, einen Schritt je Runde und immer eine Runde vorher angesagt.
  - **Verluste schwächen den Thron:** Je 3 Armeen, die der Boss bei Angriffen auf dich verliert, verliert sein stärkster Thron 1 (`THRON_BLUTET_JE`), nie unter 3 (`THRON_MIN`).
  - **Zorn:** Ab Runde 6 wächst der Boss, erst um 1 Armee, dann jede Runde um 1 mehr (`ZORN_AB`). Die Armeen gehen an den Stapel, der unterwegs ist, sonst an den schwächsten Thron. Wer nur in der Hauptstadt wartet, verliert also immer.
  - **Gold und Ereignisse:** Beute, Gebiete und Besatzungssold zahlen nur in den ersten 6 Runden (`BOSS_GOLD_BIS`). Wellen und Unruhe kommen höchstens einmal je 3 Runden (`BOSS_EREIGNIS_ALLE`).
  - **Alte Spielstände:** Ein laufendes Bossgefecht wechselt beim Laden mit einer Meldung auf die neuen Regeln (`wandleBoss`). War für beide Akte derselbe Boss ausgelost, wird der zweite neu gezogen.
  - **Log:** Gegen den Nebelkönig lässt es sich erst nach dem Gefecht exportieren, sonst würde es den Thron verraten.
- **Speichern:** der Run wird mit Karte und Gefecht im Browser gespeichert und lässt sich vom Titelbild fortsetzen; alte Spielstände bekommen fehlende Felder beim Laden ergänzt.

### Balancing und Simulation

`bun scripts/sim.ts --run` spielt ganze Runs ab Gefecht 1 mit den echten Regeln für Beförderung und Shop: vorsichtiger Spieler-Bot (Reserve in der Hauptstadt), Mission zufällig, in Elitegefechten Halten, wenn angeboten, sonst die mit weniger Kronen. Die Beförderung wählt er zufällig, im Shop kauft er immer das billigste bezahlbare Relikt oder den billigsten General, ohne Neuwürfeln. Gemessen über 200 Seeds; „vorher“ sind die Regeln nach Balancing-Paket 1 mit derselben Simulation.

| Meilenstein | Ziel | vorher | jetzt |
| --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 77 % | 97 % |
| Gefecht 3 erreicht | – | 49 % | 93 % |
| Gefecht 5 erreicht | 60–75 % | 24 % | 75 % |
| Elite 5 überstanden | 35–50 % | 6 % | 39 % |
| Boss 10 überstanden | 10–20 % | 2 % | 15 % |
| Run gewonnen (20) | < 5 % | 0 % | 3 % |
| Gold je überstandenem Gefecht in Akt 1 | 12–18 | 10,6 | 25,2 |
| … in Preisen eines gewöhnlichen Angebots | – | 1,1 | 2,0 |
| Käufe bis Gefecht 5 | – | 4,1 | 6,4 |

Das Gold liegt in Gefecht 1 und 3 bei 17 und 19, steigt dann aber mit den Preisen (+18 % je Gefecht) und mit dem Ausbau des Bots (Steuern, Brandschatzer). Gemessen am Preis reicht ein Gefecht für etwa ein seltenes oder zwei gewöhnliche Angebote. `bun scripts/sim.ts` ohne `--run` misst weiterhin einzelne Gefechte. Alle Zahlen stehen als Konstanten in `src/run/data.ts`.

**Reliktleiste, Unterzahl und Bauten** (Bot unverändert, kauft weiter das billigste Angebot und setzt Bauten automatisch; nur gemessen, nicht nachjustiert):

| Meilenstein | Bot halter vorher | nachher | Bot ki vorher | nachher |
| --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | 97 % | 97 % | 55 % | 55 % |
| Gefecht 5 erreicht | 75 % | 75 % | 1 % | 0 % |
| Elite 5 überstanden | 39 % | 35 % | 0 % | 0 % |
| Boss 10 überstanden | 15 % | 13 % | 0 % | 0 % |
| Run gewonnen | 3 % | 2 % | 0 % | 0 % |
| Gold je überstandenem Gefecht, Akt 1 | 25,2 | 22,3 | 24,8 | 24,5 |

Der Bot greift praktisch nie in Unterzahl an, deshalb lösen Schleuder, Heldenlied, Todesmut und Heldenmal bei ihm nie aus (Festung 191-mal, Mine 275-mal in 200 Runs). Für ihn sind die Unterzahl-Angebote tote Plätze im Shop, daher die etwas schlechteren Werte. Was die Richtung für Menschen taugt, muss ein Spieltest zeigen. `--run` listet am Ende, in wie vielen Runs jedes Relikt und jeder Bau gekauft wurde und wie oft er ausgelöst hat.

**Angesagte Angriffe, Schonrunde und Besatzungssold** (200 Seeds, Bots unverändert). Der Bot `halter` achtet nicht auf die Pfeile; wer sie liest, sollte besser abschneiden. `ki` lässt seine Hauptstadt ungeschützt.

| `--run` | Ziel | halter vorher | nachher | ki vorher | nachher |
| --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 97 % | 97 % | 55 % | 57 % |
| Gefecht 5 erreicht | 60–75 % | 75 % | 66 % | 0 % | 1 % |
| Elite 5 überstanden | 35–50 % | 35 % | 35 % | 0 % | 0 % |
| Boss 10 überstanden | 10–20 % | 13 % | 14 % | 0 % | 0 % |
| Run gewonnen | < 5 % | 2 % | 4 % | 0 % | 0 % |
| Gold je überstandenem Gefecht, Akt 1 | 12–18 | 22,3 | 22,0 | 24,5 | 29,0 |
| Hauptstadt fällt in Runde 1 | 0 % | 6,0 % | 0,0 % | 13,7 % | 0,0 % |
| Hauptstadt fällt in Runde 2 | < 5 % | 2,5 % | 0,6 % | 16,5 % | 11,1 % |
| Besitzerwechsel je Gebiet | – | 1,42 | 0,89 | 0,71 | 0,71 |

| Einzelgefecht (ohne Shop), vorher → nachher | halter: überstanden | Hauptst. R1 | Hauptst. R2 | Wechsel | ki: überstanden | Hauptst. R1 | Hauptst. R2 | Wechsel |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 97 → 97 % | 2,0 → 0 % | 1,0 → 0,5 % | 0,67 → 0,53 | 55 → 57 % | 9,0 → 0 % | 13,0 → 7,5 % | 0,63 → 0,61 |
| 3 | 86 → 85 % | 6,5 → 0 % | 4,0 → 3,5 % | 1,27 → 0,58 | 6 → 14 % | 32,0 → 0 % | 36,5 → 22,5 % | 0,73 → 0,70 |
| 5 | 14 → 9 % | 19,5 → 0 % | 15,0 → 4,0 % | 1,19 → 0,74 | 0 → 0 % | 69,5 → 0 % | 22,0 → 32,5 % | 0,48 → 0,75 |
| 10 | 19 → 21 % | 17,0 → 0 % | 12,0 → 3,0 % | 0,91 → 0,92 | 3 → 11 % | 50,0 → 0 % | 29,5 → 18,0 % | 0,58 → 0,96 |

Mit den Ansagen allein wurde die KI stärker, nicht schwächer (Gefecht 5 erreicht 49 %): sie verzettelt ihre Stapel nicht mehr in viele kleine Angriffe. Deshalb sinkt `AI_GROWTH` von 0,1 auf 0,05. Der Besatzungssold bringt rund 2 Gold je Gefecht, dafür sinkt `SOLD_BASE` von 3 auf 1. Das Gold blieb in diesem Schritt bei etwa 22; in den Korridor 12–18 kam es erst mit dem Feinschliff (unten).

**Feste Zielregion** (200 Seeds, Bot `halter`, nicht nachjustiert): Region-Missionen gewinnt der Bot in Gefecht 1, 3 und 7 zusammen in 1 % statt 2 % der Fälle, er spielt kaum auf die Region. Ganze Runs vorher → nachher: Gefecht 5 erreicht 66 → 64 %, Elite 5 überstanden 35 → 32 % (Ziel ab 35 %), Boss 10 14 → 10 %, Run gewonnen 4 → 1 %, Gold in Akt 1 22,0 → 21,5. 600 Seeds bestätigen den Rückgang bei Elite 5 (30 %), behoben im Feinschliff (unten).

**Feinschliff: Gold, Schwierigkeit, Region** (`--run`, Bot `halter`, 600 Seeds: 1–300 und 1001–1300)

| Meilenstein | Ziel | vorher | nachher |
| --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 96 % | 96 % |
| Gefecht 5 erreicht | 60–75 % | 65 % | 68 % |
| Elite 5 überstanden | 35–50 % | 30 % | 38 % |
| Boss 10 überstanden | 10–20 % | 10 % | 15 % |
| Run gewonnen | < 5 % | 2 % | 3 % |
| Gold je überstandenem Gefecht, Akt 1 | 12–18 | 20,8 | 17,5 |
| Käufe bis Gefecht 5 | – | 6,5 | 5,1 |
| Hauptstadt fällt in Runde 1 / 2 | 0 % / < 5 % | 0 % / 1,0 % | 0 % / 0,7 % |

| Einzelgefecht (200 Seeds), vorher → nachher | halter: überstanden | Hauptst. R2 | ki: überstanden | Hauptst. R2 |
| --- | --- | --- | --- | --- |
| 1 | 97 → 97 % | 0,5 → 0,5 % | 57 → 57 % | 7,5 → 7,5 % |
| 3 | 85 → 88 % | 3,5 → 3,0 % | 14 → 14 % | 22,5 → 22,5 % |
| 5 | 9 → 18 % | 4,0 → 2,0 % | 0 → 3 % | 32,5 → 28,5 % |
| 10 | 21 → 27 % | 3,0 → 2,5 % | 11 → 11 % | 18,0 → 13,5 % |

Weniger Gold kommt aus kleineren Missionsboni und `SOLD_PER_N` (0,5 → 0,2). Zum Ausgleich wächst die KI langsamer (`AI_GROWTH` 0,05 → 0,03, `AI_INCOME_MIN` 5 → 4).

Der Bot `region` (`--bot region --mission region`) liest die Ansagen und spielt gezielt auf die Zielregion. Er gewinnt die Mission in Gefecht 1 / 2 / 3 / 7 in 15 / 14 / 2 / 1 % der Fälle; Landnahme schafft er vor dem Nachjustieren in 88 / 88 / 50 / 22 %. Die Wahl nach wenigsten fehlenden Gebieten hilft kaum (alte Regel: 14 / 11 / 1 / 1 %), denn meist fehlen trotzdem 3 bis 5 Gebiete. **Die Mission Region ist damit vermutlich noch zu schwer.**

**Freischaltungen** (`--run`, Landvolk ohne Merkmal; `halter` 2400 Seeds: 1–300, 1001–1300, 2001–2600, 3001–3600, 4001–4600; `ki` 600 Seeds; nichts nachjustiert). „Neu“ beginnt jeden Run mit leerem Profil (`--profil neu`), „alles“ hat alles freigeschaltet.

| Meilenstein | Ziel | halter neu | halter alles | ki neu | ki alles |
| --- | --- | --- | --- | --- | --- |
| Gefecht 1 überstanden | ≥ 95 % | 96 % | 96 % | 58 % | 58 % |
| Gefecht 5 erreicht | 60–75 % | 71 % | 71 % | 2 % | 3 % |
| Elite 5 überstanden | 35–50 % | 39 % | 39 % | 0 % | 0 % |
| Boss 10 überstanden | 10–20 % | 12 % | 12 % | 0 % | 0 % |
| Run gewonnen | < 5 % | 3 % | 3 % | 0 % | 0 % |
| Gold je überstandenem Gefecht, Akt 1 | 12–18 | 17,7 | 17,4 | 24,0 | 24,0 |
| Käufe bis Gefecht 5 | – | 5,2 | 5,2 | – | – |
| Hauptstadt fällt in Runde 1 / 2 | 0 % / < 5 % | 0 % / 0,7 % | 0 % / 0,7 % | – | – |

Die Ziele gelten für `halter`; `ki` schützt seine Hauptstadt nicht und lag schon vorher weit darunter.

**Volk und Merkmal** (`--paare`, 200 Seeds je Paar, alles freigeschaltet, nichts nachjustiert). Die Zeilen ohne Merkmal sind der Vergleich mit `--run`.

| Paar | halter: Gefecht 5 erreicht | Boss 10 besiegt | Gold Akt 1 | ki: Gefecht 5 erreicht | Boss 10 besiegt |
| --- | --- | --- | --- | --- | --- |
| *Landvolk ohne Merkmal* | 71 % | 12 % | 17,4 | 3 % | 0 % |
| Berittenes Landvolk | 62,0 % | 11,5 % ▼ | 16,2 | 1,5 % ▼ | 0,0 % ▼ |
| Plünderndes Landvolk | 66,5 % | 14,5 % ▼ | 19,4 | 2,5 % ▼ | 0,0 % ▼ |
| Tollkühnes Landvolk | 47,0 % ▼ | 5,0 % ▼ | 16,2 | 1,0 % ▼ | 0,0 % ▼ |
| Wachsames Landvolk | 46,5 % ▼ | 6,0 % ▼ | 14,0 | 2,5 % ▼ | 0,0 % ▼ |
| Verschanztes Landvolk | 89,5 % | 27,0 % | 20,4 | 3,5 % ▼ | 0,5 % |
| Baumeisterliches Landvolk | 80,5 % | 16,0 % ▼ | 17,7 | 4,0 % ▼ | 1,0 % |
| *Steinvolk ohne Merkmal* | 97 % | 45 % | 31,3 | – | – |
| Berittenes Steinvolk | 98,0 % | 37,0 % | 26,7 | 33,5 % ▲ | 10,0 % ▲ |
| Plünderndes Steinvolk | 97,0 % | 45,0 % ▲ | 32,2 | 33,5 % ▲ | 11,5 % ▲ |
| Tollkühnes Steinvolk | 90,5 % | 33,0 % | 25,2 | 15,0 % | 3,0 % |
| Wachsames Steinvolk | 94,5 % | 37,5 % | 24,7 | 32,0 % ▲ | 11,5 % ▲ |
| Baumeisterliches Steinvolk | 99,0 % | 42,0 % | 31,6 | 53,5 % ▲ | 27,0 % ▲ |
| *Aschenhorde ohne Merkmal* | 90 % | 43 % | 39,4 | – | – |
| Berittene Aschenhorde | 87,0 % | 37,5 % | 34,8 | 6,0 % ▼ | 1,5 % |
| Plündernde Aschenhorde | 90,5 % | 41,5 % | 45,5 | 8,5 % | 1,0 % |
| Tollkühne Aschenhorde | 71,0 % | 23,5 % | 33,2 | 3,5 % ▼ | 0,0 % ▼ |
| Wachsame Aschenhorde | 75,0 % | 26,5 % | 27,5 | 2,5 % ▼ | 0,5 % |
| Verschanzte Aschenhorde | 96,0 % | 50,5 % ▲ | 43,7 | 19,0 % | 5,5 % |
| Baumeisterliche Aschenhorde | 95,5 % | 43,0 % | 38,2 | 18,0 % | 4,0 % |

▲/▼ markiert Paare, die mindestens um die Hälfte über oder unter dem Durchschnitt aller 17 Paare desselben Bots liegen, weiter als drei Standardfehler.

- **Der große Unterschied kommt vom Volk, nicht vom Merkmal.** Steinvolk und Aschenhorde liegen auch ohne Merkmal weit über den Zielen (Boss 10 bei 45 und 43 %, Ziel 10–20 %; Run gewonnen bei 25 und 24 %, Ziel unter 5 %). Die Ziele wurden bisher nur am Landvolk eingestellt.
- **Tollkühn und Wachsam sind für den Bot vor allem Nachteil.** Mit dem Landvolk sinkt Gefecht 5 von 71 auf 47 %. Tollkühn wird dabei unterschätzt, weil der Bot kaum in Unterzahl angreift, und Wachsam, weil er seine Truppen nicht dünner aufstellt.
- **Verschanzt ist das stärkste Merkmal** und hebt das Landvolk auf 90 % bei Gefecht 5 und 27 % bei Boss 10.
- Der Bot `ki` nutzt die zweite Verschiebung von Beritten nicht.

**Bedrohung, Ereignisse, Nachschub und Missionen** (Dezember 2026): Vorher/Nachher je Schritt, Wellenchancen, Missionsvergleich und offene Vorschläge stehen in [balancing.md](balancing.md#messung-bedrohung-ereignisse-nachschub-missionen).

**Gegner halten mit** (Dezember 2026): Landbonus, Verteidigung der Fraktionen, Bauten mit Stufen und der Vorschlag für die Gegnerstärke stehen in [balancing.md](balancing.md#messung-gegner-halten-mit-schritte-1-bis-5).

**Mehr Missionen** (Dezember 2026): Wie oft jede Mission angeboten wird, Erfolg, Wert der Belohnung, Wirkung auf die Run-Ziele und Vorschläge stehen in [balancing.md](balancing.md#messung-mehr-missionen-schritte-1-bis-6). `--missionen` vergleicht alle sieben, `--mission sturm --mod winter` spielt eine feste Mission mit Modifikator.

**Faire Starts und früher Sieg** (Januar 2027): Vorher/Nachher nach jedem Schritt, Kartenprüfung und ein Vorschlag stehen in [balancing.md](balancing.md#messung-faire-starts-und-früher-sieg). `--pluendern` lässt die Bots nach erfüllter Mission weiterspielen.

**Nützliche Angebote** (Januar 2027): Die Wirkung auf die Run-Ziele steht in [balancing.md](balancing.md#messung-nützliche-angebote).

### Noch nicht umgesetzt

- Völker Steppenreiter, Hainhüter, Silberbund, Totenschwur, Küstenfahrer
- Missionen Königsmord, Festung erobern, Ausbruch und Nebenziele; Modifikatoren Vorhut, Sturmflut und Hungersnot (Paket 2)
- Weitere Relikte und Bauten (Paket 3); im Prototyp gibt es die Unterzahl-Richtung als Vorlage
- Bosse Brutmutter, Drache, Usurpator
- Meta-Fortschritt: Gefahrenstufen, Endlos-Modus
- Die mitgelieferte Karte „Mittelerde“ bleibt vorerst in der freien Partie und muss vor einer Veröffentlichung ersetzt werden.

### Zum Testen

Im Entwicklungsserver ist der Zustand in der Konsole als `__kk` erreichbar, z. B. springt `__kk.S.run.n = 10; __kk.S.run.missions = []; __kk.bus.dock()` auf der Missionswahl direkt zum Boss (vorher `__kk.S.run.bosses = ['nebelkoenig', 'zwillinge']` legt ihn fest). `__kk.battle` enthält die Gefechtsregeln (etwa `__kk.battle.autoPlace()`), `__kk.S.run.relics.push({ id: 'schleuder', tier: 1, paid: 8 })` gibt ein Relikt.
