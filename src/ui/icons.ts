import { html } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';

/** Strich-Icons im 16er-Raster */
const I = {
  skip: '<path d="M3 3l7 5-7 5zM13 3v10"/>',
  inf: '<path d="M8 2l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V4z"/>',
  cav: '<path d="M4 14V7a4 4 0 018 0v7M3 14h2.5M10.5 14H13"/>',
  art: '<circle cx="6" cy="11" r="2.6"/><path d="M5.5 8.6L13 4.5l1 2-6.3 3.6"/>',
  star: '<path d="M8 1.8l1.8 4 4.4.4-3.3 2.9 1 4.3L8 11.1l-3.9 2.3 1-4.3L1.8 6.2l4.4-.4z"/>',
  terr: '<path d="M4 2v12M4 3h8l-2 2.5L12 8H4"/>',
  inc: '<path d="M8 13V4M4.5 7.5 8 4l3.5 3.5M3 14h10"/>',
  menu: '<path d="M2 4h12M2 8h12M2 12h12"/>',
  back: '<path d="M10 3L5 8l5 5"/>',
  army: '<path d="M3 3l8 8M13 3L5 11M4 13l2-2M12 13l-2-2"/>',
  card: '<rect x="3" y="2.5" width="7" height="10" rx="1"/><path d="M12 5l1.5.5-2 8.5-3-1"/>',
  round: '<path d="M4 2h8M4 14h8M5 2c0 4 6 4 6 12M11 2c0 4-6 4-6 12"/>',
  dice: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><circle cx="5.5" cy="5.5" r=".7"/><circle cx="8" cy="8" r=".7"/><circle cx="10.5" cy="10.5" r=".7"/>',
  bolt: '<path d="M9 1.5L3.5 9H7l-1 5.5L12 7H8.5z"/>',
  x: '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>',
  next: '<path d="M3 3l5 5-5 5M9 3l5 5-5 5"/>',
  check: '<path d="M2.5 8.5L6 12l7.5-8"/>',
  play: '<path d="M4.5 2.5l8.5 5.5-8.5 5.5z"/>',
  human: '<circle cx="8" cy="5" r="2.6"/><path d="M3 14c0-3 2.2-4.6 5-4.6s5 1.6 5 4.6"/>',
  cpu: '<rect x="4" y="4" width="8" height="8" rx="1"/><path d="M6.5 1.5V4M9.5 1.5V4M6.5 12v2.5M9.5 12v2.5M1.5 6.5H4M1.5 9.5H4M12 6.5h2.5M12 9.5h2.5"/>',
  sel: '<path d="M4 2l8 6-3.6.8L11 13l-1.7.8-2.3-4.2L4 12z"/>',
  paint: '<path d="M10 2l4 4-6 6H4V8z"/><path d="M2 14.5h12"/>',
  split: '<path d="M2 13L14 3" stroke-dasharray="2 2.2"/><circle cx="4" cy="4.5" r="2"/><circle cx="12" cy="11.5" r="2"/>',
  merge: '<path d="M3 3l5 5 5-5M8 8v6"/>',
  link: '<circle cx="4" cy="12" r="2"/><circle cx="12" cy="4" r="2"/><path d="M5.5 10.5l5-5"/>',
  reg: '<path d="M2 5l4-2 4 2 4-2v8l-4 2-4-2-4 2z"/>',
  wand: '<path d="M3 13l7-7M10 1.5v3M8.5 3h3M13 7v2.4M11.8 8.2h2.4"/>',
  undo: '<path d="M5 3L2 6l3 3"/><path d="M2 6h7a4 4 0 010 8H6"/>',
  coin: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v6M6.2 6.6c.4-.8 3.2-.9 3.4.3.2 1.4-3.6.9-3.4 2.4.2 1.2 3 1 3.4.2"/>',
  crown: '<path d="M2.5 12.5V5l3 3L8 3.5 10.5 8l3-3v7.5z"/>',
  scroll: '<path d="M4 2.5h8v9a2 2 0 01-2 2H4a1.5 1.5 0 010-3h6M4 2.5a1.5 1.5 0 000 3"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>',
  unlock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5a2.5 2.5 0 015 0"/>',
  reroll: '<path d="M13 8a5 5 0 11-1.5-3.6M13 2.5v3h-3"/>',
  storm: '<path d="M4 9a3 3 0 01.5-6 4 4 0 017.5 1.5A2.5 2.5 0 0111.5 9M8 9l-1.5 3h3L8 15"/>',
} as const;
export type IconName = keyof typeof I;
export const icon = (k: IconName) => html`<svg viewBox="0 0 16 16" aria-hidden="true">${unsafeSVG(I[k])}</svg>`;
