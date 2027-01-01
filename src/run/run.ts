import { rng, shuffle } from '../util.ts';
import {
  AUFSTELLUNG_V, BEWEG_ERSATZ_HEER, BLITZ_RABATT, BUILDINGS, BUILDING_MAX_TIER, BUILDING_SLOTS, BOSSES, DEF_MAX, DEF_MAX_WUERFEL, FESTUNG_DEF, CLASS_NAMES, FOE_MODS, FOE_MODS_FROM, GEFECHT_MODS, GENERALS, GENERAL_SLOTS, LAND_GOLD, MERKMALE, PAARE, VOELKER, LOOT_GOLD, MISSIONS, MISSION_AB, MISSION_STIL, MOD_CHANCE, OHNE_GOLD, ORDERS, PRICE_GROWTH, PROMO_OPTIONS, PROMO_OPTIONS_TEIL, PROMO_STEP, RARITY_FROM, RARITY_PRICE, RELICS, RELIC_MAX_TIER, RELIC_SLOTS, RUN_LENGTH, SET_BONUS, SHOP_SIZE, SOLD_BASE, SOLD_PER_N, STURM_GENERAELE, HEER_MIN, BRAND_GOLD, RELIKT_REGEL, GENERAL_MAX_TIER, QUARTIER_NACH, sturmZahl,
  actOf, buildingOf, generalOf, isBoss, isElite, isPflicht, merkmalOf, paarErlaubt, relicOf, relicText, volkOf,
} from './data.ts';
import { kronen } from './kronen.ts';
import { karawaneGold, missionAngebot } from './missionen.ts';
import { previewRegion } from './mapgen.ts';
import { istFrei } from './profil.ts';
import type { Battle, BattleResult, BossId, FoeModId, GefechtModId, GenClass, MissionId, MissionOffer, Mods, Offer, OfferKind, Outcome, OwnedBuilding, OwnedRelic, Paar, PromoOption, Rarity, Run, StatKey, Stats, VolkId } from './types.ts';

/* ---------- Kronenfeldzug: Ablauf eines Runs (ohne DOM) ---------- */

type Rnd = () => number;

export function newRun(seed = (Math.random() * 1e9) >>> 0, length = RUN_LENGTH): Run {
  return {
    seed, volk: 'land', n: 1, length, stage: 'volk',
    stats: { ...volkOf('land').stats }, gold: 0, generals: [], relics: [], pending: null, buildings: [], orders: [],
    missions: [], mission: null, promo: [], shop: [], rerolls: 0, result: null, history: [], foe: [], bosses: [], generalWahl: null, logs: [], neu: [], wahl: rollPaare(rng(seed)),
  };
}

/** Drei Paare aus Volk und Merkmal, nur Freigeschaltetes: drei verschiedene Merkmale, mindestens zwei Völker. */
export function rollPaare(r: Rnd = Math.random): Paar[] {
  const voelker = VOELKER.filter((v) => v.playable && istFrei('volk', v.id)).map((v) => v.id), bauten = BUILDINGS.filter((b) => istFrei('building', b.id));
  const wahl = (merkmal: Paar['merkmal'], nicht?: VolkId) => {
    const pool = voelker.filter((v) => paarErlaubt(v, merkmal)), frei = pool.filter((v) => v !== nicht), L = frei.length ? frei : pool;
    return L[(r() * L.length) | 0]!;
  };
  // Merkmale, die nicht zu jedem Volk passen, zuerst: so bleibt für das zweite Paar immer ein anderes Volk übrig
  const M = shuffle(MERKMALE.filter((m) => istFrei('merkmal', m.id)), r).slice(0, PAARE).sort((a, b) => voelker.filter((v) => paarErlaubt(v, a.id)).length - voelker.filter((v) => paarErlaubt(v, b.id)).length);
  const out: Paar[] = [];
  for (const m of M) out.push({ volk: wahl(m.id, out.length === 1 ? out[0]!.volk : undefined), merkmal: m.id, ...(m.startBau ? { bau: bauten[(r() * bauten.length) | 0]!.id } : {}) });
  return shuffle(out, r);
}

/** Paar für den ganzen Run festlegen; „Baumeisterlich“ bringt den ausgelosten Bau mit. */
export function choosePaar(run: Run, p: Paar, r: Rnd = Math.random) {
  run.merkmal = p.merkmal;
  run.buildings = p.bau ? [{ id: p.bau, tier: 1, paid: priceOf(run.n, 'building', buildingOf(p.bau).rarity) }] : [];
  chooseVolk(run, p.volk, r);
}

export function chooseVolk(run: Run, id: VolkId, r: Rnd = Math.random) {
  const v = volkOf(id);
  run.volk = id;
  run.stats = { ...v.stats };
  delete run.wahl;
  run.stage = 'mission';
  prepareBattle(run, r);
}

/** Alte Spielstände: fehlende Felder mit Standardwerten ergänzen. b: laufendes Gefecht, dessen gesetzte Bauten mit zusammengelegt werden. */
export function migrateRun(run: Run, b?: Pick<Battle, 'place' | 'razed'>) {
  run.foe = run.foe || [];
  run.bosses = run.bosses || [];
  run.pending = run.pending ?? null;
  run.generalWahl = run.generalWahl ?? null;
  legeBautenZusammen(run, b);
  run.logs = run.logs || [];
  run.neu = run.neu || [];
  // Was früher angeboten wurde, steht nur für die gewählten Missionen fest
  if (!run.angebote) {
    run.angebote = {};
    for (const h of run.history) if (h.mission && h.mission !== 'boss') run.angebote[h.mission] = h.n;
    if (run.stage === 'mission' || run.stage === 'battle') merkeAngebot(run);
  }
  // Früher eine Liste von Ids mit Doppelten: gleiche Relikte werden zu einer höheren Stufe zusammengelegt
  const old = run.relics as (OwnedRelic | string)[];
  if (old.some((x) => typeof x === 'string')) {
    run.relics = [];
    for (const x of old) {
      const o = typeof x === 'string' ? { id: x, tier: 1, paid: priceOf(run.n, 'relic', relicOf(x).rarity) } : x, have = run.relics.find((r) => r.id === o.id);
      if (!have) run.relics.push(o);
      else if (have.tier < RELIC_MAX_TIER) (have.tier++, (have.paid += o.paid));
    }
  }
  // Früher gab es nur einen Boss: Der zweite wird neu ausgelost, außer sein Gefecht läuft schon
  if (run.bosses[1] && run.bosses[1] === run.bosses[0] && !(run.stage === 'battle' && run.n === run.length) && !run.history.some((h) => h.n === run.length)) run.bosses.length = 1;
  if (run.stage !== 'volk') rollBosses(run);
  else run.wahl ??= rollPaare(rng(run.seed));
  // Gefecht noch nicht begonnen: Karte und Aufstellung können heute andere sein, die Angebote nennen dann falsche Gebiete
  if (run.aufstellung !== AUFSTELLUNG_V && (run.stage === 'mission' || (run.stage === 'battle' && !b))) {
    run.missions = run.missions.map((m) => erneuere(run, m));
    if (run.mission) run.mission = erneuere(run, run.mission);
    run.aufstellung = AUFSTELLUNG_V;
  }
  // Angebote ohne feste Zielregion nachtragen
  if (run.stage === 'mission') for (const m of run.missions) if (m.id === 'region') m.region ??= previewRegion(run, true);
  return run;
}

/** Angebot mit derselben Mission und demselben Modifikator für die heutige Karte; geht sie dort nicht mehr, wird daraus die Belagerung. */
function erneuere(run: Run, m: MissionOffer): MissionOffer {
  if (m.id === 'boss') return m;
  const region = m.id === 'region' ? previewRegion(run, true) : undefined, neu = missionAngebot(run, m.id) ?? (region ? { id: m.id, region } : defaultMission(run));
  return { ...neu, kronen: kronen(run, neu), ...(m.mod ? { mod: m.mod } : {}) };
}

/**
 * Früher eine Liste von Ids mit Doppelten: gleiche Bauten werden zu einer höheren Stufe, was darüber hinausgeht, bringt den halben Preis.
 * Im laufenden Gefecht gilt der Ort eines Exemplars, das noch steht, sonst eines, das noch gesetzt werden kann. Mehr verschiedene Bauten als Plätze darfst du behalten.
 */
function legeBautenZusammen(run: Run, b?: Pick<Battle, 'place' | 'razed'>) {
  const old = (run.buildings ?? []) as (OwnedBuilding | string)[];
  run.buildings = old.filter((x) => typeof x !== 'string');
  if (run.buildings.length === old.length) return;
  const orte: number[][] = [];
  old.forEach((x, i) => {
    const o = typeof x === 'string' ? { id: x, tier: 1, paid: priceOf(run.n, 'building', buildingOf(x).rarity) } : x, j = run.buildings.findIndex((y) => y.id === o.id), have = run.buildings[j];
    if (!have) orte[run.buildings.push(o) - 1] = [i];
    else {
      (orte[j] ??= []).push(i);
      if (have.tier < BUILDING_MAX_TIER) (have.tier++, (have.paid += o.paid));
      else run.gold += Math.floor(o.paid / 2);
    }
  });
  if (!b?.place) return;
  // Rang: steht noch, noch zu setzen, sonst gefallen oder ungenutzt
  const { place, razed = [] } = b, rang = (i: number) => (place[i]! >= 0 && !razed[i] ? 2 : place[i] === -1 ? 1 : 0), wahl = orte.map((L) => L.reduce((x, y) => (rang(y) > rang(x) ? y : x)));
  b.place = wahl.map((i) => place[i] ?? -2);
  b.razed = wahl.map((i) => !!razed[i]);
}

/** Boss des aktuellen Akts auslosen, falls noch keiner feststeht. Kein Boss kommt in einem Run zweimal. */
export function rollBosses(run: Run, r: Rnd = Math.random) {
  const a = actOf(run.n, run.length), ids = Object.keys(BOSSES) as BossId[];
  while (run.bosses.length <= a) {
    const L = ids.filter((x) => !run.bosses.includes(x));
    run.bosses.push(L[(r() * L.length) | 0]!);
  }
}

/** Boss eines Akts (Standard: Akt des aktuellen Gefechts) */
export const bossOf = (run: Run, act = actOf(run.n, run.length)): BossId => run.bosses[act] ?? 'kriegsherr';

/** Nächstes Gefecht vorbereiten: Boss des Akts, Missionen und Gegner-Boni auslosen. */
export function prepareBattle(run: Run, r: Rnd = Math.random) {
  rollBosses(run, r);
  run.missions = rollMissions(run, r);
  run.aufstellung = AUFSTELLUNG_V;
  merkeAngebot(run);
  run.mission = run.missions.length ? null : defaultMission(run);
  run.foe = rollFoe(run.n, r);
}

/** Festhalten, was vor Gefecht run.n angeboten wurde */
function merkeAngebot(run: Run) {
  for (const m of run.missions) (run.angebote ??= {})[m.id] = run.n;
}

/** Gegner-Boni: ab Gefecht 11 einer, ab Gefecht 15 zwei. */
export function rollFoe(n: number, r: Rnd = Math.random): FoeModId[] {
  const k = FOE_MODS_FROM.filter((f) => n >= f).length;
  return shuffle(Object.keys(FOE_MODS) as FoeModId[], r).slice(0, k);
}

/* ---------- Missionen ---------- */

export const landTarget = (n: number) => 6 + Math.floor(n / 5);

/**
 * Zwei Missionen zur Wahl, erst eine ruhige, dann eine gewagte; vor einem Boss gibt es keine Wahl. Nur was auf der Karte des Gefechts geht.
 * Es kommt immer die, die am längsten nicht angeboten wurde, bei Gleichstand entscheidet der Zufall. Von einem Gefecht zum nächsten wiederholt sich
 * deshalb nichts, solange es eine andere gibt, und jede Mission kommt in fünf Gefechten mit Wahl mindestens einmal dran.
 */
export function rollMissions(run: Run, r: Rnd = Math.random): MissionOffer[] {
  if (isBoss(run.n, run.length)) return [];
  const zuletzt = (id: MissionId) => run.angebote?.[id] ?? 0, ids = Object.keys(MISSION_STIL) as (keyof typeof MISSION_STIL)[];
  return (['ruhig', 'gewagt'] as const).flatMap((stil) => {
    const L = shuffle(ids.filter((id) => MISSION_STIL[id] === stil && run.n >= MISSION_AB[id]), r).sort((a, b) => zuletzt(a) - zuletzt(b));
    for (const id of L) {
      const m = missionAngebot(run, id);
      if (!m) continue;
      const mod = rollMod(run.n, run.length, r);
      return [{ ...m, kronen: kronen(run, m), ...(mod ? { mod } : {}) }];
    }
    return [];
  });
}

/** Modifikator für ein Angebot auslosen, sonst undefined */
export function rollMod(n: number, len: number, r: Rnd = Math.random): GefechtModId | undefined {
  const chance = isBoss(n, len) ? 0 : (MOD_CHANCE.findLast(([ab]) => n >= ab)?.[1] ?? 0), L = Object.keys(GEFECHT_MODS) as GefechtModId[];
  return r() < chance ? L[(r() * L.length) | 0] : undefined;
}

/** Mission ohne Wahl: vor dem Boss dessen Pflichtmission, sonst Belagerung. */
export const defaultMission = (run: Run): MissionOffer => ({ id: isBoss(run.n, run.length) ? 'boss' : 'halten' });

export function chooseMission(run: Run, i: number) {
  run.mission = run.missions[i] ?? run.mission ?? defaultMission(run);
  run.stage = 'battle';
}

/** Gold der Mission vor allen Boni; bei der Karawane zählen die angekommenen Armeen (steht das noch nicht fest: der Höchstbetrag) */
export const missionGold = (run: Run, m: MissionOffer) => (m.id === 'karawane' ? karawaneGold(m.ankunft ?? Infinity) : OHNE_GOLD.includes(m.id) ? 0 : MISSIONS[m.id].gold + Math.floor(run.n / 2));

/** Was ein Erfolg bringt: Gold mit allen Boni, Seltenheit des Belohnungs-Relikts, Befehlskarte, Generäle zur Wahl, Bau, Söldner-Rabatt */
export function missionLohn(run: Run, m: MissionOffer): { gold: number; relikt?: Rarity; befehl: boolean; generaele?: number; bau?: boolean; rabatt?: number } {
  const elite = isElite(run.n, run.length);
  return {
    gold: Math.round(missionGold(run, m) * eff(run).goldMul) + (isBoss(run.n, run.length) ? 20 + run.n : 0),
    ...(elite ? { relikt: 2 as const } : m.id === 'region' ? { relikt: 1 as const } : {}),
    befehl: m.id === 'halten',
    ...(m.id === 'sturm' ? { generaele: STURM_GENERAELE } : m.id === 'schluessel' ? { bau: true } : m.id === 'blitz' ? { rabatt: BLITZ_RABATT } : {}),
  };
}

/** So viele Beförderungen stehen nach Sieg oder Teilerfolg zur Wahl */
export const promoZahl = (run: Run, k: number) => Math.min(Object.keys(PROMO_STEP).length, k + (volkOf(run.volk).promoExtra || 0));

/** Was passiert, wenn die Mission misslingt; Zahlen aus den Regeln, weil Völker sie ändern */
export function missionFolge(run: Run, m: MissionOffer): string {
  if (isPflicht(run.n, run.length)) return 'Verfehlt: Der Feldzug endet.';
  if (m.id === 'halten') return 'Fällt die Hauptstadt, endet der Feldzug.';
  return `Verfehlt: kein Missionsbonus, nur ${promoZahl(run, PROMO_OPTIONS_TEIL)} statt ${promoZahl(run, PROMO_OPTIONS)} Beförderungen zur Wahl.`;
}

/* ---------- Werte ---------- */

/** Plätze in der Reliktleiste und für Bauten, mit Merkmal */
export const relicSlots = (run: Run) => RELIC_SLOTS + (merkmalOf(run.merkmal)?.reliktPlatz ?? 0);
export const buildingSlots = (run: Run) => BUILDING_SLOTS + (merkmalOf(run.merkmal)?.bauPlatz ?? 0);

export interface Eff extends Stats {
  goldMul: number;
  /** Gold je gehaltenem Gebiet am Gefechtsende */
  landGold: number;
  /** Grundbeute je Eroberung */
  lootBase: number;
  lootMul: number;
  rerolls: number;
  storms: number;
  /** Summe der Stufen je General */
  tiers: Record<string, number>;
  /** Höchste Stufe je General */
  top: Record<string, number>;
  sets: Partial<Record<GenClass, number>>;
}

/** Wirkung m, k-fach (Reliktstufe) */
function addMods(e: Eff, m: Mods, mul: { nach: number; heer: number }, k = 1) {
  for (const [key, v] of Object.entries(m.stats || {})) e[key as StatKey] += v * k;
  e.goldMul += (m.gold || 0) * k;
  e.lootMul += (m.loot || 0) * k;
  e.lootBase += (m.lootBase || 0) * k;
  e.landGold += (m.landGold || 0) * k;
  e.rerolls += (m.rerolls || 0) * k;
  e.storms += (m.storms || 0) * k;
  mul.nach += (m.nachMul || 0) * k;
  mul.heer += (m.heerMul || 0) * k;
}

/** Wirksame Werte: Grundwerte, Beförderungen, Merkmal, Relikte, Generäle und Set-Boni. */
export function eff(run: Run): Eff {
  const e: Eff = { ...run.stats, goldMul: 1, landGold: LAND_GOLD, lootBase: LOOT_GOLD, lootMul: 1, rerolls: 0, storms: 0, tiers: {}, top: {}, sets: {} }, mul = { nach: 1, heer: 1 }, mm = merkmalOf(run.merkmal);
  if (mm?.mods) addMods(e, mm.mods, mul);
  for (const o of run.relics) addMods(e, relicOf(o.id).mods, mul, relicOf(o.id).fix ? 1 : o.tier);
  const cnt: Partial<Record<GenClass, number>> = {};
  for (const g of run.generals) {
    e.tiers[g.id] = (e.tiers[g.id] || 0) + g.tier;
    e.top[g.id] = Math.max(e.top[g.id] || 0, g.tier);
    const c = generalOf(g.id).cls;
    cnt[c] = (cnt[c] || 0) + 1;
  }
  e.nachschub += QUARTIER_NACH * (e.tiers.quartier || 0);
  if (e.top.sturm) e.storms += sturmZahl(e.top.sturm);
  for (const [c, n] of Object.entries(cnt) as [GenClass, number][]) {
    const lv = Math.min(3, Math.floor(n / 2));
    if (lv) {
      e.sets[c] = lv;
      addMods(e, SET_BONUS[c].mods(lv), mul);
    }
  }
  e.rerolls += Math.floor(Math.max(0, e.glueck) / 3);
  e.nachschub = Math.max(1, Math.round(e.nachschub * mul.nach * (volkOf(run.volk).nachMul ?? 1)));
  // Schwere Rüstung kostet immer etwas: Was die Bewegung nicht mehr hergibt, geht vom Heer ab
  const ersatz = Math.min(relicTier(run, 'ruestung'), Math.max(0, 1 - e.beweglichkeit));
  e.heer = Math.max(HEER_MIN, Math.round(e.heer * mul.heer) - BEWEG_ERSATZ_HEER * ersatz);
  e.beweglichkeit = Math.max(1, e.beweglichkeit);
  e.steuern = Math.max(0, e.steuern);
  e.lootBase = Math.max(0, e.lootBase);
  e.lootMul *= mm?.beute ?? 1;
  if (mm?.ohneLand) e.landGold = 0;
  e.glueck = Math.max(0, e.glueck);
  return e;
}

/** Woraus ein Wert besteht: Grundwert, Merkmal, Relikte und Set-Boni (für das Analyse-Log) */
export function statParts(run: Run, key: 'angriff' | 'verteidigung' | 'nachschub'): [string, number][] {
  const e = eff(run), out: [string, number][] = [['Grundwert', run.stats[key]]], mm = merkmalOf(run.merkmal);
  if (mm) out.push([mm.name, mm.mods?.stats?.[key] || 0]);
  for (const o of run.relics) out.push([relicOf(o.id).name, (relicOf(o.id).mods.stats?.[key] || 0) * (relicOf(o.id).fix ? 1 : o.tier)]);
  for (const [c, lv] of Object.entries(e.sets) as [GenClass, number][]) out.push([`Set ${CLASS_NAMES[c]}`, SET_BONUS[c].mods(lv).stats?.[key] || 0]);
  if (key === 'nachschub') out.push(['Quartiermeister', QUARTIER_NACH * (e.tiers.quartier || 0)]);
  const v = volkOf(run.volk), mal = key === 'nachschub' ? v.nachMul : undefined, vor = mal ? Math.round(e.nachschub / mal) : e[key];
  // Faktoren und Untergrenzen (z. B. Blutpakt), zuletzt der Faktor des Volks
  out.push(['Faktoren', vor - out.reduce((s, x) => s + x[1], 0)]);
  if (mal) out.push([v.name, e[key] - vor]);
  return out.filter(([, v]) => v);
}

/* ---------- Gefechtsende ---------- */

/** So viel Verteidigung wirkt bei diesem Volk höchstens (mit vollen Würfeln) */
export const defMax = (run: Run) => Math.min(DEF_MAX, DEF_MAX_WUERFEL * (volkOf(run.volk).defDice ?? 2));

/** Hinweis an einem Angebot, dessen Verteidigung über die Obergrenze hinausgeht und nichts mehr bringt, sonst '' */
export function defHinweis(run: Run, o: { kind: OfferKind | 'promo'; id: string }): string {
  const vor = eff(run).verteidigung, neu: Run = { ...run, stats: { ...run.stats }, relics: run.relics.map((x) => ({ ...x })), generals: run.generals.map((x) => ({ ...x })) };
  let nach = vor;
  if (o.kind === 'building') nach += o.id === 'festung' && !buildingTier(run, 'festung') ? FESTUNG_DEF : 0;
  else {
    if (o.kind === 'promo') neu.stats[o.id as StatKey] += PROMO_STEP[o.id as StatKey];
    if (o.kind === 'general') neu.generals.push({ id: o.id, tier: 1 });
    if (o.kind === 'relic') {
      const have = neu.relics.find((x) => x.id === o.id);
      if (have) have.tier++;
      else neu.relics.push({ id: o.id, tier: 1, paid: 0 });
    }
    if (o.kind === 'general') mergeGenerals(neu);
    nach = eff(neu).verteidigung;
  }
  const max = defMax(run);
  return nach > vor && vor >= max ? `Mehr Verteidigung bringt dir nichts: Du hast ${vor}, höchstens ${max} wirken` : '';
}

/** Nachteil eines Relikts auf Stufe t, wie er diesen Run wirklich trifft */
export function hakenText(run: Run, id: string, t: number): string | undefined {
  if (id !== 'ruestung') return relicText(id, t).haken;
  const ohne = run.relics.filter((x) => x.id !== id), a = eff({ ...run, relics: ohne }), b = eff({ ...run, relics: [...ohne, { id, tier: t, paid: 0 }] }), bew = a.beweglichkeit - b.beweglichkeit, heer = a.heer - b.heer;
  return [bew ? `−${bew} Bewegung` : '', heer ? `−${heer} Heer, weil deine Bewegung nicht unter 1 fällt` : ''].filter(Boolean).join(', ');
}

/** Gold für gehaltene Gebiete am Gefechtsende. */
export const landGold = (e: Eff, held: number) => Math.round(Math.floor(held * e.landGold) * e.goldMul);

/** Sold für ein überstandenes Gefecht n */
export const soldOf = (e: Eff, n: number) => Math.round((SOLD_BASE + SOLD_PER_N * n) * e.goldMul);

/** Ergebnis eines Gefechts verbuchen. */
export function settle(run: Run, outcome: Outcome, earned: number, missionDone: boolean, r: Rnd = Math.random): BattleResult {
  const m = run.mission ?? defaultMission(run), e = eff(run), sold = outcome === 'niederlage' ? 0 : soldOf(e, run.n);
  let bonus = 0, relic: string | undefined, order: string | undefined, lohnBau: Pick<BattleResult, 'bau' | 'bauGold'> = {};
  const rabatt = outcome === 'sieg' ? missionLohn(run, m).rabatt : undefined;
  if (outcome === 'sieg') {
    const lohn = missionLohn(run, m);
    bonus = lohn.gold;
    if (lohn.relikt !== undefined) relic = randomRelic(run, lohn.relikt, r) ?? (m.id === 'region' ? randomRelic(run, 1, r) : undefined);
    if (lohn.befehl) run.orders.push((order = ORDERS[(r() * ORDERS.length) | 0]!.id));
    if (lohn.bau) lohnBau = schenkeBau(run, r);
    if (lohn.generaele) run.generalWahl = generalAuswahl(run, lohn.generaele, r);
    if (rabatt) run.rabatt = rabatt;
  }
  if (relic && addRelic(run, relic, priceOf(run.n, 'relic', relicOf(relic).rarity)) === 'voll') run.pending = { id: relic, paid: priceOf(run.n, 'relic', relicOf(relic).rarity) };
  const gold = earned + bonus + sold + (lohnBau.bauGold ?? 0);
  run.gold += gold;
  const res: BattleResult = { outcome, earned, bonus, sold, missionDone, relic, ...(order ? { order } : {}), ...(rabatt ? { rabatt } : {}), ...lohnBau };
  run.result = res;
  run.history.push({ n: run.n, outcome, gold, mission: m.id });
  run.stage = 'result';
  return res;
}

/** Zufälliges Belohnungs-Relikt aus den freigeschalteten; Relikte auf höchster Stufe kommen nicht mehr. */
function randomRelic(run: Run, rarity: Rarity, r: Rnd) {
  const pool = RELICS.filter((x) => x.rarity === rarity && istFrei('relic', x.id) && (run.relics.find((o) => o.id === x.id)?.tier ?? 0) < RELIC_MAX_TIER);
  const L = nuetzlich(run, pool.map((x) => ({ kind: 'relic' as const, id: x.id })));
  return L.length ? L[(r() * L.length) | 0]!.id : undefined;
}

/** Belohnung der Schlüsselorte: ein zufälliger Bau, der auf einen freien Platz passt oder eine Stufe steigen kann; passt keiner, die Hälfte eines Preises in Gold. */
function schenkeBau(run: Run, r: Rnd): Pick<BattleResult, 'bau' | 'bauGold'> {
  const frei = BUILDINGS.filter((b) => istFrei('building', b.id)), pool = frei.filter((b) => {
    const t = buildingTier(run, b.id);
    return t ? t < BUILDING_MAX_TIER : run.buildings.length < buildingSlots(run);
  }), L = pool.length ? nuetzlich(run, pool.map((b) => ({ kind: 'building' as const, id: b.id }))).map((x) => buildingOf(x.id)) : frei, b = L[(r() * L.length) | 0]!, paid = priceOf(run.n, 'building', b.rarity);
  if (!pool.length) return { bauGold: Math.floor(paid / 2) };
  nimmBau(run, b.id, paid);
  return { bau: { id: b.id, tier: buildingTier(run, b.id) } };
}

/** Belohnung des Hauptstadtsturms: k verschiedene Generäle zur Wahl, nur aus Seltenheiten, die es im Shop schon gibt */
export function generalAuswahl(run: Run, k: number, r: Rnd = Math.random): string[] {
  const L = shuffle(GENERALS.filter((g) => g.rarity <= maxRarity(run.n)), r).map((g) => ({ kind: 'general' as const, id: g.id }));
  return guteZuerst(run, L).slice(0, k).map((g) => g.id);
}

/** Ist für diesen General Platz, oder wird er gleich mit einem vorhandenen zusammengelegt? */
export const generalPasst = (run: Run, id: string) => run.generals.length < GENERAL_SLOTS || run.generals.some((g) => g.id === id && g.tier === 1);

/** General i aus der Belohnung nehmen (i < 0: auslassen). Sind alle Plätze belegt, muss dafür General sell gehen; ohne passt es nicht: false. */
export function waehleGeneral(run: Run, i: number, sell = -1): boolean {
  const id = run.generalWahl?.[i];
  if (id && !generalPasst(run, id)) {
    if (!run.generals[sell]) return false;
    sellGeneral(run, sell);
  }
  run.generalWahl = null;
  if (!id) return true;
  run.generals.push({ id, tier: 1 });
  mergeGenerals(run);
  if (run.result) run.result.general = id;
  return true;
}

/* ---------- Reliktleiste ---------- */

/** Stufe eines Relikts im Besitz (0 = nicht vorhanden) */
export const relicTier = (run: Run, id: string) => run.relics.find((o) => o.id === id)?.tier ?? 0;

/** Stufe eines Baus im Besitz (0 = nicht vorhanden) */
export const buildingTier = (run: Run, id: string) => run.buildings.find((o) => o.id === id)?.tier ?? 0;
/** Name eines Baus mit Stufe, z. B. „Mine II“ */
export const bauName = (o: OwnedBuilding) => `${buildingOf(o.id).name} ${'I'.repeat(o.tier)}`;

/** Relikt hinzufügen: neues Relikt, höhere Stufe eines vorhandenen oder 'voll' (nichts geändert). */
export function addRelic(run: Run, id: string, paid: number): 'neu' | 'stufe' | 'voll' | 'max' {
  const have = run.relics.find((o) => o.id === id);
  if (have) {
    if (have.tier >= RELIC_MAX_TIER) return 'max';
    have.tier++;
    have.paid += paid;
    return 'stufe';
  }
  if (run.relics.length >= relicSlots(run)) return 'voll';
  run.relics.push({ id, tier: 1, paid });
  return 'neu';
}

/** Relikt verkaufen: bringt die Hälfte dessen, was es gekostet hat. */
export function sellRelic(run: Run, i: number) {
  const o = run.relics[i];
  if (!o) return 0;
  const g = Math.floor(o.paid / 2);
  run.gold += g;
  run.relics.splice(i, 1);
  return g;
}

/** Wartendes Belohnungs-Relikt: Relikt i verkaufen und die Belohnung nehmen (i < 0: Belohnung auslassen). */
export function resolvePending(run: Run, i: number) {
  const p = run.pending;
  if (!p) return;
  run.pending = null;
  if (i < 0 || !run.relics[i]) return;
  sellRelic(run, i);
  addRelic(run, p.id, p.paid);
}

/** Nach der Ergebnisanzeige: Beförderung, Run-Ende oder Sieg. Ein Teilerfolg bringt eine Beförderung mit weniger Auswahl. */
export function afterResult(run: Run, r: Rnd = Math.random) {
  const o = run.result?.outcome;
  run.pending = null;
  run.generalWahl = null;
  if (o === 'niederlage') run.stage = 'over';
  else if (run.n >= run.length) run.stage = 'won';
  else {
    run.stage = 'promo';
    run.promo = promoOptions(run, r, o === 'teil' ? PROMO_OPTIONS_TEIL : PROMO_OPTIONS);
  }
}

function openShop(run: Run, r: Rnd) {
  run.promo = [];
  run.stage = 'shop';
  run.rerolls = 0;
  run.shop = rollShop(run, r);
}

/* ---------- Beförderung ---------- */

/** Beförderungsoptionen: k Werte (Sieg 4, Teilerfolg 2), das Landvolk bekommt eine mehr. Was dir nichts bringt, kommt nur, wenn sonst zu wenig übrig ist. */
export function promoOptions(run: Run, r: Rnd = Math.random, k = PROMO_OPTIONS): PromoOption[] {
  return guteZuerst(run, shuffle(Object.keys(PROMO_STEP) as StatKey[], r).map((id) => ({ kind: 'promo' as const, id })))
    .slice(0, promoZahl(run, k))
    .map(({ id }) => ({ stat: id, v: PROMO_STEP[id] }));
}

export function promote(run: Run, i: number, r: Rnd = Math.random) {
  const o = run.promo[i];
  if (o) run.stats[o.stat] += o.v;
  openShop(run, r);
}

/* ---------- Shop ---------- */

export const maxRarity = (n: number) => RARITY_FROM.filter((f) => n >= f).length - 1;

export function rollRarity(run: Run, r: Rnd = Math.random): Rarity {
  const L = eff(run).glueck, top = maxRarity(run.n), w = [100, 28 + 5 * L, 9 + 3 * L, 3 + 2 * L].slice(0, top + 1);
  let x = r() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) if ((x -= w[i]!) < 0) return i as Rarity;
  return 0;
}

export const priceOf = (n: number, kind: OfferKind, rarity: Rarity) => Math.round(RARITY_PRICE[rarity] * (1 + PRICE_GROWTH * (n - 1)) * (kind === 'order' ? 0.6 : 1));

/** Alles, was in dieser Seltenheit im Shop liegen kann; Gesperrtes kommt nie vor. */
export const shopPool = (rar: Rarity): { kind: OfferKind; id: string }[] =>
  [
    ...GENERALS.filter((x) => x.rarity === rar).map((x) => ({ kind: 'general' as const, id: x.id })),
    ...RELICS.filter((x) => x.rarity === rar).map((x) => ({ kind: 'relic' as const, id: x.id })),
    ...ORDERS.filter((x) => x.rarity === rar).map((x) => ({ kind: 'order' as const, id: x.id })),
    ...BUILDINGS.filter((x) => x.rarity === rar).map((x) => ({ kind: 'building' as const, id: x.id })),
  ].filter((x) => (x.kind !== 'relic' && x.kind !== 'building') || istFrei(x.kind, x.id));

/** Ein Angebot, das nicht schon in da liegt und dir etwas bringt. Die Seltenheit wird wie immer ausgelost. */
function rollOffer(run: Run, r: Rnd, da: Offer[]): Offer {
  const offen = (x: Rarity) => shopPool(x).filter((p) => !da.some((o) => o.kind === p.kind && o.id === p.id));
  let rar = rollRarity(run, r), pool = offen(rar);
  // In dieser Seltenheit ist nichts freigeschaltet oder alles liegt schon da: eine darunter
  while (!pool.length && rar > 0) pool = offen(--rar as Rarity);
  pool = nuetzlich(run, pool);
  const p = pool[(r() * pool.length) | 0]!;
  return { ...p, rarity: rar, price: priceOf(run.n, p.kind, rar) };
}

/* ---------- Nützliche Angebote ---------- */

/** Werte, von denen mehr immer besser ist; Verteidigung nur bis zur Obergrenze, Beute mit allen Faktoren */
const nutzen = (run: Run): number[] => {
  const e = eff(run);
  return [e.heer, e.nachschub, e.angriff, Math.min(e.verteidigung, defMax(run)), e.beweglichkeit, e.glueck, e.steuern, e.goldMul, e.landGold, e.lootBase * e.lootMul + BRAND_GOLD * (e.tiers.brand || 0) * e.lootMul, e.rerolls];
};
const besser = (vor: Run, nach: Run) => {
  const a = nutzen(vor);
  return nutzen(nach).some((x, i) => x > a[i]!);
};

/** Bringt dir das jetzt nichts? Höchste Stufe, kein Platz oder kein Wert, der steigt. Eine volle Reliktleiste zählt nicht, du kannst tauschen. */
export function bringtNichts(run: Run, o: { kind: OfferKind | 'promo'; id: string }): boolean {
  switch (o.kind) {
    case 'order': return false;
    case 'general': return !generalPasst(run, o.id);
    case 'promo': return !besser(run, { ...run, stats: { ...run.stats, [o.id]: run.stats[o.id as StatKey] + PROMO_STEP[o.id as StatKey] } });
    case 'building': {
      const t = buildingTier(run, o.id);
      if (t ? t >= BUILDING_MAX_TIER : run.buildings.length >= buildingSlots(run)) return true;
      return o.id === 'festung' && !t && eff(run).verteidigung >= defMax(run);
    }
    case 'relic': {
      const t = relicTier(run, o.id);
      if (t >= RELIC_MAX_TIER) return true;
      if (RELIKT_REGEL.includes(o.id)) return false;
      return !besser(run, { ...run, relics: [...run.relics.filter((x) => x.id !== o.id), { id: o.id, tier: t + 1, paid: 0 }] });
    }
  }
}

/** Was etwas bringt, steht vorn; der Rest füllt nur auf */
const guteZuerst = <T extends { kind: OfferKind | 'promo'; id: string }>(run: Run, L: T[]) => [...L.filter((x) => !bringtNichts(run, x)), ...L.filter((x) => bringtNichts(run, x))];
/** Nur, was etwas bringt; bleibt nichts übrig, alles */
const nuetzlich = <T extends { kind: OfferKind | 'promo'; id: string }>(run: Run, L: T[]) => {
  const gut = L.filter((x) => !bringtNichts(run, x));
  return gut.length ? gut : L;
};

/** Neue Angebote; gesperrte bleiben liegen. Nichts liegt doppelt da. */
export function rollShop(run: Run, r: Rnd = Math.random): Offer[] {
  const keep = run.shop.filter((o) => o.locked && !o.sold);
  const out = keep.slice(0, SHOP_SIZE);
  while (out.length < SHOP_SIZE) out.push(rollOffer(run, r, out));
  return out;
}

/** Das erste Neuwürfeln kostet wenig, jedes weitere im selben Shop mehr. */
export const rerollCost = (run: Run) => 1 + Math.floor(run.n / 3) + run.rerolls * (1 + Math.floor(run.n / 5));

export function reroll(run: Run, r: Rnd = Math.random) {
  const c = rerollCost(run);
  if (run.gold < c) return false;
  run.gold -= c;
  run.rerolls++;
  run.shop = rollShop(run, r);
  return true;
}

export function toggleLock(run: Run, i: number) {
  const o = run.shop[i];
  if (o && !o.sold) o.locked = !o.locked;
}

/** Zwei gleiche Generäle derselben Stufe werden zu einem der nächsten Stufe. */
export function mergeGenerals(run: Run) {
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < run.generals.length && !changed; i++)
      for (let j = i + 1; j < run.generals.length; j++) {
        const a = run.generals[i]!, b = run.generals[j]!;
        if (a.id === b.id && a.tier === b.tier && a.tier < GENERAL_MAX_TIER) {
          a.tier++;
          run.generals.splice(j, 1);
          changed = true;
          break;
        }
      }
  }
}

export function canBuy(run: Run, i: number): string | null {
  const o = run.shop[i];
  if (!o || o.sold) return 'Schon gekauft';
  if (run.gold < o.price) return 'Zu wenig Gold';
  if (o.kind === 'general' && !generalPasst(run, o.id)) return 'Alle Plätze für Generäle sind belegt';
  if (o.kind === 'building') {
    const t = buildingTier(run, o.id);
    if (t >= BUILDING_MAX_TIER) return 'Höchste Stufe';
    if (!t && run.buildings.length >= buildingSlots(run)) return 'Alle Plätze für Bauten sind belegt';
  }
  if (o.kind === 'relic') {
    const have = run.relics.find((r) => r.id === o.id);
    if (have && have.tier >= RELIC_MAX_TIER) return 'Höchste Stufe';
    if (!have && run.relics.length >= relicSlots(run)) return 'Reliktleiste voll';
  }
  return null;
}

export function buy(run: Run, i: number) {
  if (canBuy(run, i)) return false;
  const o = run.shop[i]!;
  run.gold -= o.price;
  o.sold = true;
  o.locked = false;
  if (o.kind === 'general') {
    run.generals.push({ id: o.id, tier: 1 });
    mergeGenerals(run);
  } else if (o.kind === 'relic') addRelic(run, o.id, o.price);
  else if (o.kind === 'building') nimmBau(run, o.id, o.price);
  else run.orders.push(o.id);
  return true;
}

/** Bau hinzufügen oder die Stufe eines vorhandenen heben (Platz und Höchststufe vorher prüfen) */
function nimmBau(run: Run, id: string, paid: number) {
  const have = run.buildings.find((x) => x.id === id);
  if (have) (have.tier++, (have.paid += paid));
  else run.buildings.push({ id, tier: 1, paid });
}

/** General verkaufen (halber Preis), um einen Platz freizumachen. */
export function sellGeneral(run: Run, i: number) {
  const g = run.generals[i];
  if (!g) return;
  run.gold += Math.floor((priceOf(run.n, 'general', generalOf(g.id).rarity) * 2 ** (g.tier - 1)) / 2);
  run.generals.splice(i, 1);
}

/** Bau verkaufen: bringt wie ein Relikt die Hälfte dessen, was er gekostet hat. */
export function sellBuilding(run: Run, i: number) {
  const o = run.buildings[i];
  if (!o) return;
  run.gold += Math.floor(o.paid / 2);
  run.buildings.splice(i, 1);
}

/** Bei voller Reliktleiste: Relikt sell verkaufen und Angebot i kaufen. */
export function swapBuy(run: Run, i: number, sell: number) {
  const o = run.shop[i];
  if (!o || o.kind !== 'relic' || canBuy(run, i) !== 'Reliktleiste voll' || !run.relics[sell]) return false;
  sellRelic(run, sell);
  return buy(run, i);
}

export function leaveShop(run: Run, r: Rnd = Math.random) {
  run.n++;
  run.shop = run.shop.filter((o) => o.locked && !o.sold);
  run.result = null;
  run.stage = 'mission';
  prepareBattle(run, r);
}
