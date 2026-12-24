import { bus, redraw } from '../bus.ts';
import { PCOL } from '../look.ts';
import { S, opt, regMembers } from '../state.ts';
import { sleep } from '../util.ts';
import { animRoll, applyMove, endTurn, findSet, log, logOrt, reach, rec, terrOf, trade } from './rules.ts';
import { announceBoss, bleibt, bossMove, gesehen, istThron } from '../run/boss.ts';
import { ME, attackable, belagert, inGrace, isFaction, siegChance, worthIt, zugLimit } from '../run/battle.ts';
import { dec, rep, repMove, repPlace, who } from '../run/report.ts';
import { prozent } from '../run/ereignisse.ts';
import { relicTier } from '../run/run.ts';
import { AI_ABBRUCH_UNTER, AI_ANGRIFF_AB, AI_CAPITAL_BIAS, AI_CAPITAL_LUST, AI_ZIEL_STREUUNG, SIEGE_LUST } from '../run/data.ts';

/* ---------- Computer-Gegner ---------- */

/** Wie sehr will Spieler p die Region des Gebiets e? */
function regWant(e: number, p: number) {
  const G = S.G!, P = S.P!, r = P.T[e]!.region, m = regMembers(r);
  if (!m.length) return 0;
  const own = m.filter((t) => G.owner[t] === p).length;
  return own / m.length + (P.R[r]?.bonus || 0) * 0.04 - (m.length > 12 ? 0.2 : 0);
}

/**
 * Kronenfeldzug: Durchbruch statt Verteilen. Das eigene Gebiet an deiner Grenze, wo die Übermacht
 * am größten ist; Gebiete neben deiner Hauptstadt haben Vorrang. -1, wenn es keine Grenze zu dir gibt.
 */
export const aiFront = (p: number) => frontPick(p).t;
/** Belagerung: die Hauptstadt zieht alle Fraktionen noch stärker an */
const siegeLust = () => (belagert() ? SIEGE_LUST : 0);
/** Durchbruchsgebiet mit Ziel und Wertung */
function frontPick(p: number) {
  const G = S.G!, P = S.P!, B = G.battle;
  if (!B || !isFaction(p)) return { t: -1, e: -1, s: 0 };
  let best = -1, to = -1, bs = -1e9;
  for (const t of terrOf(p))
    for (const e of P.adj[t]!) {
      if (G.owner[e] !== ME) continue;
      const s = G.armies[t]! - G.armies[e]! + (P.adj[B.capital]!.includes(t) ? AI_CAPITAL_BIAS + siegeLust() : 0) + Math.random() * 0.3;
      if (s > bs) {
        bs = s;
        best = t;
        to = e;
      }
    }
  return { t: best, e: to, s: bs };
}

export function aiReinforceTarget(p: number) {
  const { t: front, e: to, s: val } = frontPick(p);
  if (front >= 0) {
    const G = S.G!, T = S.P!.T;
    rep('ki', `${who(p)} Durchbruch: ${T[front]!.name} ${G.armies[front]} → Ziel ${T[to]!.name}${to === G.battle!.capital ? ' (Hauptstadt)' : ''} ${G.armies[to]}, Wert ${dec(val)}`, p, { a: front, d: to, wert: val });
    return front;
  }
  const G = S.G!, P = S.P!, own = terrOf(p);
  let best = own[0]!, bs = -1e9;
  for (const t of own)
    for (const e of P.adj[t]!) {
      if (G.owner[e] === p) continue;
      const s = (G.armies[t]! - G.armies[e]!) * 0.25 + regWant(e, p) * 4 + Math.random() * 0.3;
      if (s > bs) {
        bs = s;
        best = t;
      }
    }
  return best;
}

/** Lohnende Angriffe von p, der beste zuerst. Fraktionen urteilen nach der echten Siegchance; lohnt sich nichts, sammeln sie Armeen. Der Thron eines Bosses gehört dir: ihn greifen sie nie an. Im Kronenfeldzug zieht deine Hauptstadt Fraktionen an, in der Schonrunde lassen sie dich in Ruhe. */
export function attackTargets(p: number) {
  const G = S.G!, P = S.P!, fac = isFaction(p), out: { a: number; d: number; s: number }[] = [];
  for (const t of terrOf(p)) {
    if (G.armies[t]! < 2) continue;
    for (const e of P.adj[t]!) {
      if (G.owner[e] === p || (fac && (inGrace(e) || istThron(e) || !!G.battle!.orte?.includes(e))) || !attackable(e)) continue;
      const a = G.armies[t]! - 1, d = G.armies[e]!;
      if (fac ? siegChance(t, e) < AI_ANGRIFF_AB : !worthIt(a, d)) continue;
      out.push({ a: t, d: e, s: a / d + regWant(e, p) * 2 + (terrOf(G.owner[e]!).length <= 2 ? 1.5 : 0) + (fac && e === G.battle!.capital && G.owner[e] === ME ? AI_CAPITAL_LUST + siegeLust() : 0) });
    }
  }
  return out.sort((x, y) => y.s - x.s);
}

/** Relikt „Späher“: die k wahrscheinlichsten Ziele jeder Fraktion beim jetzigen Stand; leer ohne Relikt und während ihrer Züge. */
export function spaeherZiele(): { p: number; from: number; to: number }[] {
  const G = S.G, B = G?.battle, k = B && S.run ? relicTier(S.run, 'kundschafter') : 0;
  if (!G || !B || !k || G.over || G.cur !== ME || G.turn > zugLimit(B)) return [];
  return G.players.flatMap((_, p) => {
    if (!isFaction(p) || B.truce === p) return [];
    const seen = new Set<number>();
    return attackTargets(p).filter((x) => !seen.has(x.d) && seen.size < k && gesehen(x.a) && gesehen(x.d) && seen.add(x.d)).map((x) => ({ p, from: x.a, to: x.d }));
  });
}

/** Bester Angriff; Fraktionen im Kronenfeldzug wählen zufällig unter ähnlich guten Zielen, damit man sie nicht genau ausrechnen kann. */
export function aiAttackPick(p: number, r: () => number = Math.random): [number, number] | null {
  const P = S.P!, L = attackTargets(p);
  if (!L.length) return null;
  const nah = isFaction(p) ? L.filter((x) => x.s >= L[0]!.s * (1 - AI_ZIEL_STREUUNG)) : L, m = nah.length > 1 && isFaction(p) ? nah[(r() * nah.length) | 0]! : L[0]!;
  if (S.G!.battle) rep('ki', `${who(p)} wählt Angriff ${P.T[m.a]!.name} → ${P.T[m.d]!.name}, Wert ${dec(m.s)}${isFaction(p) ? `, Chance ${prozent(siegChance(m.a, m.d))}` : ''}`, p, { a: m.a, d: m.d, wert: m.s });
  return [m.a, m.d];
}

export function aiFortify(p: number) {
  if (aiGather(p)) return;
  const G = S.G!, P = S.P!, own = terrOf(p), threat = (t: number) => P.adj[t]!.filter((v) => G.owner[v] !== p).reduce((s, v) => s + G.armies[v]!, 0);
  const inner = own.filter((t) => G.armies[t]! > 1 && threat(t) === 0).sort((a, b) => G.armies[b]! - G.armies[a]!);
  for (const t of inner) {
    const R = [...reach(t, p)].filter((v) => threat(v) > 0);
    if (!R.length) continue;
    R.sort((a, b) => threat(b) - G.armies[b]! - (threat(a) - G.armies[a]!));
    const v = G.armies[t]! - 1, to = R[0]!;
    G.armies[t] = 1;
    G.armies[to]! += v;
    G.sel = t;
    G.tgt = to;
    rec({ type: 'fort', a: t, d: to, n: v });
    if (G.battle) repMove(p, t, to, v);
    logOrt(`${G.players[p]!.name} verlegt ${v} nach ${P.T[to]!.name}`, [to], false);
    return;
  }
}

/** Kronenfeldzug: den größten erreichbaren Stapel zum Durchbruchsgebiet verlegen. */
function aiGather(p: number) {
  const G = S.G!, P = S.P!, front = aiFront(p);
  if (front < 0) return false;
  const src = terrOf(p)
    .filter((t) => t !== front && G.armies[t]! > 1 && !P.adj[t]!.some((v) => G.owner[v] === ME) && reach(t, p).has(front))
    .sort((a, b) => G.armies[b]! - G.armies[a]!)[0];
  if (src === undefined) return false;
  const v = G.armies[src]! - 1;
  G.armies[src] = 1;
  G.armies[front]! += v;
  G.sel = src;
  G.tgt = front;
  rec({ type: 'fort', a: src, d: front, n: v });
  repMove(p, src, front, v);
  logOrt(`${G.players[p]!.name} verlegt ${v} nach ${P.T[front]!.name}`, [front], false);
  return true;
}

export async function aiTurn() {
  const G = S.G!, P = S.P!, tok = G.tok, p = G.cur, pl = G.players[p]!, ms = [1500, 950, 450][opt.speed]!;
  const ok = () => !!S.G && S.G.tok === tok && !S.G.over, zz = (t: number) => (S.G && S.G.fast ? Promise.resolve() : sleep(t));
  G.busy = true;
  redraw();
  bus.dock();
  await sleep(0);
  if (!ok()) return;
  await zz(ms);
  if (!ok()) return;
  const fac = isFaction(p), boss = !!G.battle && G.battle.boss === p;
  /** Einen Angriff (oder Marsch des Kriegsherrn) ausführen; false, wenn der Zug damit endet. */
  const strike = async (mv: [number, number]) => {
    G.sel = mv[0];
    G.tgt = mv[1];
    redraw();
    bus.dock();
    await zz(ms);
    if (!ok()) return false;
    let won = false, i = 0;
    if (G.owner[mv[1]] === p) {
      // Kriegsherr zieht durch eigenes Gebiet weiter
      const v = G.armies[mv[0]]! - bleibt(mv[0]);
      G.armies[mv[0]]! -= v;
      G.armies[mv[1]]! += v;
      rec({ type: 'fort', a: mv[0], d: mv[1], n: v });
      repMove(p, mv[0], mv[1], v);
      logOrt(`${pl.name} marschiert nach ${P.T[mv[1]]!.name}`, [mv[1]], false);
      redraw();
      bus.dock();
      await zz(ms);
      return ok();
    }
    if (!attackable(mv[1])) return false;
    if (fac && G.owner[mv[1]] === ME) log(`${pl.name} greift ${P.T[mv[1]]!.name} mit ${G.armies[mv[0]]! - 1} Armeen an`, false);
    // Rückt der Boss aus dem Thron aus, bleibt die Besatzung zurück
    const rest = boss ? bleibt(mv[0]) : 1;
    while (G.armies[mv[0]]! > rest && !won) {
      won = await animRoll(mv[0], mv[1], i < 3 ? Math.round(ms * 0.9) : Math.round(ms * 0.45));
      i++;
      redraw();
      bus.dock();
      if (!ok()) return false;
      if (won || G.over) break;
      await zz(i < 3 ? ms * 0.4 : ms * 0.15);
      if (fac ? siegChance(mv[0], mv[1]) < AI_ABBRUCH_UNTER : !boss && G.armies[mv[0]]! < 3 && G.armies[mv[1]]! >= G.armies[mv[0]]!) break;
    }
    bus.hideDice(won ? 1400 : 2000);
    if (won && G.move) {
      const m = G.move, danger = P.adj[m.a]!.some((v) => G.owner[v] !== p);
      if (boss) m.max = Math.max(1, G.armies[m.a]! - rest), (m.min = Math.min(m.min, m.max));
      applyMove(boss ? m.max : danger ? Math.max(m.min, Math.ceil(m.max * 0.6)) : m.max);
    } else if (!won) logOrt(`${pl.name} scheitert an ${P.T[mv[1]]!.name}`, [mv[1]]);
    redraw();
    bus.dock();
    if (G.over) return false;
    await zz(ms);
    return ok();
  };
  /** Angreifen, solange es sich lohnt; false, wenn die Partie dabei endet oder abgebrochen wird. */
  const attacks = async () => {
    for (let it = 0; it < (boss ? 1 : 60); it++) {
      const mv = boss ? bossMove() : aiAttackPick(p);
      if (!mv || !(await strike(mv))) break;
    }
    return ok();
  };
  // Fraktionen greifen zuerst an und verstärken danach: jeder Angriff kommt aus einem Stapel, den du in deinem Zug gesehen hast
  if (fac && G.phase !== 'fortify') {
    G.phase = 'attack';
    if (!(await attacks())) return;
    G.phase = 'reinforce';
  }
  if (G.phase === 'reinforce') {
    while (findSet(pl.cards) && (pl.cards.length >= 4 || Math.random() < 0.5)) trade(p);
    const t = aiReinforceTarget(p);
    bus.follow(t);
    rec({ type: 'rein', t, n: G.left });
    bus.fx({ type: 'txt', t, tx: '+' + G.left, col: PCOL[p]!, dur: 1300 });
    bus.pop(t);
    G.armies[t]! += G.left;
    if (G.battle) repPlace(p, t, G.left);
    logOrt(`${pl.name} verstärkt ${P.T[t]!.name} (+${G.left})`, [t], false);
    G.left = 0;
    G.sel = t;
    G.phase = fac ? 'fortify' : 'attack';
    redraw();
    bus.dock();
    await zz(ms * 1.5);
    if (!ok()) return;
  }
  if (G.phase === 'attack') {
    if (!(await attacks())) return;
    G.phase = 'fortify';
  }
  if (G.phase === 'fortify') {
    if (!boss) aiFortify(p);
    if (boss) announceBoss();
    redraw();
    bus.dock();
    await zz(ms);
    if (!ok()) return;
  }
  G.busy = false;
  G.sel = G.tgt = -1;
  endTurn();
}
