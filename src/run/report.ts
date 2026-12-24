import { S, alive, regMembers } from '../state.ts';
import type { Roll } from '../types.ts';
import {
  AI_CAPITAL_BIAS, BOSSES, FOE_MODS, GEFECHT_MODS, LOG_KEEP, MISSIONS, REBEL_ARMIES, UNREST_ARMIES, UNREST_FROM_ROUND, UNREST_NEED, UNREST_ROUNDS, WAVE_BASE, WAVE_ELITE, WAVE_PER_N, WAVE_PER_ROUND,
  actOf, CLASS_NAMES, generalOf, landRate, merkmalOf, orderOf, relicOf, SET_BONUS, volkOf,
} from './data.ts';
import { goalTiles, missing, zugLimit } from './battle.ts';
import { karawaneOrt, missionZiel, schluessel, sturmZiel } from './missionen.ts';
import { istThron } from './boss.ts';
import { TERRAIN_NAMES } from './mapgen.ts';
import { rueckschau } from './rueckschau.ts';
import { bauName, eff } from './run.ts';
import type { BattleResult, RepEnd, RepHead, Report } from './types.ts';

/* ---------- Analyse-Log: alles, was man braucht, um ein Gefecht ohne das Spiel zu beurteilen ---------- */

/** Spielstand-Version aus dem Build (Git-Hash), sonst „dev“ */
export const VERSION: string = (() => {
  try {
    return process.env.KK_VERSION || 'dev';
  } catch {
    return 'dev';
  }
})();

const ROMAN = ['I', 'II', 'III', 'IV'];
const cur = () => S.G?.battle?.rep;
const nm = (t: number) => S.P!.T[t]!.name;
/** Name eines Spielers im Bericht, der Mensch ist „Du“ */
export const who = (p: number) => (p === 0 ? 'Du' : (S.G!.players[p]?.name ?? 'niemand'));
/** Verbform für „Du“ oder einen anderen Spieler */
const vb = (p: number, du: string, er: string) => `${who(p)} ${p === 0 ? du : er}`;
const sg = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);
export const dec = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

/** Ereignis festhalten: Art, Text und Zahlen. p = Spieler (-1 = keiner). Ohne Bericht passiert nichts. */
export function rep(k: string, m: string, p = -1, d?: Record<string, unknown>) {
  cur()?.ev.push({ r: S.G!.turn, p, k, m, ...(d ? { d } : {}) });
}

/* ---------- Kopf ---------- */

/** Kopf anlegen; startBattle ruft das auf, sobald Karte und Gefecht stehen. */
export function repStart(gseed: number, gold: number): Report {
  const R = S.run!, G = S.G!, P = S.P!, b = G.battle!, e = eff(R), mm = merkmalOf(R.merkmal);
  const head: RepHead = {
    version: VERSION, datum: new Date().toISOString(), seed: R.seed, gseed, n: b.n, len: R.length, akt: actOf(b.n, R.length) + 1, elite: b.elite,
    boss: b.bossId ? BOSSES[b.bossId].name : null, karte: P.name, volk: volkOf(R.volk).name, ...(mm ? { merkmal: `${mm.name} (${mm.staerke}; ${mm.schwaeche})` } : {}),
    werte: { heer: e.heer, nachschub: e.nachschub, angriff: e.angriff, verteidigung: e.verteidigung, beweglichkeit: e.beweglichkeit, glueck: e.glueck, steuern: e.steuern, rerolls: e.rerolls, storms: e.storms },
    gold,
    relikte: R.relics.map((o) => `${relicOf(o.id).name} ${ROMAN[o.tier - 1]}${o.grow ? `, +${o.grow} Gold` : ''}`),
    generaele: R.generals.map((g) => `${generalOf(g.id).name} ${ROMAN[g.tier - 1]}`),
    sets: Object.entries(e.sets).map(([c, lv]) => `${CLASS_NAMES[c as keyof typeof CLASS_NAMES]} ${lv} (${SET_BONUS[c as keyof typeof SET_BONUS].text})`),
    bauten: R.buildings.map(bauName), befehle: R.orders.map((id) => orderOf(id).name),
    mission: missionGoal(), gegnerboni: b.foe.map((f) => `${FOE_MODS[f].name} (${FOE_MODS[f].text})`), diff: b.diff, limit: b.limit, ...(b.mission.mod ? { mod: `${GEFECHT_MODS[b.mission.mod].name} (${GEFECHT_MODS[b.mission.mod].text})` } : {}),
    konstanten: { WAVE_BASE, WAVE_PER_N, WAVE_PER_ROUND, WAVE_ELITE, UNREST_FROM_ROUND, UNREST_ARMIES, UNREST_NEED, UNREST_ROUNDS, REBEL_ARMIES, AI_CAPITAL_BIAS },
    spieler: G.players.map((_, p) => who(p)), hauptstadt: b.capital,
    gebiete: alive().map((t) => ({ id: t, name: nm(t), region: P.T[t]!.region, gelaende: b.terrain[t]!, kueste: b.coast[t]!, nachbarn: P.adj[t]!.slice() })),
    regionen: P.R.map((r, i) => ({ name: r.name, bonus: r.bonus, gebiete: regMembers(i) })).filter((r) => r.gebiete.length),
    ziel: ziel(),
  };
  return { head, ev: [] };
}

/** Mission in Zahlen */
const ziel = (): RepHead['ziel'] => {
  const m = S.G!.battle!.mission;
  return { id: m.id, ...(m.id === 'landnahme' || m.id === 'blitz' ? { anzahl: m.target ?? 0 } : m.orte ? { gebiete: m.orte.map((o) => o.t) } : m.id === 'region' ? { gebiete: goalTiles() } : {}) };
};

/** Mission mit genauem Ziel */
function missionGoal() {
  const b = S.G!.battle!, m = b.mission;
  if (m.id === 'landnahme') return `Landnahme ≥ ${m.target}`;
  if (m.id === 'boss') return b.bossId ? `${MISSIONS.boss.name}: ${BOSSES[b.bossId].ziel}` : MISSIONS.boss.name;
  if (m.id === 'region') return `Region: ${m.region?.name ?? '?'} komplett besitzen (${goalTiles().map(nm).join(', ')})`;
  return `${MISSIONS[m.id].name}: ${missionZiel(m)}`;
}

function headLines(h: RepHead): string[] {
  const list = (a: string[]) => (a.length ? a.join('; ') : 'keine'), T = new Map(h.gebiete.map((g) => [g.id, g])), name = (t: number) => T.get(t)?.name ?? String(t);
  const w = h.werte;
  return [
    `Kronenfeldzug · Gefecht ${h.n} von ${h.len} · Akt ${h.akt}${h.elite ? ' · Elite' : ''}${h.boss ? ` · Boss ${h.boss}` : ''} · ${h.karte}`,
    `Version ${h.version} · ${h.datum} · Run-Seed ${h.seed} · Gefecht-Seed ${h.gseed}`,
    `Volk: ${h.volk}${h.merkmal ? ` · Merkmal: ${h.merkmal}` : ''} · Gold vorher ${h.gold}`,
    `Werte: Heer ${w.heer}, Nachschub ${w.nachschub}, Angriff ${w.angriff}, Verteidigung ${w.verteidigung}, Beweglichkeit ${w.beweglichkeit}, Glück ${w.glueck}, Steuern ${w.steuern}, Neuwürfe ${w.rerolls}, Stürme ${w.storms}`,
    `Relikte: ${list(h.relikte)}`,
    `Generäle: ${list(h.generaele)}`,
    `Set-Boni: ${list(h.sets)}`,
    `Bauten: ${list(h.bauten)}`,
    `Befehle: ${list(h.befehle)}`,
    `Mission: ${h.mission} · ${h.limit ? `Zuglimit ${h.limit}` : 'kein Zuglimit'}${h.mod ? ` · Modifikator: ${h.mod}` : ''}`,
    `Gegner: ${h.spieler.slice(1).join(', ')} · Schwierigkeit ×${dec(h.diff)} · Boni: ${list(h.gegnerboni)}`,
    `Konstanten: ${Object.entries(h.konstanten).map(([k, v]) => `${k} ${dec(v)}`).join(', ')}`,
    `Hauptstadt: ${name(h.hauptstadt)}`,
    '',
    'Regionen',
    ...h.regionen.map((r) => `${r.name} (+${r.bonus}), ${r.gebiete.length} Gebiete: ${r.gebiete.map(name).join(', ')}`),
    '',
    'Gebiete',
    ...h.gebiete.map((g) => `#${g.id} ${g.name} · ${h.regionen.find((r) => r.gebiete.includes(g.id))?.name ?? 'ohne Region'} · ${TERRAIN_NAMES[g.gelaende]}${g.kueste ? ', Küste' : ''} · Nachbarn: ${g.nachbarn.map(name).join(', ')}`),
  ];
}

/* ---------- Rundenstand ---------- */

/** Stand aller Gebiete und Summe je Spieler zu Beginn einer Runde */
export function repRound() {
  const G = S.G!, b = G.battle!, ids = alive();
  if (!b.rep) return;
  const notes = (t: number) => {
    const o = t === b.capital ? ['Hauptstadt'] : [];
    b.place?.forEach((p, i) => p === t && !b.razed![i] && o.push(bauName(S.run!.buildings[i]!)));
    if (istThron(t)) o.push('Thron');
    if (t === sturmZiel()) o.push('markierte Hauptstadt');
    if (t === karawaneOrt()) o.push('Karawane');
    if (schluessel().includes(t)) o.push('Schlüsselort');
    if (b.unrest.some((u) => u.t === t)) o.push('Unruhe');
    return o.length ? ` (${o.join(', ')})` : '';
  };
  rep('stand', `Stand: ${ids.map((t) => `${nm(t)}: ${who(G.owner[t]!)} ${G.armies[t]}${notes(t)}`).join('; ')}`, -1, { besitzer: G.owner.slice(), armeen: G.armies.slice() });
  const sum = G.players.map((_, p) => {
    const own = ids.filter((t) => G.owner[t] === p);
    return { p, gebiete: own.length, armeen: own.reduce((s, t) => s + G.armies[t]!, 0) };
  });
  rep('summe', `Summe: ${sum.filter((x) => x.gebiete).map((x) => `${who(x.p)} ${x.gebiete} Gebiete, ${x.armeen} Armeen`).join('; ')}`, -1, { spieler: sum });
}

/* ---------- Ereignisse ---------- */

export function repIncome(p: number, parts: [string, number][]) {
  const v = parts.reduce((s, x) => s + x[1], 0);
  rep('nachschub', `${who(p)}: ${sg(v)} Nachschub (${parts.map(([l, n], i) => `${l} ${i ? sg(n) : n}`).join(', ')})`, p, { summe: v, posten: parts });
}

/** Armeen gesetzt (nach dem Setzen aufrufen); mehrere Tipps auf dasselbe Gebiet werden eine Zeile. */
export function repPlace(p: number, t: number, n: number) {
  const R = cur();
  if (!R) return;
  const to = S.G!.armies[t]!, L = R.ev[R.ev.length - 1];
  if (L?.k === 'setzen' && L.p === p && L.d!.t === t) {
    n += L.d!.n as number;
    R.ev.pop();
  }
  rep('setzen', `${vb(p, 'setzt', 'setzt')} +${n} nach ${nm(t)} (${to - n} → ${to})`, p, { t, n, vorher: to - n, nachher: to });
}

/** Verschieben oder Nachrücken (nach der Änderung aufrufen) */
export function repMove(p: number, a: number, d: number, n: number, k: 'verlegen' | 'nachruecken' = 'verlegen') {
  const G = S.G!, A = G.armies[a]!, D = G.armies[d]!;
  rep(k, `${k === 'verlegen' ? vb(p, 'verlegst', 'verlegt') : vb(p, 'rückst nach:', 'rückt nach:')} ${n} von ${nm(a)} (${A + n} → ${A}) nach ${nm(d)} (${D - n} → ${D})`, p, { a, d, n, vorher: [A + n, D - n], nachher: [A, D] });
}

/** Wirkung auf einen Wurf: Quelle, Wert und Seite */
export interface RollMod {
  s: 'a' | 'd';
  q: string;
  v?: number;
}
let pend: { a: number; d: number; ad: number[]; dd: number[]; mods: RollMod[] } | null = null;
/** Rohe Würfel und Boni merken, bis das Ergebnis angewandt wird */
export function repDice(a: number, d: number, ad: number[], dd: number[], mods: RollMod[]) {
  pend = { a, d, ad, dd, mods };
}
const modText = (m: RollMod[], s: 'a' | 'd') => m.filter((x) => x.s === s).map((x) => x.q + (x.v ? ` ${sg(x.v)}` : '')).join(', ');
const diceText = (raw: number[], r: number[]) => (raw.join() === r.join() ? raw.join(' ') : `${raw.join(' ')} → ${r.join(' ')}`);

/** Ein Wurf; vor dem Abziehen der Verluste aufrufen. */
export function repRoll(a: number, d: number, r: Roll) {
  const G = S.G!, b = G.battle!;
  if (!b.rep) return;
  const raw = pend && pend.a === a && pend.d === d ? pend : { ad: r.ad, dd: r.dd, mods: [] as RollMod[] }, p = G.owner[a]!, A = G.armies[a]!, D = G.armies[d]!;
  pend = null;
  const uz = p === 0 ? !!b.uz : A < D, ma = modText(raw.mods, 'a'), md = modText(raw.mods, 'd');
  rep(
    'angriff',
    `${vb(p, 'greifst', 'greift')} an: ${nm(a)} ${A} → ${nm(d)} (${who(G.owner[d]!)}) ${D}${uz ? ', Unterzahl' : ''} · Würfel ${diceText(raw.ad, r.ad)} gegen ${diceText(raw.dd, r.dd)}${ma ? ` · Angriff: ${ma}` : ''}${md ? ` · Verteidigung: ${md}` : ''} · Verluste ${r.la}/${r.ld} · danach ${A - r.la} gegen ${D - r.ld}`,
    p,
    { a, d, ziel: G.owner[d], vorher: [A, D], unterzahl: uz, wuerfel: { a: raw.ad, d: raw.dd }, gewertet: { a: r.ad, d: r.dd }, boni: raw.mods, verluste: [r.la, r.ld], nachher: [A - r.la, D - r.ld] },
  );
}

/** Eine Welle samt aller Würfe */
export function repWave(t: number, own: number, size: number, before: number, res: string, fights: { ad: number[]; raw: number[]; dd: number[]; la: number; ld: number }[] = [], mods: RollMod[] = []) {
  const md = modText(mods, 'd');
  rep(
    'welle',
    `Welle ${size} landet in ${nm(t)} (${who(own)} ${before})${fights.map((f) => ` · ${f.ad.join(' ')} gegen ${diceText(f.raw, f.dd)} (${f.la}/${f.ld})`).join('')}${md ? ` · Verteidigung: ${md}` : ''} · ${res}`,
    own,
    { t, groesse: size, vorher: before, kaempfe: fights, boni: mods },
  );
}

/* ---------- Ende und Ausgabe ---------- */

const OUT = { sieg: 'Sieg', teil: 'Teilerfolg', niederlage: 'Niederlage' } as const;

/** Missionsstand mit Einzelheiten, z. B. „Region 5/7, fehlt: Norith (Grenzhorden 9)“ */
export function missionDetail(progress: string): string {
  const G = S.G!, b = G.battle!, m = b.mission, own = (t: number) => G.owner[t] === 0, at = (t: number) => `${nm(t)} (${who(G.owner[t]!)} ${G.armies[t]})`;
  if (m.id === 'landnahme' || m.id === 'blitz') {
    const k = (m.target || 0) - alive().filter(own).length;
    return k > 0 ? `${progress}, es fehlen ${k}` : progress;
  }
  if (m.id === 'boss') {
    const l = alive().filter((t) => G.owner[t] === b.boss);
    return l.length ? `${progress} in ${l.map(at).join(', ')}` : progress;
  }
  if (m.id === 'region') {
    const miss = missing();
    return miss.length ? `${progress}, fehlt: ${miss.map(at).join(', ')}` : progress;
  }
  if (m.orte && b.erfuellt === undefined) return `${progress} (${m.orte.map((o) => at(o.t)).join(', ')})`;
  return progress;
}

/** Ausgang, Grund, Mission und Auszahlung festhalten und den Bericht im Run ablegen. */
export function repEnd(res: BattleResult) {
  const G = S.G!, b = G.battle!, R = b.rep;
  if (!R) return;
  const round = Math.min(G.turn, zugLimit(b)), cap = G.owner[b.capital]!, p = b.pay;
  const why = cap !== 0
    ? `Hauptstadt ${nm(b.capital)} gefallen in Runde ${round} an ${who(cap)}`
    : res.outcome === 'niederlage'
      ? 'Hauptstadt hält, aber die Pflichtmission ist verfehlt'
      : b.boss >= 0
        ? `Thron erobert in Runde ${round}`
        : alive().every((t) => G.owner[t] === 0)
        ? `alle Gebiete erobert in Runde ${round}`
        : `Zuglimit nach Runde ${round} erreicht, ${res.outcome === 'sieg' ? 'Mission erfüllt' : 'Mission verfehlt'}`;
  const zahlung: [string, number][] = [...(p ? ([[`Gebiete ${p.landN} (${landRate(p.rate)})`, p.land], [`Beute aus ${p.lootN} Eroberungen`, p.loot], [`Besatzungssold für ${p.holdN ?? 0} Eroberungen`, p.hold ?? 0], ['Steuern', p.tax], ...(p.extra ?? [])] as [string, number][]) : []), ['Sold', res.sold ?? 0], ['Missionsbonus', res.bonus]];
  const lohn = [...(res.order ? [`Befehlskarte ${orderOf(res.order).name}`] : []), ...(res.bau ? [`Bau ${bauName({ ...res.bau, paid: 0 })}`] : []), ...(S.run!.generalWahl ? [`General zur Wahl: ${S.run!.generalWahl.map((id) => generalOf(id).name).join(' oder ')}`] : []), ...(res.rabatt ? [`Söldner im nächsten Gefecht ${res.rabatt} Gold billiger`] : [])];
  if (res.bauGold) zahlung.push(['Statt eines Baus', res.bauGold]);
  R.end = { runde: round, ausgang: res.outcome, grund: why, mission: missionDetail(res.progress || ''), auszahlung: zahlung, summe: res.earned + res.bonus + (res.sold ?? 0) + (res.bauGold ?? 0), gold: S.run!.gold, ...(res.relic ? { relikt: relicOf(res.relic).name } : {}), ...(lohn.length ? { lohn } : {}), besitzer: G.owner.slice(), armeen: G.armies.slice() };
  // Gefechte aus alten Spielständen kennen das Ziel noch nicht
  R.head.ziel ??= ziel();
  R.end.auffiel = rueckschau(R);
  repArchive();
}

/** Bericht des Gefechts im Run ablegen; behalten werden die letzten LOG_KEEP. */
export function repArchive() {
  const R = cur(), run = S.run;
  if (!R || !run) return;
  const logs = (run.logs ||= []);
  if (!logs.includes(R)) logs.push(R);
  logs.splice(0, logs.length - LOG_KEEP);
}

const endLines = (e: RepEnd) => [
  `Ende: ${OUT[e.ausgang]}. ${e.grund}`,
  `Mission: ${e.mission}`,
  `Auszahlung: ${e.auszahlung.map(([l, v]) => `${l} ${sg(v)}`).join(', ')} = ${e.summe} Gold${e.relikt ? `, Relikt ${e.relikt}` : ''}${e.lohn ? `, ${e.lohn.join(', ')}` : ''}`,
  `Gold nachher: ${e.gold}`,
  ...(e.auffiel ?? []).map((b) => `Was auffiel: ${b.m}`),
];

/** Bericht als lesbarer Text: Kopf, eine Zeile je Ereignis, Ende */
export const reportText = (R: Report) =>
  [...headLines(R.head), '', 'Verlauf', ...R.ev.map((e) => `R${e.r} · ${e.m}`), '', ...(R.end ? endLines(R.end).map((l) => `R${R.end!.runde} · ${l}`) : ['Gefecht läuft noch oder wurde abgebrochen.'])].join('\n') + '\n';

/** Trennzeile vor dem JSON-Block in der gespeicherten Datei */
export const JSON_MARK = '----- JSON -----';
export const reportFile = (R: Report) => `${reportText(R)}\n${JSON_MARK}\n${JSON.stringify(R)}\n`;
