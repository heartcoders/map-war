import { lsSet, mixc, type RGB } from './util.ts';

export type SkinKey = 'modern' | 'medieval';
export interface Skin {
  name: string;
  pcol: string[];
  font: string;
  mapFont: string;
  labW: string;
  fillA: [number, number, number];
  brd: (c: RGB) => RGB;
  brdA: number;
  selB: RGB;
  ink: string;
  lab: string;
  halo: string;
  land: string;
  sea: string;
  man: string;
  hi: string;
  fort: string;
  marker: 'chip' | 'crest';
  glow: boolean;
  paint?: boolean;
}

export const SKINS: Record<SkinKey, Skin> = {
  modern: {
    name: 'Holo',
    pcol: ['#ff7a66', '#4fd8ff', '#7dff8a', '#ffd84f', '#c79bff', '#ff7ad1'],
    font: 'Oxanium,"Saira Semi Condensed",sans-serif',
    mapFont: 'Oxanium,sans-serif',
    labW: '600',
    fillA: [40, 96, 150],
    brd: (c) => mixc(c, 0.45, 255),
    brdA: 255,
    selB: [255, 255, 255],
    ink: '#02080c',
    lab: '#cdf9ff',
    halo: 'rgba(2,10,16,.85)',
    land: 'rgba(94,242,255,.6)',
    sea: 'rgba(94,242,255,.6)',
    man: '#ff7ad1',
    hi: '#5ef2ff',
    fort: '#dff9ff',
    marker: 'chip',
    glow: true,
  },
  medieval: {
    name: 'Krone',
    pcol: ['#b3262d', '#2f5fb8', '#2f8a45', '#d9a62b', '#7a3a96', '#cf6f1f'],
    font: '"Alegreya Sans",sans-serif',
    mapFont: 'Cinzel,Georgia,serif',
    labW: '700',
    fillA: [72, 136, 200],
    brd: (c) => mixc(c, 0.68, 0),
    brdA: 235,
    selB: [255, 255, 255],
    ink: '#14100a',
    lab: '#17110a',
    halo: 'rgba(243,232,200,.45)',
    land: 'rgba(20,14,8,.75)',
    sea: 'rgba(245,236,210,.8)',
    man: '#f0c860',
    hi: '#f6dc8c',
    fort: '#f3ead2',
    marker: 'crest',
    glow: false,
    paint: true,
  },
};

const initial = (typeof document !== 'undefined' ? document.documentElement.dataset.skin : 'medieval') as SkinKey;
export const skin = { key: (SKINS[initial] ? initial : 'medieval') as SkinKey, SK: SKINS[initial] || SKINS.medieval };
export const SK = () => skin.SK;
export const PCOL = () => skin.SK.pcol;

/** Nur den Zustand umschalten; Neuzeichnen übernimmt der Aufrufer. */
export function applySkin(k: SkinKey) {
  if (!SKINS[k]) return false;
  document.documentElement.dataset.skin = k;
  skin.key = k;
  skin.SK = SKINS[k];
  lsSet('kk-skin', k);
  return true;
}
