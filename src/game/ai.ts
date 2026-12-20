import { bus, redraw } from '../bus.ts';
import { PCOL } from '../skins.ts';
import { S, opt, regMembers } from '../state.ts';
import { sleep } from '../util.ts';
import { animRoll, applyMove, endTurn, findSet, log, reach, rec, terrOf, trade } from './rules.ts';
import { attackable, bossStep } from '../run/battle.ts';

/* ---------- Computer-Gegner ---------- */

/** Wie sehr will Spieler p die Region des Gebiets e? */
function regWant(e: number, p: number) {
  const G = S.G!, P = S.P!, r = P.T[e]!.region, m = regMembers(r);
  if (!m.length) return 0;
  const own = m.filter((t) => G.owner[t] === p).length;
  return own / m.length + (P.R[r]?.bonus || 0) * 0.04 - (m.length > 12 ? 0.2 : 0);
}

export function aiReinforceTarget(p: number) {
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

export function aiAttackPick(p: number): [number, number] | null {
  const G = S.G!, P = S.P!;
  let best: [number, number] | null = null, bs = -1e9;
  for (const t of terrOf(p)) {
    if (G.armies[t]! < 2) continue;
    for (const e of P.adj[t]!) {
      if (G.owner[e] === p || !attackable(e)) continue;
      const a = G.armies[t]! - 1, d = G.armies[e]!, ratio = a / d;
      if (!(ratio >= 1.3 || (a >= 3 && ratio >= 1.05))) continue;
      const s = ratio + regWant(e, p) * 2 + (terrOf(G.owner[e]!).length <= 2 ? 1.5 : 0);
      if (s > bs) {
        bs = s;
        best = [t, e];
      }
    }
  }
  return best;
}

export function aiFortify(p: number) {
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
    log(`${G.players[p]!.name} verlegt ${v} nach ${P.T[to]!.name}`);
    return;
  }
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
  if (G.phase === 'reinforce') {
    while (findSet(pl.cards) && (pl.cards.length >= 4 || Math.random() < 0.5)) trade(p);
    const t = aiReinforceTarget(p);
    bus.follow(t);
    rec({ type: 'rein', t, n: G.left });
    bus.fx({ type: 'txt', t, tx: '+' + G.left, col: PCOL()[p]!, dur: 1300 });
    bus.pop(t);
    G.armies[t]! += G.left;
    log(`${pl.name} verstärkt ${P.T[t]!.name} (+${G.left})`);
    G.left = 0;
    G.sel = t;
    G.phase = 'attack';
    redraw();
    bus.dock();
    await zz(ms * 1.5);
    if (!ok()) return;
  }
  if (G.phase === 'attack') {
    const boss = G.battle && G.battle.boss === p;
    for (let it = 0; it < (boss ? 1 : 60); it++) {
      const mv = boss ? bossStep() : aiAttackPick(p);
      if (!mv) break;
      G.sel = mv[0];
      G.tgt = mv[1];
      bus.follow(mv[1]);
      redraw();
      bus.dock();
      await zz(ms);
      if (!ok()) return;
      let won = false, i = 0;
      if (G.owner[mv[1]] === p) {
        // Kriegsherr zieht durch eigenes Gebiet weiter
        const v = G.armies[mv[0]]! - 1;
        G.armies[mv[0]] = 1;
        G.armies[mv[1]]! += v;
        rec({ type: 'fort', a: mv[0], d: mv[1], n: v });
        log(`${pl.name} marschiert nach ${P.T[mv[1]]!.name}`);
        redraw();
        bus.dock();
        await zz(ms);
        if (!ok()) return;
        continue;
      }
      if (!attackable(mv[1])) break;
      while (G.armies[mv[0]]! > 1 && !won) {
        won = await animRoll(mv[0], mv[1], i < 3 ? Math.round(ms * 0.9) : Math.round(ms * 0.45));
        i++;
        redraw();
        bus.dock();
        if (!ok()) return;
        if (won || G.over) break;
        await zz(i < 3 ? ms * 0.4 : ms * 0.15);
        if (!boss && G.armies[mv[0]]! < 3 && G.armies[mv[1]]! >= G.armies[mv[0]]!) break;
      }
      bus.hideDice(won ? 1400 : 2000);
      if (won && G.move) {
        const m = G.move, danger = P.adj[m.a]!.some((v) => G.owner[v] !== p);
        applyMove(boss ? m.max : danger ? Math.max(m.min, Math.ceil(m.max * 0.6)) : m.max);
      } else if (!won) log(`${pl.name} scheitert an ${P.T[mv[1]]!.name}`);
      redraw();
      bus.dock();
      if (G.over) return;
      await zz(ms);
      if (!ok()) return;
    }
    G.phase = 'fortify';
  }
  if (G.phase === 'fortify') {
    if (!G.battle || G.battle.boss !== p) aiFortify(p);
    redraw();
    bus.dock();
    await zz(ms);
    if (!ok()) return;
  }
  G.busy = false;
  G.sel = G.tgt = -1;
  endTurn();
}
