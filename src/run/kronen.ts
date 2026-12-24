import type { Project } from '../types.ts';
import { vorschau, type Aufstellung } from './aufstellung.ts';
import { ME, aiDiff, aiIncomeMin } from './battle.ts';
import { KRONEN_AB, KRONEN_NAH, SIEGE_INCOME, TURN_LIMIT, isElite } from './data.ts';
import { distFrom, type Layout } from './mapgen.ts';
import { regMembers } from '../state.ts';
import { missionRunden, sturmBesatzung } from './missionen.ts';
import { eff } from './run.ts';
import type { MissionOffer, Run } from './types.ts';

/* ---------- Schwierigkeit einer Mission, aus der echten Karte und Aufstellung des nächsten Gefechts ---------- */

/** Aufwand, um von own aus k Ziele zu nehmen: Verteidiger auf dem billigsten Weg und je Gebiet eine Armee, die dort bleibt */
function aufwand(P: Project, A: Aufstellung, own: number[], ziele: (t: number) => boolean, k: number) {
  const mein = new Set(own);
  let summe = 0;
  for (; k > 0; k--) {
    // Billigster Weg vom eigenen Land zum nächsten Ziel (Dijkstra, die Karten sind klein)
    const D = new Map([...mein].map((t) => [t, 0])), von = new Map<number, number>(), offen = new Set(mein);
    let ziel = -1;
    while (offen.size) {
      const t = [...offen].reduce((x, y) => (D.get(y)! < D.get(x)! ? y : x));
      offen.delete(t);
      if (!mein.has(t) && ziele(t)) {
        ziel = t;
        break;
      }
      for (const v of P.adj[t]!) {
        const d = D.get(t)! + A.armies[v]! + 1;
        if (!mein.has(v) && d < (D.get(v) ?? Infinity)) (D.set(v, d), von.set(v, t), offen.add(v));
      }
    }
    if (ziel < 0) return Infinity;
    summe += D.get(ziel)!;
    for (let t: number | undefined = ziel; t !== undefined && !mein.has(t); t = von.get(t)) mein.add(t);
  }
  return summe;
}

/** Feindliche Armeen, die auf die Hauptstadt zielen können: Stapel in der Nähe voll, andere halb, dazu der Nachschub der Fraktionen */
function belagerer(run: Run, P: Project, A: Aufstellung, L: Layout) {
  const d = distFrom(P, L.capital), f = aiDiff(run.n, run.length, isElite(run.n, run.length)) * SIEGE_INCOME;
  const stapel = L.ids.filter((t) => A.owner[t]! >= 1 && A.owner[t]! <= A.nFac).reduce((s, t) => s + A.armies[t]! * (d[t]! <= KRONEN_NAH ? 1 : 0.5), 0);
  // Der Nachschub des letzten Zugs kommt nicht mehr zum Angriff
  return stapel + A.nFac * aiIncomeMin(run.n) * f * (TURN_LIMIT - 1);
}

/** Last der Mission: nötige Armeen geteilt durch alles, was du im Gefecht aufstellen kannst */
export function missionLast(run: Run, m: MissionOffer): number {
  const e = eff(run), kraft = e.heer + e.nachschub * (missionRunden(m.id) || TURN_LIMIT);
  return vorschau(run, (P, A, L) => {
    const mein = (t: number) => A.owner[t] === ME;
    if (m.id === 'landnahme' || m.id === 'blitz') return aufwand(P, A, L.mine, (t) => !mein(t), Math.max(0, (m.target ?? 0) - L.mine.length)) / kraft;
    if (m.id === 'region') {
      const z = regMembers(m.region?.i ?? -1), fehlt = z.filter((t) => !mein(t));
      return aufwand(P, A, L.mine, (t) => fehlt.includes(t), fehlt.length) / kraft;
    }
    const orte = m.orte?.map((o) => o.t) ?? [];
    if (m.id === 'sturm') for (const t of orte) A.armies[t] = Math.max(A.armies[t]!, sturmBesatzung(run.n));
    if (orte.length) return aufwand(P, A, L.mine, (t) => orte.includes(t), orte.length) / kraft;
    return belagerer(run, P, A, L) / kraft;
  });
}

/** Schwierigkeit 1 bis 3 */
export const kronen = (run: Run, m: MissionOffer) => (m.id === 'boss' ? 3 : 1 + KRONEN_AB[m.id].filter((x) => missionLast(run, m) > x).length);
