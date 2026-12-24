import { bus } from '../bus.ts';
import { log, terrOf } from '../game/rules.ts';
import { S, alive } from '../state.ts';
import { ME, announcePlan, keepsAlive, planSize, planTarget, siegChance, takePlan } from './battle.ts';
import { AUSFALL_MIN, BOSSES, BOSS_GOLD_BIS, THRON_BLUTET_JE, THRON_DEF, THRON_MIN, UMKEHR_AB, ZORN_AB, ZWILLING_RUECKKEHR, ZWILLING_ZUEGE } from './data.ts';
import { rollTermine } from './ereignisse.ts';
import { distFrom } from './mapgen.ts';
import type { Battle, BossId } from './types.ts';

/* ---------- Kronenfeldzug: Bosse. Jeder hat einen Thron; wer ihn erobert, gewinnt sofort. ---------- */

const B = (): Battle | undefined => S.G?.battle;

/** Läuft gerade ein Bossgefecht? */
export const imBossgefecht = () => (B()?.boss ?? -1) >= 0;

/** Armeen: Grundwert und Zuwachs je Gefecht */
const wert = ([basis, je]: [number, number], n: number) => Math.round(basis + je * n);
/** Startbesatzung eines Throns in Gefecht n */
export const thronBesatzung = (id: BossId, n: number) => wert(BOSSES[id].thron, n);
/** Stapel, mit dem der Boss in Gefecht n zusätzlich beginnt */
export const bossHeer = (id: BossId, n: number) => wert(BOSSES[id].heer, n);

/** Throne, die der Boss gerade hält */
export const throne = () => (B()?.throne ?? []).filter((t) => S.G!.owner[t] === B()!.boss);
export const istThron = (t: number) => throne().includes(t);

/** So viele Armeen lässt Spieler p beim Ausrücken in t zurück: auf einem Thron die Besatzung, sonst eine */
export const bleibt = (t: number) => (istThron(t) ? Math.max(1, B()!.besatzung ?? 1) : 1);

/** Gebiet des Stapels, der gerade unterwegs ist, sonst -1 */
export function bossStapel(): number {
  const G = S.G!, L = terrOf(B()!.boss).filter((t) => !istThron(t) && G.armies[t]! > 1);
  return L.length ? L.reduce((x, y) => (G.armies[y]! > G.armies[x]! ? y : x)) : -1;
}

/** Nächster Schritt von s nach ziel auf dem kürzesten Weg, möglichst nicht über einen eigenen Thron */
function schritt(s: number, ziel: number): [number, number] | null {
  const P = S.P!, d = distFrom(P, ziel), next = P.adj[s]!.filter((v) => d[v]! < d[s]!).sort((x, y) => +(istThron(x) && x !== ziel) - +(istThron(y) && y !== ziel) || d[x]! - d[y]!)[0];
  return next === undefined ? null : [s, next];
}

/** Kriegsherr: Stehst du neben dem Thron t, mit echter Chance, ihn zu erobern? */
const bedroht = (t: number) => B()!.bossId === 'kriegsherr' && S.P!.adj[t]!.some((v) => S.G!.owner[v] === ME && siegChance(v, t) >= UMKEHR_AB);

/** Kriegsherr: Kehrt der Stapel auf s um? Nur, wenn sein Thron bedroht ist und näher liegt als deine Hauptstadt. */
function kehrtUm(s: number) {
  const b = B()!, t = throne()[0], d = distFrom(S.P!, s);
  return t !== undefined && bedroht(t) && d[t]! < d[b.capital]!;
}

/** Was der Boss als Nächstes tut: Der Stapel zieht zur Hauptstadt oder schützt den Thron. Ist keiner unterwegs, rückt aus einem unbedrohten Thron aus, was über der Besatzung steht. */
export function bossStep(): [number, number] | null {
  const b = B(), G = S.G!;
  if (!b || b.boss < 0) return null;
  const s = bossStapel();
  if (s >= 0) return schritt(s, kehrtUm(s) ? throne()[0]! : b.capital);
  const voll = throne().filter((t) => G.armies[t]! - bleibt(t) >= AUSFALL_MIN && !bedroht(t)).sort((x, y) => G.armies[y]! - G.armies[x]!)[0];
  return voll === undefined ? null : schritt(voll, b.capital);
}

/** Der Boss sagt immer seinen nächsten Schritt an, egal wem das Gebiet gerade gehört. */
export function announceBoss() {
  const b = B(), mv = bossStep(), s = b && b.boss >= 0 ? bossStapel() : -1, um = s >= 0 && kehrtUm(s);
  if (!b) return;
  if (um !== !!b.umkehr) {
    b.umkehr = um;
    log(um ? `${S.G!.players[b.boss]!.name} kehrt um: Du bedrohst seinen Thron` : `${S.G!.players[b.boss]!.name} zieht wieder auf deine Hauptstadt zu`);
  }
  if (mv) announcePlan(b.boss, mv[0], mv[1]);
}

/** Zug des Bosses: der angekündigte Schritt. Ohne Ansage betritt er dein Gebiet nicht. */
export function bossMove(): [number, number] | null {
  const b = B()!, plan = takePlan(b.boss);
  if (plan) return plan;
  // Aus dem Thron rückt nur aus, wer es angekündigt hat
  const mv = bossStapel() >= 0 ? bossStep() : null;
  return mv && S.G!.owner[mv[1]] !== ME && planSize({ p: b.boss, from: mv[0], to: mv[1], n: 0 }) >= 1 ? mv : null;
}

/* ---------- Zwillingskönige: beide Throne kurz nacheinander ---------- */

/** Du hast einen Thron erobert, der andere steht noch: Die Frist läuft. */
export function onThronFall(t: number) {
  const b = B()!;
  b.gefallen = { t, bis: S.G!.turn + ZWILLING_ZUEGE };
  log(`Der erste Thron ist gefallen. Erobere den zweiten bis zum Ende deines Zuges in Runde ${b.gefallen.bis}, sonst wird der erste wieder besetzt.`);
}

/** Ende deines Zuges: Ist die Frist um und der zweite Thron steht noch, besetzt der Boss den ersten wieder. Wer dort steht, weicht in ein eigenes Nachbargebiet zurück. */
export function pruefeFrist() {
  const b = B(), G = S.G!, P = S.P!, f = b?.gefallen;
  if (!b || !f || G.turn < f.bis) return;
  delete b.gefallen;
  const { t } = f, o = G.owner[t]!, n = G.armies[t]!, nach = P.adj[t]!.filter((v) => G.owner[v] === o).sort((x, y) => G.armies[y]! - G.armies[x]!)[0];
  G.owner[t] = b.boss;
  G.armies[t] = Math.max(1, Math.ceil((b.besatzung ?? 1) * ZWILLING_RUECKKEHR));
  if (nach !== undefined) G.armies[nach]! += n;
  b.waves = b.waves.filter((x) => x !== t);
  b.unrest = b.unrest.filter((x) => x.t !== t);
  const wer = o === ME ? 'Deine' : 'Die';
  log(`Die Frist ist um: Der Boss besetzt ${P.T[t]!.name} wieder mit ${G.armies[t]} Armeen. ${nach === undefined ? `${wer} ${n} Armeen dort sind verloren.` : `${wer} ${n} Armeen weichen nach ${P.T[nach]!.name} zurück.`}`);
  bus.pop(t);
  bus.fx({ type: 'txt', t, tx: 'Thron wieder besetzt', col: '#ff8a7a', dur: 2200 });
  if (nach !== undefined) bus.fx({ type: 'txt', t: nach, tx: `+${n}`, col: '#ffffff', dur: 1800 });
  if (o !== ME && !terrOf(o).length && !keepsAlive(o)) {
    G.players[o]!.alive = false;
    log(`${G.players[o]!.name} ist ausgeschieden`);
  }
}

/* ---------- Nebel: verdeckte Armeen, beim Nebelkönig auch verdecktes Land und ein versteckter Thron ---------- */

/** Verbirgt der Nebelkönig gerade, wem fernes Land gehört und wo sein Thron steht? */
export const landVerdeckt = () => B()?.bossId === 'nebelkoenig' && !S.G!.over;
/** Liegt gerade Nebel über der Karte? Beim Nebelkönig oder als Modifikator des Gefechts */
export const nebel = () => landVerdeckt() || (B()?.mission.mod === 'nebel' && !S.G!.over);
/** Siehst du die Armeen von t? Im Nebel nur auf deinem Land und direkt daneben */
export const gesehen = (t: number) => !nebel() || S.G!.owner[t] === ME || S.P!.adj[t]!.some((v) => S.G!.owner[v] === ME);
/** Besitzer von t, wie du ihn siehst: -1 im Nebel des Nebelkönigs; der Modifikator Nebel verbirgt nur Armeen */
export const besitzerSicht = (t: number) => (!landVerdeckt() || gesehen(t) ? S.G!.owner[t]! : -1);
/** Throne, deren Ort du kennst */
export const bekannteThrone = () => (landVerdeckt() && !B()!.gefunden ? [] : throne());
/** Orte, an denen der Thron nach allem, was du weißt, noch stehen kann; leer, sobald er gefunden ist */
export const moeglicheOrte = () => (landVerdeckt() && !B()!.gefunden ? B()!.orte!.filter((t) => !B()!.widerlegt?.includes(t)) : []);

/** Nach jedem Landgewinn: Neben deinem Land lichtet sich der Nebel, Orte ohne Thron scheiden aus. */
export function lichteNebel() {
  const b = B()!, T = S.P!.T;
  for (const t of moeglicheOrte()) {
    if (!gesehen(t)) continue;
    if (istThron(t)) b.gefunden = true;
    else {
      (b.widerlegt ??= []).push(t);
      log(`In ${T[t]!.name} steht kein Thron`);
    }
  }
  // Bleibt nur ein Ort übrig, muss es dieser sein
  if (moeglicheOrte().length === 1) b.gefunden = true;
  if (b.gefunden && b.orte) {
    log(`Der Thron des Nebelkönigs steht in ${T[throne()[0]!]!.name}`);
    bus.fx({ type: 'ring', t: throne()[0]!, col: '#ffe08a', dur: 2000 });
    delete b.orte;
  }
}

/* ---------- Anzeige ---------- */

/** Stand des Bossgefechts in wenigen Worten */
export function bossStand(): string {
  const b = B()!, G = S.G!, L = throne();
  if (!L.length) return b.bossId === 'zwillinge' ? 'Beide Throne erobert' : 'Thron erobert';
  if (b.gefallen) return `Thron 1/2, zweiter bis Runde ${b.gefallen.bis}`;
  if (b.bossId === 'zwillinge') return 'Throne 0/2';
  if (moeglicheOrte().length) return `Thron: ${moeglicheOrte().length} mögliche Orte`;
  return `Thron: ${gesehen(L[0]!) ? `${G.armies[L[0]!]} Armeen` : S.P!.T[L[0]!]!.name}`;
}

/** Erklärung zum Thron oder möglichen Ort auf t für die Info-Karte, sonst '' */
export function thronText(t: number): string {
  const b = B();
  if (!b || b.boss < 0) return '';
  if (moeglicheOrte().includes(t)) return 'Hier könnte der Thron des Nebelkönigs stehen. Besitzt du ein Gebiet daneben, siehst du es.';
  if (b.widerlegt?.includes(t) && !b.gefunden) return 'Hier steht kein Thron.';
  if (b.gefallen?.t === t) return `Dieser Thron ist gefallen. Fällt der andere nicht bis zum Ende deines Zuges in Runde ${b.gefallen.bis}, besetzt der Boss ihn wieder.`;
  if (!bekannteThrone().includes(t)) return '';
  return `Thron: ${throne().length > 1 ? 'Du musst beide Throne kurz nacheinander erobern' : 'Eroberst du ihn, hast du gewonnen'}. Verteidigung +${THRON_DEF}. Je ${THRON_BLUTET_JE} Armeen, die der Boss beim Angriff auf dich verliert, verliert er hier 1.`;
}

/* ---------- Zorn ---------- */

/** So viele Armeen bekommt der Boss zu Beginn von Runde r */
export const zorn = (r: number) => Math.max(0, r - ZORN_AB + 1);

/** Nächstes Wachstum als kurzer Text, z. B. „Zorn ab Runde 6“, später „Zorn +3 in Runde 8“; '' außerhalb eines Bossgefechts */
export function zornText(): string {
  const r = S.G!.turn + 1;
  return !imBossgefecht() ? '' : r <= ZORN_AB ? `Zorn ab Runde ${ZORN_AB}` : `Zorn +${zorn(r)} in Runde ${r}`;
}

/** Zu Beginn einer Runde: Der Boss wächst, unterwegs sein Stapel, sonst der Thron. */
export function zornWaechst() {
  const G = S.G!, k = imBossgefecht() ? zorn(G.turn) : 0;
  if (!k) return;
  const s = bossStapel(), t = s >= 0 ? s : throne().sort((x, y) => G.armies[x]! - G.armies[y]!)[0];
  if (t === undefined) return;
  G.armies[t]! += k;
  log(`Zorn: ${s >= 0 ? 'Der Stapel des Bosses' : 'Der Thron'} wächst um ${k} ${k === 1 ? 'Armee' : 'Armeen'}`);
  bus.pop(t);
  bus.fx({ type: 'txt', t, tx: `Zorn +${k}`, col: '#ff8a7a', dur: 1800 });
}

/** Der Boss hat beim Angriff auf dich n Armeen verloren: je THRON_BLUTET_JE davon verliert sein stärkster Thron eine. */
export function onBossVerlust(n: number) {
  const b = B(), G = S.G!;
  if (!b || b.boss < 0) return;
  b.blutzoll = (b.blutzoll ?? 0) + n;
  const k = Math.floor(b.blutzoll / THRON_BLUTET_JE), t = throne().sort((x, y) => G.armies[y]! - G.armies[x]!)[0];
  if (!k) return;
  b.blutzoll %= THRON_BLUTET_JE;
  const weg = t === undefined ? 0 : Math.min(k, G.armies[t]! - THRON_MIN);
  if (weg <= 0) return;
  G.armies[t!]! -= weg;
  log(`Seine Verluste schwächen den Thron: −${weg} ${weg === 1 ? 'Armee' : 'Armeen'}`);
  bus.pop(t!);
  bus.fx({ type: 'txt', t: t!, tx: `Thron −${weg}`, col: '#9fe6a0', dur: 1800 });
}

/** Gibt es in Runde r noch Gold aus Beute, Land und Besatzungssold? In Bossgefechten nur am Anfang. */
export const goldRunde = (r = S.G!.turn) => !imBossgefecht() || r <= BOSS_GOLD_BIS;

/** Alter Spielstand mitten im Bossgefecht: auf die neuen Regeln umstellen. true, wenn sich etwas geändert hat. */
export function wandleBoss(r: () => number = Math.random): boolean {
  const b = B(), G = S.G!;
  if (!b || b.boss < 0 || b.throne || G.over) return false;
  const id = (b.bossId ??= 'kriegsherr'), d = distFrom(S.P!, b.capital), stapel = bossStapel();
  // Möglichst fern und auf Land, das keiner Fraktion das letzte Gebiet nimmt; Freie Lande zuerst
  const frei = alive().filter((t) => t !== stapel && G.owner[t] !== ME && !b.waves.includes(t)), L = frei.filter((t) => G.owner[t] === b.boss || G.owner[t] === b.neutral || terrOf(G.owner[t]!).length > 1);
  const t = (L.length ? L : frei).sort((x, y) => d[y]! - d[x]!)[0] ?? stapel;
  b.besatzung = thronBesatzung(id, b.n);
  b.throne = [t];
  G.armies[t] = b.besatzung + (t === stapel ? G.armies[t]! : 0);
  G.owner[t] = b.boss;
  b.limit = 0;
  b.termine = [...(b.termine ?? []).filter((x) => x.r <= G.turn), ...rollTermine(b.n, 0, r).map((x) => ({ ...x, r: x.r + G.turn }))];
  // Eine Ansage, die nicht mehr passt, neu treffen
  if (!b.plans.some((x) => planTarget(x) >= 0)) announceBoss();
  log(`Neue Regeln für Bosse: ${BOSSES[id].ziel}. Es gibt kein Zuglimit mehr.`);
  bus.toast(`Neue Regeln: ${BOSSES[id].ziel}, das Zuglimit entfällt`);
  return true;
}
