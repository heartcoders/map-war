import type { Roll } from '../types.ts';

/* ---------- Boni auf den Würfeln: erst die gewürfelte Zahl, dann die geänderte ---------- */

/** So lange steht die gewürfelte Zahl, danach dreht der Würfel auf die gewertete (ms) */
export const haltMs = (dur: number) => (dur >= 800 ? 320 : 140);
export const DREH_MS = 220;

const sg = (v: number) => (v < 0 ? `−${-v}` : `+${v}`);
/** Woher die Änderung kommt, z. B. „Angriff +1 · Verteidigung +2“; '' ohne Boni */
export const boniText = (r: Roll) => [r.boni?.a ? `Angriff ${sg(r.boni.a)}` : '', r.boni?.d ? `Verteidigung ${sg(r.boni.d)}` : ''].filter(Boolean).join(' · ');

export const verlustText = (r: Roll) => `Angreifer −${r.la} · Verteidiger −${r.ld}`;

/** Je Würfel (erst Angreifer, dann Verteidiger, absteigend) die gewürfelte und die gewertete Zahl */
export const augen = (r: Roll): [number, number][] => [...r.ad.map((v, i): [number, number] => [r.roh?.ad[i] ?? v, v]), ...r.dd.map((v, i): [number, number] => [r.roh?.dd[i] ?? v, v])];

/** Gewinnt der Angreifer das i-te Würfelpaar? */
export const paarSieg = (r: Roll, i: number) => r.ad[i]! > r.dd[i]! || (!!r.tie && r.ad[i] === r.dd[i]);
