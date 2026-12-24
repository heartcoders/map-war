import { lsGet, lsSet } from '../util.ts';
import { PROFIL_NAMES, UNLOCKS, ZIELE_MAX, buildingOf, isBoss, isElite, merkmalOf, relicOf, volkOf } from './data.ts';
import type { Battle, Lohn, MerkmalId, Outcome, Profil, ProfilKey, Run, Unlock } from './types.ts';

/* ---------- Profil: Lebenszeit-Werte und Freischaltungen, unabhängig vom laufenden Run ---------- */

export const PROFIL_KEY = 'kk-profil';
/** Hierher wandert ein unlesbares Profil, bevor ein neues beginnt */
export const DEFEKT_KEY = 'kk-profil-defekt';
const VERSION = 1;
const KEYS = Object.keys(PROFIL_NAMES) as ProfilKey[];

export const neuesProfil = (): Profil => ({ v: VERSION, werte: Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<ProfilKey, number>, frei: [], hinweise: [], zuletzt: '' });

/** Profil aus gespeichertem Text lesen; fehlende oder unsinnige Felder bekommen Standardwerte. null, wenn es kein Profil ist. */
export function leseProfil(text: string): Profil | null {
  let o: Partial<Profil> | null;
  try {
    o = JSON.parse(text) as Partial<Profil> | null;
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || typeof o.werte !== 'object' || !o.werte) return null;
  const p = neuesProfil();
  for (const k of KEYS) {
    const v = Number(o.werte[k]);
    if (Number.isFinite(v) && v > 0) p.werte[k] = Math.floor(v);
  }
  if (Array.isArray(o.frei)) p.frei = [...new Set(o.frei.filter((x) => typeof x === 'string'))];
  if (Array.isArray(o.hinweise)) p.hinweise = [...new Set(o.hinweise.filter((x) => typeof x === 'string'))];
  if (typeof o.zuletzt === 'string') p.zuletzt = o.zuletzt;
  return p;
}

let cur: Profil | null = null;
/** Gab es beim ersten Zugriff schon ein Profil? Sonst übernimmt behalten() die Werte aus dem gespeicherten Run. */
let neu = false;

/** Das Profil dieses Browsers; wird beim ersten Zugriff geladen. */
export function profil(): Profil {
  if (cur) return cur;
  const text = lsGet(PROFIL_KEY), p = text === null ? null : leseProfil(text);
  if (text !== null && !p) lsSet(DEFEKT_KEY, text);
  neu = !p;
  cur = p ?? neuesProfil();
  // Neue Zeilen in der Tabelle: schon erfüllte Bedingungen zählen
  pruefen(cur);
  return cur;
}
const sichern = () => cur && lsSet(PROFIL_KEY, JSON.stringify(cur));
/** Profil ersetzen (Tests und Simulation); null lädt beim nächsten Zugriff neu. */
export const setProfil = (p: Profil | null) => (cur = p);

/** Einmaliger Hinweis: true beim ersten Mal, danach nie wieder. */
export function ersterHinweis(id: string): boolean {
  const p = profil();
  if (p.hinweise.includes(id)) return false;
  p.hinweise.push(id);
  sichern();
  return true;
}

/* ---------- Freischaltungen ---------- */

export const lohnKey = (l: Lohn) => `${l.art}:${l.id}`;
/** Zeile der Tabelle, die etwas freischaltet; undefined = von Anfang an verfügbar */
export const unlockOf = (art: Lohn['art'], id: string): Unlock | undefined => UNLOCKS.find((u) => u.lohn.some((l) => l.art === art && l.id === id));
export const istFrei = (art: Lohn['art'], id: string, p = profil()) => !unlockOf(art, id) || p.frei.includes(`${art}:${id}`);
/** Profil, in dem alles freigeschaltet ist (Simulation) */
export const allesFrei = (): Profil => ({ ...neuesProfil(), frei: UNLOCKS.flatMap((u) => u.lohn.map(lohnKey)) });

export const lohnName = (key: string) => {
  const [art, id] = key.split(':') as [Lohn['art'], string];
  return art === 'relic' ? relicOf(id).name : art === 'building' ? buildingOf(id).name : art === 'merkmal' ? merkmalOf(id as MerkmalId)!.name : volkOf(id as Run['volk']).name;
};
export const LOHN_ARTEN: Record<Lohn['art'], string> = { relic: 'Relikt', building: 'Bau', volk: 'Volk', merkmal: 'Merkmal' };

/** Erfüllte Bedingungen freischalten; gibt zurück, was neu ist. */
export function pruefen(p: Profil): string[] {
  const out = UNLOCKS.filter((u) => p.werte[u.key] >= u.n).flatMap((u) => u.lohn.map(lohnKey)).filter((k) => !p.frei.includes(k));
  p.frei.push(...out);
  return out;
}

/** Fortschritt einer Bedingung, z. B. „Eroberungen 18/25“ */
export const fortschritt = (u: Unlock, p = profil()) => `${PROFIL_NAMES[u.key]} ${Math.min(p.werte[u.key], u.n)}/${u.n}`;

/** Die nächsten Freischaltungen, die am weitesten fortgeschrittene zuerst */
export const naechste = (p = profil(), k = ZIELE_MAX) =>
  UNLOCKS.filter((u) => u.lohn.some((l) => !p.frei.includes(lohnKey(l))))
    .sort((a, b) => p.werte[b.key] / b.n - p.werte[a.key] / a.n || a.n - b.n)
    .slice(0, k);

/** Neu Freigeschaltetes gilt sofort und wird für den Endbildschirm im Run gemerkt. */
function verbuchen(run: Run) {
  const L = pruefen(profil());
  if (L.length) run.neu = [...(run.neu ?? []), ...L];
  sichern();
}

/* ---------- Zählen ---------- */

/** Ein Gefecht hat begonnen: weitestes Gefecht. */
export function zaehleStart(run: Run) {
  const p = profil();
  p.werte.weit = Math.max(p.werte.weit, run.n);
  verbuchen(run);
}

/** Ein Gefecht ist entschieden: genau einmal zählen. */
export function zaehleGefecht(run: Run, outcome: Outcome, b: Pick<Battle, 'erob' | 'erobUz'>) {
  const p = profil(), w = p.werte, key = `${run.seed}:${run.n}`;
  if (p.zuletzt === key) return;
  p.zuletzt = key;
  w.eroberungen += b.erob ?? 0;
  w.unterzahl += b.erobUz ?? 0;
  if (outcome !== 'niederlage') w.gefechte++;
  if (outcome === 'sieg') {
    w.missionen++;
    if (isElite(run.n, run.length)) w.elite++;
    if (isBoss(run.n, run.length)) w.boss++;
  }
  if (outcome === 'niederlage' || run.n >= run.length) w.runs++;
  verbuchen(run);
}

/**
 * Beim Laden: Was der gespeicherte Run enthält, ist freigeschaltet, auch Angebote und eine wartende Belohnung.
 * Gab es noch kein Profil, kommen die Werte aus dem Verlauf des Runs dazu (Eroberungen nur aus den gespeicherten Logs).
 */
export function behalten(run: Run) {
  const p = profil(), w = p.werte;
  const keys = [
    `volk:${run.volk}`, `merkmal:${run.merkmal}`, ...(run.wahl ?? []).flatMap((p) => [`volk:${p.volk}`, `merkmal:${p.merkmal}`, `building:${p.bau}`]), ...run.relics.map((r) => `relic:${r.id}`), ...run.buildings.map((id) => `building:${id}`), ...run.shop.map((o) => `${o.kind}:${o.id}`),
    ...(run.pending ? [`relic:${run.pending.id}`] : []), ...(run.result?.relic ? [`relic:${run.result.relic}`] : []),
  ];
  const tab = UNLOCKS.flatMap((u) => u.lohn.map(lohnKey));
  for (const k of new Set(keys)) if (tab.includes(k) && !p.frei.includes(k)) p.frei.push(k);
  if (neu) {
    neu = false;
    const L = run.history, sieg = L.filter((h) => h.outcome === 'sieg');
    w.gefechte += L.filter((h) => h.outcome !== 'niederlage').length;
    w.missionen += sieg.length;
    w.elite += sieg.filter((h) => isElite(h.n, run.length)).length;
    w.boss += sieg.filter((h) => isBoss(h.n, run.length)).length;
    if (run.stage !== 'volk') w.weit = Math.max(w.weit, run.n);
    if (run.stage === 'over' || run.stage === 'won' || run.result?.outcome === 'niederlage') w.runs++;
    for (const R of run.logs ?? [])
      if (R.end)
        R.ev.forEach((e, i) => {
          if (e.k !== 'erobert' || e.p !== 0) return;
          w.eroberungen++;
          if (R.ev.slice(0, i).findLast((x) => x.k === 'angriff')?.d?.unterzahl) w.unterzahl++;
        });
    if (L.length) p.zuletzt = `${run.seed}:${L[L.length - 1]!.n}`;
  }
  verbuchen(run);
}
