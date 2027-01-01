import {
  AI_ELITE, GENERAL_MAX_TIER, NUR_HOECHSTE, BUILDING_MAX_TIER, RELIC_MAX_TIER, BAUMEISTER_BAU, BAUMEISTER_RELIKT, BELAGERER_AB, BERITTEN_MOVES, BRAND_GOLD, FESTUNG_ARMEEN, FESTUNG_DEF, FOE_KASSE, HEER_MIN, HELDENLIED_CAP, HELDENMAL_ATK, LAND_JE_GOLD, LOOT_GOLD, MINE_GOLD, PLUENDERND_BEUTE, QUARTIER_NACH, STAT_NAMES, TOLLKUEHN_TOP, VERSCHANZT_DEF, WAVE_ELITE,
  base, bogenAb, buildingOf, merkmalOf, relicOf, sturmZahl, volkOf,
} from './data.ts';
import type { DetailRef } from './info.ts';
import { buildingTier, defHinweis, defMax, eff, hakenText, relicTier, type Eff } from './run.ts';
import type { FoeModId, MerkmalId, Mods, OfferKind, PromoOption, Run, StatKey, VolkId } from './types.ts';

/* ---------- Wirkungen als kurze Zeilen: Zeichen, Wert, Bedingung. Alle Zahlen kommen aus den Regeln. ---------- */

/** So viele Zeilen hat eine Karte höchstens, und so viele Buchstaben eine Zeile */
export const ZEILEN_MAX = 3;
export const ZEILE_LANG = 28;

/** Feste Zeichen; das Wort lesen Vorleseprogramme. Leer: Der Text der Zeile sagt schon alles. */
export const ZEICHEN_WORT = {
  angriff: 'Angriff', verteidigung: 'Verteidigung', nachschub: 'Nachschub', heer: 'Heer', bewegung: 'Bewegung', glueck: 'Glück', steuern: 'Steuern', gold: 'Gold',
  neuwurf: 'Neuwurf', unterzahl: 'in Unterzahl', wuerfel: '', sturm: '', auge: '', welle: '', uhr: '', krone: '', bau: '', relikt: '',
} as const;
export type Zeichen = keyof typeof ZEICHEN_WORT;
export const STAT_ZEICHEN: Record<StatKey, Zeichen> = { heer: 'heer', nachschub: 'nachschub', angriff: 'angriff', verteidigung: 'verteidigung', beweglichkeit: 'bewegung', glueck: 'glueck', steuern: 'steuern' };

/** Eine Zeile: Zeichen, dann „vor alt → wert zusatz“ */
export interface Zeile {
  /** Was sich ändert: Gleiche Schlüssel auf zwei Stufen ergeben „alt → neu“ */
  k: string;
  z: Zeichen[];
  vor?: string;
  /** Wert vor dem Kauf, wenn er sich ändert */
  alt?: string;
  wert: string;
  zusatz?: string;
  /** Vorteil (grün) oder Nachteil (rot) */
  gut: boolean;
  /** Obergrenze erreicht: bringt nichts mehr */
  voll?: boolean;
}

/** Zahl mit Vorzeichen, z. B. „+2“ oder „−1“ */
export const mitZeichen = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(+n.toFixed(2))}`;
const prozent = (x: number) => `${mitZeichen(Math.round(x * 100))} %`;

/** Sichtbarer Text einer Zeile ohne Zeichen */
export const zeilenText = (l: Zeile) => `${l.vor ? `${l.vor} ` : ''}${l.alt ? `${l.alt} → ` : ''}${l.wert}${l.zusatz ? `${l.zusatz.startsWith(':') ? '' : ' '}${l.zusatz}` : ''}`;

const inWorten = (s: string) => s.replace(/\((\d)\/(\d)\)/g, '$1 von $2').replace(/(\d)\+/g, '$1 oder mehr').replace(/(\d)×/g, '$1-mal').replace(/×(\d)/g, 'mal $1').replace(/\+(?=\d)/g, 'plus ').replace(/−(?=\d)/g, 'minus ').replace(/%/g, 'Prozent');
/** Zeile für Vorleseprogramme, z. B. „Verteidigung von plus 1 auf plus 2“ */
export function vorlesen(l: Zeile) {
  const namen = l.z.map((z) => ZEICHEN_WORT[z]).filter(Boolean).join(' ');
  const t = inWorten(zeilenText(l.alt ? { ...l, alt: undefined, wert: `von ${l.alt} auf ${l.wert}` } : l));
  return `${l.gut ? '' : 'Nachteil: '}${namen ? `${namen[0]!.toUpperCase()}${namen.slice(1)} ` : ''}${t}`;
}

/* ---------- Relikte ---------- */

/** Vorteile aus mods auf Stufe t */
function plus(m: Mods, t: number): Zeile[] {
  const out: Zeile[] = [];
  for (const [s, v] of Object.entries(m.stats ?? {}) as [StatKey, number][]) if (v > 0) out.push({ k: s, z: [STAT_ZEICHEN[s]], wert: mitZeichen(v * t), gut: true });
  if (m.nachMul) out.push({ k: 'nachschub', z: ['nachschub'], wert: `×${1 + m.nachMul * t}`, gut: true });
  if (m.gold) out.push({ k: 'gold', z: ['gold'], wert: prozent(m.gold * t), gut: true });
  if (m.loot) out.push({ k: 'beute', z: ['gold'], wert: prozent(m.loot * t), zusatz: 'je Eroberung', gut: true });
  if (m.landGold) out.push({ k: 'land', z: ['gold'], wert: mitZeichen(m.landGold * LAND_JE_GOLD * t), zusatz: `je ${LAND_JE_GOLD} Gebiete`, gut: true });
  if (m.rerolls) out.push({ k: 'neuwurf', z: ['neuwurf'], wert: mitZeichen(m.rerolls * t), zusatz: 'je Zug', gut: true });
  return out;
}

/** Nachteile aus mods, k-fach, ohne Blick auf einen Run */
function minus(m: Mods, k: number): Zeile[] {
  const out: Zeile[] = [];
  for (const [s, v] of Object.entries(m.stats ?? {}) as [StatKey, number][]) if (v < 0) out.push({ k: `-${s}`, z: [STAT_ZEICHEN[s]], wert: mitZeichen(v * k), gut: false });
  if (m.heerMul) out.push(heerMal(1 + m.heerMul * k));
  if (m.lootBase) out.push({ k: '-beute', z: ['gold'], wert: mitZeichen(Math.max(-LOOT_GOLD, m.lootBase * k)), zusatz: 'je Eroberung', gut: false });
  return out;
}
const heerMal = (mal: number): Zeile => ({ k: '-heer', z: ['heer'], wert: mal > 0 ? 'halbiert' : `nur noch ${HEER_MIN}`, gut: false });

/** Grundbeute je Eroberung mit allen Boni außer „mehr Gold“ */
const beute = (e: Eff) => Math.round((e.lootBase + BRAND_GOLD * (e.tiers.brand || 0)) * e.lootMul);

/** Nachteile, wie sie diesen Run wirklich treffen: Werte ohne und mit dem Relikt verglichen. Was nichts kostet, fehlt. */
function bezahlt(run: Run, id: string, t: number): Zeile[] {
  const ohne = run.relics.filter((x) => x.id !== id), a = eff({ ...run, relics: ohne }), b = eff({ ...run, relics: [...ohne, { id, tier: t, paid: 0 }] }), m = relicOf(id).mods, out: Zeile[] = [];
  for (const s of Object.keys(STAT_NAMES) as StatKey[]) {
    const d = b[s] - a[s];
    if (d < 0) out.push(s === 'heer' && m.heerMul ? heerMal(1 + m.heerMul * t) : { k: `-${s}`, z: [STAT_ZEICHEN[s]], wert: mitZeichen(d), gut: false });
  }
  const d = m.lootBase ? beute(b) - beute(a) : 0;
  if (d < 0) out.push({ k: '-beute', z: ['gold'], wert: mitZeichen(d), zusatz: 'je Eroberung', gut: false });
  return out;
}

/** Relikte mit eigener Regel statt fester Werte */
const EIGEN: Record<string, (t: number) => Zeile[]> = {
  kundschafter: (t) => [{ k: 'ziel', z: ['auge'], wert: `${t}`, zusatz: `${t > 1 ? 'Ziele' : 'Ziel'} je Fraktion`, gut: true }],
  schleuder: (t) => [{ k: 'uz', z: ['unterzahl', 'angriff'], wert: mitZeichen(Math.max(1, t - 1)), ...(t > 1 ? { zusatz: 'alle Würfel' } : {}), gut: true }],
  heldenlied: (t) => [
    { k: 'lied', z: ['unterzahl', 'gold'], wert: '+1', zusatz: 'dauerhaft', gut: true },
    { k: 'max', z: ['gold'], vor: 'höchstens', wert: `${HELDENLIED_CAP[t - 1]}`, zusatz: 'je Gefecht', gut: true },
  ],
  todesmut: (t) => [{ k: 'mut', z: ['unterzahl'], vor: 'gilt', wert: `${t}`, zusatz: `${t > 1 ? 'Angriffe' : 'Angriff'} länger`, gut: true }],
  davidskrone: (t) => [
    { k: 'gleich', z: ['unterzahl'], wert: 'Gleichstand gewinnt', gut: true },
    ...(t > 1 ? [{ k: 'uz', z: ['unterzahl', 'angriff'] as Zeichen[], wert: mitZeichen(t - 1), gut: true }] : []),
    { k: '-angriff', z: ['angriff'], wert: '−1', zusatz: 'ohne Unterzahl', gut: false },
  ],
};

/** Relikt auf Stufe t; mit run stehen die Nachteile da, die du wirklich zahlst */
export function reliktZeilen(id: string, t: number, run?: Run): Zeile[] {
  const r = relicOf(id);
  return [...(EIGEN[id]?.(t) ?? plus(r.mods, t)), ...(run ? bezahlt(run, id, t) : minus(r.mods, r.fix ? 1 : t))];
}

/* ---------- Generäle, Bauten, Befehlskarten ---------- */

/** General; t: Summe der Stufen, bei Bogenhauptmann und Sturmrufer die höchste */
export const generalZeilen = (id: string, t: number): Zeile[] => {
  switch (id) {
    case 'belagerer': return [{ k: id, z: ['angriff'], wert: mitZeichen(t), zusatz: `gegen ${BELAGERER_AB}+ Armeen`, gut: true }];
    case 'bogen': return [{ k: id, z: ['wuerfel'], vor: 'Bei', wert: t > 1 ? `${bogenAb(t)}+` : '6', zusatz: ': Gegner −1 Armee', gut: true }];
    case 'quartier': return [{ k: id, z: ['nachschub'], wert: mitZeichen(QUARTIER_NACH * t), gut: true }];
    case 'brand': return [{ k: id, z: ['gold'], wert: mitZeichen(BRAND_GOLD * t), zusatz: 'je Eroberung', gut: true }];
    default: return [{ k: id, z: ['sturm'], wert: `${sturmZahl(t)}×`, zusatz: 'Gebiet geschützt', gut: true }];
  }
};

export const bauZeilen = (id: string, t: number): Zeile[] => {
  switch (id) {
    case 'heldenmal': return [{ k: id, z: ['unterzahl', 'angriff'], wert: mitZeichen(HELDENMAL_ATK[t - 1]!), zusatz: 'von hier', gut: true }];
    case 'mine': return [{ k: id, z: ['gold'], wert: mitZeichen(MINE_GOLD[t - 1]!), zusatz: 'am Ende', gut: true }];
    default: return [
      { k: 'verteidigung', z: ['verteidigung'], wert: mitZeichen(FESTUNG_DEF), zusatz: 'hier', gut: true },
      ...(FESTUNG_ARMEEN[t - 1] ? [{ k: 'armeen', z: ['heer'] as Zeichen[], wert: mitZeichen(FESTUNG_ARMEEN[t - 1]!), zusatz: 'beim Setzen', gut: true }] : []),
    ];
  }
};

export const befehlZeilen = (id: string): Zeile[] => [
  id === 'gewaltmarsch' ? { k: id, z: ['bewegung'], wert: '1×', zusatz: 'mehr verschieben', gut: true }
  : id === 'hinterhalt' ? { k: id, z: ['wuerfel'], wert: 'Nächster Angreifer: 1 Würfel', gut: true }
  : { k: id, z: ['uhr'], wert: 'Stärkster Gegner setzt aus', gut: true },
];

/* ---------- Völker und Merkmale ---------- */

/** Völker, die es noch nicht gibt: nur Texte nach dem Konzept, ohne Regeln dahinter. Der Kodex zeigt sie nicht. */
const ENTWURF: Partial<Record<VolkId, Zeile[]>> = {
  steppe: [{ k: 'zug', z: ['bewegung'], wert: 'Angriff nach Verschieben', gut: true }, { k: 'angriff', z: ['angriff'], wert: '+1', zusatz: 'im Flachland', gut: true }, { k: '-verteidigung', z: ['verteidigung'], wert: '−1', gut: false }],
  hain: [{ k: 'heer', z: ['heer'], wert: '×2', zusatz: 'im Wald', gut: true }, { k: '-nachschub', z: ['nachschub'], wert: '−50 %', gut: false }],
  silber: [{ k: 'gold', z: ['gold'], wert: '+30 %', gut: true }, { k: 'soeldner', z: ['gold'], wert: 'Söldner halber Preis', gut: true }, { k: '-angriff', z: ['angriff'], wert: '−1', gut: false }],
  toten: [{ k: 'heer', z: ['heer'], wert: 'Besiegte werden Armeen', gut: true }, { k: '-nachschub', z: ['nachschub'], wert: 'keiner', gut: false }],
  kueste: [{ k: 'see', z: ['welle'], wert: 'Angriff über Seewege', gut: true }, { k: 'verteidigung', z: ['verteidigung'], wert: '+1', zusatz: 'an der Küste', gut: true }, { k: '-verteidigung', z: ['verteidigung'], wert: '−1', zusatz: 'im Binnenland', gut: false }],
};

export function volkZeilen(id: VolkId): Zeile[] {
  const v = volkOf(id), normal = base(), out: Zeile[] = [];
  if (ENTWURF[id]) return ENTWURF[id];
  if (v.promoExtra) out.push({ k: 'auswahl', z: ['krone'], wert: mitZeichen(v.promoExtra), zusatz: 'Auswahl je Beförderung', gut: true });
  if (v.nachMul) out.push({ k: 'nachschub', z: ['nachschub'], wert: prozent(v.nachMul - 1), gut: true });
  for (const s of Object.keys(STAT_NAMES) as StatKey[]) if (v.stats[s] > normal[s]) out.push({ k: s, z: [STAT_ZEICHEN[s]], wert: mitZeichen(v.stats[s] - normal[s]), gut: true });
  if (v.bergDef) out.push({ k: 'berg', z: ['verteidigung'], wert: mitZeichen(v.bergDef), zusatz: 'in Bergen', gut: true });
  for (const s of Object.keys(STAT_NAMES) as StatKey[]) if (v.stats[s] < normal[s]) out.push({ k: `-${s}`, z: [STAT_ZEICHEN[s]], wert: mitZeichen(v.stats[s] - normal[s]), gut: false });
  if (v.defDice) out.push({ k: '-wuerfel', z: ['verteidigung'], wert: `nur ${v.defDice} Würfel`, gut: false });
  return out;
}

/** bau: ausgeloster Bau von „Baumeisterlich“ */
export function merkmalZeilen(id: MerkmalId, bau?: string): Zeile[] {
  const m = merkmalOf(id)!, out: Zeile[] = [];
  if (m.moves) out.push({ k: id, z: ['bewegung'], wert: `${BERITTEN_MOVES}×`, zusatz: 'mehr verschieben', gut: true });
  if (m.beute) out.push({ k: id, z: ['gold'], wert: `×${PLUENDERND_BEUTE}`, zusatz: 'je Eroberung', gut: true });
  if (m.uzTop) out.push({ k: id, z: ['unterzahl', 'angriff'], wert: mitZeichen(TOLLKUEHN_TOP), gut: true });
  if (m.ruhig) out.push({ k: id, z: ['auge'], wert: 'Nie Unruhe', gut: true });
  if (m.standDef) out.push({ k: id, z: ['verteidigung'], wert: mitZeichen(VERSCHANZT_DEF), zusatz: 'ohne Angriff', gut: true });
  if (m.startBau) out.push({ k: id, z: ['bau'], wert: bau ? `Start: ${buildingOf(bau).name}` : 'Start mit Bau', gut: true });
  if (m.bauPlatz) out.push({ k: 'bauplatz', z: ['bau'], wert: mitZeichen(BAUMEISTER_BAU), zusatz: 'Platz für Bauten', gut: true });
  if (m.ohneLand) out.push({ k: '-land', z: ['gold'], wert: 'keins für Gebiete', gut: false });
  if (m.reliktPlatz) out.push({ k: '-reliktplatz', z: ['relikt'], wert: mitZeichen(BAUMEISTER_RELIKT), zusatz: 'Platz für Relikte', gut: false });
  return [...out, ...minus(m.mods ?? {}, 1)];
}

/* ---------- Gegner ---------- */

/** Bonus der Gegner: immer schlecht für dich, deshalb steht dabei, für wen er gilt */
export const gegnerZeile = (id: FoeModId): Zeile =>
  ({
    tuerme: { k: id, z: ['verteidigung'], wert: '−1', zusatz: 'für dich', gut: false },
    kasse: { k: id, z: ['nachschub'], wert: prozent(FOE_KASSE - 1), zusatz: 'für Gegner', gut: false },
    garde: { k: id, z: ['angriff'], wert: '+1', zusatz: 'für Gegner', gut: false },
    spaeher: { k: id, z: ['welle'], wert: 'Wellen auch im Inland', gut: false },
  } satisfies Record<FoeModId, Zeile>)[id];
export const eliteZeilen = (): Zeile[] => [
  { k: 'elite', z: ['heer'], wert: `Gegner ${Math.round((AI_ELITE - 1) * 100)} % stärker`, gut: false },
  { k: 'wellen', z: ['welle'], wert: `Wellen ${Math.round((WAVE_ELITE - 1) * 100)} % größer`, gut: false },
];

/* ---------- Angebote: was sie in diesem Run bringen ---------- */

/** Beförderung: Zuwachs und dein Wert vorher und nachher */
export function befoerderungZeilen(run: Run, o: PromoOption): Zeile[] {
  const a = eff(run), b = eff({ ...run, stats: { ...run.stats, [o.stat]: run.stats[o.stat] + o.v } });
  // Bewegung, die erst den Abzug der Schweren Rüstung ausgleicht, bringt Heer zurück
  const s = a[o.stat] === b[o.stat] && a.heer !== b.heer ? 'heer' : o.stat;
  const voll = o.stat === 'verteidigung' ? schildVoll(run) : undefined;
  if (voll) return [voll];
  return [{ k: o.stat, z: [STAT_ZEICHEN[o.stat]], wert: mitZeichen(o.v), gut: true }, { k: 'jetzt', z: [STAT_ZEICHEN[s]], ...(a[s] === b[s] ? {} : { alt: `${a[s]}` }), wert: `${b[s]}`, gut: true }];
}

/** Neue Zeilen mit „alt → neu“, wo sich der Wert gegenüber alt ändert */
const vergleiche = (alt: Zeile[], neu: Zeile[]) =>
  neu.map((l) => {
    const v = alt.find((x) => x.k === l.k);
    return v && zeilenText(v) !== zeilenText(l) ? { ...l, alt: v.wert } : l;
  });

/** Der Schild ist voll: Mehr Verteidigung verfällt. Sonst undefined. */
function schildVoll(run: Run): Zeile | undefined {
  const max = defMax(run);
  return eff(run).verteidigung >= max ? { k: 'verteidigung', z: ['verteidigung'], wert: 'Schild voll', zusatz: `(${max}/${max})`, gut: true, voll: true } : undefined;
}
const mitSchild = (run: Run, L: Zeile[]) => {
  const voll = L.some((l) => l.gut && l.k === 'verteidigung') ? schildVoll(run) : undefined;
  return voll ? L.map((l) => (l.gut && l.k === 'verteidigung' ? voll : l)) : L;
};

/** Stufe, die der Kauf bringt, und die bisherige, wenn er etwas Vorhandenes hebt (bei Generälen durch Zusammenlegen) */
export function angebotStufe(run: Run, o: { kind: OfferKind; id: string }): { alt?: number; neu: number } {
  if (o.kind === 'order') return { neu: 1 };
  if (o.kind === 'general') {
    if (!run.generals.some((g) => g.id === o.id && g.tier === 1)) return { neu: 1 };
    // Zusammenlegen zieht gleiche Stufen nach oben durch: I und II mit einer neuen I ergeben III
    let neu = 1;
    while (neu < GENERAL_MAX_TIER && run.generals.some((g) => g.id === o.id && g.tier === neu)) neu++;
    return { alt: 1, neu };
  }
  const t = o.kind === 'relic' ? relicTier(run, o.id) : buildingTier(run, o.id), max = o.kind === 'relic' ? RELIC_MAX_TIER : BUILDING_MAX_TIER;
  return t ? { ...(t < max ? { alt: t } : {}), neu: Math.min(max, t + 1) } : { neu: 1 };
}

/** Name eines Angebots, bei einer Verbesserung mit Stufen, z. B. „Mine I → II“ */
export function angebotStufen(run: Run, o: { kind: OfferKind; id: string }) {
  const s = angebotStufe(run, o);
  return s.alt ? `${ROEMISCH[s.alt - 1]} → ${ROEMISCH[s.neu - 1]}` : '';
}
const ROEMISCH = ['I', 'II', 'III', 'IV'];

/** Angebot im Shop oder als Belohnung: Wirkung nach dem Kauf, mit „alt → neu“ für alles, was du schon hast */
export function angebotZeilen(run: Run, o: { kind: OfferKind; id: string }): Zeile[] {
  const { alt, neu } = angebotStufe(run, o), auf = (tier: number) => wirkung({ kind: o.kind, id: o.id, tier }, run);
  let L = alt ? vergleiche(auf(alt), auf(neu)) : auf(neu);
  if (o.kind === 'general') {
    // Generäle zählen zusammen, bei Bogenhauptmann und Sturmrufer gilt die höchste Stufe
    const e = eff(run), summe = !NUR_HOECHSTE.includes(o.id), da = (summe ? e.tiers : e.top)[o.id] ?? 0;
    L = da ? vergleiche(auf(da), auf(summe ? da + 1 : Math.max(da, neu))) : auf(neu);
  }
  return mitSchild(run, L);
}

/** Erklärungen zu einem Angebot für die Detailansicht: was in diesem Run anders ist als auf dem Papier */
export function gruende(run: Run, o: { kind: OfferKind; id: string }): string[] {
  const haken = o.kind === 'relic' && o.id === 'ruestung' ? hakenText(run, o.id, Math.min(RELIC_MAX_TIER, relicTier(run, o.id) + 1)) : '';
  return [haken ? `Nachteil ${haken}` : '', defHinweis(run, o)].filter(Boolean);
}

/** Wirkung von allem, was man haben oder wählen kann. tier fehlt: Stufe I. run: Nachteile, wie sie diesen Run treffen. */
export function wirkung(d: DetailRef, run?: Run): Zeile[] {
  const t = d.tier ?? 1;
  switch (d.kind) {
    case 'relic': return reliktZeilen(d.id, t, run);
    case 'general': return generalZeilen(d.id, t);
    case 'building': return bauZeilen(d.id, t);
    case 'order': return befehlZeilen(d.id);
    case 'volk': return volkZeilen(d.id as VolkId);
    default: return merkmalZeilen(d.id as MerkmalId);
  }
}
