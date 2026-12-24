import { AINAMES, lsGet, rng } from './util.ts';
import type { Game, Mode, Project, Region, Territory, Tool } from './types.ts';
import type { Run } from './run/types.ts';

export interface UndoEntry {
  lab: Int16Array;
  T: string;
  R: string;
  add: number[];
  del: number[];
}

/** Gesamter veränderlicher Zustand der App. */
export const S = {
  P: null as Project | null,
  G: null as Game | null,
  /** Laufender Kronenfeldzug */
  run: null as Run | null,
  imgEl: null as (HTMLImageElement | HTMLCanvasElement) | null,
  mode: 'edit' as Mode,
  tool: 'select' as Tool,
  titleOn: false,
  sel: -1,
  pick: -1,
  /** Malziel: Gebiet, -1 = Wasser, -2 = keins */
  paintT: -2,
  brush: 16,
  undo: [] as UndoEntry[],
  nameR: rng(1),
  needFit: true,
  fitted: true,
  fitWhole: false,
  /** Info-Karte im Gefecht: offen, erklärtes Gebiet (-1 = Rundenübersicht) und ein Hinweis, der stattdessen dort steht */
  info: { offen: false, t: -1, hinweis: '' },
};

export type DiceMode = 'table' | 'tray';
export const opt = {
  target: 40,
  tol: 28,
  line: 50,
  sea: 4,
  water: true,
  nreg: 0,
  speed: 1,
  dice: ((lsGet('kk-dice') as DiceMode) || 'table') as DiceMode,
  dstyle: lsGet('kk-dstyle') || 'lack',
  /** Kronenfeldzug: Karte nach Regionen statt nach Besitzern färben */
  regions: false,
};

export const setup = {
  players: [
    { name: 'Du', ai: false },
    { name: AINAMES[0]!, ai: true },
    { name: AINAMES[1]!, ai: true },
  ],
};

/** Kamera: Verschiebung und Maßstab der Karte auf dem Bildschirm. */
export const view = { s: 1, x: 0, y: 0, minS: 0.1, maxS: 20 };

/** Ränder, die von Leisten verdeckt sind. */
export const INS = { il: 0, ir: 0, ib: 0, it: 44 };

/** Neuzeichnen-Markierungen für den Renderer. */
export const flags = {
  dirty: true,
  /** Ruhige Daueranimation (Schimmer, Wellen, Unruhe): wird nur alle AMBIENT_MS neu gezeichnet */
  ambient: false,
  ovDirty: true,
  namesDirty: true,
  vecDirty: true,
  baseStale: true,
};

export const P = (): Project => S.P!;
export const G = (): Game => S.G!;
export const lab = (): Int16Array => S.P!.lab!;

export function newTerr(name: string, region: number, dead = false): Territory {
  return { name, region, dead, lx: 0, ly: 0, r: 0 };
}

export const alive = (): number[] => (S.P ? S.P.T.map((t, i) => (t.dead ? -1 : i)).filter((i) => i >= 0) : []);
export const regMembers = (i: number) => alive().filter((t) => S.P!.T[t]!.region === i);
export const isGame = () => S.mode === 'game' && !!S.G;
/** Kartenansicht „Regionen“ aktiv? Nur im Kronenfeldzug. */
export const regionView = () => opt.regions && isGame() && !!S.G!.battle;
/** Eine laufende Partie sperrt die Werkstatt. */
export const locked = () => S.mode === 'edit' && !!S.G && !S.G.over;
export type { Region };
