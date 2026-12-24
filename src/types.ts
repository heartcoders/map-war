import type { Battle, Run } from './run/types.ts';

export interface Territory {
  name: string;
  region: number;
  dead?: boolean;
  area?: number;
  cx?: number;
  cy?: number;
  /** Beschriftungspunkt (tiefster Innenpunkt) */
  lx: number;
  ly: number;
  /** Abstand des Beschriftungspunkts zum Rand */
  r: number;
  path?: number[] | null;
  plen?: number;
}

export interface Region {
  name: string;
  color: string;
  bonus: number;
  fix: boolean;
}

export type LinkType = 'land' | 'sea' | 'man';
export interface Link {
  a: number;
  b: number;
  t: LinkType;
}

export interface Project {
  name: string;
  W: number;
  H: number;
  img: string;
  px: Uint8ClampedArray | null;
  lab: Int16Array | null;
  T: Territory[];
  R: Region[];
  add: number[];
  del: number[];
  links: Link[];
  adj: number[][];
  raw?: boolean;
  dist?: Int16Array;
  bb?: number[];
  landN?: number;
  /** Erzeugte Welt (Gelände wird gemalt statt aus dem Bild übernommen) */
  gen?: boolean;
}

/** Format der Kartendatei (.kartenkrieg.json) */
export interface ProjectFile {
  kartenkrieg: 1;
  name: string;
  W: number;
  H: number;
  img: string;
  lab: number[];
  T: { name: string; region: number; dead: boolean }[];
  R: Region[];
  add: number[];
  del: number[];
  sea?: number;
  raw?: boolean;
  gen?: boolean;
}

export interface Player {
  name: string;
  ai: boolean;
  alive: boolean;
  cards: number[];
  seen?: number;
}

export type EvType = 'rein' | 'att' | 'fort' | 'elim';
export interface Ev {
  type: EvType;
  p: number;
  t?: number;
  n?: number;
  a?: number;
  d?: number;
  la?: number;
  ld?: number;
  won?: boolean;
  q?: number;
  mv?: number;
}

export interface Roll {
  ad: number[];
  dd: number[];
  la: number;
  ld: number;
  an: number;
  /** Gleichstand gewinnt der Angreifer (Davids Krone) */
  tie?: boolean;
  /** Gewürfelte Augen vor den Boni und wirksame Boni je Seite (nur im Feldzug) */
  roh?: { ad: number[]; dd: number[] };
  boni?: { a: number; d: number };
}

export interface Move {
  a: number;
  d: number;
  min: number;
  max: number;
  v: number;
}

export type Phase = 'reinforce' | 'attack' | 'fortify' | 'over';

export interface Game {
  players: Player[];
  owner: number[];
  armies: number[];
  cur: number;
  phase: Phase;
  left: number;
  conq: boolean;
  trades: number;
  deck: number[];
  sel: number;
  tgt: number;
  log: string[];
  turn: number;
  dice: Roll | null;
  move: Move | null;
  step: number | 'all';
  fv: number;
  over: boolean;
  tok: number;
  busy: boolean;
  anim: boolean;
  hist: Ev[];
  turnStart: number;
  recap: Ev[];
  recapN: number;
  showRecap: boolean;
  fast?: boolean;
  dsty?: (string | null)[];
  /** Gefecht im Kronenfeldzug */
  battle?: Battle;
}

export type Tool = 'select' | 'paint' | 'split' | 'merge' | 'link' | 'regions' | 'detect';
export type Mode = 'edit' | 'game';

export interface Snapshot {
  proj?: ProjectFile;
  game?: Game | null;
  mode?: Mode;
  tool?: Tool;
  run?: Run | null;
}
