/* ---------- Kronenfeldzug: Datentypen des Roguelite-Modus ---------- */

export type StatKey = 'heer' | 'nachschub' | 'angriff' | 'verteidigung' | 'beweglichkeit' | 'glueck' | 'steuern';
export type Stats = Record<StatKey, number>;

/** 0 Gewöhnlich, 1 Selten, 2 Episch, 3 Legendär */
export type Rarity = 0 | 1 | 2 | 3;
export type Terrain = 'flach' | 'wald' | 'berg';
export type VolkId = 'land' | 'stein' | 'steppe' | 'asche' | 'hain' | 'silber' | 'toten' | 'kueste';
export type MerkmalId = 'beritten' | 'pluendernd' | 'tollkuehn' | 'wachsam' | 'verschanzt' | 'baumeisterlich';
export type GenClass = 'ritter' | 'schuetzen' | 'taktiker' | 'pluenderer' | 'magier';
export type MissionId = 'halten' | 'landnahme' | 'region' | 'sturm' | 'blitz' | 'karawane' | 'schluessel' | 'boss';
export type BossId = 'kriegsherr' | 'nebelkoenig' | 'zwillinge';
/** Gegner-Boni ab Akt 2 */
export type FoeModId = 'tuerme' | 'kasse' | 'garde' | 'spaeher';
/** Modifikatoren eines Gefechts, stehen am Missionsangebot */
export type GefechtModId = 'nebel' | 'winter' | 'ernte';
export type OfferKind = 'general' | 'relic' | 'order' | 'building';
export type Outcome = 'sieg' | 'teil' | 'niederlage';

export interface Volk {
  id: VolkId;
  name: string;
  /** Grammatik für zusammengesetzte Namen: der, die, das oder Mehrzahl */
  genus: 'm' | 'f' | 'n' | 'pl';
  staerke: string;
  schwaeche: string;
  stil: string;
  /** Im Prototyp spielbar */
  playable: boolean;
  stats: Stats;
  /** Zusätzliche Auswahl bei jeder Beförderung */
  promoExtra?: number;
  /** Zusätzliche Verteidigung in Bergen */
  bergDef?: number;
  /** Faktor auf den Nachschub (ohne Regionen) */
  nachMul?: number;
  /** Höchstzahl der Verteidigungswürfel (sonst 2) */
  defDice?: number;
}

/** Zweite Hälfte der Wahl vor dem Run: gilt mit jedem Volk */
export interface Merkmal {
  id: MerkmalId;
  /** Eigenschaftswort ohne Endung, z. B. „Tollkühn“ */
  name: string;
  staerke: string;
  schwaeche: string;
  stil: string;
  mods?: Mods;
  /** Zusätzliche Verschiebungen je Zug */
  moves?: number;
  /** Faktor auf die ganze Beute je Eroberung */
  beute?: number;
  /** Kein Gebietsgold am Gefechtsende, auch nicht durch Relikte */
  ohneLand?: boolean;
  /** In Unterzahl: Bonus auf den höchsten Angriffswürfel */
  uzTop?: number;
  /** Unruhe bricht nie aus */
  ruhig?: boolean;
  /** Verteidigung für Gebiete, die in diesem Zug nicht angegriffen haben, bis zu deinem nächsten Zug */
  standDef?: number;
  /** Zufälliger Bau zum Start */
  startBau?: boolean;
  /** Zusätzliche Plätze (negativ: weniger) */
  bauPlatz?: number;
  reliktPlatz?: number;
}

/** Angebot vor dem Run: Volk und Merkmal, bei „Baumeisterlich“ mit dem ausgelosten Bau */
export interface Paar {
  volk: VolkId;
  merkmal: MerkmalId;
  bau?: string;
}

/** Wirkung eines Relikts oder Set-Bonus auf die Werte. */
export interface Mods {
  stats?: Partial<Stats>;
  /** Faktor auf Gold aus Gebieten und Beute (0.2 = +20 %) */
  gold?: number;
  /** Faktor auf Beute pro Eroberung */
  loot?: number;
  /** Zusätzliche Grundbeute je Eroberung (negativ: weniger) */
  lootBase?: number;
  /** Zusätzliches Gold je gehaltenem Gebiet am Gefechtsende */
  landGold?: number;
  /** Neuwürfe pro Zug */
  rerolls?: number;
  /** Faktor auf den Nachschub */
  nachMul?: number;
  /** Faktor auf die Heeresgröße */
  heerMul?: number;
  /** Zusätzliche Einsätze des Sturmrufers */
  storms?: number;
}

export interface GeneralDef {
  id: string;
  name: string;
  cls: GenClass;
  rarity: Rarity;
  text: (tier: number) => string;
}

export interface RelicDef {
  id: string;
  name: string;
  rarity: Rarity;
  text: string;
  /** Nachteil, getrennt angezeigt */
  haken?: string;
  /** Eigene Texte je Stufe; sonst werden die Zahlen in text und haken mit der Stufe malgenommen */
  tt?: (tier: number) => { text: string; haken?: string };
  /** Nachteil in mods wächst nicht mit der Stufe */
  fix?: boolean;
  mods: Mods;
}

export interface OwnedRelic {
  id: string;
  /** Stufe 1 bis RELIC_MAX_TIER, jede Stufe wirkt wie ein weiteres Exemplar */
  tier: number;
  /** Bisher bezahlt (Belohnungen zählen mit ihrem Shoppreis); Verkauf bringt die Hälfte */
  paid: number;
  /** Gewachsener Wert (Heldenlied: Gold je Gefecht) */
  grow?: number;
}

/** Bau: wird zu Beginn jedes Gefechts auf ein eigenes Gebiet gesetzt */
export interface BuildingDef {
  id: string;
  name: string;
  rarity: Rarity;
  /** Wirkung auf Stufe t */
  text: (t: number) => string;
  /** Kürzel auf der Karte */
  mark: string;
}

export interface OrderDef {
  id: string;
  name: string;
  rarity: Rarity;
  text: string;
}

export interface Offer {
  kind: OfferKind;
  id: string;
  rarity: Rarity;
  price: number;
  locked?: boolean;
  sold?: boolean;
}

export interface OwnedGeneral {
  id: string;
  /** Stufe 1 bis 4 */
  tier: number;
}

/** Zielregion der Mission Region, steht schon beim Angebot fest */
export interface RegionGoal {
  /** Index der Region auf der Gefechtskarte */
  i: number;
  name: string;
  bonus: number;
  /** Namen aller Gebiete der Region */
  gebiete: string[];
  /** So viele davon gehören dir zu Beginn */
  own: number;
}

/** Markiertes Gebiet einer Mission, steht schon beim Angebot fest */
export interface Ort {
  t: number;
  name: string;
}

export interface MissionOffer {
  id: MissionId;
  /** Schwierigkeit 1 bis 3 auf der Karte dieses Gefechts (fehlt in alten Spielständen) */
  kronen?: number;
  /** Landnahme und Blitzkrieg: geforderte Gebiete */
  target?: number;
  /** Region: Zielregion (fehlt in alten Spielständen) */
  region?: RegionGoal;
  /** Markierte Gebiete: Hauptstadt einer Fraktion, Ziel der Karawane oder die Schlüsselorte */
  orte?: Ort[];
  /** Hauptstadtsturm: Name der Fraktion, der sie zu Beginn gehört */
  wer?: string;
  /** Modifikator des Gefechts (fehlt, wenn keiner gilt, und in alten Spielständen) */
  mod?: GefechtModId;
  /** Karawane: Armeen, die mit ihr angekommen sind (steht erst nach dem Gefecht fest) */
  ankunft?: number;
}

export interface PromoOption {
  stat: StatKey;
  v: number;
}

export interface BattleRecord {
  n: number;
  outcome: Outcome;
  gold: number;
  /** Mission des Gefechts (fehlt in alten Spielständen) */
  mission?: MissionId;
}

export interface BattleResult {
  outcome: Outcome;
  /** Gold aus Gebieten, Beute und Steuern während des Gefechts */
  earned: number;
  /** Missionsbonus (0 bei Teilerfolg) */
  bonus: number;
  /** Sold für ein überstandenes Gefecht (fehlt in alten Spielständen) */
  sold?: number;
  missionDone: boolean;
  /** Belohnungs-Relikt (Mission Region) */
  relic?: string;
  /** Belohnung der Belagerung: Befehlskarte */
  order?: string;
  /** Belohnung der Schlüsselorte: Bau und seine neue Stufe, oder Gold, wenn keiner mehr passt */
  bau?: { id: string; tier: number };
  bauGold?: number;
  /** Belohnung des Blitzkriegs: Rabatt auf jeden Söldner im nächsten Gefecht */
  rabatt?: number;
  /** Belohnung des Hauptstadtsturms: der gewählte General */
  general?: string;
  /** Grund einer Niederlage: Hauptstadt gefallen oder Pflichtmission verfehlt */
  reason?: 'hauptstadt' | 'pflicht';
  /** Aufschlüsselung des Golds aus dem Gefecht (fehlt in alten Spielständen) */
  parts?: Pay;
  /** Missionsstand am Gefechtsende, z. B. „Region 4/5“ */
  progress?: string;
  /** Mission Region verfehlt: fehlende Gebiete mit Besitzer und Armeen */
  missing?: string;
}

/** Gold aus einem Gefecht nach Quelle */
export interface Pay {
  /** Gebietsgold am Gefechtsende, gehaltene Gebiete und Gold je Gebiet */
  land: number;
  landN: number;
  rate: number;
  /** Beute aus Eroberungen und deren Anzahl */
  loot: number;
  lootN: number;
  /** Besatzungssold und Anzahl gehaltener Eroberungen (fehlt in alten Spielständen) */
  hold?: number;
  holdN?: number;
  /** Steuern zu Beginn */
  tax: number;
  /** Weitere Posten am Gefechtsende, z. B. Heldenlied oder Mine */
  extra?: [string, number][];
}

/* ---------- Profil: Fortschritt über Runs, nur Freischaltungen ---------- */

/** Lebenszeit-Werte: Runs beendet, Gefechte überstanden, Missionen erfüllt, Eroberungen (auch in Unterzahl), Elite und Bosse besiegt, weitestes Gefecht */
export type ProfilKey = 'runs' | 'gefechte' | 'missionen' | 'eroberungen' | 'unterzahl' | 'elite' | 'boss' | 'weit';
/** Was eine Freischaltung bringt */
export interface Lohn {
  art: 'relic' | 'building' | 'volk' | 'merkmal';
  id: string;
}
export interface Unlock {
  key: ProfilKey;
  /** Ab diesem Wert freigeschaltet */
  n: number;
  /** Bedingung in Worten */
  text: string;
  lohn: Lohn[];
}
/** Eigener Spielstand neben dem Run (localStorage) */
export interface Profil {
  v: number;
  werte: Record<ProfilKey, number>;
  /** Freigeschaltet, als „art:id“; einmal frei bleibt frei */
  frei: string[];
  /** Einmalige Hinweise, die schon zu sehen waren, z. B. „welle“ */
  hinweise: string[];
  /** Zuletzt gezähltes Gefecht „seed:n“: zählt nach dem Neuladen nicht doppelt */
  zuletzt: string;
}

export type RunStage = 'volk' | 'mission' | 'battle' | 'result' | 'promo' | 'shop' | 'over' | 'won';

/** Bau im Besitz: Stufe und was er insgesamt gekostet hat */
export interface OwnedBuilding {
  id: string;
  tier: number;
  paid: number;
}

export interface Run {
  seed: number;
  volk: VolkId;
  /** Fehlt in alten Spielständen: Run ohne Merkmal */
  merkmal?: MerkmalId;
  /** Drei Paare zur Wahl vor dem Run, damit Neuladen nicht neu würfelt */
  wahl?: Paar[];
  /** Nummer des aktuellen oder nächsten Gefechts (ab 1) */
  n: number;
  length: number;
  stage: RunStage;
  /** Grundwerte inklusive Beförderungen */
  stats: Stats;
  gold: number;
  generals: OwnedGeneral[];
  relics: OwnedRelic[];
  /** Belohnungs-Relikt, das wegen voller Reliktleiste auf eine Entscheidung wartet */
  pending: { id: string; paid: number } | null;
  /** Bauten: jeder nur einmal, ein zweiter Kauf hebt die Stufe (in alten Spielständen Ids mit Doppelten) */
  buildings: OwnedBuilding[];
  orders: string[];
  missions: MissionOffer[];
  mission: MissionOffer | null;
  /** Fassung der Startaufstellung, für die die Angebote berechnet sind (fehlt in alten Spielständen) */
  aufstellung?: number;
  /** In welchem Gefecht jede Mission zuletzt angeboten wurde (fehlt in alten Spielständen) */
  angebote?: Partial<Record<MissionId, number>>;
  promo: PromoOption[];
  shop: Offer[];
  rerolls: number;
  result: BattleResult | null;
  history: BattleRecord[];
  /** Gegner-Boni im aktuellen oder nächsten Gefecht */
  foe: FoeModId[];
  /** Boss je Akt, ausgelost beim Start des Akts */
  bosses: BossId[];
  /** Analyse-Logs der letzten Gefechte (fehlt in alten Spielständen) */
  logs?: Report[];
  /** Belohnung des Hauptstadtsturms: diese Generäle stehen zur Wahl (fehlt in alten Spielständen) */
  generalWahl?: string[] | null;
  /** Blitzkrieg: Rabatt auf jeden Söldner im nächsten Gefecht (fehlt in alten Spielständen) */
  rabatt?: number;
  /** In diesem Run freigeschaltet, als „art:id“ (fehlt in alten Spielständen) */
  neu?: string[];
}

export type EreignisArt = 'welle' | 'unruhe';
/** Geplantes Ereignis: angekündigt zu Beginn von Runde r */
export interface Termin {
  r: number;
  k: EreignisArt;
}

export interface Unrest {
  t: number;
  /** Runden, bis die Unruhe von selbst endet */
  left: number;
}

/* ---------- Analyse-Log ---------- */

/** Kopf: Ausgangslage eines Gefechts */
export interface RepHead {
  version: string;
  datum: string;
  seed: number;
  /** Seed der Gefechtskarte */
  gseed: number;
  n: number;
  len: number;
  akt: number;
  elite: boolean;
  boss: string | null;
  karte: string;
  volk: string;
  /** Merkmal mit Wirkung (fehlt in alten Logs) */
  merkmal?: string;
  /** Wirksame Werte zu Beginn */
  werte: Record<StatKey | 'rerolls' | 'storms', number>;
  gold: number;
  relikte: string[];
  generaele: string[];
  sets: string[];
  bauten: string[];
  befehle: string[];
  mission: string;
  gegnerboni: string[];
  /** Modifikator des Gefechts mit Wirkung (fehlt, wenn keiner galt, und in alten Logs) */
  mod?: string;
  diff: number;
  limit: number;
  konstanten: Record<string, number>;
  spieler: string[];
  hauptstadt: number;
  gebiete: { id: number; name: string; region: number; gelaende: Terrain; kueste: boolean; nachbarn: number[] }[];
  regionen: { name: string; bonus: number; gebiete: number[] }[];
  /** Mission in Zahlen: geforderte Gebiete oder Zielgebiete (fehlt in alten Logs) */
  ziel?: { id: MissionId; anzahl?: number; gebiete?: number[] };
}

/** Beobachtungen der Rückschau „Was auffiel“ */
export type BeobArt = 'hauptstadt' | 'verlauf' | 'verpasst' | 'gewachsen' | 'ruhend' | 'wehr' | 'ziel';
export interface Beobachtung {
  art: BeobArt;
  /** Satz für das Ergebnis und das Log */
  m: string;
  /** Gebiete, die die kleine Karte hervorhebt */
  t: number[];
  /** Gewicht für die Auswahl */
  w: number;
}

/** Ein Ereignis: Runde, Spieler (-1 = keiner), Art, Text und Zahlen */
export interface RepEv {
  r: number;
  p: number;
  k: string;
  m: string;
  d?: Record<string, unknown>;
}

export interface RepEnd {
  runde: number;
  ausgang: Outcome;
  grund: string;
  mission: string;
  auszahlung: [string, number][];
  summe: number;
  gold: number;
  relikt?: string;
  /** Weitere Belohnungen in Worten (fehlt in alten Logs) */
  lohn?: string[];
  /** Endstand: Besitzer und Armeen je Gebiet (fehlt in alten Logs) */
  besitzer?: number[];
  armeen?: number[];
  /** Was nach Teilerfolg oder Niederlage auffiel (fehlt in alten Logs) */
  auffiel?: Beobachtung[];
}

export interface Report {
  head: RepHead;
  ev: RepEv[];
  end?: RepEnd;
}

/** Angekündigter Marsch des Bosses: Spieler p zieht in seinem nächsten Zug von from nach to */
export interface Plan {
  p: number;
  from: number;
  to: number;
  /** Angreifende Armeen bei der Ankündigung (angezeigt wird der aktuelle Stand, siehe planSize) */
  n: number;
}

/** Karawane der gleichnamigen Mission */
export interface Karawane {
  /** Gebiet, in dem sie steht */
  t: number;
  /** Schritte, die sie in diesem Zug noch ziehen kann */
  schritte: number;
  /** Schalter „Karawane zieht mit“ für das gerade gewählte Nachrücken oder Verlegen */
  mit?: boolean;
  /** Runde, in der ihr Gebiet fiel */
  verloren?: number;
}

/** Zustand eines laufenden Gefechts, hängt an Game.battle. */
export interface Battle {
  n: number;
  /** Letzte Runde; 0 = kein Zuglimit (Bossgefecht), siehe zugLimit */
  limit: number;
  capital: number;
  mission: MissionOffer;
  /** Mission Region: Index der festen Zielregion, sonst -1 */
  region: number;
  /** Runde, in der Hauptstadtsturm, Karawane oder Schlüsselorte erfüllt waren; das bleibt so bis zum Ende */
  erfuellt?: number;
  /** Nach erfüllter Mission hast du „Weiter plündern“ gewählt: Die Fraktionen bekommen mehr Nachschub */
  weiter?: boolean;
  karawane?: Karawane;
  /** Runde, in der dich eine Fraktion zuletzt angegriffen hat, je Spielerindex (fehlt in alten Spielständen) */
  letzterAngriff?: Record<number, number>;
  /** Schlüsselorte: Punkte bisher */
  punkte?: number;
  /** Rabatt auf jeden Söldner in diesem Gefecht (Blitzkrieg davor) */
  rabatt?: number;
  terrain: Terrain[];
  coast: boolean[];
  /** Spielerindex der Grenzhorden */
  horde: number;
  /** Spielerindex der Freien Lande (neutral, ziehen nie) */
  neutral: number;
  /** Spielerindex des Bosses oder -1 */
  boss: number;
  bossId: BossId | null;
  /** Throne des Bosses und ihre Startbesatzung (fehlen in alten Spielständen) */
  throne?: number[];
  besatzung?: number;
  /** Zwillingskönige: der Thron, der schon gefallen ist, und die Runde, bis zu deren Zugende auch der andere fallen muss */
  gefallen?: { t: number; bis: number };
  /** Nebelkönig: die drei möglichen Orte seines Throns, die davon schon widerlegten, und ob du ihn gefunden hast */
  orte?: number[];
  widerlegt?: number[];
  gefunden?: boolean;
  /** Kriegsherr: der Stapel kehrt gerade um, weil du seinen Thron bedrohst */
  umkehr?: boolean;
  /** Verluste des Bosses bei Angriffen auf dich, die noch keine Armee auf dem Thron gekostet haben */
  blutzoll?: number;
  /** Bossgefecht: so viele Gebiete zählen fürs Gebietsgold, festgehalten nach der letzten Runde mit Gold */
  landFest?: number;
  elite: boolean;
  /** Gegner-Boni in diesem Gefecht */
  foe: FoeModId[];
  /** Zeitplan der Ereignisse (fehlt in alten Spielständen) */
  termine?: Termin[];
  /** Runde, in der zuletzt eine Welle angekündigt wurde */
  welleIn?: number;
  /** Bisherige Besitzer der Landepunkte, damit Wellen nicht immer denselben treffen */
  welleAn?: number[];
  /** Mission Region: so viele Ereignisse trafen schon die Zielregion */
  zielEreignisse?: number;
  /** Angekündigter Landepunkt der nächsten Randwelle (höchstens einer, in alten Spielständen mehrere) */
  waves: number[];
  /** Angekündigter Marsch des Bosses (fehlt in alten Spielständen; früher auch Angriffe der Fraktionen) */
  plans: Plan[];
  /** Unruhe in eigenen Gebieten: Gebiet und verbleibende Runden */
  unrest: Unrest[];
  /** Gold, das im Gefecht verdient wurde */
  earned: number;
  /** Aufschlüsselung von earned (fehlt in alten Spielständen) */
  pay?: Pay;
  /** Eroberungen seit deinem letzten Zugbeginn, für den Besatzungssold (fehlt in alten Spielständen) */
  taken?: number[];
  /** Schon ausgezahlter Besatzungssold, höchstens OCCUPY_MAX (fehlt in alten Spielständen) */
  hold?: number;
  /** Vollständiges Log dieses Gefechts mit Runde (fehlt in alten Spielständen) */
  log?: { r: number; m: string }[];
  /** Analyse-Log dieses Gefechts (fehlt in alten Spielständen) */
  rep?: Report;
  /** Schwierigkeitsfaktor für den Nachschub der KI */
  diff: number;
  /** Gebiete, die in deinem letzten Zug angegriffen haben (Verschanzt) */
  angriffe?: number[];
  /** Verbleibende Verschiebungen in diesem Zug */
  moves: number;
  /** Neuwürfe in diesem Zug übrig */
  rerolls: number;
  /** Hinterhalt bereit (true) oder aktiv gegen ein Paar "a-d" */
  ambush: boolean | string;
  /** Angeheuerte Söldner: im ganzen Gefecht und in dieser Runde (fehlt in alten Spielständen) */
  soeldner?: { n: number; runde: number };
  /** Fraktion, die wegen Waffenruhe einen Zug aussetzt */
  truce: number;
  /** Geschütztes Gebiet (Sturmrufer) und Runde, bis zu der es gilt */
  shield: number;
  shieldUntil: number;
  storms: number;
  /** Befehlskarten, die schon gespielt wurden */
  used: string[];
  /** Laufender Angriff „a-d“ und ob er in Unterzahl begann (einmal je Angriff festgestellt) */
  uzAt?: string;
  uz?: boolean;
  /** Todesmut: so viele weitere Angriffe in diesem Zug zählen als Unterzahl */
  mut?: number;
  /** Gebiet je Bau (Index wie run.buildings, -1 = noch nicht gesetzt) und ob er gefallen ist */
  place?: number[];
  razed?: boolean[];
  /** Deine Eroberungen in diesem Gefecht, davon in Unterzahl (fürs Profil) */
  erob?: number;
  erobUz?: number;
  /** Wie oft Relikte und Bauten ausgelöst haben (Anzeige und Simulation) */
  trig?: Record<string, number>;
  /** Ergebnis, sobald das Gefecht vorbei ist */
  outcome?: Outcome;
}
