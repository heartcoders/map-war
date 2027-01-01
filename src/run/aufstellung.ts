import type { Project } from '../types.ts';
import { AI_START, AI_START_PER_N, FRAKTION_ARMEEN, FRAKTION_ARMEEN_START, FRAKTION_MIN, NEUTRAL_BASE, NEBEL_ORTE, NEUTRAL_STEP, TWO_FACTIONS_FROM, isBoss, isElite } from './data.ts';
import { ME, aiDiff, waveSize } from './battle.ts';
import { distFrom, layoutOf, type Layout } from './mapgen.ts';
import { bossHeer, thronBesatzung } from './boss.ts';
import { bossOf, eff } from './run.ts';
import type { Run } from './types.ts';

/* ---------- Startaufstellung eines Gefechts: Missionswahl (Kronen) und Gefecht rechnen beide hiermit ---------- */

export interface Aufstellung {
  owner: number[];
  armies: number[];
  /** Spielerindizes: Fraktionen 1 bis nFac, dann Horde, Freie Lande, Boss (oder -1) */
  nFac: number;
  horde: number;
  neutral: number;
  boss: number;
  /** Throne des Bosses */
  throne: number[];
  /** Nebelkönig: mögliche Orte des Throns, der echte ist dabei */
  orte?: number[];
}

/** Besitzer und Armeen zu Beginn von Gefecht run.n auf der Karte L */
export function aufstellung(run: Run, L: Layout): Aufstellung {
  const A = L.start!, armies = A.armies.slice(), { capital, mine } = L;
  // Dein Heer verteilen: 40 % in die Hauptstadt, der Rest gleichmäßig
  const total = Math.max(mine.length, eff(run).heer), capA = Math.max(1, Math.ceil(total * 0.4)), rest = total - capA;
  armies[capital] = capA;
  mine.slice(1).forEach((t, i, a) => (armies[t] = Math.max(1, Math.floor(rest / a.length) + (i < rest % a.length ? 1 : 0))));
  fuelleAuf(L, A, armies, total * (run.n < TWO_FACTIONS_FROM ? FRAKTION_ARMEEN_START : FRAKTION_ARMEEN));
  return { ...A, armies };
}

/** Die Fraktionen haben zusammen mindestens soll Armeen: Was fehlt, kommt einzeln an ihre jeweils schwächste Grenze. */
function fuelleAuf({ P, ids }: Layout, { owner, nFac }: Aufstellung, armies: number[], soll: number) {
  const land = ids.filter((t) => owner[t]! >= 1 && owner[t]! <= nFac), grenze = land.filter((t) => P.adj[t]!.some((v) => owner[v] !== owner[t]));
  for (let k = Math.ceil(soll) - land.reduce((s, t) => s + armies[t]!, 0); k > 0 && grenze.length; k--) armies[grenze.reduce((x, y) => (armies[y]! < armies[x]! ? y : x))]!++;
}

/** Fraktionen wachsen gleichmäßig von ihren Startgebieten aus, weg von deiner Hauptstadt, bis jede quota Gebiete hat oder keins mehr frei ist. */
function wachse({ P }: Layout, starts: number[], frei: number[], dCap: number[], quota: number): number[][] {
  const out = starts.map((s) => [s]);
  let free = frei.filter((t) => !starts.includes(t)), grew = true;
  while (grew) {
    grew = false;
    for (const own of out) {
      if (own.length >= quota) continue;
      const t = free.filter((x) => P.adj[x]!.some((v) => own.includes(v))).sort((a, b) => dCap[b]! - dCap[a]!)[0];
      if (t === undefined) continue;
      own.push(t);
      free = free.filter((x) => x !== t);
      grew = true;
    }
  }
  return out;
}

/**
 * Land der Fraktionen: Die Startgebiete liegen möglichst fern von dir und voneinander. Es gilt die erste Wahl, bei der jede Fraktion genug Gebiete bekommt
 * und mindestens eins davon nicht an dein Startland grenzt: So ist keine eingesperrt oder nach deinem ersten Angriff besiegt. null, wenn es auf dieser Karte keine gibt.
 */
function verteile(L: Layout, frei: number[], dCap: number[]): number[][] | null {
  const { P, ids, nFac, mine } = L, quota = Math.max(2, Math.round(ids.length * (nFac === 1 ? 0.3 : 0.25))), min = Math.min(FRAKTION_MIN, quota);
  const nah = (t: number) => P.adj[t]!.some((v) => mine.includes(v)), fair = (own: number[]) => own.length >= min && !own.every(nah);
  const suche = (starts: number[], D: number[][]): number[][] | null => {
    if (starts.length === nFac) {
      const F = wachse(L, starts, frei, dCap, quota);
      return F.every(fair) ? F : null;
    }
    const score = (t: number) => dCap[t]! + Math.min(9, ...D.map((d) => d[t]!)) * 1.5;
    for (const t of frei.filter((x) => !starts.includes(x)).sort((a, b) => score(b) - score(a))) {
      const F = suche([...starts, t], [...D, distFrom(P, t)]);
      if (F) return F;
    }
    return null;
  };
  return suche([], []);
}

/** Gegner und Freie Lande auf einer neuen Karte aufstellen; verbraucht den Zufall L.r. null: Hier geht keine faire Aufstellung, es braucht eine andere Karte. */
export function gegner(run: Run, L: Layout): Aufstellung | null {
  const { P, r, ids, coast, nFac, capital, mine } = L, n = run.n, hatBoss = isBoss(n, run.length), elite = isElite(n, run.length);
  const horde = 1 + nFac, neutral = horde + 1, boss = hatBoss ? neutral + 1 : -1, N = P.T.length, owner: number[] = Array(N).fill(-1), armies: number[] = Array(N).fill(0);
  const dCap = distFrom(P, capital);
  for (const t of mine) owner[t] = ME;

  let free = ids.filter((t) => owner[t]! < 0);
  const throne: number[] = [], id = bossOf(run);
  let orte: number[] | undefined;
  // Boss: seine Throne, darin die Besatzung und beim Kriegsherrn der Stapel, der ausrückt
  if (hatBoss) {
    // k Gebiete, die weit von der Hauptstadt und voneinander liegen, möglichst nicht neben deinem Startland; das erste ist das fernste
    const weit = (k: number) => {
      const out: number[] = [], ab: number[][] = [], w = (t: number) => dCap[t]! + Math.min(...ab.map((d) => d[t]!), 9) * (ab.length ? 1 : 0), L = free.filter((t) => dCap[t]! > 1 && !P.adj[t]!.some((v) => mine.includes(v)));
      while (out.length < k) {
        const t = (L.some((x) => !out.includes(x)) ? L : free).filter((x) => !out.includes(x)).sort((x, y) => w(y) - w(x))[0];
        if (t === undefined) break;
        out.push(t);
        ab.push(distFrom(P, t));
      }
      return out;
    };
    if (id === 'nebelkoenig') {
      orte = weit(NEBEL_ORTE);
      // Der echte Thron möglichst nicht dort, wo du ihn sofort siehst
      const fern = orte.filter((t) => !P.adj[t]!.some((v) => mine.includes(v))), L = fern.length ? fern : orte;
      throne.push(L[(r() * L.length) | 0]!);
    } else throne.push(...weit(id === 'zwillinge' ? 2 : 1));
    for (const t of throne) {
      owner[t] = boss;
      armies[t] = thronBesatzung(id, n) + bossHeer(id, n);
    }
    free = free.filter((t) => !throne.includes(t));
  }
  // Horde beginnt auf einem fernen Küstengebiet
  const hordeStart = free.filter((t) => coast[t]).sort((a, b) => dCap[b]! - dCap[a]!)[0];
  if (hordeStart !== undefined) {
    owner[hordeStart] = horde;
    armies[hordeStart] = waveSize(n, 1, elite);
    free = free.filter((t) => t !== hordeStart);
  }
  const land = verteile(L, free, dCap);
  if (!land) return null;
  land.forEach((own, f) => own.forEach((t) => (owner[t] = 1 + f)));
  free = free.filter((t) => owner[t]! < 0);
  // Der Rest sind Freie Lande: schwach besetzt, ziehen nie
  for (const t of free) {
    owner[t] = neutral;
    armies[t] = NEUTRAL_BASE + Math.floor(n / NEUTRAL_STEP);
  }
  const diff = aiDiff(n, run.length, elite);
  for (let f = 0; f < nFac; f++) {
    const own = ids.filter((t) => owner[t] === 1 + f);
    own.forEach((t) => (armies[t] = 1));
    let extra = Math.round(own.length * (AI_START + AI_START_PER_N * n) * diff);
    const bord = own.filter((t) => P.adj[t]!.some((v) => owner[v] !== 1 + f)), pick = bord.length ? bord : own;
    while (extra-- > 0) armies[pick[(r() * pick.length) | 0]!]!++;
  }
  return { owner, armies, nFac, horde, neutral, boss, throne, ...(orte ? { orte } : {}) };
}

/** Karte und Aufstellung des nächsten Gefechts, ohne die gezeigte Karte zu ändern */
export const vorschau = <T>(run: Run, f: (P: Project, A: Aufstellung, L: Layout) => T): T => layoutOf(run, (L) => f(L.P, aufstellung(run, L), L));
