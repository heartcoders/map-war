import { bus } from '../bus.ts';
import { log, terrOf } from '../game/rules.ts';
import { S, alive } from '../state.ts';
import { ME, announcePlan, planSize, planTarget, takePlan } from './battle.ts';
import { AUSFALL_MIN, BOSSES, BOSS_GOLD_BIS, THRON_BLUTET_JE, THRON_MIN, ZORN_AB } from './data.ts';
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

/** Was der Boss als Nächstes tut: Der Stapel zieht zur Hauptstadt. Ist keiner unterwegs, rückt aus dem Thron aus, was über der Besatzung steht. */
export function bossStep(): [number, number] | null {
  const b = B(), G = S.G!;
  if (!b || b.boss < 0) return null;
  const s = bossStapel();
  if (s >= 0) return schritt(s, b.capital);
  const voll = throne().filter((t) => G.armies[t]! - bleibt(t) >= AUSFALL_MIN).sort((x, y) => G.armies[y]! - G.armies[x]!)[0];
  return voll === undefined ? null : schritt(voll, b.capital);
}

/** Der Boss sagt immer seinen nächsten Schritt an, egal wem das Gebiet gerade gehört. */
export function announceBoss() {
  const b = B(), mv = bossStep();
  if (b && mv) announcePlan(b.boss, mv[0], mv[1]);
}

/** Zug des Bosses: der angekündigte Schritt. Ohne Ansage betritt er dein Gebiet nicht. */
export function bossMove(): [number, number] | null {
  const b = B()!, plan = takePlan(b.boss);
  if (plan) return plan;
  // Aus dem Thron rückt nur aus, wer es angekündigt hat
  const mv = bossStapel() >= 0 ? bossStep() : null;
  return mv && S.G!.owner[mv[1]] !== ME && planSize({ p: b.boss, from: mv[0], to: mv[1], n: 0 }) >= 1 ? mv : null;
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
