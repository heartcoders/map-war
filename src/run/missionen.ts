import { bus } from '../bus.ts';
import { log, terrOf } from '../game/rules.ts';
import { S } from '../state.ts';
import type { Project } from '../types.ts';
import { rng } from '../util.ts';
import { vorschau, type Aufstellung } from './aufstellung.ts';
import { ME, isFaction, missionProgress, regionInfo, shortName } from './battle.ts';
import { gesehen } from './boss.ts';
import {
  BLITZ_RUNDEN, BLITZ_ZIEL, BLITZ_ZIEL_JE, KARAWANE_ABSTAND, KARAWANE_GOLD, KARAWANE_GOLD_MAX, KARAWANE_LUST, KARAWANE_SCHRITTE, MISSIONS, SCHLUESSEL_ABSTAND, SCHLUESSEL_GARNISON, SCHLUESSEL_LUST, SCHLUESSEL_PUNKTE,
  STURM_ABSTAND, STURM_BASIS, STURM_DEF, STURM_LUST, STURM_PER_N, TURN_LIMIT,
} from './data.ts';
import { distFrom, previewRegion, type Layout } from './mapgen.ts';
import { rep } from './report.ts';
import { landTarget } from './run.ts';
import type { Battle, MissionId, MissionOffer, Ort, Run } from './types.ts';

/* ---------- Kronenfeldzug: Hauptstadtsturm, Blitzkrieg, Karawane und Schlüsselorte (ohne DOM) ---------- */

const B = (): Battle | undefined => S.G?.battle;
const nm = (t: number) => S.P!.T[t]!.name;

/** Besatzung der markierten Hauptstadt in Gefecht n */
export const sturmBesatzung = (n: number) => STURM_BASIS + Math.round(STURM_PER_N * n);
/** Blitzkrieg: geforderte Gebiete in Gefecht n */
export const blitzZiel = (n: number) => BLITZ_ZIEL + Math.floor(n / BLITZ_ZIEL_JE);
/** Letzte Runde eines Gefechts mit dieser Mission; 0 = kein Zuglimit (Boss) */
export const missionRunden = (id: MissionId) => (id === 'boss' ? 0 : id === 'blitz' ? BLITZ_RUNDEN : TURN_LIMIT);

/* ---------- Angebot: markierte Gebiete auf der Karte des nächsten Gefechts ---------- */

/** Kleinster Wert zuerst; bei Gleichstand entscheidet der Zufall */
const bestes = <T>(L: T[], wert: (x: T) => number, r: () => number): T | undefined => L.map((x) => ({ x, w: wert(x), z: r() })).sort((a, b) => a.w - b.w || a.z - b.z)[0]?.x;

/** Hauptstadt der Fraktion, die dir am nächsten liegt: je Fraktion das Gebiet mit den meisten eigenen Nachbarn */
function sturmOrt(P: Project, A: Aufstellung, L: Layout, r: () => number): number | undefined {
  const d = distFrom(P, L.capital), L2 = Array.from({ length: A.nFac }, (_, i) => {
    const f = 1 + i, own = L.ids.filter((t) => A.owner[t] === f && d[t]! >= STURM_ABSTAND);
    return bestes(own, (t) => -P.adj[t]!.filter((v) => A.owner[v] === f).length, r);
  }).filter((t): t is number => t !== undefined);
  return bestes(L2, (t) => d[t]!, r);
}

/** Zwei Orte, die dir nicht gehören, etwa gleich weit weg sind, nicht aneinandergrenzen und höchstens einer davon an dein Startland */
function schluesselOrte(P: Project, A: Aufstellung, L: Layout, r: () => number): number[] | undefined {
  const d = distFrom(P, L.capital), frei = L.ids.filter((t) => A.owner[t] !== ME && A.owner[t] !== A.horde && Number.isFinite(d[t]!));
  const nah = (t: number) => P.adj[t]!.some((v) => L.mine.includes(v)), paare = frei.flatMap((a, i) => frei.slice(i + 1).filter((b) => !P.adj[a]!.includes(b) && !(nah(a) && nah(b))).map((b) => [a, b]));
  // Gleiche Entfernung geht vor, dann möglichst SCHLUESSEL_ABSTAND weit
  return bestes(paare, ([a, b]) => Math.abs(d[a!]! - d[b!]!) * 100 + Math.abs(d[a!]! - SCHLUESSEL_ABSTAND) + Math.abs(d[b!]! - SCHLUESSEL_ABSTAND), r);
}

/** Markierte Gebiete der Mission auf Karte L; null, wenn es dort keine passenden gibt. Eigener Zufall, damit Karte und Aufstellung gleich bleiben. */
export function missionOrte(id: MissionId, P: Project, A: Aufstellung, L: Layout): Pick<MissionOffer, 'orte' | 'wer'> | null {
  const r = rng(L.seed ^ 0x2545f491), ort = (t: number): Ort => ({ t, name: P.T[t]!.name });
  if (id === 'sturm') {
    const t = sturmOrt(P, A, L, r);
    return t === undefined ? null : { orte: [ort(t)], wer: L.names[A.owner[t]! - 1]! };
  }
  if (id === 'karawane') {
    const d = distFrom(P, L.capital), t = bestes(L.ids.filter((x) => Number.isFinite(d[x]!)), (x) => -d[x]!, r);
    return t === undefined || d[t]! < KARAWANE_ABSTAND ? null : { orte: [ort(t)] };
  }
  if (id === 'schluessel') {
    const Z = schluesselOrte(P, A, L, r);
    return Z ? { orte: Z.map(ort) } : null;
  }
  return {};
}

/** Angebot der Mission für das nächste Gefecht mit allem, was feststeht; null, wenn sie auf dieser Karte nicht geht */
export function missionAngebot(run: Run, id: MissionId): MissionOffer | null {
  if (id === 'landnahme') return { id, target: landTarget(run.n) };
  if (id === 'blitz') return { id, target: blitzZiel(run.n) };
  if (id === 'region') {
    const region = previewRegion(run);
    return region ? { id, region } : null;
  }
  const o = vorschau(run, (P, A, L) => missionOrte(id, P, A, L));
  return o && { id, ...o };
}

/** Ziel in einer Zeile, z. B. „nach Runde 3 mindestens 5 Gebiete besitzen“ */
export const missionZiel = (m: MissionOffer) => fuelle(MISSIONS[m.id].ziel, m);
/** Ziel in einer Zeile für die Missionskarte */
export const missionKurz = (m: MissionOffer) => fuelle(MISSIONS[m.id].kurz, m);
function fuelle(text: string, m: MissionOffer): string {
  const o = m.orte?.map((x) => x.name) ?? [];
  return text
    .replace('{l}', String(TURN_LIMIT)).replace('{h}', String(m.region?.own ?? 0)).replace('{a}', String(m.region?.gebiete.length ?? 0))
    .replace('{n}', String(m.target ?? '')).replace('{r}', m.region?.name ?? 'die Zielregion').replace('{k}', String(BLITZ_RUNDEN)).replace('{p}', String(SCHLUESSEL_PUNKTE))
    .replace('{o}', o.join(' und ') || 'das markierte Gebiet').replace('{w}', m.wer ?? 'eine Fraktion');
}

/* ---------- Im Gefecht ---------- */

/** Markierte Gebiete der laufenden Mission, solange sie offen ist */
const offen = (id: MissionId) => {
  const b = B();
  return b?.mission.id === id && b.erfuellt === undefined ? (b.mission.orte ?? []).map((o) => o.t) : [];
};
/** Markierte Hauptstadt, die noch zu erobern ist, sonst -1 */
export const sturmZiel = () => offen('sturm')[0] ?? -1;
/** Orte, die noch Punkte bringen */
export const schluessel = () => offen('schluessel');
/** Ziel der Karawane, solange sie unterwegs ist, sonst -1 */
export const karawaneZiel = () => (B()?.karawane && B()!.karawane!.verloren === undefined ? (offen('karawane')[0] ?? -1) : -1);
/** Gebiet der Karawane, solange sie unterwegs ist, sonst -1 */
export const karawaneOrt = () => (karawaneZiel() >= 0 ? B()!.karawane!.t : -1);
/** Alle Gebiete, auf die es gerade ankommt (Tipp auf die Mission hebt sie hervor) */
export const zielOrte = () => [sturmZiel(), ...schluessel(), karawaneOrt(), karawaneZiel()].filter((t) => t >= 0);

/** Verteidigung der markierten Hauptstadt, solange eine Fraktion sie hält */
export const sturmDef = (t: number) => (t === sturmZiel() && S.G!.owner[t] !== ME ? STURM_DEF : 0);

/** Armeen, die zu Beginn mindestens in den markierten Gebieten der Mission stehen; 0, wenn es keine eigene Besatzung gibt */
export const startBesatzung = (id: MissionId, n: number) => (id === 'sturm' ? sturmBesatzung(n) : id === 'schluessel' ? SCHLUESSEL_GARNISON : 0);

/** Aufbau: Besatzung der markierten Gebiete, Karawane in deiner Hauptstadt, Punkte auf 0 */
export function missionStart() {
  const b = B()!, G = S.G!;
  for (const { t } of b.mission.orte ?? []) G.armies[t] = Math.max(G.armies[t]!, startBesatzung(b.mission.id, b.n));
  if (b.mission.id === 'karawane') b.karawane = { t: b.capital, schritte: KARAWANE_SCHRITTE };
  if (b.mission.id === 'schluessel') b.punkte = 0;
}

/** Mission ist erfüllt und bleibt es; das Gefecht läuft bis zum Zuglimit weiter. */
function erfuelle(m: string, t: number) {
  const b = B()!;
  b.erfuellt = S.G!.turn;
  log(`${m}. Mission erfüllt, jetzt muss nur noch deine Hauptstadt stehen bleiben.`, false);
  rep('mission', `Mission erfüllt: ${m}`, ME, { t });
  bus.fx({ type: 'ring', t, col: '#ffe08a', dur: 2000 });
  bus.fx({ type: 'txt', t, tx: 'Mission erfüllt!', col: '#ffe08a', dur: 2400 });
}

/** Beginn deines Zuges: Die Karawane kann wieder ziehen, gehaltene Schlüsselorte bringen Punkte. */
export function missionZugBeginn() {
  const b = B()!, G = S.G!;
  if (b.karawane) b.karawane.schritte = KARAWANE_SCHRITTE;
  const L = schluessel().filter((t) => G.owner[t] === ME);
  if (!L.length) return;
  b.punkte = Math.min(SCHLUESSEL_PUNKTE, (b.punkte ?? 0) + L.length);
  for (const t of L) bus.fx({ type: 'txt', t, tx: '+1 Punkt', col: '#ffe08a', dur: 1500 });
  log(`Schlüsselorte: +${L.length} für ${L.map(nm).join(' und ')}, jetzt ${b.punkte} von ${SCHLUESSEL_PUNKTE}`, false);
  rep('punkte', `Schlüsselorte: +${L.length} für ${L.map(nm).join(' und ')}, ${b.punkte}/${SCHLUESSEL_PUNKTE} Punkte`, ME, { orte: L, punkte: b.punkte });
  if (b.punkte >= SCHLUESSEL_PUNKTE) erfuelle(`${SCHLUESSEL_PUNKTE} Punkte an den Schlüsselorten gesammelt`, L[0]!);
}

/** Du hast d von a aus erobert: Ist die markierte Hauptstadt gefallen? Zieht die Karawane mit? */
export function missionErobert(a: number, d: number) {
  if (d === sturmZiel()) erfuelle(`${nm(d)} erobert`, d);
  else waehleKarawane(a, d);
}

/** Dir gehört die ganze Karte: Das Gefecht endet sofort, die Karawane kommt ungehindert an und die Schlüsselorte gehören dir. */
export function missionAllesErobert() {
  const b = B()!, k = karawaneOrt();
  if (k >= 0) {
    b.mission.ankunft = S.G!.armies[k]!;
    b.erfuellt = S.G!.turn;
  } else if (schluessel().length) b.erfuellt = S.G!.turn;
}

/* ---------- Karawane ---------- */

/** Schritte der Karawane von a nach d über dein Land (Infinity, wenn es keinen Weg gibt); d darf gerade erst erobert sein */
function karawaneWeg(a: number, d: number) {
  const G = S.G!, D = new Map([[a, 0]]), q = [a];
  for (let h = 0; h < q.length; h++) for (const v of S.P!.adj[q[h]!]!) if (!D.has(v) && G.owner[v] === ME) (D.set(v, D.get(q[h]!)! + 1), q.push(v));
  return D.get(d) ?? Infinity;
}
/** Kann die Karawane mit Armeen von a nach d ziehen? */
export const karawaneKann = (a: number, d: number) => a >= 0 && d >= 0 && a === karawaneOrt() && S.G!.cur === ME && karawaneWeg(a, d) <= B()!.karawane!.schritte;
/** Steht die Karawane in a, hat aber für den Weg nach d in diesem Zug keine Schritte mehr? */
export const karawaneMuede = (a: number, d: number) => a >= 0 && d >= 0 && a === karawaneOrt() && S.G!.cur === ME && !karawaneKann(a, d);

/** Schalter vorbelegen: Sie zieht mit, wenn der Schritt sie dem Ziel näher bringt. */
export function waehleKarawane(a: number, d: number) {
  const k = B()?.karawane;
  if (!k) return;
  const w = karawaneZiel() < 0 ? [] : distFrom(S.P!, karawaneZiel());
  k.mit = karawaneKann(a, d) && w[d]! < w[a]!;
}

/** v Armeen sind von a nach d gezogen: Die Karawane zieht mit, wenn der Schalter an ist. */
export function karawaneZieht(a: number, d: number, v: number) {
  const b = B(), k = b?.karawane;
  if (!k) return;
  const mit = k.mit && karawaneKann(a, d);
  k.mit = false;
  if (!mit) return;
  k.schritte -= karawaneWeg(a, d);
  k.t = d;
  rep('karawane', `Die Karawane zieht mit ${v} Armeen von ${nm(a)} nach ${nm(d)}`, ME, { a, d, n: v });
  if (d !== b!.mission.orte![0]!.t) return log(`Die Karawane zieht nach ${nm(d)}`, false);
  b!.mission.ankunft = v;
  erfuelle(`Die Karawane ist mit ${v} ${v === 1 ? 'Armee' : 'Armeen'} in ${nm(d)} angekommen`, d);
}

/** Du verlierst Gebiet t: Steht die Karawane dort, ist sie verloren. */
export function karawaneFaellt(t: number) {
  if (t !== karawaneOrt()) return;
  B()!.karawane!.verloren = S.G!.turn;
  log(`Die Karawane ist in ${nm(t)} verloren`, false);
  rep('karawane', `Die Karawane ist in ${nm(t)} verloren`, ME, { t, verloren: true });
  bus.fx({ type: 'txt', t, tx: 'Karawane verloren', col: '#ff8a7a', dur: 2400 });
}

/** Kann die Mission in diesem Gefecht nicht mehr gelingen? */
export const missionVerfehlt = () => B()?.karawane?.verloren !== undefined;

/** Gold der Karawane bei n angekommenen Armeen */
export const karawaneGold = (n: number) => Math.min(KARAWANE_GOLD_MAX, n * KARAWANE_GOLD);

/* ---------- Gegner ---------- */

/** Wie sehr es Fraktion p über die Region hinaus zu Gebiet e zieht: markierte Hauptstadt, Karawane, Schlüsselorte */
export function zielLust(e: number, p: number): number {
  if (!isFaction(p) || S.G!.owner[e] === p) return 0;
  return (e === sturmZiel() ? STURM_LUST : 0) + (e === karawaneOrt() ? KARAWANE_LUST : 0) + (schluessel().includes(e) ? SCHLUESSEL_LUST : 0);
}
/** So viele Armeen will Fraktion p in t halten, weil es für die Mission zählt; 0 ohne Bedeutung */
export const zielGarnison = (t: number, p: number) => (!isFaction(p) || S.G!.owner[t] !== p ? 0 : t === sturmZiel() ? sturmBesatzung(B()!.n) : schluessel().includes(t) ? SCHLUESSEL_GARNISON : 0);

/* ---------- Texte ---------- */

const armeen = (n: number) => `${n} ${n === 1 ? 'Armee' : 'Armeen'}`;
/** „Norith (Haus Vorrn, 9)“, im Nebel nur der Name */
const wer = (t: number) => (S.G!.owner[t] === ME ? `${nm(t)} (dir)` : `${nm(t)} (${shortName(S.G!.owner[t]!)}${gesehen(t) ? `, ${S.G!.armies[t]}` : ''})`);

/** Stand der neuen Missionen in wenigen Worten, '' bei den anderen */
export function missionStand(): string {
  const b = B()!, fertig = b.erfuellt !== undefined;
  switch (b.mission.id) {
    case 'blitz':
      return `${MISSIONS.blitz.name} ${terrOf(ME).length}/${b.mission.target}`;
    case 'sturm': {
      const t = sturmZiel();
      return fertig ? 'Hauptstadt erobert' : `${nm(t)}: ${gesehen(t) ? armeen(S.G!.armies[t]!) : 'im Nebel'}`;
    }
    case 'karawane': {
      if (fertig) return 'Karawane am Ziel';
      if (missionVerfehlt()) return 'Karawane verloren';
      const k = distFrom(S.P!, karawaneZiel())[karawaneOrt()]!;
      return `Karawane: noch ${k} ${k === 1 ? 'Gebiet' : 'Gebiete'}`;
    }
    case 'schluessel':
      return `${MISSIONS.schluessel.name} ${b.punkte ?? 0}/${SCHLUESSEL_PUNKTE}`;
  }
  return '';
}

/** Mission mit Einzelheiten: Tipp auf die Mission und Rundenübersicht, eine Zeile je Tatsache */
export function missionInfo(): string {
  const b = B()!, m = b.mission, fertig = b.erfuellt !== undefined, rest = 'Jetzt muss nur noch deine Hauptstadt bis zum Zuglimit stehen bleiben.';
  switch (m.id) {
    case 'region':
      return regionInfo();
    case 'halten':
      return `${MISSIONS.halten.name}: ${missionProgress()}`;
    case 'landnahme':
      return `${missionProgress()}\nEs zählt, was dir nach Runde ${b.limit} gehört.`;
    case 'blitz':
      return `${missionProgress()}. Das Gefecht endet nach Runde ${b.limit}. Nach deinem letzten Zug ziehen die Gegner noch einmal.`;
    case 'sturm':
      return fertig ? `${missionProgress()}. ${rest}` : `Erobere ${wer(sturmZiel())}. Danach darfst du sie wieder verlieren. Verteidigung +${STURM_DEF}, und solange die Fraktion sie hält, füllt sie die Besatzung auf bis zu ${sturmBesatzung(b.n)} auf.`;
    case 'karawane':
      if (fertig) return `${missionProgress()} mit ${armeen(m.ankunft ?? 0)}. ${rest}`;
      if (missionVerfehlt()) return `${missionProgress()}. Die Mission ist verfehlt, der Feldzug geht weiter, wenn deine Hauptstadt hält.`;
      return `Die Karawane steht in ${nm(karawaneOrt())}, Ziel ist ${wer(karawaneZiel())}. ${missionProgress()}.\nSie zieht mit, wenn du von dort eroberst oder verschiebst, in diesem Zug noch ${b.karawane!.schritte} von ${KARAWANE_SCHRITTE} Gebieten. Fällt ihr Gebiet, ist sie verloren.`;
    case 'schluessel':
      return fertig ? `${missionProgress()}. ${rest}` : `${missionProgress()} Punkte. Orte: ${schluessel().map(wer).join(', ')}.\nJeder, den du zu Beginn deines Zuges hältst, bringt 1 Punkt, zuletzt in Runde ${b.limit}.`;
  }
  return missionProgress();
}

/** Erklärung zu einer Markierung der Mission auf Gebiet t für die Info-Karte */
export function zielText(t: number): string[] {
  const b = B()!, out: string[] = [];
  if (t === sturmZiel()) out.push(`Hauptstadtsturm: Eroberst du dieses Gebiet, ist die Mission erfüllt. Verteidigung +${STURM_DEF}.`);
  if (t === karawaneOrt()) out.push(`Hier steht deine Karawane. Fällt das Gebiet, ist sie verloren. In diesem Zug kann sie noch ${b.karawane!.schritte} von ${KARAWANE_SCHRITTE} Gebieten weit ziehen.`);
  if (t === karawaneZiel()) out.push('Ziel deiner Karawane.');
  if (schluessel().includes(t)) out.push('Schlüsselort: Hältst du ihn zu Beginn deines Zuges, bekommst du 1 Punkt.');
  return out;
}
