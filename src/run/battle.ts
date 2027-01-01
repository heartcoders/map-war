import { bus, redraw } from '../bus.ts';
import { spaeherZiele } from '../game/ai.ts';
import { DICE_STYLES, armiesOf, beginTurn, blankGame, diceHooks, log, terrOf } from '../game/rules.ts';
import { worldCanvas } from '../core/project.ts';
import { S, alive, flags, opt, regMembers } from '../state.ts';
import type { Game, Roll } from '../types.ts';
import { reduced, rng, shuffle } from '../util.ts';
import {
  AI_ANGRIFF_AB, AI_ANGRIFF_AB_LETZTE, AI_ELITE, AI_RUHE_RUNDEN, ERNTE_NACHSCHUB, GEFECHT_MODS, AI_GROWTH, AI_GROWTH_ACT2, AI_INCOME_MIN, AI_INCOME_MIN_START, BOSSES, BOSS_EREIGNIS_ALLE, BOSS_GOLD_BIS, BRAND_GOLD, DEF_MAX, DEF_MAX_WUERFEL, CAPITAL_GRACE_ROUNDS, LAND_GRACE_ROUNDS, FOE_KASSE, HORDE_NAME, NACH_LAND_AB, NACH_LAND_JE, MISSIONS, NEUTRAL_NAME, OCCUPY_GOLD, OCCUPY_MAX, PLUENDERN_NACHSCHUB, REBEL_ARMIES, SIEGE_INCOME, SOELDNER_MAX, SOELDNER_PLUS, SOELDNER_PREIS, TAX_GOLD, THRON_DEF, TURN_LIMIT, UNREST_ARMIES, UNREST_NEED, UNREST_ROUNDS, WAVE_BASE, WAVE_ELITE, WAVE_PER_N, WAVE_PER_ROUND, WELLE_MEHR, WINTER_WEIT,
  FESTUNG_ARMEEN, FESTUNG_DEF, HAUPTSTADT_DEF, HELDENLIED_CAP, HELDENMAL_ATK, HINWEIS_BIS, MINE_GOLD, actEnds, buildingOf, isBoss, isElite, merkmalOf, orderOf, volkOf, BELAGERER_AB, bogenAb,
} from './data.ts';
import { halteChance, letzteAnsage, naechsterTermin, planGueltig, prozent, rollTermine } from './ereignisse.ts';
import { TERRAIN_NAMES, battleLayout, pickRegion, terrainOf } from './mapgen.ts';
import { announceBoss, besitzerSicht, bleibt, bossStand, gesehen, goldRunde, istThron, landVerdeckt, lichteNebel, onThronFall, pruefeFrist, thronBesatzung, thronText, throne, zornText, zornWaechst } from './boss.ts';
import { aufstellung } from './aufstellung.ts';
import { type RollMod, dec, rep, repDice, repEnd, repIncome, repRound, repStart, repWave, who } from './report.ts';
import { ersterHinweis, zaehleGefecht, zaehleStart } from './profil.ts';
import { boniZeilen } from './anzeige.ts';
import { karawaneFaellt, missionAllesErobert, missionErobert, missionInfo, missionOrte, missionRunden, missionStand, missionStart, missionVerfehlt, missionZugBeginn, sturmDef, sturmZiel, zielText } from './missionen.ts';
import { akkusativ } from './rueckschau.ts';
import { bauName, bossOf, defaultMission, eff, landGold, relicTier, settle, statParts } from './run.ts';
import type { Battle, Outcome, Plan, Run } from './types.ts';

/* ---------- Kronenfeldzug: Regeln eines Gefechts ---------- */

/** Der Mensch ist im Gefecht immer Spieler 0. */
export const ME = 0;

const B = (): Battle | undefined => S.G?.battle;
const run = (): Run => S.run!;

/** Letzte Runde des Gefechts, ohne Zuglimit unendlich */
export const zugLimit = (b = B()) => b?.limit || Infinity;

/* ---------- Aufbau ---------- */

/** Karte erzeugen, Gebiete verteilen und das Gefecht beginnen. */
export function startBattle() {
  const R = run(), n = R.n, e = eff(R), boss = isBoss(n, R.length), elite = isElite(n, R.length);
  const L = battleLayout(R), { P, seed, ids, coast, nFac, names, style, capital, mine } = L, A = aufstellung(R, L), { horde, neutral, boss: bossP } = A;
  P.name = `Gefecht ${n}: ${P.R[0]?.name || 'Grenzland'}`;
  if (typeof document !== 'undefined') {
    // Bild für Anzeige und Spielstand (ohne DOM, z. B. in Tests, nicht nötig)
    const c = worldCanvas({ W: P.W, H: P.H, px: P.px!, sx: [], sy: [] });
    P.img = c.toDataURL('image/webp', 0.86);
    S.imgEl = c;
    flags.baseStale = flags.vecDirty = flags.namesDirty = true;
  }
  const terrain = terrainOf(P, seed);
  const players = [{ name: volkOf(R.volk).name, ai: false }];
  for (let i = 0; i < nFac; i++) players.push({ name: names[i]!, ai: true });
  players.push({ name: HORDE_NAME, ai: true });
  players.push({ name: NEUTRAL_NAME, ai: true });
  const bossId = bossOf(R);
  if (boss) players.push({ name: BOSSES[bossId].spieler ?? BOSSES[bossId].name, ai: true });

  if (S.G) S.G.tok++;
  const G: Game = (S.G = blankGame(players));
  G.dsty = G.players.map((pl, i) => (pl.ai ? DICE_STYLES[style[i - 1]!]! : null));

  G.owner = A.owner.slice();
  G.armies = A.armies.slice();
  const diff = aiDiff(n, R.length, elite);

  const m = R.mission ?? defaultMission(R);
  // Was das Angebot nennt, gilt; nur wenn dort noch nichts feststeht, wird es hier ergänzt
  if (m.id === 'region') m.region ??= pickRegion(mine) ?? pickRegion(mine, true);
  if (!m.orte) Object.assign(m, missionOrte(m.id, P, A, L));
  const limit = missionRunden(m.id), rabatt = R.rabatt ?? 0;
  delete R.rabatt;
  const battle: Battle = (G.battle = {
    n, limit, ...(rabatt ? { rabatt } : {}), ...(boss ? { throne: A.throne, besatzung: thronBesatzung(bossId, n), ...(A.orte ? { orte: A.orte } : {}) } : {}), capital, mission: { ...m, target: m.target ? Math.min(m.target, ids.length - 2) : undefined }, region: m.region?.i ?? -1,
    terrain, coast, horde, neutral, boss: bossP, bossId: boss ? bossId : null, elite, foe: (R.foe || []).slice(), termine: rollTermine(n, limit, rng(seed ^ 0x3c6ef372)), waves: [], plans: [], unrest: [], log: [], earned: 0, pay: { land: 0, landN: 0, rate: e.landGold, loot: 0, lootN: 0, hold: 0, holdN: 0, tax: 0 }, diff,
    moves: 1, rerolls: 0, ambush: false, truce: -1, shield: -1, shieldUntil: 0, storms: e.storms, used: [],
    place: R.buildings.map(() => -1), razed: R.buildings.map(() => false),
  });
  missionStart();
  zaehleStart(R);
  battle.rep = repStart(seed, R.gold);
  repRound();
  const tax = Math.round(e.steuern * TAX_GOLD * e.goldMul);
  if (tax) {
    battle.earned += tax;
    battle.pay!.tax = tax;
    log(`Steuern: +${tax} Gold`);
  }
  if (boss) lichteNebel();
  if (m.mod) log(`${GEFECHT_MODS[m.mod].name}: ${GEFECHT_MODS[m.mod].text}`);
  if (rabatt) log(`Blitzkrieg: Söldner kosten in diesem Gefecht ${rabatt} Gold weniger`);
  announceEvent();
  announceBoss();
  G.cur = ME;
  S.mode = 'game';
  S.titleOn = false;
  S.sel = -1;
  infoZu();
  S.needFit = true;
  if (opt.dice === 'table' && !reduced) diceHooks.preload();
  log(boss ? `${BOSSES[bossId].name}: ${BOSSES[bossId].ziel}, dann ist das Gefecht gewonnen.` : elite ? 'Elitegegner stellen sich dir entgegen.' : 'Das Gefecht beginnt.');
  // Beim Boss und bei markierten Gebieten die ganze Karte zeigen, damit das Ziel von Anfang an im Bild ist
  bus.fit(boss || !!m.orte);
  beginTurn();
}

/* ---------- Bauten ---------- */

/** Index des nächsten Baus, der noch gesetzt werden muss, sonst -1 */
export function nextPlace() {
  const b = B();
  return b?.place ? b.place.indexOf(-1) : -1;
}

/** Bau i auf Gebiet t setzen (eigenes Gebiet, höchstens ein Bau je Gebiet). */
export function placeBuilding(i: number, t: number): string | null {
  const b = B()!, G = S.G!;
  if (G.owner[t] !== ME) return 'Bauten nur auf eigene Gebiete';
  if (b.place!.includes(t)) return 'Hier steht schon ein Bau';
  b.place![i] = t;
  const o = run().buildings[i]!, plus = o.id === 'festung' ? FESTUNG_ARMEEN[o.tier - 1]! : 0;
  G.armies[t]! += plus;
  log(`${bauName(o)} in ${S.P!.T[t]!.name} errichtet${plus ? `, +${plus} Armeen` : ''}`);
  bus.fx({ type: 'txt', t, tx: `${bauName(o)}${plus ? ` +${plus}` : ''}`, col: '#9fd8ff', dur: 1200 });
  return null;
}

/** Tipp während der Bauphase; true, wenn der Tipp dafür verbraucht wurde. */
export function placeTap(t: number) {
  const i = nextPlace(), G = S.G!;
  if (i < 0 || G.cur !== ME || G.phase !== 'reinforce') return false;
  if (t < 0) return true;
  const why = placeBuilding(i, t);
  if (why) bus.toast(why);
  return true;
}

/** Alle offenen Bauten automatisch setzen: Festung zuerst in die Hauptstadt, dann an die am stärksten bedrohten Grenzen. */
export function autoPlace() {
  const b = B(), G = S.G!, P = S.P!;
  if (!b?.place) return;
  const foes = (t: number) => P.adj[t]!.filter((v) => G.owner[v] !== ME && G.owner[v]! >= 0).reduce((s, v) => s + G.armies[v]!, 0);
  const own = alive().filter((t) => G.owner[t] === ME).sort((x, y) => (y === b.capital ? 1 : 0) - (x === b.capital ? 1 : 0) || foes(y) - foes(x));
  const order = b.place.map((_, i) => i).sort((x, y) => (run().buildings[y]!.id === 'festung' ? 1 : 0) - (run().buildings[x]!.id === 'festung' ? 1 : 0));
  for (const i of order) {
    if (b.place[i]! >= 0) continue;
    const t = own.find((v) => !b.place!.includes(v));
    if (t === undefined) break;
    placeBuilding(i, t);
  }
  // Mehr Bauten als Gebiete: der Rest bleibt in diesem Gefecht ungenutzt
  b.place = b.place.map((t) => (t < 0 ? -2 : t));
  redraw();
  bus.dock();
  bus.save();
}

/** Stufe des wirksamen Baus dieser Art auf t (gesetzt, nicht gefallen, Gebiet gehört dir), sonst 0 */
export function buildingAt(t: number, id: string) {
  const b = B(), G = S.G!;
  return b?.place && G.owner[t] === ME ? (run().buildings.find((o, i) => o.id === id && b.place![i] === t && !b.razed![i])?.tier ?? 0) : 0;
}

/** Gebiet t ist gefallen: Bauten darauf sind für den Rest des Gefechts verloren, eine Karawane dort auch. */
function raze(t: number) {
  const b = B()!;
  karawaneFaellt(t);
  b.place?.forEach((p, i) => {
    if (p !== t || b.razed![i]) return;
    b.razed![i] = true;
    log(`${bauName(run().buildings[i]!)} in ${S.P!.T[t]!.name} ist gefallen`);
  });
}

/* ---------- Werte im Gefecht ---------- */

export const waveSize = (n: number, round: number, elite: boolean) =>
  Math.round((WAVE_BASE + WAVE_PER_N * n + WAVE_PER_ROUND * (round - 1)) * (elite ? WAVE_ELITE : 1));

/** Stärke der angekündigten Welle; sie landet zu Beginn der nächsten Runde. */
export function nextWaveSize() {
  const b = B()!;
  return waveSize(b.n, S.G!.turn + 1, b.elite);
}

const wen = (p: number) => akkusativ(S.G!.players[p]!.name);

/** Erklärung zur angekündigten Welle auf t: was passiert, und auf deinem Land die Chance, sie abzuwehren */
function welleText(t: number): string[] {
  const G = S.G!, s = nextWaveSize(), n = G.armies[t]!;
  if (!gesehen(t)) return [`Welle ${s} landet hier nächste Runde.`];
  if (G.owner[t] !== ME) return [`Welle ${s} greift hier ${wen(G.owner[t]!)} an.`];
  return [
    `Welle ${s} landet nächste Runde und greift dieses Gebiet an. Halten deine Armeen stand, ist sie abgewehrt. Sonst gehört das Gebiet den ${HORDE_NAME}.`,
    `Chance abzuwehren: ${WELLE_MEHR.map((k, i) => `${i ? 'mit' : 'Mit'} ${n + k}${i ? '' : n === 1 ? ' Armee' : ' Armeen'}: ${prozent(welleChance(t, n + k))}`).join(' · ')}`,
  ];
}

/** Erklärung zur Unruhe auf t */
function unruheText(t: number, left: number): string {
  const k = UNREST_NEED - S.G!.armies[t]!;
  return `Unruhe: Bring ${UNREST_NEED} Armeen hierher, dann endet sie sofort. ${k > 0 ? `Es ${k > 1 ? 'fehlen' : 'fehlt'} noch ${k}. ` : ''}Sonst verlierst du hier jede Runde 1 Armee, noch ${left} ${left === 1 ? 'Runde' : 'Runden'} lang.`;
}

/** Kurze Regel-Erklärung zu einer Markierung auf Gebiet t, eine Zeile je Tatsache, sonst null. */
export function markInfo(t: number): string | null {
  const b = B(), G = S.G!;
  if (!b || G.over) return null;
  const out: string[] = [thronText(t), ...zielText(t)].filter(Boolean), u = b.unrest.find((x) => x.t === t);
  for (const pl of b.plans) {
    const to = planTarget(pl);
    if (to < 0 || (pl.from !== t && to !== t)) continue;
    const nm = S.P!.T, hit = G.owner[to] === ME;
    if (!gesehen(pl.from)) {
      if (to === t) out.push(`${G.players[pl.p]!.name} rückt nach deinem Zug hierher aus.`);
      continue;
    }
    out.push(`${G.players[pl.p]!.name} ${hit ? 'greift' : 'zieht'} nach deinem Zug mit ${planSize(pl)} Armeen von ${nm[pl.from]!.name} ${hit ? `${nm[to]!.name}${to === b.capital ? ', deine Hauptstadt,' : ''} an` : `nach ${nm[to]!.name}`}.`);
  }
  if (b.waves.includes(t)) out.push(...welleText(t));
  if (u) out.push(unruheText(t, u.left));
  for (const z of spaeherZiele()) if (z.to === t) out.push(`Späher: ${G.players[z.p]!.name} greift hier wahrscheinlich als Nächstes an, aus ${S.P!.T[z.from]!.name}.`);
  b.place?.forEach((p, i) => {
    if (p !== t) return;
    const o = run().buildings[i]!;
    out.push(b.razed![i] ? `${bauName(o)} ist gefallen und wirkt in diesem Gefecht nicht mehr.` : `${bauName(o)}: ${buildingOf(o.id).text(o.tier)}.`);
  });
  return out.length ? out.join('\n') : null;
}

/** Nachbargebiete von t, deren Besitzer selbst angreift (Fraktionen und Boss; Grenzhorden und Freie Lande ziehen nie) */
export const feindeNebenan = (t: number) => S.P!.adj[t]!.filter((v) => isFaction(S.G!.owner[v]!) || (B()!.boss >= 0 && S.G!.owner[v] === B()!.boss));

/** Sichtbare Tatsache zu deinem Gebiet, z. B. „Feindliche Armeen nebenan: 13 (Silrim)“; '' für fremdes Land */
export function nebenanText(t: number): string {
  const G = S.G!, L = feindeNebenan(t).sort((x, y) => G.armies[y]! - G.armies[x]!), nm = (v: number) => S.P!.T[v]!.name;
  if (G.owner[t] !== ME) return '';
  if (!L.length) return 'Feindliche Armeen nebenan: keine.';
  return `Feindliche Armeen nebenan: ${L.reduce((s, v) => s + G.armies[v]!, 0)} (${L.length > 1 ? L.map((v) => `${nm(v)} ${G.armies[v]}`).join(', ') : nm(L[0]!)}).`;
}

/** Region eines Gebiets mit Bonus und deinem Anteil */
export function regionOf(t: number): string {
  const i = S.P!.T[t]!.region, r = S.P!.R[i], m = regMembers(i);
  return r ? `Region ${r.name}, Bonus +${r.bonus}: ${m.filter((x) => S.G!.owner[x] === ME).length}/${m.length} gehören dir.${goalTiles().includes(t) ? ' Das ist deine Zielregion.' : ''}` : '';
}

/* ---------- Info-Karte: nur auf Wunsch, bleibt beim Wählen und Setzen offen ---------- */

/** Karte schließen */
export function infoZu() {
  S.info = { offen: false, t: -1, hinweis: '' };
}

/** Knopf „i“: Karte zum gewählten Gebiet öffnen, ohne Auswahl die Rundenübersicht; offen schließt er sie. */
export function infoUmschalten() {
  const G = S.G;
  if (S.info.offen || !G?.battle) return infoZu();
  S.info = { offen: true, t: G.tgt >= 0 ? G.tgt : G.sel, hinweis: '' };
}

/** Tipp auf Gebiet t: eine offene Karte wechselt dorthin, ein Tipp daneben schließt sie. */
export function infoTipp(t: number) {
  if (t < 0) infoZu();
  else if (S.info.offen) S.info = { offen: true, t, hinweis: '' };
}

/** Droht dem gewählten Gebiet eine Welle oder Unruhe? Dann trägt der Knopf „i“ einen Warnpunkt. */
export function infoWarnung(): boolean {
  const b = B(), G = S.G!, t = G.tgt >= 0 ? G.tgt : G.sel;
  return !!b && !G.over && t >= 0 && (b.waves.includes(t) || b.unrest.some((u) => u.t === t));
}

/** Inhalt der Info-Karte: Titel und eine Zeile je Tatsache, immer aus dem aktuellen Stand; null, wenn sie zu ist */
export function infoInhalt(): { titel: string; zeilen: string[] } | null {
  const b = B(), G = S.G, { offen, t, hinweis } = S.info;
  if (!offen || !b || !G || G.over) return null;
  if (hinweis) return { titel: t >= 0 ? S.P!.T[t]!.name : '', zeilen: hinweis.split('\n') };
  if (t < 0) return { titel: 'Diese Runde', zeilen: rundenInfo() };
  const n = G.armies[t]!, land = `${TERRAIN_NAMES[b.terrain[t]!]}${b.coast[t] ? ', Küste' : ''}`;
  if (!gesehen(t)) return { titel: S.P!.T[t]!.name, zeilen: [`Im Nebel: ${landVerdeckt() ? 'Besitzer und ' : `${G.players[G.owner[t]!]!.name} · `}Armeen siehst du nur neben deinem Land · ${land}`, ...(markInfo(t)?.split('\n') ?? []), regionOf(t)].filter(Boolean) };
  return {
    titel: `${S.P!.T[t]!.name}${t === b.capital ? ' (deine Hauptstadt)' : ''}`,
    zeilen: [`${n} ${n === 1 ? 'Armee' : 'Armeen'} · ${G.owner[t] === ME ? 'gehört dir' : G.players[G.owner[t]!]!.name} · ${land}`, ...boniZeilen(t), ...(markInfo(t)?.split('\n') ?? []), nebenanText(t), regionOf(t)].filter(Boolean),
  };
}

/** Rundenübersicht: Mission, deine Boni, Nachschub nach Quelle */
export function rundenInfo(): string[] {
  const b = B()!, e = eff(run()), sg = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);
  return [
    ...(b.boss >= 0 ? [`${BOSSES[b.bossId!].ziel}. ${zornText()}: der Boss bekommt jede Runde mehr Armeen.`, goldRunde() ? `Gold aus Beute, Land und Besatzungssold gibt es nur bis Runde ${BOSS_GOLD_BIS}.` : 'Gold aus Beute, Land und Besatzungssold gibt es nicht mehr.'] : []),
    ...(b.boss >= 0 || b.mission.id === 'landnahme' ? [missionProgress()] : missionInfo().split('\n')),
    ...(b.mission.mod ? [`${GEFECHT_MODS[b.mission.mod].name}: ${GEFECHT_MODS[b.mission.mod].text}`] : []),
    `Dein Angriff ${sg(e.angriff)}, deine Verteidigung ${sg(e.verteidigung)}`,
    `Nachschub: ${nachschubText()}`,
  ];
}

/** Reichen a angreifende Armeen für einen vernünftigen Angriff auf d Verteidiger? Faustregel der freien Partie und der Rückschau, Fraktionen rechnen mit siegChance. */
export const worthIt = (a: number, d: number) => a / d >= 1.3 || (a >= 3 && a / d >= 1.05);

/** Schonrunde: gehört t dir und ist in dieser Runde noch vor Angriffen sicher? */
export const inGrace = (t: number) => S.G!.owner[t] === ME && S.G!.turn <= (t === B()!.capital ? CAPITAL_GRACE_ROUNDS : LAND_GRACE_ROUNDS);

/* ---------- Angekündigter Marsch des Bosses ---------- */

/** Armeen, mit denen der Boss gerade ziehen würde (eine bleibt zurück, auf dem Thron die Besatzung) */
export const planSize = (pl: Plan) => S.G!.armies[pl.from]! - bleibt(pl.from);

/** Ziel des angekündigten Marschs; -1, wenn er entfällt, weil der Stapel nicht mehr dort steht. */
export const planTarget = (pl: Plan) => (S.G!.owner[pl.from] === pl.p && planSize(pl) >= 1 ? pl.to : -1);

/** Den angekündigten Marsch von p abholen; danach ist der Plan verbraucht. */
export function takePlan(p: number): [number, number] | null {
  const b = B()!, pl = b.plans.find((x) => x.p === p), to = pl ? planTarget(pl) : -1;
  b.plans = b.plans.filter((x) => x.p !== p);
  return pl && to >= 0 && !inGrace(to) ? [pl.from, to] : null;
}

/** Marsch von p für seinen nächsten Zug ankündigen (nicht in der letzten Runde). */
export function announcePlan(p: number, from: number, to: number) {
  const b = B()!, G = S.G!, T = S.P!.T;
  b.plans = b.plans.filter((x) => x.p !== p);
  if (G.over || G.turn >= zugLimit(b)) return;
  const pl: Plan = { p, from, to, n: G.armies[from]! - bleibt(from) }, hit = G.owner[to] === ME;
  b.plans.push(pl);
  // Aus dem Nebel nennt die Ansage nur das Ziel
  log(gesehen(from) ? `${shortName(p)}: ${hit ? 'Angriff' : 'Marsch'} ${pl.n} → ${T[to]!.name}${to === b.capital ? ' (Hauptstadt)' : ''}` : `${shortName(p)} rückt aus → ${T[to]!.name}`, false);
  rep('ankuendigung', `${who(p)} kündigt an: ${T[from]!.name} → ${T[to]!.name} (${who(G.owner[to]!)} ${G.armies[to]}) mit ${pl.n} Armeen`, p, { a: from, d: to, groesse: pl.n });
  if (hit || !gesehen(from)) bus.fx({ type: 'ring', t: to, col: '#ff6b5b', dur: 1600 });
}

/** Name eines Spielers ohne Artikel, z. B. „Sturmmark“ */
export const shortName = (p: number) => S.G!.players[p]!.name.replace(/^(Die|Der|Das) /, '');

/** Hinweis in deinem letzten Zug: wer danach noch zieht. '' außerhalb der letzten Runde. */
export function lastRound(): string {
  const b = B(), G = S.G!;
  if (!b || G.over || G.cur !== ME || G.turn < zugLimit(b)) return '';
  const L = G.players.flatMap((pl, p) => ((isFaction(p) || p === b.boss) && pl.alive && terrOf(p).length && b.truce !== p ? [shortName(p)] : []));
  return `Letzte Runde · nach dir ${L.length ? `noch ${L.join(', ')}` : 'zieht niemand mehr'}`;
}

/** Bedienhinweise: in der freien Partie immer, im Feldzug nur im ersten Gefecht oder nach einer Pause */
export const zeigeHinweis = (pause: boolean) => !B() || B()!.n <= HINWEIS_BIS || pause;

/** Stärke der KI in Gefecht n: wächst je Gefecht, in Akt 2 schneller, Elite obendrauf */
export const aiDiff = (n: number, len: number, elite: boolean) =>
  (1 + AI_GROWTH * (n - 1) + AI_GROWTH_ACT2 * Math.max(0, n - actEnds(len)[0]!)) * (elite ? AI_ELITE : 1);

/** Mindest-Nachschub einer KI-Fraktion in Gefecht n: steigt im Einstieg von AI_INCOME_MIN_START bis AI_INCOME_MIN */
export const aiIncomeMin = (n: number) => Math.min(AI_INCOME_MIN, AI_INCOME_MIN_START + n - 1);

/** Nachschub im Gefecht; null = Regeln der freien Partie. */
export function battleIncome(p: number): number | null {
  const b = B(), G = S.G!;
  if (!b) return null;
  if (p === b.horde || p === b.boss || p === b.neutral) return 0;
  return incomeParts(p).reduce((s, x) => s + x[1], 0);
}

/** Landbonus auf den Nachschub bei n Gebieten, für dich und die Fraktionen */
export const landNachschub = (n: number) => Math.floor(Math.max(0, n - NACH_LAND_AB) / NACH_LAND_JE);
/** So viele Gebiete fehlen bis zum nächsten Punkt Landbonus */
export const bisLandbonus = (n: number) => NACH_LAND_AB + NACH_LAND_JE * (landNachschub(n) + 1) - n;

/** Dein Nachschub nach Quelle und der nächste Schritt, z. B. „Basis 3, Land +1 · noch 1 Gebiet bis +1 Nachschub“ */
export function nachschubText(): string {
  const k = bisLandbonus(terrOf(ME).length);
  return `${incomeParts(ME).map(([q, v], i) => `${q} ${i ? (v < 0 ? `−${-v}` : `+${v}`) : v}`).join(', ')} · noch ${k} ${k === 1 ? 'Gebiet' : 'Gebiete'} bis +1 Nachschub`;
}

/** Läuft die Mission Belagerung? Dann zielen Fraktionen auf die Hauptstadt und bekommen mehr Nachschub. */
export const belagert = () => B()?.mission.id === 'halten';

/** Nachschub nach Quelle: Basis, Ausbau oder Schwierigkeit, Land, Regionen, Reiche Ernte */
function incomeParts(p: number): [string, number][] {
  const b = B()!, G = S.G!, out: [string, number][] = [];
  if (p === b.horde || p === b.boss || p === b.neutral) return [['Basis', 0]];
  if (p === ME) {
    out.push(...statParts(run(), 'nachschub').map(([l, v]): [string, number] => [l === 'Grundwert' ? 'Basis' : l, v]));
  }
  else {
    const base = aiIncomeMin(b.n), f = b.diff * (b.foe.includes('kasse') ? FOE_KASSE : 1), v = Math.round(base * f);
    out.push(['Basis', base]);
    if (v !== base) out.push([`Stärke ×${dec(f)}`, v - base]);
    const s = belagert() ? Math.round(base * f * SIEGE_INCOME) - v : 0;
    if (s) out.push([MISSIONS.halten.name, s]);
    if (b.weiter) out.push(['Plünderung', PLUENDERN_NACHSCHUB]);
  }
  // Der Landbonus gilt für dich und die Fraktionen gleich und kommt nach allen Faktoren dazu
  const land = landNachschub(terrOf(p).length);
  if (land) out.push(['Land', land]);
  S.P!.R.forEach((reg, i) => {
    const m = regMembers(i);
    if (m.length && m.every((t) => G.owner[t] === p)) out.push([`Region ${reg.name}`, reg.bonus]);
  });
  if (b.mission.mod === 'ernte') out.push([GEFECHT_MODS.ernte.name, ERNTE_NACHSCHUB]);
  return out;
}

/* ---------- Söldner ---------- */

/** Preis des nächsten Söldners in diesem Gefecht, mit Rabatt aus einem Blitzkrieg davor mindestens 1 Gold */
export const soeldnerPreis = () => Math.max(1, SOELDNER_PREIS + SOELDNER_PLUS * (B()?.soeldner?.n ?? 0) - (B()?.rabatt ?? 0));
/** So viele darfst du in dieser Runde noch anheuern */
export const soeldnerFrei = () => SOELDNER_MAX - (B()?.soeldner?.runde ?? 0);
/** Gold, das du im Gefecht ausgeben kannst: Kasse und schon Verdientes */
export const kriegsgold = () => run().gold + (B()?.earned ?? 0);

export function canHire(): string | null {
  const b = B(), G = S.G!;
  if (!b || G.over || G.cur !== ME || G.phase !== 'reinforce') return 'Nur beim Verstärken';
  if (soeldnerFrei() <= 0) return `Höchstens ${SOELDNER_MAX} Söldner je Runde`;
  return kriegsgold() < soeldnerPreis() ? 'Zu wenig Gold' : null;
}

/** Einen Söldner anheuern: +1 Armee zum Setzen. Bezahlt wird aus der Kasse, dann aus dem Gold dieses Gefechts. */
export function hire(): boolean {
  if (canHire()) return false;
  const b = B()!, G = S.G!, preis = soeldnerPreis(), kasse = Math.min(run().gold, preis), rest = preis - kasse;
  run().gold -= kasse;
  if (rest) {
    b.earned -= rest;
    const L = b.pay && (b.pay.extra ||= []), x = L?.find((e) => e[0] === 'Söldner');
    if (x) x[1] -= rest;
    else L?.push(['Söldner', -rest]);
  }
  b.soeldner = { n: (b.soeldner?.n ?? 0) + 1, runde: (b.soeldner?.runde ?? 0) + 1 };
  G.left++;
  log(`Söldner angeheuert: +1 Armee für ${preis} Gold`, false);
  rep('soeldner', `Du heuerst einen Söldner an: +1 Armee für ${preis} Gold`, ME, { preis, gold: kriegsgold() });
  redraw();
  bus.dock();
  bus.save();
  return true;
}

/** KI-Fraktion im Gefecht (nicht Horde, Freie Lande oder Boss)? */
export function isFaction(p: number) {
  const b = B();
  return !!b && p > ME && p !== b.horde && p !== b.neutral && p !== b.boss;
}

/** Ist p die letzte Fraktion und hat sie dich seit AI_RUHE_RUNDEN Runden nicht angegriffen? Dann wagt sie mehr, bis sie dich wieder angreift. */
export function draengt(p: number) {
  const b = B(), G = S.G!;
  return isFaction(p) && G.turn - (b!.letzterAngriff?.[p] ?? 0) > AI_RUHE_RUNDEN && G.players.every((_, q) => q === p || !isFaction(q) || !terrOf(q).length);
}
/** Ab dieser echten Siegchance greift Fraktion p Gebiet t an */
export const angriffAb = (p: number, t: number) => (S.G!.owner[t] === ME && draengt(p) ? AI_ANGRIFF_AB_LETZTE : AI_ANGRIFF_AB);

/** Wie weit Spieler p verschieben darf: du nach deiner Bewegung, alle anderen beliebig weit, im Winter alle nur WINTER_WEIT. */
export function moveDepth(p: number) {
  if (B()?.mission.mod === 'winter') return WINTER_WEIT;
  return B() && p === ME ? eff(run()).beweglichkeit : Infinity;
}

/** Kann Gebiet t gerade angegriffen werden? (Sturmrufer) */
export function attackable(t: number) {
  const b = B();
  return !b || b.shield !== t || S.G!.turn > b.shieldUntil;
}

/** Würfelzahl; Hinterhalt zwingt den Angreifer auf einen Würfel. */
export function ambushed(a: number, d: number) {
  const b = B(), G = S.G!;
  if (!b || !b.ambush || G.owner[d] !== ME || G.owner[a] === ME) return false;
  const k = `${a}-${d}`;
  if (b.ambush === true) {
    b.ambush = k;
    log(`Hinterhalt! ${G.players[G.owner[a]!]!.name} greift mit nur einem Würfel an`);
    bus.fx({ type: 'txt', t: d, tx: 'Hinterhalt', col: '#ffd27a', dur: 1400 });
    return true;
  }
  if (b.ambush === k) return true;
  b.ambush = false;
  return false;
}

/** Höchstzahl der Würfel, mit denen Gebiet t verteidigt (Aschenhorde: nur einer) */
export const defDice = (t: number) => (B() && S.G!.owner[t] === ME ? (volkOf(run().volk).defDice ?? 2) : 2);

/** Merkmal des laufenden Runs, undefined ohne Merkmal */
const merkmal = () => merkmalOf(run().merkmal);

/** Verschanzt: Bonus für ein eigenes Gebiet, das seit deinem letzten Zugbeginn nicht angegriffen hat */
export const standDef = (t: number) => (B() && S.G!.owner[t] === ME && !B()!.angriffe?.includes(t) ? (merkmal()?.standDef ?? 0) : 0);

/** +k auf die k höchsten Würfel (1 bis 6), negativ entsprechend. */
export function bump(dice: number[], k: number) {
  const out = dice.slice();
  if (!out.length || !k) return out;
  for (let j = 0; j < Math.abs(k); j++) {
    const i = j % out.length;
    out[i] = Math.max(1, Math.min(6, out[i]! + Math.sign(k)));
  }
  return out.sort((x, y) => y - x);
}

/** Würfel vergleichen; Gleichstand gewinnt der Verteidiger, mit tie der Angreifer. */
export function resolve(ad: number[], dd: number[], tie = false): Roll {
  let la = 0, ld = 0;
  for (let i = 0; i < Math.min(ad.length, dd.length); i++) {
    if (ad[i]! > dd[i]! || (tie && ad[i] === dd[i])) ld++;
    else la++;
  }
  return tie ? { ad, dd, la, ld, an: ad.length, tie } : { ad, dd, la, ld, an: ad.length };
}

/** +k auf den höchsten Würfel (bis 6) */
export const addTop = (dice: number[], k: number) => (dice.length && k ? [Math.min(6, dice[0]! + k), ...dice.slice(1)].sort((x, y) => y - x) : dice);
/** +k auf alle Würfel (bis 6) */
export const addAll = (dice: number[], k: number) => (k ? dice.map((v) => Math.min(6, v + k)).sort((x, y) => y - x) : dice);

/* ---------- Unterzahl ---------- */

/** Auslöser eines Relikts oder Baus zählen und über dem Gebiet anzeigen. */
function trigger(id: string, t: number, tx: string) {
  const b = B()!;
  b.trig = b.trig || {};
  b.trig[id] = (b.trig[id] || 0) + 1;
  bus.fx({ type: 'txt', t, tx, col: '#ffd27a', dur: 1300 });
}

/**
 * Greifst du in Unterzahl an? Wird einmal je Angriff (Paar a-d) zu Beginn festgestellt:
 * weniger Armeen als der Verteidiger, oder Todesmut nach einer Eroberung in Unterzahl.
 */
export function underdog(a: number, d: number) {
  const b = B(), G = S.G!;
  if (!b || G.owner[a] !== ME) return false;
  const k = `${a}-${d}`;
  if (b.uzAt !== k) {
    b.uzAt = k;
    b.uz = G.armies[a]! < G.armies[d]!;
    if (!b.uz && b.mut) {
      b.mut--;
      b.uz = true;
      trigger('todesmut', a, 'Todesmut');
      rep('ausloeser', `Todesmut: Angriff von ${S.P!.T[a]!.name} zählt als Unterzahl, noch ${b.mut}`, ME);
    }
  }
  return !!b.uz;
}

const d6 = () => (1 + Math.random() * 6) | 0;

/** Auslöser eines Relikts, Baus oder Merkmals: Id, Gebiet und Text über dem Gebiet */
type Ausloeser = [string, number, string];

/** Alle Boni in einem Kampf. Kampf, Anzeige und Chancen rechnen mit denselben Zahlen. */
export interface Kampfboni {
  /** Angriff: Punkte auf die höchsten Würfel, auf den höchsten und auf alle */
  aB: number;
  top: number;
  all: number;
  /** Gleichstand gewinnt der Angreifer (Davids Krone) */
  tie: boolean;
  /** Verteidigung: Punkte auf die höchsten Würfel, die wirklich wirken */
  dB: number;
  /** Verteidigung aus allen Quellen vor der Obergrenze */
  summe: number;
  /** Du greifst in Unterzahl an */
  uz: boolean;
  /** Quellen für Karte und Log */
  mods: RollMod[];
  aus: Ausloeser[];
}

/** Zählt ein Angriff von a auf d als Unterzahl? Ohne Nebenwirkung, für einen laufenden Angriff gilt sein Beginn. */
function istUnterzahl(a: number, d: number) {
  const b = B(), G = S.G!;
  if (!b || G.owner[a] !== ME) return false;
  return b.uzAt === `${a}-${d}` ? !!b.uz : G.armies[a]! < G.armies[d]! || !!b.mut;
}

/** So viele Punkte Verteidigung wirken mit w Würfeln höchstens */
export const defGrenze = (w: number) => Math.min(DEF_MAX, DEF_MAX_WUERFEL * w);
/** Name der Obergrenze unter den Quellen eines Wurfs */
export const OBERGRENZE = 'Obergrenze';

/**
 * Verteidigung von Gebiet t mit ihren Quellen, gegen Fraktionen und Wellen gleich. Boni haben nur dein Land, der Thron eines Bosses und die markierte Hauptstadt beim Hauptstadtsturm.
 * w ist die Zahl der Würfel; mit ihr wächst, wie viel höchstens wirkt.
 */
export function defBoni(t: number, w = Math.min(defDice(t), S.G!.armies[t]!)): Pick<Kampfboni, 'dB' | 'summe' | 'mods' | 'aus'> {
  const b = B(), mods: RollMod[] = [], aus: Ausloeser[] = [];
  let dB = 0;
  if (b && istThron(t)) return { dB: THRON_DEF, summe: THRON_DEF, mods: [{ s: 'd', q: 'Thron', v: THRON_DEF }], aus };
  if (b && sturmDef(t)) return { dB: sturmDef(t), summe: sturmDef(t), mods: [{ s: 'd', q: 'Befestigte Hauptstadt', v: sturmDef(t) }], aus };
  if (!b || S.G!.owner[t] !== ME) return { dB, summe: 0, mods, aus };
  const R = run(), v = volkOf(R.volk), sd = standDef(t), plus = (q: string, k: number) => {
    dB += k;
    mods.push({ s: 'd', q, v: k });
  };
  for (const [q, n] of statParts(R, 'verteidigung')) plus(q, n);
  if (defDice(t) < 2) mods.push({ s: 'd', q: `${v.name} (nur ein Würfel)` });
  if (v.bergDef && b.terrain[t] === 'berg') plus(`Berge (${v.name})`, v.bergDef);
  // Die Hauptstadt ist befestigt
  if (t === b.capital) plus('Hauptstadt', HAUPTSTADT_DEF);
  if (buildingAt(t, 'festung')) {
    plus('Festung', FESTUNG_DEF);
    aus.push(['festung', t, `Festung +${FESTUNG_DEF}`]);
  }
  if (sd) {
    plus(merkmal()!.name, sd);
    aus.push(['verschanzt', t, `${merkmal()!.name} +${sd}`]);
  }
  const summe = dB, max = defGrenze(w);
  if (dB > max) plus(OBERGRENZE, max - dB);
  // Belagerungstürme: von dem, was wirkt, zählt 1 Punkt weniger
  if (b.foe.includes('tuerme') && dB > 0) plus('Belagerungstürme', -1);
  return { dB, summe, mods, aus };
}

/** Boni eines Angriffs von a auf d ohne Nebenwirkung; d = -1: nur, was gegen jedes Ziel gilt */
export function kampfBoni(a: number, d: number, w?: number): Kampfboni {
  const b = B(), G = S.G!, mods: RollMod[] = [], aus: Ausloeser[] = [], out: Kampfboni = { aB: 0, top: 0, all: 0, tie: false, dB: 0, summe: 0, uz: false, mods, aus };
  if (!b) return out;
  const R = run(), e = eff(R), note = (q: string, v?: number) => mods.push({ s: 'a', q, v });
  if (d >= 0 && b.ambush === `${a}-${d}`) note('Hinterhalt (nur ein Würfel)');
  if (G.owner[a] === ME) {
    out.aB += e.angriff;
    for (const [q, n] of statParts(R, 'angriff')) note(q, n);
    const mm = merkmal(), sl = relicTier(R, 'schleuder'), dk = relicTier(R, 'davidskrone');
    out.uz = d >= 0 && istUnterzahl(a, d);
    if (out.uz) {
      if (mm?.uzTop) {
        out.top += mm.uzTop;
        aus.push([mm.id, a, `${mm.name} +${mm.uzTop}`]);
        note(mm.name, mm.uzTop);
      }
      // Schleuder: Stufe I +1 auf den höchsten Würfel, ab Stufe II auf alle
      if (sl === 1) out.top++;
      else out.all += Math.max(0, sl - 1);
      if (sl) {
        aus.push(['schleuder', a, `Schleuder +${sl === 1 ? 1 : sl - 1}`]);
        note(sl === 1 ? 'Schleuder (höchster Würfel)' : 'Schleuder (alle Würfel)', sl === 1 ? 1 : sl - 1);
      }
      if (dk) note('Davids Krone (Gleichstand gewinnt)', dk - 1);
      out.tie = dk > 0;
      out.top += Math.max(0, dk - 1);
      const mal = buildingAt(a, 'heldenmal');
      if (mal) {
        const k = HELDENMAL_ATK[mal - 1]!;
        out.aB += k;
        aus.push(['heldenmal', a, `Heldenmal +${k}`]);
        note('Heldenmal', k);
      }
    } else if (dk) {
      out.aB -= 1;
      note('Davids Krone', -1);
    }
    if (e.tiers.belagerer && d >= 0 && G.armies[d]! >= BELAGERER_AB) {
      out.aB += e.tiers.belagerer;
      note('Belagerungsmeister', e.tiers.belagerer);
    }
  }
  // Elitegarde: +1 Angriff für die KI
  if (b.foe.includes('garde') && (isFaction(G.owner[a]!) || G.owner[a] === b.boss)) {
    out.aB += 1;
    note('Elitegarde', 1);
  }
  if (d >= 0) {
    const v = defBoni(d, w);
    out.dB = v.dB;
    out.summe = v.summe;
    mods.push(...v.mods);
    aus.push(...v.aus);
  }
  return out;
}

/** Werte, Generäle, Relikte und Volk auf einen Wurf anwenden. */
export function modRoll(a: number, d: number, r: Roll): Roll {
  const b = B(), G = S.G!;
  if (!b) return r;
  let ad = r.ad, dd = r.dd;
  if (G.owner[a] === ME) {
    if (!(b.angriffe ||= []).includes(a)) b.angriffe.push(a);
    underdog(a, d);
  } else if (G.owner[d] === ME && isFaction(G.owner[a]!)) (b.letzterAngriff ||= {})[G.owner[a]!] = G.turn;
  const { aB, top, all, tie, dB, mods, aus } = kampfBoni(a, d, dd.length);
  for (const x of aus) trigger(...x);
  // Neuwurf: schlechten Wurf einmal wiederholen und den besseren behalten
  if (G.owner[a] === ME && b.rerolls > 0 && r.la > 0) {
    const re = Array.from({ length: ad.length }, d6).sort((x, y) => y - x);
    if (resolve(bump(re, aB), bump(dd, 0)).la < resolve(bump(ad, aB), bump(dd, 0)).la) {
      mods.push({ s: 'a', q: `Neuwurf (${ad.join(' ')} → ${re.join(' ')})` });
      ad = re;
      b.rerolls--;
      bus.fx({ type: 'txt', t: a, tx: 'Neuwurf', col: '#ffd27a', dur: 1100 });
    }
  }
  repDice(a, d, r.ad, r.dd, mods);
  const roh = { ad, dd };
  if (aB) ad = bump(ad, aB);
  ad = addAll(addTop(ad, top), all);
  if (dB) dd = bump(dd, dB);
  if (aB > 0 && G.owner[a] === ME) bus.fx({ type: 'txt', t: a, tx: `+${aB} Angriff`, col: '#9fe6a0', dur: 900 });
  if (dB > 0 && G.owner[d] === ME) bus.fx({ type: 'txt', t: d, tx: `+${dB} Verteidigung`, col: '#9fe6a0', dur: 900 });
  if (tie && ad.some((v, i) => i < dd.length && v === dd[i])) trigger('davidskrone', a, 'Davids Krone');
  return { ...resolve(ad, dd, tie), roh, boni: { a: aB + top + all, d: dB } };
}

/** Bogenhauptmann: vor jedem Angriff verliert der Verteidiger bei einem Treffer 1 Armee. */
export function preAttack(a: number, d: number) {
  const b = B(), G = S.G!;
  if (!b || G.owner[a] !== ME) return;
  underdog(a, d);
  const t = eff(run()).top.bogen;
  if (!t || G.armies[d]! < 2) return;
  const w = d6(), hit = w >= bogenAb(t), D = G.armies[d]!;
  rep('ausloeser', `Pfeilhagel (Bogenhauptmann) auf ${S.P!.T[d]!.name}: Wurf ${w}, ${hit ? `Treffer (${D} → ${D - 1})` : `kein Treffer (braucht ${bogenAb(t)})`}`, ME, { d, wurf: w, treffer: hit });
  if (hit) {
    G.armies[d]!--;
    bus.fx({ type: 'txt', t: d, tx: 'Pfeilhagel −1', col: '#9fe6a0', dur: 1100 });
    bus.pop(d);
  }
}

/* ---------- Ereignisse ---------- */

/** Beute bei Eroberung, Heldenlied und Todesmut; true, wenn das Gefecht dadurch endet. */
export function onConquer(d: number, me: number, a = -1, from = -1) {
  const b = B(), G = S.G!;
  if (!b) return false;
  rep('erobert', `${who(me)} ${me === ME ? 'eroberst' : 'erobert'} ${S.P!.T[d]!.name}${from >= 0 ? ` von ${who(from)}` : ''}`, me, { a, d, von: from });
  if (me === ME) b.erob = (b.erob || 0) + 1;
  if (me === ME && b.uz && b.uzAt === `${a}-${d}`) {
    b.erobUz = (b.erobUz || 0) + 1;
    const R = run(), lied = R.relics.find((o) => o.id === 'heldenlied'), mut = relicTier(R, 'todesmut');
    if (lied && (lied.grow || 0) < HELDENLIED_CAP[lied.tier - 1]!) {
      lied.grow = (lied.grow || 0) + 1;
      trigger('heldenlied', d, `Heldenlied +1 (${lied.grow})`);
      rep('ausloeser', `Heldenlied wächst auf +${lied.grow} Gold je Gefecht`, ME);
    }
    if (mut) b.mut = mut;
  }
  if (me === ME) b.uzAt = undefined;
  else raze(d);
  if (me === ME && goldRunde()) {
    const e = eff(run()), g = Math.round((e.lootBase + BRAND_GOLD * (e.tiers.brand || 0)) * e.lootMul * e.goldMul);
    if (!(b.taken ||= []).includes(d)) b.taken.push(d);
    b.earned += g;
    if (b.pay) {
      b.pay.loot += g;
      b.pay.lootN++;
    }
    if (g) {
      bus.fx({ type: 'txt', t: d, tx: `+${g} Gold`, col: '#ffd27a', dur: 1300 });
      rep('gold', `+${g} Gold Beute aus ${S.P!.T[d]!.name}${e.tiers.brand ? ` (Brandschatzer ${BRAND_GOLD * e.tiers.brand})` : ''}`, ME, { gold: g, quelle: 'Beute' });
    }
  }
  if (d === b.capital && me !== ME) {
    log('Deine Hauptstadt ist gefallen!');
    finishBattle('niederlage');
    return true;
  }
  if (me !== ME && pflichtVerfehlt()) return true;
  if (me === ME) missionErobert(a, d);
  if (me === ME && b.boss >= 0) lichteNebel();
  if (me === ME && from === b.boss && b.throne?.includes(d) && throne().length) onThronFall(d);
  if (me === ME && b.throne?.includes(d) && !throne().length) {
    // Der Thron ist gefallen: mit allem einrücken, das Gefecht ist vorbei
    if (G.move) (G.armies[d] = G.move.max), (G.armies[G.move.a]! -= G.move.max);
    finishBattle('sieg');
    return true;
  }
  if (me === ME && alive().every((t) => G.owner[t] === ME)) {
    missionAllesErobert();
    finishBattle(evaluate());
    return true;
  }
  return false;
}

/** Elitegefecht: Kann die Mission nicht mehr gelingen, endet das Gefecht sofort. true, wenn es vorbei ist. */
function pflichtVerfehlt() {
  if (!B()!.elite || !missionVerfehlt()) return false;
  finishBattle('niederlage');
  return true;
}

/** Besatzungssold: Gold für Eroberungen seit deinem letzten Zugbeginn, die dir noch gehören. */
function payOccupation() {
  const b = B()!, G = S.G!, held = (b.taken || []).filter((t) => G.owner[t] === ME), g = Math.min(OCCUPY_MAX - (b.hold ?? b.pay?.hold ?? 0), Math.round(held.length * OCCUPY_GOLD * eff(run()).goldMul));
  b.taken = [];
  if (g <= 0) return;
  b.earned += g;
  b.hold = (b.hold ?? b.pay?.hold ?? 0) + g;
  if (b.pay) {
    b.pay.hold = (b.pay.hold || 0) + g;
    b.pay.holdN = (b.pay.holdN || 0) + held.length;
  }
  for (const t of held) bus.fx({ type: 'txt', t, tx: 'Sold', col: '#ffd27a', dur: 1300 });
  log(`Besatzungssold: +${g} Gold für ${held.length} gehaltene ${held.length === 1 ? 'Eroberung' : 'Eroberungen'}${b.hold >= OCCUPY_MAX ? `, mehr als ${OCCUPY_MAX} je Gefecht gibt es nicht` : ''}`);
}

/** Die Horde scheidet nie aus, sie kommt mit der nächsten Welle wieder. Die Freien Lande sind kein Gegner, der ausscheiden könnte. */
export const keepsAlive = (p: number) => !!B() && (p === B()!.horde || p === B()!.neutral);

/** Zug überspringen (Waffenruhe, keine Gebiete, Freie Lande)? Die Horde zieht nie selbst, sie greift nur mit angekündigten Wellen an. */
export function skipTurn(p: number) {
  const b = B();
  if (!b) return false;
  if (b.truce === p) {
    b.truce = -1;
    log(`${S.G!.players[p]!.name} hält Waffenruhe`);
    return true;
  }
  return p === b.neutral || p === b.horde || (p !== ME && !terrOf(p).length);
}

/** Einmaliger Hinweis zur ersten Welle, die dich trifft */
export const WELLE_HINWEIS = 'Eine Welle zielt auf dein Land. Du kannst sie abwehren: Wähle das Gebiet mit dem Schild und tippe auf „i“, dann siehst du deine Chance. Jede Armee, die du dort setzt, erhöht sie.';

/** Zu Beginn des eigenen Zuges: Verschieben, Neuwürfe und Hinterhalt zurücksetzen. */
export function onBeginTurn(p: number) {
  const b = B();
  if (b) repIncome(p, incomeParts(p));
  if (!b || p !== ME) return;
  payOccupation();
  missionZugBeginn();
  b.moves = 1 + (merkmal()?.moves ?? 0);
  b.angriffe = [];
  if (b.soeldner) b.soeldner.runde = 0;
  b.rerolls = eff(run()).rerolls;
  b.uzAt = undefined;
  b.mut = 0;
  if (typeof b.ambush === 'string') b.ambush = false;
  const w = b.waves.find((t) => S.G!.owner[t] === ME);
  if (w !== undefined && !S.G!.players[ME]!.ai && ersterHinweis('welle')) bus.info(w, WELLE_HINWEIS);
}

/** Ende eines Zuges: Vorschau auf das Gebietsgold, das erst am Gefechtsende kommt. */
export function onEndTurn(p: number) {
  const b = B();
  if (!b || p !== ME) return;
  infoZu();
  pruefeFrist();
  // Stand nach deinem Zug: die Rückschau braucht ihn, um Verluste danach zu erklären
  rep('zugende', `Nach deinem Zug: ${missionProgress()}, ${terrOf(ME).length} Gebiete`, ME, { besitzer: S.G!.owner.slice(), armeen: S.G!.armies.slice() });
  const n = b.landFest ?? terrOf(ME).length;
  if (!merkmal()?.ohneLand) log(`Am Gefechtsende: +${landGold(eff(run()), n)} Gold aus ${n} Gebieten`);
}

/** Neue Runde: Wellen landen, Zuglimit prüfen. true, wenn das Gefecht vorbei ist. */
export function onRound(): boolean {
  const b = B(), G = S.G!;
  if (!b) return false;
  if (G.turn > zugLimit(b)) {
    finishBattle(evaluate());
    return true;
  }
  if (b.boss >= 0 && !goldRunde() && b.landFest === undefined) {
    b.landFest = terrOf(ME).length;
    log(`Ab jetzt kein Gold mehr aus Beute, Land und Besatzungssold. ${b.landFest} Gebiete zählen am Gefechtsende.`);
  }
  if (b.boss >= 0) lichteNebel();
  zornWaechst();
  tickUnrest();
  if (pflichtVerfehlt()) return true;
  for (const t of b.waves) {
    if (landWave(t, waveSize(b.n, G.turn, b.elite))) return true;
  }
  repRound();
  announceEvent();
  return false;
}

/* ---------- Unruhe im Hinterland ---------- */

/** Darf ein Ereignis noch auf Gebiet t fallen? Bei der Mission Region trifft höchstens eins je Gefecht die Zielregion. */
const zielFrei = (t: number) => !B()!.zielEreignisse || !goalTiles().includes(t);
const zielZaehlen = (t: number) => goalTiles().includes(t) && (B()!.zielEreignisse = (B()!.zielEreignisse || 0) + 1);

/** Grenzt t an einen Gegner (Fraktion, Boss oder Grenzhorden)? Freie Lande zählen nicht, sie ziehen nie. */
const amFeind = (t: number) => S.P!.adj[t]!.some((v) => S.G!.owner[v] !== ME && S.G!.owner[v] !== B()!.neutral);

/** Neue Unruhe ankündigen: ein eigenes, schwach besetztes Gebiet ohne Gegner nebenan, nie die Hauptstadt. false, wenn es keins gibt. */
export function announceUnrest(r: () => number = Math.random): boolean {
  const b = B()!, G = S.G!;
  if (merkmal()?.ruhig || b.unrest.length) return false;
  const t = shuffle(terrOf(ME).filter((x) => x !== b.capital && G.armies[x]! <= UNREST_ARMIES && !amFeind(x) && zielFrei(x)), r)[0];
  if (t === undefined) return false;
  b.unrest.push({ t, left: UNREST_ROUNDS });
  zielZaehlen(t);
  log(`Unruhe in ${S.P!.T[t]!.name}: ${UNREST_NEED} Armeen schlagen sie nieder`);
  bus.fx({ type: 'ring', t, col: '#f2c14e', dur: 1600 });
  return true;
}

/** Was der Zeitplan für diese Runde vorsieht, ankündigen: höchstens ein Ereignis. Findet eine Unruhe kein Gebiet, kommt eine Welle, wenn der Plan sie zulässt. */
export function announceEvent(r: () => number = Math.random) {
  const b = B()!, G = S.G!, L = (b.termine ??= []);
  if (!b.limit && L.every((e) => e.r < G.turn)) L.push(naechsterTermin(Math.max(G.turn - BOSS_EREIGNIS_ALLE, ...L.map((e) => e.r)), r));
  const x = L.find((e) => e.r === G.turn);
  b.waves = [];
  if (!x || G.turn > letzteAnsage(b.limit)) return;
  if (x.k === 'unruhe') {
    // Wachsam: die Unruhe fällt aus, es kommt nichts anderes dafür
    if (announceUnrest(r) || merkmal()?.ruhig) return;
    const statt = L.map((e) => (e === x ? { ...e, k: 'welle' as const } : e)).filter((e) => e.r >= G.turn);
    if (!planGueltig(statt)) return;
    b.termine = [...L.filter((e) => e.r < G.turn), ...statt];
  }
  if (b.welleIn === undefined || b.welleIn < G.turn - 1) announceWaves(r);
}

/** Alte Spielstände: fehlende Felder ergänzen. Schon angekündigte Wellen und Unruhen gelten weiter, für die übrigen Runden kommt ein neuer Zeitplan. */
export function ergaenzeGefecht(r: () => number = Math.random) {
  const b = B(), G = S.G!;
  if (!b) return;
  b.unrest = b.unrest || [];
  b.log = b.log || [];
  b.foe = b.foe || [];
  // Fraktionen sagen ihre Angriffe nicht mehr an, nur der Boss seinen Marsch
  b.plans = (b.plans || []).filter((x) => x.p === b.boss);
  if (!b.termine) {
    b.termine = rollTermine(b.n, b.limit, r).filter((x) => x.r > G.turn);
    b.waves = (b.waves || []).filter((t) => G.owner[t] !== b.horde);
    if (b.waves.length) b.welleIn = G.turn;
  }
  fixRegion();
}

/** Jede Log-Zeile im Gefecht mit Rundennummer mitschreiben (G.log behält nur die letzten Zeilen). */
export function onLog(m: string, report = true) {
  const b = B();
  if (b) (b.log ||= []).push({ r: S.G!.turn, m });
  if (report) rep('meldung', m);
}

/** Log des Gefechts als Text, eine Zeile je Eintrag: „Runde 2 · …“ */
export function logText(b: Battle, title = ''): string {
  const head = title ? [title, ''] : [];
  return [...head, ...(b.log || []).map((l) => `Runde ${l.r} · ${l.m}`)].join('\n') + '\n';
}

/** Im eigenen Zug: erreicht ein Gebiet unter Unruhe die Schwelle, ist sie sofort gebannt. */
export function onArmies(t: number) {
  const b = B(), G = S.G!;
  if (!b || G.cur !== ME || G.owner[t] !== ME || G.armies[t]! < UNREST_NEED) return;
  const i = b.unrest.findIndex((u) => u.t === t);
  if (i < 0) return;
  b.unrest.splice(i, 1);
  log(`Unruhe in ${S.P!.T[t]!.name} gebannt`);
  bus.fx({ type: 'txt', t, tx: 'Unruhe gebannt', col: '#9fe6a0', dur: 1500 });
}

/** Zu Beginn einer Runde: Unruhe niederschlagen oder 1 Armee verlieren; bei 0 fällt das Gebiet ab. */
export function tickUnrest() {
  const b = B()!, G = S.G!, P = S.P!, keep: typeof b.unrest = [];
  for (const u of b.unrest) {
    const nm = P.T[u.t]!.name;
    if (G.owner[u.t] !== ME) continue;
    if (G.armies[u.t]! >= UNREST_NEED) {
      log(`Unruhe in ${nm} niedergeschlagen`);
      bus.fx({ type: 'txt', t: u.t, tx: 'Ruhe', col: '#9fe6a0', dur: 1300 });
      continue;
    }
    G.armies[u.t]!--;
    rep('unruhe', `Unruhe in ${nm}: −1 Armee (${G.armies[u.t]! + 1} → ${G.armies[u.t]}), noch ${u.left - 1} Runden`, ME, { t: u.t, armeen: G.armies[u.t], rest: u.left - 1 });
    bus.pop(u.t);
    if (G.armies[u.t]! <= 0) {
      G.owner[u.t] = b.neutral;
      G.armies[u.t] = REBEL_ARMIES;
      raze(u.t);
      G.players[b.neutral]!.alive = true;
      log(`Aufstand in ${nm}`);
      bus.fx({ type: 'txt', t: u.t, tx: 'Aufstand!', col: '#f2c14e', dur: 1800 });
      continue;
    }
    bus.fx({ type: 'txt', t: u.t, tx: 'Unruhe −1', col: '#f2c14e', dur: 1300 });
    if (--u.left > 0) keep.push(u);
    else log(`Die Unruhe in ${nm} legt sich`);
  }
  b.unrest = keep;
}

/**
 * Landepunkt der nächsten Welle ankündigen: ein Küstengebiet (mit Schleichpfaden jedes), nie die Hauptstadt, nie die markierte Hauptstadt einer Fraktion und nie Land der Horden.
 * Erst wird der Besitzer ausgelost, möglichst einer, den in diesem Gefecht noch keine Welle traf. Ohne Ziel fällt die Welle aus.
 */
export function announceWaves(r: () => number = Math.random) {
  const b = B()!, G = S.G!;
  b.waves = [];
  const c = alive().filter((t) => (b.coast[t] || b.foe.includes('spaeher')) && t !== b.capital && t !== sturmZiel() && G.owner[t] !== b.horde && !istThron(t) && !b.orte?.includes(t) && zielFrei(t));
  const wer = [...new Set(c.map((t) => G.owner[t]!))], neu = wer.filter((p) => !b.welleAn?.includes(p)), p = shuffle(neu.length ? neu : wer, r)[0], t = shuffle(c.filter((x) => G.owner[x] === p), r)[0];
  if (t === undefined) return;
  b.waves = [t];
  b.welleIn = G.turn;
  (b.welleAn ||= []).push(p!);
  zielZaehlen(t);
  if (goalTiles().includes(t)) log(`Welle ${nextWaveSize()} → ${S.P!.T[t]!.name}, liegt in deiner Zielregion`, false);
  bus.fx({ type: 'ring', t, col: '#ff6b5b', dur: 1600 });
  rep('ankuendigung', `Welle ${nextWaveSize()} angekündigt: ${S.P!.T[t]!.name} (${who(G.owner[t]!)} ${G.armies[t]}), landet in Runde ${G.turn + 1}`, b.horde, { t, groesse: nextWaveSize() });
}

/** Ein Wurf im Kampf gegen eine Welle; Anzeige der Chance und echter Kampf rechnen beide hiermit. */
const wellenWurf = (t: number) => {
  const wert = [0, 1, 2].map((w) => defBoni(t, w).dB);
  return (ad: number[], dd: number[]) => resolve(ad, bump(dd, wert[dd.length]!));
};

/**
 * Echte Chance, dass a mit allen Armeen bis auf eine d erobert, wenn bis zum Ende gewürfelt wird: Würfelzahl und Boni wie im Kampf.
 * Die Karte „Hinterhalt“ bleibt außen vor, sonst wüssten die Fraktionen von deiner Falle.
 */
export function siegChance(a: number, d: number): number {
  const G = S.G!, x = G.armies[a]! - 1, n = G.armies[d]!, dn = defDice(d), k = kampfBoni(a, d), wert = [0, 1, 2].map((w) => defBoni(d, w).dB), key = `s${x},${n},${dn},${k.aB},${k.top},${k.all},${k.tie},${wert}`;
  if (x < 1) return 0;
  let v = CHANCE.get(key);
  if (v === undefined) CHANCE.set(key, (v = 1 - halteChance(x, n, dn, (ad, dd) => resolve(addAll(addTop(bump(ad, k.aB), k.top), k.all), bump(dd, wert[dd.length]!), k.tie))));
  return v;
}

const CHANCE = new Map<string, number>();
/** Chance, dass n Armeen auf t die angekündigte Welle abwehren, nach den Regeln von landWave */
export function welleChance(t: number, n = S.G!.armies[t]!): number {
  const s = nextWaveSize(), dn = defDice(t), k = `${s},${n},${dn},${defBoni(t, 1).dB},${defBoni(t, 2).dB}`;
  let v = CHANCE.get(k);
  if (v === undefined) CHANCE.set(k, (v = halteChance(s, n, dn, wellenWurf(t))));
  return v;
}

/** Welle landet auf Gebiet t; kämpft sofort, wenn das Gebiet besetzt ist. */
function landWave(t: number, size: number): boolean {
  const b = B()!, G = S.G!, P = S.P!, own = G.owner[t]!;
  // Wellen landen nie auf Land der Horden
  if (own === b.horde) return false;
  bus.pop(t);
  if (!attackable(t)) {
    log(`Der Sturm hält die Welle vor ${P.T[t]!.name} ab`);
    return false;
  }
  const fights: Parameters<typeof repWave>[5] = [], before = G.armies[t]!, { mods, aus } = defBoni(t), wurf = wellenWurf(t);
  let a = size, d = before;
  for (const x of aus) trigger(...x);
  while (a > 0 && d > 0) {
    const ad = Array.from({ length: Math.min(3, a) }, d6).sort((x, y) => y - x), raw = Array.from({ length: Math.min(defDice(t), d) }, d6).sort((x, y) => y - x), r = wurf(ad, raw);
    fights.push({ ad, raw, dd: r.dd, la: r.la, ld: r.ld });
    a -= r.la;
    d -= r.ld;
  }
  // Die Karte steht noch beim letzten Zug der Gegner: dorthin fahren, wo dein Land angegriffen wurde
  if (own === ME) bus.follow(t);
  if (d > 0) {
    G.armies[t] = d;
    repWave(t, own, size, before, `zurückgeschlagen, ${d} bleiben`, fights, mods);
    log(`${P.T[t]!.name} schlägt eine Welle zurück`, false);
    bus.fx({ type: 'txt', t, tx: 'Welle abgewehrt!', col: '#9fe6a0', dur: 2600 });
    bus.fx({ type: 'ring', t, col: '#9fe6a0', dur: 1600 });
    return false;
  }
  G.owner[t] = b.horde;
  G.armies[t] = Math.max(1, a);
  repWave(t, own, size, before, `überrannt, ${G.armies[t]} ${HORDE_NAME} besetzen es`, fights, mods);
  log(`${HORDE_NAME} überrennen ${P.T[t]!.name}`, false);
  bus.fx({ type: 'txt', t, tx: `${P.T[t]!.name} überrannt`, col: '#ff8a7a', dur: 2600 });
  bus.fx({ type: 'ring', t, col: '#ff6b5b', dur: 1600 });
  if (own === ME) raze(t);
  if (own >= 0 && own !== ME && !terrOf(own).length && !keepsAlive(own)) {
    G.players[own]!.alive = false;
    log(`${G.players[own]!.name} ist ausgeschieden`);
  }
  if (t === b.capital) {
    finishBattle('niederlage');
    return true;
  }
  return pflichtVerfehlt();
}

/** Gebiete der festen Zielregion (leer ohne Mission Region) */
export const goalTiles = () => (B()?.mission.id === 'region' ? regMembers(B()!.region) : []);
/** Gebiete der Zielregion, die dir noch fehlen */
export const missing = () => goalTiles().filter((t) => S.G!.owner[t] !== ME);
/** Fehlende Gebiete mit Besitzer und Armeen, z. B. „Mirador (Sturmmark, 4)“ */
export const missingText = () => missing().map((t) => `${S.P!.T[t]!.name} (${shortName(S.G!.owner[t]!)}${gesehen(t) ? `, ${S.G!.armies[t]}` : ''})`).join(', ');

/** Stand der Zielregion als Liste: was noch fehlt, mit Besitzer und Armeen */
export function regionInfo(): string {
  const r = S.P!.R[B()!.region];
  if (!r) return '';
  return `${missionProgress()} (Bonus +${r.bonus}). ${missing().length ? `Dir fehlen: ${missingText()}.` : 'Du hältst alle Gebiete.'}`;
}

/** Alte Spielstände: laufende Region-Mission ohne festes Ziel bekommt beim Laden eins, das mit deinem größten Anteil. */
export function fixRegion() {
  const b = B();
  if (!b || b.mission.id !== 'region' || b.region >= 0) return;
  b.mission.region = pickRegion(terrOf(ME), true);
  b.region = b.mission.region?.i ?? -1;
}

/** Ist die Mission gerade erfüllt? */
export function missionDone(): boolean {
  const b = B(), G = S.G!;
  if (!b || G.owner[b.capital] !== ME) return false;
  const m = b.mission;
  if (m.id === 'landnahme' || m.id === 'blitz') return terrOf(ME).length >= (m.target || 0);
  if (m.id === 'sturm' || m.id === 'karawane' || m.id === 'schluessel') return b.erfuellt !== undefined;
  if (m.id === 'boss') return !throne().length;
  if (m.id === 'region') return goalTiles().length > 0 && !missing().length;
  return true;
}

/** Fortschritt der Mission als kurzer Text. */
export function missionProgress(): string {
  const b = B(), G = S.G!;
  if (!b) return '';
  const m = b.mission;
  if (m.id === 'landnahme') return `Landnahme ${terrOf(ME).length}/${m.target}`;
  if (m.id === 'boss') {
    return bossStand();
  }
  if (m.id === 'region') {
    const all = goalTiles();
    return `${S.P!.R[b.region]?.name ?? 'Region'} ${all.length - missing().length}/${all.length}`;
  }
  return missionStand() || (G.owner[b.capital] === ME ? 'Hauptstadt hält' : 'Hauptstadt verloren');
}

/** Ergebnis am Zuglimit; in Elite- und Bossgefechten ist die Mission Pflicht. */
function evaluate(): Outcome {
  const b = B()!;
  if (S.G!.owner[b.capital] !== ME) return 'niederlage';
  if (missionDone()) return 'sieg';
  return b.elite || b.boss >= 0 ? 'niederlage' : 'teil';
}

/** Ist die Mission vor dem Zuglimit endgültig erfüllt und noch offen, ob du weitermachst? Gefragt wird in deinem Zug, sobald nachgerückt ist. */
export function frageOffen(): boolean {
  const b = B(), G = S.G!;
  return !!b && !G.over && b.erfuellt !== undefined && !b.weiter && G.cur === ME && !G.players[ME]!.ai && !G.move;
}

/** Antwort auf die Frage: weiter plündern bis zum Zuglimit, oder das Gefecht endet jetzt mit voller Belohnung. */
export function entscheide(weiter: boolean) {
  if (!frageOffen()) return;
  if (!weiter) {
    rep('wahl', 'Du fährst den Sieg ein', ME, { weiter });
    return finishBattle('sieg');
  }
  B()!.weiter = true;
  log(`Du plünderst weiter: Jede Fraktion bekommt ab jetzt +${PLUENDERN_NACHSCHUB} Nachschub pro Runde`);
  rep('wahl', 'Du plünderst weiter', ME, { weiter });
  redraw();
  bus.dock();
  bus.save();
}

export function finishBattle(outcome: Outcome) {
  const b = B(), G = S.G!;
  if (!b || b.outcome) return;
  b.outcome = outcome;
  G.over = true;
  G.phase = 'over';
  G.busy = false;
  G.move = null;
  G.sel = G.tgt = -1;
  if (outcome !== 'niederlage') {
    payOccupation();
    const n = b.landFest ?? terrOf(ME).length, g = landGold(eff(run()), n);
    b.earned += g;
    if (b.pay) Object.assign(b.pay, { land: g, landN: n });
    if (g) log(`+${g} Gold aus ${n} Gebieten`);
    const lied = run().relics.find((o) => o.id === 'heldenlied')?.grow || 0;
    if (lied) {
      b.earned += lied;
      if (b.pay) (b.pay.extra ||= []).push(['Heldenlied', lied]);
      log(`Heldenlied: +${lied} Gold`);
    }
    const mine = run().buildings.find((o, i) => o.id === 'mine' && buildingAt(b.place?.[i] ?? -1, 'mine'));
    if (mine) {
      const mg = MINE_GOLD[mine.tier - 1]!;
      b.earned += mg;
      b.trig = { ...b.trig, mine: (b.trig?.mine || 0) + 1 };
      if (b.pay) (b.pay.extra ||= []).push([bauName(mine), mg]);
      log(`${bauName(mine)}: +${mg} Gold`);
    }
  }
  if (run().mission && b.mission.ankunft) run().mission!.ankunft = b.mission.ankunft;
  const progress = missionProgress(), res = settle(run(), outcome, b.earned, outcome === 'sieg');
  zaehleGefecht(run(), outcome, b);
  res.progress = progress;
  if (missing().length) res.missing = missingText();
  if (b.pay) res.parts = { ...b.pay };
  repEnd(res);
  if (outcome === 'niederlage') res.reason = G.owner[b.capital] === ME ? 'pflicht' : 'hauptstadt';
  bus.hideDice(0);
  redraw();
  bus.save();
  bus.dock();
}

/* ---------- Befehlskarten und Sturmrufer ---------- */

/** Ziel der Waffenruhe: der stärkste Gegner, der selbst zieht (Fraktion oder Boss, nicht Horde oder Freie Lande), sonst -1 */
export function truceTarget(): number {
  const b = B()!, L = S.G!.players.map((_, p) => p).filter((p) => (isFaction(p) || p === b.boss) && p !== b.truce && terrOf(p).length);
  return L.length ? L.reduce((x, y) => (armiesOf(y) > armiesOf(x) ? y : x)) : -1;
}

export function canUseOrder(id: string): string | null {
  const b = B(), G = S.G!;
  if (!b || G.over) return 'Nur im Gefecht';
  if (G.cur !== ME || G.players[G.cur]!.ai) return 'Nur in deinem Zug';
  if (id === 'gewaltmarsch' && G.phase === 'fortify' && b.moves <= 0) return 'Schon verschoben';
  if (id === 'hinterhalt' && b.ambush) return 'Hinterhalt liegt schon bereit';
  if (id === 'waffenruhe' && truceTarget() < 0) return 'Kein Gegner, der noch zieht';
  return null;
}

export function useOrder(i: number) {
  const R = run(), id = R.orders[i], b = B(), G = S.G!;
  if (!id || !b || canUseOrder(id)) return false;
  if (id === 'gewaltmarsch') b.moves++;
  else if (id === 'hinterhalt') b.ambush = true;
  else if (id === 'waffenruhe') {
    const best = truceTarget();
    b.truce = best;
    b.plans = b.plans.filter((x) => x.p !== best);
    log(`${G.players[best]!.name} muss einen Zug aussetzen`);
  }
  R.orders.splice(i, 1);
  b.used.push(id);
  rep('befehl', `Du spielst ${orderOf(id).name}: ${orderOf(id).text}`, ME, { id });
  bus.toast(`${orderOf(id).name} gespielt`);
  redraw();
  bus.dock();
  bus.save();
  return true;
}

export function useStorm(t: number) {
  const b = B(), G = S.G!;
  if (!b || b.storms <= 0 || t < 0 || G.owner[t] !== ME || G.cur !== ME) return false;
  b.storms--;
  b.shield = t;
  b.shieldUntil = G.turn;
  bus.fx({ type: 'ring', t, col: '#9fd8ff', dur: 1600 });
  log(`Sturmrufer: ${S.P!.T[t]!.name} ist bis zu deinem nächsten Zug unangreifbar`);
  redraw();
  bus.dock();
  bus.save();
  return true;
}
