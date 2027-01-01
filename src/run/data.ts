import type { BeobArt, BossId, BuildingDef, FoeModId, GefechtModId, GenClass, GeneralDef, Merkmal, MerkmalId, MissionId, Mods, OrderDef, Paar, Rarity, ProfilKey, RelicDef, StatKey, Stats, Unlock, Volk, VolkId } from './types.ts';

/* ---------- Kronenfeldzug: Inhalte ---------- */

/** Standardlänge eines Runs (offene Frage im Konzept: 20 oder 15). */
export const RUN_LENGTH = 20;
/** Züge pro Gefecht */
export const TURN_LIMIT = 5;
/** Plätze für Generäle */
export const GENERAL_SLOTS = 6;
/** Angebote im Shop */
export const SHOP_SIZE = 4;
/** Plätze in der Reliktleiste */
export const RELIC_SLOTS = 5;
/** Höchste Stufe eines Relikts; ein zweites Exemplar hebt die Stufe statt einen Platz zu belegen */
export const RELIC_MAX_TIER = 3;

export const STAT_NAMES: Record<StatKey, string> = {
  heer: 'Heer',
  nachschub: 'Nachschub',
  angriff: 'Angriff',
  verteidigung: 'Verteidigung',
  beweglichkeit: 'Bewegung',
  glueck: 'Glück',
  steuern: 'Steuern',
};

export const STAT_INFO: Record<StatKey, string> = {
  heer: 'Armeen beim Start eines Gefechts',
  nachschub: 'Armeen pro Zug',
  angriff: '+1 auf deine Angriffswürfel je Punkt',
  verteidigung: '+1 auf deine Verteidigungswürfel je Punkt',
  beweglichkeit: 'wie viele Gebiete weit du verschieben darfst',
  glueck: 'bessere Shop-Angebote, ab 3 ein Neuwurf pro Zug',
  steuern: 'Gold zu Beginn jedes Gefechts',
};

/** Auswahl bei einer Beförderung nach einem Sieg */
export const PROMO_OPTIONS = 4;
/** Auswahl nach einem Teilerfolg: Beförderung gibt es, aber mit weniger Optionen */
export const PROMO_OPTIONS_TEIL = 2;
/** Wie viel eine Beförderung bringt */
export const PROMO_STEP: Record<StatKey, number> = { heer: 3, nachschub: 1, angriff: 1, verteidigung: 1, beweglichkeit: 1, glueck: 2, steuern: 2 };

export const RARITY_NAMES = ['Gewöhnlich', 'Selten', 'Episch', 'Legendär'] as const;
/** Ab welchem Gefecht eine Stufe im Shop auftauchen kann */
export const RARITY_FROM = [1, 3, 8, 12] as const;
export const RARITY_PRICE = [8, 14, 22, 34] as const;
/** Preisanstieg pro Gefecht (0.18 = +18 % je Gefecht) */
export const PRICE_GROWTH = 0.18;

/** So viele Analyse-Logs vergangener Gefechte bleiben im Run gespeichert */
export const LOG_KEEP = 5;

/* ---------- Rückschau „Was auffiel“ nach Teilerfolg oder Niederlage ---------- */

/** So viele Beobachtungen zeigt das Ergebnis höchstens */
export const RUECK_MAX = 2;
/** Das Ziel war „fast erreicht“, wenn höchstens so viele Gebiete fehlten */
export const RUECK_FAST = 1;
/** Zielgebiet: schwach mit höchstens so vielen Armeen … */
export const RUECK_SCHWACH = 3;
/** … und später stark mit mindestens so vielen mehr und dem Mehrfachen davon */
export const RUECK_PLUS = 4;
export const RUECK_FAKTOR = 2;
/** So viele freie Armeen gelten als ungenutzt (frei: der Rest hält den sichtbaren Feinden nebenan stand) */
export const RUECK_RUHEND = 5;
/** Wie viel eine Beobachtung zählt, malgenommen mit dem Anteil an der Lücke, den sie erklärt */
export const RUECK_GEWICHT: Record<BeobArt, number> = { hauptstadt: 100, verlauf: 90, verpasst: 80, gewachsen: 50, ruhend: 40, wehr: 10, ziel: 85 };

/* ---------- Gegner ---------- */

/** KI-Nachschub wächst je Gefecht um diesen Anteil */
export const AI_GROWTH = 0.03;
/** Zusätzliches Wachstum der KI je Gefecht in Akt 2 (ab dem ersten Gefecht nach dem Zwischenboss) */
export const AI_GROWTH_ACT2 = 0.3;
/** Faktor auf die KI in Elitegefechten */
export const AI_ELITE = 1.2;
/** Ab diesem Gefecht gibt es zwei KI-Fraktionen */
export const TWO_FACTIONS_FROM = 3;
/** Jede Fraktion beginnt mit mindestens so vielen Gebieten, auf kleinen Karten mit ihrem ganzen Anteil */
export const FRAKTION_MIN = 3;
/** Armeen aller Fraktionen zusammen zu Beginn, mindestens als Vielfaches deines Heeres: im Einstieg … */
export const FRAKTION_ARMEEN_START = 1;
/** … und ab Gefecht TWO_FACTIONS_FROM */
export const FRAKTION_ARMEEN = 1.3;
/** So oft wird höchstens eine neue Karte gezogen, wenn auf einer keine faire Aufstellung geht */
export const KARTEN_MAX = 20;
/** Fassung der Startaufstellung: Angebote aus Spielständen mit einer älteren werden neu berechnet */
export const AUFSTELLUNG_V = 2;
/** Besatzung der Freien Lande: NEUTRAL_BASE + floor(Gefecht / NEUTRAL_STEP) */
export const NEUTRAL_BASE = 2;
export const NEUTRAL_STEP = 4;
/** Startbesatzung der KI je Gebiet: AI_START + AI_START_PER_N · Gefecht (mal Schwierigkeit) */
export const AI_START = 1;
export const AI_START_PER_N = 0.2;
/** Mindest-Nachschub einer KI-Fraktion pro Zug (vor der Schwierigkeit) */
export const AI_INCOME_MIN = 4;
/** Einstieg: Mindest-Nachschub beginnt in Gefecht 1 bei AI_INCOME_MIN_START und steigt je Gefecht um 1 bis AI_INCOME_MIN */
export const AI_INCOME_MIN_START = 1;
/** Verteidigung auf dem Thron eines Bosses */
export const THRON_DEF = 1;
/** Verliert der Boss so viele Armeen bei Angriffen auf dich, verliert sein Thron 1 … */
export const THRON_BLUTET_JE = 3;
/** … aber nie unter diese Besatzung */
export const THRON_MIN = 3;
/** Ab so vielen Armeen über der Besatzung rückt der Boss aus dem Thron aus */
export const AUSFALL_MIN = 6;
/** Kriegsherr: ab dieser Siegchance gegen seinen Thron kehrt der Stapel um */
export const UMKEHR_AB = 0.4;
/** Zwillingskönige: so viele deiner Züge bleiben nach dem ersten Thron für den zweiten */
export const ZWILLING_ZUEGE = 1;
/** Zwillingskönige: Anteil der Startbesatzung, mit dem ein gefallener Thron wieder besetzt wird */
export const ZWILLING_RUECKKEHR = 0.5;
/** Nebelkönig: so viele mögliche Orte hat sein Thron */
export const NEBEL_ORTE = 3;
/** Zorn: ab dieser Runde wächst der Boss, in ihr um 1 Armee, in jeder weiteren um 1 mehr */
export const ZORN_AB = 6;
/** Bossgefechte: nur in den ersten Runden bis hier gibt es Gold aus Beute, Land und Besatzungssold */
export const BOSS_GOLD_BIS = 6;
/** Bossgefechte ohne Zuglimit: alle so viele Runden droht höchstens ein Ereignis */
export const BOSS_EREIGNIS_ALLE = 3;
/** Verstärken: Vorrang für Gebiete neben deiner Hauptstadt */
export const AI_CAPITAL_BIAS = 4;
/** Angreifen: Zuschlag auf die Wertung deiner Hauptstadt, wenn der Angriff sich lohnt (Wertung = Übermacht als Verhältnis plus Regionswert) */
export const AI_CAPITAL_LUST = 2;
/** Angreifen: Fraktionen wählen zufällig unter Zielen, die höchstens diesen Anteil schlechter sind als das beste */
export const AI_ZIEL_STREUUNG = 0.25;
/** Fraktionen greifen erst ab dieser echten Siegchance an … */
export const AI_ANGRIFF_AB = 0.55;
/** Ist nur noch eine Fraktion übrig und hat dich so viele Runden nicht angegriffen … */
export const AI_RUHE_RUNDEN = 2;
/** … greift sie dich schon ab dieser echten Siegchance an und lässt Freie Lande dafür liegen */
export const AI_ANGRIFF_AB_LETZTE = 0.45;
/** Fraktionen brechen einen laufenden Angriff unter dieser Siegchance ab */
export const AI_ABBRUCH_UNTER = 0.3;
/** Fraktionen lassen neben einem gegnerischen Stapel möglichst so viele Armeen im Gebiet … */
export const AI_GARNISON = 2;
/** … und ab so vielen Armeen zählt ein Nachbar als Stapel */
export const AI_STAPEL_AB = 3;
/** Höchstens dieser Anteil des Nachschubs geht an den Hauptstapel einer Fraktion */
export const AI_HAUPT_ANTEIL = 0.7;
/** Ein Stapel von dir gilt als übermächtig, wenn er mindestens so viele Armeen je Verteidiger hat … */
export const AI_UEBERMACHT = 2;
/** … Fraktionen stellen sich ihm in den Weg, wenn deine Siegchance dadurch unter diesen Wert fällt. Sonst halten sie nur die Garnison. */
export const AI_BLOCK_AB = 0.5;
/** Schonrunde: so viele Runden lang greift niemand deine Hauptstadt an */
export const CAPITAL_GRACE_ROUNDS = 1;
/** Schonrunde für deine übrigen Gebiete (Wellen landen ohnehin erst zu Beginn von Runde 2) */
export const LAND_GRACE_ROUNDS = 1;

/** Ab diesen Gefechten bekommt die KI je einen Bonus mehr (Akt 2) */
export const FOE_MODS_FROM = [11, 15] as const;
/** Volle Kriegskasse: Faktor auf den KI-Nachschub */
export const FOE_KASSE = 1.5;
export const FOE_MODS: Record<FoeModId, { name: string; text: string }> = {
  tuerme: { name: 'Belagerungstürme', text: 'deine Verteidigungsboni zählen 1 weniger' },
  kasse: { name: 'Volle Kriegskasse', text: '+50 % Nachschub für die KI' },
  garde: { name: 'Elitegarde', text: '+1 Angriff für die KI' },
  spaeher: { name: 'Schleichpfade', text: 'Wellen landen auch im Hinterland' },
};

/* ---------- Ereignisse: gemeinsamer Zeitplan für Wellen und Unruhe ---------- */

/** Ab diesen Gefechten gibt es je ein Ereignis mehr (Gefecht 1 keins, dann 1, 2 und 3) */
export const EVENT_BUDGET_FROM = [2, 5, 11] as const;
/** So viele Züge bleiben dir nach dem Zug der letzten Ankündigung noch (bei 5 Zügen: letzte Ankündigung in Runde 3) */
export const EVENT_REST = 2;

/* ---------- Randwellen ---------- */

/** Wellengröße = (WAVE_BASE + WAVE_PER_N · Gefecht + WAVE_PER_ROUND · (Runde − 1)) · Elite */
export const WAVE_BASE = 2;
export const WAVE_PER_N = 0.7;
export const WAVE_PER_ROUND = 1.5;
/** Info-Karte einer Welle: Chance mit den jetzigen Armeen und mit so vielen mehr */
export const WELLE_MEHR = [0, 2, 4] as const;
/** Schild an der Welle: rot unter der ersten Chance, gelb bis zur zweiten, darüber grün */
export const WELLE_CHANCE = [0.35, 0.65] as const;
/** Faktor auf die Wellen in Elitegefechten */
export const WAVE_ELITE = 1.3;

/* ---------- Unruhe im Hinterland ---------- */

/** Erste Ankündigung frühestens zu Beginn dieser Runde, Armeeverlust also frühestens eine Runde später */
export const UNREST_FROM_ROUND = 2;
/** Unruhe bricht nur in Gebieten mit höchstens so vielen Armeen aus */
export const UNREST_ARMIES = 2;
/** So viele Armeen schlagen die Unruhe zu Beginn einer Runde nieder */
export const UNREST_NEED = 3;
/** Nach so vielen Runden endet die Unruhe von selbst */
export const UNREST_ROUNDS = 3;
/** Armeen der Aufständischen, wenn ein Gebiet abfällt */
export const REBEL_ARMIES = 2;

/* ---------- Nachschub, der wächst ---------- */

/** So viele Gebiete zählen nicht für den Landbonus, für dich und die Fraktionen gleich … */
export const NACH_LAND_AB = 3;
/** … und je so viele weitere bringen +1 Nachschub */
export const NACH_LAND_JE = 3;

/** Söldner: Preis des ersten im Gefecht, Aufschlag für jeden weiteren und Höchstzahl je Runde */
export const SOELDNER_PREIS = 3;
export const SOELDNER_PLUS = 1;
export const SOELDNER_MAX = 3;

/* ---------- Hinweise im Gefecht ---------- */

/** Bedienhinweise stehen nur bis zu diesem Gefecht von selbst da … */
export const HINWEIS_BIS = 1;
/** … danach erst nach so langer Pause ohne Eingabe (ms) */
export const HINWEIS_NACH_MS = 8000;

/* ---------- Gold im Gefecht ---------- */

/** Sold für jedes überstandene Gefecht (Sieg oder Teilerfolg): SOLD_BASE + SOLD_PER_N · Gefecht */
export const SOLD_BASE = 1;
export const SOLD_PER_N = 0.2;

/** So viele gehaltene Gebiete bringen am Gefechtsende zusammen 1 Gold */
export const LAND_JE_GOLD = 2;
/** Gold je gehaltenem Gebiet, einmal am Gefechtsende (halbe Goldstücke verfallen) */
export const LAND_GOLD = 1 / LAND_JE_GOLD;
/** Gold je Punkt Steuern zu Beginn eines Gefechts */
export const TAX_GOLD = 1;
/** Beute je Eroberung (vor Brandschatzer und Kriegskasse) */
export const LOOT_GOLD = 1;
/** Besatzungssold: Gold je Eroberung, die zu Beginn deines nächsten Zuges (oder am Gefechtsende) noch dir gehört */
export const OCCUPY_GOLD = 1;
/** Höchstens so viel Besatzungssold je Gefecht */
export const OCCUPY_MAX = 4;
/** Brandschatzer: Beute je Stufe */
export const BRAND_GOLD = 3;

/** Gebietsgold in Worten: „1 Gold je Gebiet“ oder „3 Gold je 2 Gebiete“ */
export const landRate = (g: number) => (g % 1 ? `${+(g * LAND_JE_GOLD).toFixed(2)} Gold je ${LAND_JE_GOLD} Gebiete` : `${g} Gold je Gebiet`);

/** Werte eines Volks ohne Besonderheiten */
export const base = (o: Partial<Stats> = {}): Stats => ({ heer: 9, nachschub: 3, angriff: 0, verteidigung: 0, beweglichkeit: 2, glueck: 0, steuern: 1, ...o });

export const VOELKER: Volk[] = [
  {
    id: 'land', name: 'Landvolk', genus: 'n', staerke: '+1 Auswahl bei jeder Beförderung', schwaeche: 'alle Werte leicht unter Durchschnitt', stil: 'Allrounder, Einstieg',
    playable: true, stats: base({ heer: 8, steuern: 0 }), promoExtra: 1,
  },
  {
    id: 'stein', name: 'Steinvolk', genus: 'n', staerke: '+1 Verteidigung, in Bergen noch +1', schwaeche: 'Verschieben nur 1 Gebiet weit', stil: 'Igel: halten, kontern',
    playable: true, stats: base({ verteidigung: 1, beweglichkeit: 1 }), bergDef: 1,
  },
  { id: 'steppe', name: 'Steppenreiter', genus: 'pl', staerke: 'Angriff nach Verschieben erlaubt, +1 Angriff im Flachland', schwaeche: '−1 Verteidigung überall', stil: 'schnelle Vorstöße', playable: false, stats: base() },
  { id: 'asche', name: 'Aschenhorde', genus: 'f', staerke: '+50 % Nachschub', schwaeche: 'Verteidiger würfeln mit nur 1 Würfel', stil: 'Masse, Druck, Verluste egal', playable: true, stats: base(), nachMul: 1.5, defDice: 1 },
  { id: 'hain', name: 'Hainhüter', genus: 'pl', staerke: 'jede Armee zählt im Wald doppelt', schwaeche: '−50 % Nachschub', stil: 'wenige, starke Stapel', playable: false, stats: base() },
  { id: 'silber', name: 'Silberbund', genus: 'm', staerke: '+30 % Gold, Söldner 50 % billiger', schwaeche: '−1 Angriff mit eigenen Armeen', stil: 'Wirtschaft, Söldner-Builds', playable: false, stats: base() },
  { id: 'toten', name: 'Totenschwur', genus: 'm', staerke: 'besiegte Gegner werden zu eigenen Armeen', schwaeche: 'kein normaler Nachschub', stil: 'Schneeball innerhalb des Gefechts', playable: false, stats: base() },
  { id: 'kueste', name: 'Küstenfahrer', genus: 'pl', staerke: 'Angriffe über Seewege, Küste +1 Verteidigung', schwaeche: 'Binnengebiete −1 Verteidigung', stil: 'Inselspringen, Flanken', playable: false, stats: base() },
];
export const volkOf = (id: VolkId) => VOELKER.find((v) => v.id === id)!;

/* ---------- Merkmale: werden vor dem Run mit einem Volk zum Paar ---------- */

/** So viele Paare stehen vor einem Run zur Wahl */
export const PAARE = 3;
/** Beritten: zusätzliche Verschiebungen je Zug und Nachteil Heer */
export const BERITTEN_MOVES = 1;
export const BERITTEN_HEER = -2;
/** Plündernd: Faktor auf die Beute je Eroberung */
export const PLUENDERND_BEUTE = 2;
/** Tollkühn: Bonus auf den höchsten Angriffswürfel in Unterzahl und Nachteil Verteidigung */
export const TOLLKUEHN_TOP = 1;
export const TOLLKUEHN_DEF = -1;
/** Wachsam: Nachteil Nachschub */
export const WACHSAM_NACH = -1;
/** Verschanzt: Verteidigung für Gebiete, die nicht angegriffen haben, und Nachteil Bewegung */
export const VERSCHANZT_DEF = 1;
export const VERSCHANZT_BEWEG = -1;
/** Baumeisterlich: zusätzliche Plätze für Bauten und Relikte */
export const BAUMEISTER_BAU = 1;
export const BAUMEISTER_RELIKT = -1;

export const MERKMALE: Merkmal[] = [
  { id: 'beritten', name: 'Beritten', staerke: 'eine Verschiebung mehr pro Zug', schwaeche: '−2 Heer', stil: 'schnell umgruppieren', moves: BERITTEN_MOVES, mods: { stats: { heer: BERITTEN_HEER } } },
  { id: 'pluendernd', name: 'Plündernd', staerke: 'doppelte Beute je Eroberung', schwaeche: 'kein Gold für gehaltene Gebiete am Gefechtsende', stil: 'viel erobern, wenig halten', beute: PLUENDERND_BEUTE, ohneLand: true },
  { id: 'tollkuehn', name: 'Tollkühn', staerke: 'in Unterzahl +1 auf den höchsten Würfel', schwaeche: '−1 Verteidigung', stil: 'starke Gegner angreifen', uzTop: TOLLKUEHN_TOP, mods: { stats: { verteidigung: TOLLKUEHN_DEF } } },
  { id: 'wachsam', name: 'Wachsam', staerke: 'Unruhe bricht nie aus', schwaeche: '−1 Nachschub', stil: 'Hinterland dünn besetzen', ruhig: true, mods: { stats: { nachschub: WACHSAM_NACH } } },
  { id: 'verschanzt', name: 'Verschanzt', staerke: '+1 Verteidigung bis zu deinem nächsten Zug für Gebiete, die nicht angegriffen haben', schwaeche: '−1 Bewegung', stil: 'Grenzen halten', standDef: VERSCHANZT_DEF, mods: { stats: { beweglichkeit: VERSCHANZT_BEWEG } } },
  { id: 'baumeisterlich', name: 'Baumeisterlich', staerke: 'beginnt mit einem zufälligen Bau, +1 Platz für Bauten', schwaeche: '1 Platz weniger für Relikte', stil: 'auf Bauten setzen', startBau: true, bauPlatz: BAUMEISTER_BAU, reliktPlatz: BAUMEISTER_RELIKT },
];
export const merkmalOf = (id?: MerkmalId) => MERKMALE.find((m) => m.id === id);

/** Nie im Angebot: Das Steinvolk hat schon Bewegung 1, der Nachteil von „Verschanzt“ bliebe wirkungslos. */
export const PAAR_NIE: Pick<Paar, 'volk' | 'merkmal'>[] = [{ volk: 'stein', merkmal: 'verschanzt' }];
export const paarErlaubt = (volk: VolkId, merkmal: MerkmalId) => !PAAR_NIE.some((p) => p.volk === volk && p.merkmal === merkmal);

const ENDUNG = { m: 'er', f: 'e', n: 'es', pl: 'e' } as const;
/** Name aus Merkmal und Volk mit richtiger Endung, z. B. „Berittenes Steinvolk“; ohne Merkmal nur das Volk */
export function paarName(volk: VolkId, merkmal?: MerkmalId) {
  const v = volkOf(volk), m = merkmalOf(merkmal);
  return m ? `${m.name}${ENDUNG[v.genus]} ${v.name}` : v.name;
}

export const CLASS_NAMES: Record<GenClass, string> = { ritter: 'Ritter', schuetzen: 'Schützen', taktiker: 'Taktiker', pluenderer: 'Plünderer', magier: 'Magier' };

/** Set-Bonus je Klasse; Stufe 1/2/3 bei 2/4/6 Generälen */
export const SET_BONUS: Record<GenClass, { text: string; mods: (lv: number) => Mods }> = {
  ritter: { text: '+1 Angriff je Stufe', mods: (lv) => ({ stats: { angriff: lv } }) },
  schuetzen: { text: '+1 Verteidigung je Stufe', mods: (lv) => ({ stats: { verteidigung: lv } }) },
  taktiker: { text: '+2 Nachschub je Stufe', mods: (lv) => ({ stats: { nachschub: 2 * lv } }) },
  pluenderer: { text: '+20 % Gold je Stufe', mods: (lv) => ({ gold: 0.2 * lv }) },
  magier: { text: '+1 Sturm je Stufe', mods: (lv) => ({ storms: lv }) },
};

/** Belagerungsmeister: Bonus gegen Gebiete ab so vielen Armeen */
export const BELAGERER_AB = 5;
/** Quartiermeister: Nachschub je Stufe */
export const QUARTIER_NACH = 2;
/** Bogenhauptmann: Ab dieser Augenzahl verliert der Verteidiger 1 Armee, nach Stufe */
export const bogenAb = (t: number) => 7 - t;
/** Höchste Stufe eines Generals */
export const GENERAL_MAX_TIER = 4;
/** Bei diesen Generälen zählt die höchste Stufe, bei allen anderen die Summe der Stufen */
export const NUR_HOECHSTE: readonly string[] = ['bogen', 'sturm'];
/** Sturmrufer: Einsätze je Gefecht nach Stufe */
export const sturmZahl = (t: number) => (t >= 3 ? 2 : 1);

export const GENERALS: GeneralDef[] = [
  { id: 'belagerer', name: 'Belagerungsmeister', cls: 'ritter', rarity: 0, text: (t) => `+${t} auf den höchsten Würfel gegen Gebiete mit ${BELAGERER_AB} oder mehr Armeen` },
  { id: 'bogen', name: 'Bogenhauptmann', cls: 'schuetzen', rarity: 0, text: (t) => `vor jedem Angriff verliert der Verteidiger 1 Armee bei ${t > 1 ? `${bogenAb(t)} oder mehr` : 'einer 6'}` },
  { id: 'quartier', name: 'Quartiermeister', cls: 'taktiker', rarity: 0, text: (t) => `+${QUARTIER_NACH * t} Nachschub pro Zug` },
  { id: 'brand', name: 'Brandschatzer', cls: 'pluenderer', rarity: 1, text: (t) => `+${BRAND_GOLD * t} Gold pro Eroberung` },
  { id: 'sturm', name: 'Sturmrufer', cls: 'magier', rarity: 1, text: (t) => `${sturmZahl(t) > 1 ? 'zweimal' : 'einmal'} pro Gefecht: ein Gebiet für 1 Zug unangreifbar` },
];
export const generalOf = (id: string) => GENERALS.find((g) => g.id === id)!;

/* ---------- Unterzahl: Angriffe mit weniger Armeen als der Verteidiger ---------- */

/** So klein kann dein Heer höchstens werden */
export const HEER_MIN = 3;
/** Heldenlied: höchstes Gold je Gefecht nach Stufe I/II/III */
export const HELDENLIED_CAP = [5, 8, 12] as const;
/** Todesmut: Nachteil Heer */
export const TODESMUT_HEER = -2;

/** Schwere Rüstung: Jeder Punkt Bewegung, der sich nicht mehr abziehen lässt, kostet stattdessen so viel Heer */
export const BEWEG_ERSATZ_HEER = 2;

export const RELICS: RelicDef[] = [
  { id: 'trommel', name: 'Kriegstrommel', rarity: 0, text: '+1 Nachschub', mods: { stats: { nachschub: 1 } } },
  { id: 'rekruten', name: 'Rekrutenliste', rarity: 0, text: '+3 Heer', mods: { stats: { heer: 3 } } },
  { id: 'steuerbuch', name: 'Steuerbuch', rarity: 0, text: '+2 Steuern', mods: { stats: { steuern: 2 } } },
  { id: 'muenze', name: 'Glücksmünze', rarity: 0, text: '+2 Glück', mods: { stats: { glueck: 2 } } },
  { id: 'blutbanner', name: 'Blutbanner', rarity: 1, text: '+1 Angriff', haken: '−1 Verteidigung', mods: { stats: { angriff: 1, verteidigung: -1 } } },
  { id: 'waage', name: 'Goldene Waage', rarity: 1, text: '+20 % Gold', haken: '−1 Nachschub', mods: { gold: 0.2, stats: { nachschub: -1 } } },
  { id: 'ruestung', name: 'Schwere Rüstung', rarity: 1, text: '+1 Verteidigung', haken: '−1 Bewegung', mods: { stats: { verteidigung: 1, beweglichkeit: -1 } } },
  {
    id: 'grundbuch', name: 'Grundbuch', rarity: 1, text: `${landRate(2 * LAND_GOLD)} am Gefechtsende statt ${landRate(LAND_GOLD)}`, haken: 'keine Grundbeute bei Eroberungen',
    tt: (t) => ({ text: `${landRate((1 + t) * LAND_GOLD)} am Gefechtsende statt ${landRate(LAND_GOLD)}`, haken: 'keine Grundbeute bei Eroberungen' }),
    mods: { landGold: LAND_GOLD, lootBase: -LOOT_GOLD },
  },
  {
    id: 'kundschafter', name: 'Späher', rarity: 1, text: 'zeigt das wahrscheinlichste Ziel jeder Fraktion auf der Karte',
    tt: (t) => ({ text: `zeigt ${t > 1 ? `die ${t} wahrscheinlichsten Ziele` : 'das wahrscheinlichste Ziel'} jeder Fraktion auf der Karte` }), mods: {},
  },
  { id: 'stiefel', name: 'Siebenmeilenstiefel', rarity: 1, text: '+2 Bewegung', haken: '−2 Heer', mods: { stats: { beweglichkeit: 2, heer: -2 } } },
  { id: 'altekarte', name: 'Alte Karte', rarity: 2, text: 'ein Neuwurf pro Zug', tt: (t) => ({ text: t > 1 ? `${t} Neuwürfe pro Zug` : 'ein Neuwurf pro Zug' }), mods: { rerolls: 1 } },
  { id: 'kriegskasse', name: 'Kriegskasse', rarity: 2, text: '+50 % Beute', haken: '−1 Steuern', mods: { loot: 0.5, stats: { steuern: -1 } } },
  { id: 'kronbanner', name: 'Banner der Krone', rarity: 2, text: '+1 Angriff, +1 Verteidigung', haken: '−2 Nachschub', mods: { stats: { angriff: 1, verteidigung: 1, nachschub: -2 } } },
  { id: 'blutpakt', name: 'Blutpakt', rarity: 3, text: 'doppelter Nachschub', haken: 'halbes Heer',
    tt: (t) => ({ text: t > 1 ? `${t + 1}-facher Nachschub` : 'doppelter Nachschub', haken: t > 1 ? `Heer nur noch ${HEER_MIN}` : 'halbes Heer' }),
    mods: { nachMul: 1, heerMul: -0.5 } },
  // Unterzahl
  {
    id: 'schleuder', name: 'Schleuder', rarity: 0, text: 'in Unterzahl: +1 auf den höchsten Angriffswürfel',
    tt: (t) => ({ text: `in Unterzahl: ${t === 1 ? '+1 auf den höchsten Angriffswürfel' : `+${t - 1} auf alle Angriffswürfel`}` }), mods: {},
  },
  {
    id: 'heldenlied', name: 'Heldenlied', rarity: 1, text: `jede Eroberung in Unterzahl bringt dauerhaft +1 Gold je Gefecht (höchstens ${HELDENLIED_CAP[0]})`, haken: '−1 Nachschub', fix: true,
    tt: (t) => ({ text: `jede Eroberung in Unterzahl bringt dauerhaft +1 Gold je Gefecht (höchstens ${HELDENLIED_CAP[t - 1]})`, haken: '−1 Nachschub' }), mods: { stats: { nachschub: -1 } },
  },
  {
    id: 'todesmut', name: 'Todesmut', rarity: 2, text: 'nach einer Eroberung in Unterzahl zählt der nächste Angriff in diesem Zug auch als Unterzahl', haken: `${TODESMUT_HEER} Heer`, fix: true,
    tt: (t) => ({ text: `nach einer Eroberung in Unterzahl zählen ${t === 1 ? 'der nächste Angriff' : `die nächsten ${t} Angriffe`} in diesem Zug auch als Unterzahl`, haken: `${TODESMUT_HEER} Heer` }),
    mods: { stats: { heer: TODESMUT_HEER } },
  },
  {
    id: 'davidskrone', name: 'Davids Krone', rarity: 3, text: 'in Unterzahl gewinnst du Gleichstände', haken: '−1 Angriff, wenn du nicht in Unterzahl angreifst', fix: true,
    tt: (t) => ({ text: `in Unterzahl gewinnst du Gleichstände${t > 1 ? ` und bekommst +${t - 1} auf den höchsten Angriffswürfel` : ''}`, haken: '−1 Angriff, wenn du nicht in Unterzahl angreifst' }), mods: {},
  },
];
/** Relikte mit eigener Regel: Sie bringen immer etwas, auch wenn kein Wert steigt */
export const RELIKT_REGEL: readonly string[] = ['kundschafter', 'schleuder', 'heldenlied', 'todesmut', 'davidskrone'];
export const relicOf = (id: string) => RELICS.find((r) => r.id === id)!;
/** Wirkung und Nachteil eines Relikts auf Stufe t */
export function relicText(id: string, t = 1) {
  const r = relicOf(id), sc = (s?: string) => (s && t > 1 ? s.replace(/\d+/g, (n) => String(+n * t)) : s);
  return r.tt ? r.tt(t) : { text: sc(r.text)!, haken: sc(r.haken) };
}

/* ---------- Obergrenze der Verteidigung ---------- */

/** Von allen Verteidigungsboni zusammen wirken höchstens so viele Punkte je Wurf … */
export const DEF_MAX = 3;
/** … und höchstens so viele auf einem Würfel; der Rest verfällt */
export const DEF_MAX_WUERFEL = 2;

/* ---------- Bauten ---------- */

/** Plätze für Bauten: weniger, als es Bauten gibt, damit du wählen musst */
export const BUILDING_SLOTS = 2;
/** Höchste Stufe eines Baus; ein zweiter Kauf hebt die Stufe statt einen Platz zu belegen */
export const BUILDING_MAX_TIER = 3;
/** Verteidigung deiner Hauptstadt */
export const HAUPTSTADT_DEF = 1;
/** Festung: zusätzliche Verteidigung im Gebiet, auf jeder Stufe gleich, weil mehr an DEF_MAX verfallen würde */
export const FESTUNG_DEF = 2;
/** Festung: Armeen, die beim Setzen dazukommen, nach Stufe I/II/III */
export const FESTUNG_ARMEEN = [0, 2, 3] as const;
/** Mine: Gold am Gefechtsende, wenn das Gebiet noch dir gehört, nach Stufe I/II/III */
export const MINE_GOLD = [3, 5, 6] as const;
/** Heldenmal: zusätzlicher Angriff bei Angriffen in Unterzahl von hier aus, nach Stufe I/II/III (jeder Punkt geht auf den nächsten Würfel) */
export const HELDENMAL_ATK = [1, 2, 3] as const;

export const BUILDINGS: BuildingDef[] = [
  { id: 'heldenmal', name: 'Heldenmal', rarity: 0, mark: 'H', text: (t) => `+${HELDENMAL_ATK[t - 1]} Angriff, wenn du von hier aus in Unterzahl angreifst` },
  { id: 'mine', name: 'Mine', rarity: 0, mark: 'M', text: (t) => `+${MINE_GOLD[t - 1]} Gold am Gefechtsende, wenn das Gebiet noch dir gehört` },
  { id: 'festung', name: 'Festung', rarity: 1, mark: 'F', text: (t) => `+${FESTUNG_DEF} Verteidigung in diesem Gebiet, auch gegen Wellen${FESTUNG_ARMEEN[t - 1] ? `, und ${FESTUNG_ARMEEN[t - 1]} Armeen zusätzlich beim Setzen` : ''}` },
];
export const buildingOf = (id: string) => BUILDINGS.find((b) => b.id === id)!;
/** Zusatz zu jedem Bau */
export const BUILDING_RULE = 'Setze ihn zu Beginn jedes Gefechts auf ein eigenes Gebiet. Fällt das Gebiet, ist der Bau für den Rest des Gefechts verloren und steht im nächsten wieder.';

export const ORDERS: OrderDef[] = [
  { id: 'gewaltmarsch', name: 'Gewaltmarsch', rarity: 0, text: 'in diesem Zug zweimal verschieben' },
  { id: 'hinterhalt', name: 'Hinterhalt', rarity: 0, text: 'der nächste Angreifer greift mit nur einem Würfel an' },
  { id: 'waffenruhe', name: 'Waffenruhe', rarity: 1, text: 'die stärkste feindliche Fraktion setzt 1 Zug aus' },
];
export const orderOf = (id: string) => ORDERS.find((o) => o.id === id)!;

/* ---------- Missionen ---------- */

/** Belagerung: Faktor auf den Nachschub der Fraktionen in diesem Gefecht */
export const SIEGE_INCOME = 1.25;
/** Belagerung: zusätzlicher Zuschlag für die Hauptstadt beim Angreifen und Verstärken */
export const SIEGE_LUST = 4;

/**
 * Kronen (Schwierigkeit 1 bis 3): Last der Mission im Verhältnis zu deinen Armeen im ganzen Gefecht.
 * Bis zur ersten Schwelle eine Krone, bis zur zweiten zwei, darüber drei. Abgestimmt auf die Erfolgsquoten der Simulation (scripts/sim.ts).
 */
export const KRONEN_AB: Record<Exclude<MissionId, 'boss'>, readonly [number, number]> = {
  halten: [2.6, 4], landnahme: [0.32, 0.5], region: [0.35, 0.6], sturm: [0.27, 0.42], blitz: [0.32, 0.43], karawane: [0.45, 0.7], schluessel: [0.31, 0.46],
};
/** Belagerung: Umkreis um die Hauptstadt (Schritte), in dem Fraktionsarmeen voll zählen; weiter weg zählen sie halb */
export const KRONEN_NAH = 2;

/** Region: Zu Beginn gehört dir höchstens dieser Anteil der Zielregion … */
export const REGION_ANTEIL_MAX = 1 / 3;
/** … und mindestens so viele Gebiete fehlen dir */
export const REGION_FEHLT_MIN = 2;
/** Hauptstadtsturm: Besatzung der markierten Hauptstadt STURM_BASIS + STURM_PER_N · Gefecht */
export const STURM_BASIS = 4;
export const STURM_PER_N = 1;
/** Hauptstadtsturm: Verteidigung der markierten Hauptstadt */
export const STURM_DEF = 1;
/** Hauptstadtsturm: so viele Schritte liegt sie mindestens von deiner Hauptstadt weg */
export const STURM_ABSTAND = 2;
/** Hauptstadtsturm: Zuschlag für andere Fraktionen, die sie angreifen oder dafür verstärken */
export const STURM_LUST = 2;
/** Hauptstadtsturm: so viele verschiedene Generäle stehen als Belohnung zur Wahl */
export const STURM_GENERAELE = 2;
/** Blitzkrieg: letzte Runde des Gefechts */
export const BLITZ_RUNDEN = 3;
/** Blitzkrieg: geforderte Gebiete BLITZ_ZIEL + floor(Gefecht / BLITZ_ZIEL_JE) */
export const BLITZ_ZIEL = 5;
export const BLITZ_ZIEL_JE = 5;
/** Blitzkrieg: so viel Gold weniger kostet jeder Söldner im nächsten Gefecht */
export const BLITZ_RABATT = 1;
/** Karawane: so viele Schritte liegt ihr Ziel mindestens von deiner Hauptstadt weg */
export const KARAWANE_ABSTAND = 3;
/** Karawane: höchstens so viele Schritte je Zug */
export const KARAWANE_SCHRITTE = 2;
/** Karawane: Gold je Armee, die mit ihr ankommt, und Höchstbetrag */
export const KARAWANE_GOLD = 1;
export const KARAWANE_GOLD_MAX = 12;
/** Karawane: Zuschlag der Fraktionen für ihr Gebiet beim Angreifen und Verstärken */
export const KARAWANE_LUST = 2;
/** Schlüsselorte: so viele Orte, und Punkte bis zum Erfolg (1 je Ort zu Beginn deines Zuges) */
export const SCHLUESSEL_ORTE = 2;
export const SCHLUESSEL_PUNKTE = 5;
/** Schlüsselorte: angestrebte Entfernung von deiner Hauptstadt (Schritte) */
export const SCHLUESSEL_ABSTAND = 2;
/** Schlüsselorte: Zuschlag der Fraktionen beim Angreifen und Verstärken, und Garnison, die dort zu Beginn mindestens steht und die Fraktionen halten */
export const SCHLUESSEL_LUST = 1.5;
export const SCHLUESSEL_GARNISON = 3;

/** Weiter plündern nach erfüllter Mission: zusätzlicher Nachschub je Runde für jede Fraktion */
export const PLUENDERN_NACHSCHUB = 2;

/** Spielweise der Missionen: Jedes Angebot nennt eine ruhige und eine gewagte */
export const MISSION_STIL: Record<Exclude<MissionId, 'boss'>, 'ruhig' | 'gewagt'> = { halten: 'ruhig', schluessel: 'ruhig', landnahme: 'gewagt', region: 'gewagt', sturm: 'gewagt', blitz: 'gewagt', karawane: 'gewagt' };
/** Ab diesem Gefecht kann eine Mission angeboten werden */
export const MISSION_AB: Record<Exclude<MissionId, 'boss'>, number> = { halten: 1, schluessel: 1, landnahme: 1, region: 1, sturm: 3, blitz: 3, karawane: 6 };

/** Winter: so weit ziehen Armeen beim Verschieben */
export const WINTER_WEIT = 1;
/** Reiche Ernte: zusätzlicher Nachschub je Zug für dich und jede Fraktion */
export const ERNTE_NACHSCHUB = 2;
/** Modifikator je Angebot: ab diesem Gefecht mit dieser Chance; davor und vor Bossen nie */
export const MOD_CHANCE: readonly (readonly [ab: number, chance: number])[] = [[3, 0.25], [8, 0.5]];
/** Gefechts-Modifikatoren: text für die Karte, genau für die Einzelheiten */
export const GEFECHT_MODS: Record<GefechtModId, { name: string; text: string; genau: string }> = {
  nebel: { name: 'Nebel', text: 'gegnerische Armeen siehst du nur neben deinem Land', genau: 'Wem ein Gebiet gehört, siehst du immer. Wie viele Armeen dort stehen, siehst du nur, wenn es an dein Land grenzt.' },
  winter: { name: 'Winter', text: `Armeen ziehen nur ${WINTER_WEIT} Gebiet weit`, genau: `Beim Verschieben geht es für dich und alle Fraktionen nur ${WINTER_WEIT} Gebiet weit, egal wie hoch deine Bewegung ist. Nachrücken nach einer Eroberung bleibt gleich.` },
  ernte: { name: 'Reiche Ernte', text: `+${ERNTE_NACHSCHUB} Nachschub für alle`, genau: `Du und jede Fraktion bekommt jeden Zug ${ERNTE_NACHSCHUB} Armeen mehr. Grenzhorden und Freie Lande bekommen nichts.` },
};

/** Missionen, deren Belohnung kein festes Gold ist */
export const OHNE_GOLD: readonly MissionId[] = ['sturm', 'karawane', 'schluessel'];

/** Warnung auf der Missionskarte, wenn Scheitern den Run beendet */
export const ENDE_TEXT = 'Scheitern beendet den Feldzug';

export interface MissionDef {
  id: MissionId;
  name: string;
  ziel: string;
  /** Ziel in einer Zeile für die Missionskarte */
  kurz: string;
  /** Was sie schwer macht */
  schwer: string;
  /** Gold bei Erfolg */
  gold: number;
}
export const MISSIONS: Record<MissionId, MissionDef> = {
  // Id „halten“ aus alten Spielständen, heißt jetzt Belagerung
  halten: { id: 'halten', name: 'Belagerung', ziel: 'Hauptstadt bis zum Zuglimit halten', kurz: 'Deine Hauptstadt {l} Runden lang halten', schwer: `alle Gegner zielen auf deine Hauptstadt und bekommen +${Math.round((SIEGE_INCOME - 1) * 100)} % Nachschub`, gold: 4 },
  landnahme: { id: 'landnahme', name: 'Landnahme', ziel: 'am Ende mindestens {n} Gebiete besitzen', kurz: 'Am Ende {n} Gebiete besitzen', schwer: 'viel Land auf einmal halten, auch wo es dünn besetzt ist', gold: 10 },
  region: { id: 'region', name: 'Region', ziel: 'am Ende {r} komplett besitzen', kurz: 'Am Ende {r} besitzen, {h} von {a} hast du', schwer: 'jedes Gebiet der Region zählt, eins darf nicht fehlen', gold: 5 },
  sturm: { id: 'sturm', name: 'Hauptstadtsturm', ziel: 'die feindliche Hauptstadt {o} erobern ({w})', kurz: '{o} erobern ({w})', schwer: 'starke Besatzung und befestigt, sie wird jede Runde aufgefüllt, und andere Fraktionen wollen sie auch', gold: 0 },
  blitz: { id: 'blitz', name: 'Blitzkrieg', ziel: 'nach Runde {k} mindestens {n} Gebiete besitzen', kurz: 'Nach Runde {k} mindestens {n} Gebiete besitzen', schwer: `nur ${BLITZ_RUNDEN} Runden, und nach deinem letzten Zug greifen die Gegner noch einmal an`, gold: 8 },
  karawane: { id: 'karawane', name: 'Karawane', ziel: 'die Karawane von deiner Hauptstadt nach {o} bringen', kurz: 'Die Karawane nach {o} bringen', schwer: `sie zieht höchstens ${KARAWANE_SCHRITTE} Gebiete je Zug mit deinen Armeen, und die Fraktionen jagen sie`, gold: 0 },
  schluessel: { id: 'schluessel', name: 'Schlüsselorte', ziel: '{p} Punkte sammeln: 1 je Ort ({o}), den du zu Beginn deines Zuges hältst', kurz: '{o} halten, {p} Punkte sammeln', schwer: 'einer allein reicht nicht, und die Fraktionen wollen beide Orte', gold: 0 },
  boss: { id: 'boss', name: 'Bosskampf', ziel: 'Pflichtmission des Bosses erfüllen', kurz: 'Pflichtmission des Bosses erfüllen', schwer: 'ein riesiger Stapel zieht auf deine Hauptstadt zu', gold: 0 },
};

/** Bosse. rule, konter und ziel passen je in eine Zeile, genau steht in der Detailansicht. spieler: Name auf der Karte, wenn der andere eine Mehrzahl ist, heer: Stapel, der ausrückt, thron: Besatzung je Thron, beides als Grundwert und Zuwachs je Gefecht */
export const BOSSES: Record<BossId, { name: string; spieler?: string; rule: string; genau: string; konter: string; ziel: string; heer: [number, number]; thron: [number, number] }> = {
  kriegsherr: {
    name: 'Der Kriegsherr', rule: 'Sein riesiger Stapel zieht zu deiner Hauptstadt', konter: 'Weich aus, nimm seinen schwachen Thron',
    genau: 'Der Stapel sagt jeden Schritt eine Runde vorher an. Bedrohst du seinen Thron, kann er umkehren.',
    ziel: 'Erobere seinen Thron', heer: [20, 2], thron: [4, 0.4],
  },
  nebelkoenig: {
    name: 'Der Nebelkönig', rule: 'Du siehst nur Land, das an deins grenzt', konter: 'Breite dich früh aus, das lichtet den Nebel',
    genau: 'Besitzer und Armeen der übrigen Karte sind verborgen. Der Thron steht an einem von drei markierten Orten. Besitzt du ein Gebiet daneben, siehst du, ob er es ist.',
    ziel: 'Finde und erobere seinen Thron', heer: [0, 0], thron: [10, 1],
  },
  zwillinge: {
    name: 'Die Zwillingskönige', spieler: 'Das Zwillingsheer', rule: 'Zwei Throne, die kurz nacheinander fallen müssen', konter: 'Stell zuerst vor beiden Armeen bereit',
    genau: 'Nach dem ersten Thron muss der zweite bis zum Ende deines nächsten Zuges fallen. Sonst wird der erste mit halber Besatzung wieder besetzt, und deine Armeen dort weichen zurück.',
    ziel: 'Erobere beide Throne', heer: [0, 0], thron: [8, 0.6],
  },
};

export const HORDE_NAME = 'Grenzhorden';
export const NEUTRAL_NAME = 'Freie Lande';
export const FACTION_NAMES = ['Haus Vorrn', 'Die Sturmmark', 'Fürstin Kael', 'Der Salzbund'];

/** Gefechte mit Elitegegnern und Bossen (bei 20 Gefechten: 5/15 und 10/20) */
export const isBoss = (n: number, len: number) => n === Math.round(len / 2) || n === len;
export const isElite = (n: number, len: number) => n === Math.round(len / 4) || n === Math.round((len * 3) / 4);

/* ---------- Akte: jeder Akt endet mit einem Boss ---------- */

/** Letzte Gefechte der Akte (bei 20 Gefechten: 10 und 20) */
export const actEnds = (len: number) => [Math.round(len / 2), len];
/** Akt eines Gefechts (0 = Akt 1) */
export const actOf = (n: number, len: number) => Math.max(0, actEnds(len).findIndex((e) => n <= e));
/** Erstes und letztes Gefecht eines Akts */
export const actRange = (act: number, len: number): [number, number] => [act ? actEnds(len)[act - 1]! + 1 : 1, actEnds(len)[act]!];

/** Text zum Elitegefecht */
export const ELITE_INFO = { name: 'Elitegegner', rule: `KI ${Math.round((AI_ELITE - 1) * 100)} % stärker, größere Wellen`, lohn: 'episches Relikt' };
/** Muss die Mission in diesem Gefecht gelingen? */
export const isPflicht = (n: number, len: number) => isBoss(n, len) || isElite(n, len);


/* ---------- Freischaltungen über Runs: nur Abwechslung, nie dauerhafte Stärke ---------- */

/** Beschriftung der Fortschritte, z. B. „Eroberungen 18/25“ */
export const PROFIL_NAMES: Record<ProfilKey, string> = {
  runs: 'Feldzüge beendet', gefechte: 'Gefechte überstanden', missionen: 'Missionen erfüllt', eroberungen: 'Eroberungen',
  unterzahl: 'Eroberungen in Unterzahl', elite: 'Elitegegner besiegt', boss: 'Bosse besiegt', weit: 'Weitestes Gefecht',
};
/** Alles, was hier nicht steht, ist von Anfang an verfügbar. */
export const UNLOCKS: Unlock[] = [
  { key: 'runs', n: 1, text: 'Beende deinen ersten Feldzug, egal wie', lohn: [{ art: 'relic', id: 'altekarte' }] },
  { key: 'unterzahl', n: 5, text: 'Erobere insgesamt 5 Gebiete in Unterzahl', lohn: [{ art: 'merkmal', id: 'tollkuehn' }] },
  { key: 'unterzahl', n: 10, text: 'Erobere insgesamt 10 Gebiete in Unterzahl', lohn: [{ art: 'relic', id: 'davidskrone' }] },
  { key: 'eroberungen', n: 25, text: 'Erobere insgesamt 25 Gebiete', lohn: [{ art: 'relic', id: 'blutbanner' }] },
  { key: 'missionen', n: 5, text: 'Erfülle insgesamt 5 Missionen', lohn: [{ art: 'relic', id: 'kronbanner' }] },
  { key: 'gefechte', n: 10, text: 'Überstehe insgesamt 10 Gefechte', lohn: [{ art: 'merkmal', id: 'verschanzt' }] },
  { key: 'weit', n: 5, text: 'Erreiche Gefecht 5', lohn: [{ art: 'building', id: 'festung' }, { art: 'merkmal', id: 'baumeisterlich' }] },
  { key: 'elite', n: 1, text: 'Besiege einen Elitegegner', lohn: [{ art: 'relic', id: 'blutpakt' }] },
  { key: 'boss', n: 1, text: 'Besiege den ersten Boss', lohn: [{ art: 'volk', id: 'asche' }] },
];
/** So viele nächste Ziele nennt der Endbildschirm */
export const ZIELE_MAX = 2;
