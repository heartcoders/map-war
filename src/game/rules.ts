import { bus, redraw } from '../bus.ts';
import { PCOL } from '../look.ts';
import { S, alive, flags, opt, regMembers, setup } from '../state.ts';
import { clamp, reduced, shuffle, sleep } from '../util.ts';
import type { Ev, Game, Roll } from '../types.ts';
import { aiTurn } from './ai.ts';
import { gesehen, nebel, onBossVerlust } from '../run/boss.ts';
import { ME, ambushed, battleIncome, defDice, keepsAlive, modRoll, moveDepth, onBeginTurn, onConquer, onEndTurn, onRound, placeTap, preAttack, skipTurn, onArmies, onLog, infoTipp, infoZu } from '../run/battle.ts';
import { karawaneZieht, waehleKarawane } from '../run/missionen.ts';
import { rep, repMove, repPlace, repRoll } from '../run/report.ts';

/* ---------- Spielregeln ---------- */

const g = (): Game => S.G!;
export const terrOf = (p: number) => alive().filter((t) => g().owner[t] === p);
export const armiesOf = (p: number) => terrOf(p).reduce((s, t) => s + g().armies[t]!, 0);

export function income(p: number) {
  const bi = battleIncome(p);
  if (bi !== null) return bi;
  const G = g(), own = terrOf(p);
  let v = Math.max(3, Math.floor(own.length / 3));
  S.P!.R.forEach((r, i) => {
    const m = regMembers(i);
    if (m.length && m.every((t) => G.owner[t] === p)) v += r.bonus;
  });
  return v;
}

/** Kartensorten: 0 Fußvolk, 1 Reiter, 2 Geschütz, 3 Joker */
export const tradeVal = (i: number) => [4, 6, 8, 10, 12, 15][i] ?? 15 + 5 * (i - 5);

export function findSet(cs: number[]) {
  let best: number[] | null = null, bj = 9;
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++)
      for (let k = j + 1; k < cs.length; k++) {
        const s = [cs[i]!, cs[j]!, cs[k]!], J = s.filter((x) => x === 3).length, o = s.filter((x) => x !== 3);
        const ok = J > 0 || (o[0] === o[1] && o[1] === o[2]) || (o[0] !== o[1] && o[1] !== o[2] && o[0] !== o[2]);
        if (ok && J < bj) {
          bj = J;
          best = [i, j, k];
        }
      }
  return best;
}

export function trade(p: number) {
  const G = g(), pl = G.players[p]!, s = findSet(pl.cards);
  if (!s) return 0;
  const v = tradeVal(G.trades++);
  s.sort((a, b) => b - a).forEach((i) => G.deck.unshift(pl.cards.splice(i, 1)[0]!));
  G.left += v;
  log(`${pl.name} tauscht Karten gegen ${v} Armeen`);
  return v;
}

/** Kurzes Log; rep = false, wenn das Analyse-Log dazu schon einen genaueren Eintrag hat. */
export function log(m: string, rep = true) {
  const G = g();
  G.log.unshift(m);
  G.log.length = Math.min(G.log.length, 6);
  if (G.battle) onLog(m, rep);
  if (!/ist am Zug/.test(m)) bus.feed(m);
}

/** Meldung zu Gebieten: Liegt eins davon im Nebel, steht sie nur im Analyse-Log. */
export function logOrt(m: string, orte: number[], bericht = true) {
  if (orte.every(gesehen)) log(m, bericht);
  else if (bericht) rep('meldung', m);
}

/** Darfst du dieses Ereignis sehen? Angriffe auf dich immer, sonst nichts aus dem Nebel. */
const sichtbar = (e: Ev) => !nebel() || e.p === ME || e.q === ME || [e.t, e.a, e.d].every((t) => t == null || gesehen(t));

export function evText(e: Ev) {
  const G = g(), n = G.players[e.p]!.name, T = S.P!.T;
  if (e.type === 'rein') return `${n} verstärkt ${T[e.t!]!.name} um ${e.n}`;
  if (e.type === 'fort') return `${n} verlegt ${e.n} nach ${T[e.d!]!.name}`;
  if (e.type === 'elim') return `${G.players[e.q!]!.name} ist ausgeschieden`;
  return e.won ? `${n} erobert ${T[e.d!]!.name}` : `${T[e.d!]!.name} wehrt ${n} ab`;
}

/** Siegwahrscheinlichkeit eines kompletten Angriffs (a Angreifer, d Verteidiger). */
const WP = new Map<number, number>();
export function winP(a: number, d: number): number {
  if (d <= 0) return 1;
  if (a <= 0) return 0;
  a = Math.min(a, 40);
  d = Math.min(d, 40);
  const k = a * 64 + d;
  let v = WP.get(k);
  if (v !== undefined) return v;
  if (a >= 3 && d >= 2) v = 0.3717 * winP(a, d - 2) + 0.2926 * winP(a - 2, d) + 0.3358 * winP(a - 1, d - 1);
  else if (a >= 3) v = 0.6597 * winP(a, d - 1) + 0.3403 * winP(a - 1, d);
  else if (a === 2 && d >= 2) v = 0.2276 * winP(a, d - 2) + 0.4483 * winP(a - 2, d) + 0.3241 * winP(a - 1, d - 1);
  else if (a === 2) v = 0.5787 * winP(a, d - 1) + 0.4213 * winP(a - 1, d);
  else if (d >= 2) v = 0.2546 * winP(a, d - 1) + 0.7454 * winP(a - 1, d);
  else v = 0.4167 * winP(a, d - 1) + 0.5833 * winP(a - 1, d);
  WP.set(k, v);
  return v;
}

/** Eigene Gebiete, die von s aus über eigene Gebiete erreichbar sind (höchstens depth Schritte weit). */
export function reach(s: number, p: number, depth = Infinity) {
  const G = g(), dist = new Map([[s, 0]]), q = [s];
  for (let h = 0; h < q.length; h++) {
    const a = q[h]!, da = dist.get(a)!;
    if (da >= depth) continue;
    for (const b of S.P!.adj[a]!)
      if (!dist.has(b) && G.owner[b] === p) {
        dist.set(b, da + 1);
        q.push(b);
      }
  }
  const seen = new Set(dist.keys());
  seen.delete(s);
  return seen;
}

export const DICE_STYLES = ['lack', 'holz', 'knochen', 'feuer', 'magie'] as const;

/** Anschlussstellen für die Würfelanzeige (3D oder 2D). */
export const diceHooks = {
  preload: () => {},
  /** Würfelt mit Physik; null, wenn 3D nicht verfügbar ist. werte wendet die Boni an, bevor die Sieger leuchten. */
  roll3D: null as null | ((a: number, d: number, dur: number, werte: (r: Roll) => Roll) => Promise<Roll | null>),
  show: null as null | ((r: Roll, an: string, dn: string, dur: number) => Promise<void>),
};

/** Leerer Spielstand für die angegebenen Spieler. */
export function blankGame(players: { name: string; ai: boolean }[]): Game {
  const n = S.P!.T.length;
  return {
    players: players.map((p, i) => ({ name: p.name || 'Spieler ' + (i + 1), ai: p.ai, alive: true, cards: [] })),
    owner: Array(n).fill(-1),
    armies: Array(n).fill(0),
    cur: 0,
    phase: 'reinforce',
    left: 0,
    conq: false,
    trades: 0,
    deck: [],
    sel: -1,
    tgt: -1,
    log: [],
    turn: 1,
    dice: null,
    move: null,
    step: 1,
    fv: 1,
    over: false,
    tok: Date.now() % 1e6,
    busy: false,
    anim: false,
    hist: [],
    turnStart: 0,
    recap: [],
    recapN: 0,
    showRecap: false,
  };
}

export function newGame() {
  const P = S.P!, ids = shuffle(alive()), np = setup.players.length;
  if (ids.length < np * 2) {
    bus.toast('Zu wenige Gebiete für so viele Spieler');
    return;
  }
  if (S.G) S.G.tok++;
  const G: Game = (S.G = blankGame(setup.players));
  G.deck = shuffle(ids.map((_, i) => i % 3).concat([3, 3]));
  ids.forEach((t, i) => {
    G.owner[t] = i % np;
    G.armies[t] = 1;
  });
  const base = ({ 2: 40, 3: 35, 4: 30, 5: 25, 6: 20 } as Record<number, number>)[np]!,
    total = Math.max(Math.ceil((base * ids.length) / 42), Math.ceil(ids.length / np) + 4);
  for (let p = 0; p < np; p++) {
    const own = terrOf(p), bord = own.filter((t) => P.adj[t]!.some((v) => G.owner[v] !== p)), pool = own.concat(bord, bord);
    let left = total - own.length;
    while (left-- > 0) G.armies[pool[(Math.random() * pool.length) | 0]!]!++;
  }
  G.cur = (Math.random() * np) | 0;
  G.dsty = G.players.map((pl) => (pl.ai ? DICE_STYLES[(Math.random() * 5) | 0]! : null));
  if (opt.dice === 'table' && !reduced) diceHooks.preload();
  log('Das Spiel beginnt.');
  bus.fit();
  beginTurn();
}

export function beginTurn() {
  const G = g(), pl = G.players[G.cur]!;
  if (G.over) return;
  if (skipTurn(G.cur)) {
    endTurn();
    return;
  }
  onBeginTurn(G.cur);
  if (!pl.ai) G.fast = false;
  G.phase = 'reinforce';
  G.left = income(G.cur);
  G.conq = false;
  G.sel = G.tgt = -1;
  G.dice = null;
  G.move = null;
  G.turnStart = G.hist.length;
  if (!pl.ai) {
    G.recap = G.hist.slice(pl.seen || 0).filter((e) => e.p !== G.cur && sichtbar(e));
    G.recapN = G.recap.length;
    G.showRecap = G.recap.length > 0;
    pl.seen = G.hist.length;
  }
  log(`${pl.name} ist am Zug${pl.ai && nebel() ? '' : ` (+${G.left})`}`, false);
  if (pl.ai) {
    void aiTurn();
    return;
  }
  while (pl.cards.length >= 5 && findSet(pl.cards)) trade(G.cur);
  redraw();
  bus.dock();
  bus.save();
}

export function endTurn() {
  const G = g(), pl = G.players[G.cur]!;
  if (G.over) return;
  if (G.battle) onEndTurn(G.cur);
  else if (G.conq) pl.cards.push(G.deck.length ? G.deck.pop()! : (Math.random() * 3) | 0);
  const np = G.players.length;
  let n = G.cur, wrapped = false;
  do {
    n = (n + 1) % np;
    if (n === 0) {
      G.turn++;
      wrapped = true;
    }
  } while (!G.players[n]!.alive);
  G.cur = n;
  if (wrapped && onRound()) return;
  beginTurn();
}

/** Würfelzahl von Angreifer und Verteidiger. */
export function diceCount(a: number, d: number): [number, number] {
  const G = g(), an = ambushed(a, d) ? 1 : Math.min(3, G.armies[a]! - 1);
  return [an, Math.min(defDice(d), G.armies[d]!)];
}

export function rollDice(a: number, d: number): Roll {
  const [an, dn] = diceCount(a, d),
    r = (n: number) => Array.from({ length: n }, () => (1 + Math.random() * 6) | 0).sort((x, y) => y - x);
  const ad = r(an), dd = r(dn);
  let la = 0, ld = 0;
  for (let i = 0; i < Math.min(an, dn); i++) {
    if (ad[i]! > dd[i]!) ld++;
    else la++;
  }
  return { ad, dd, la, ld, an };
}

/** Ergebnis anwenden; true, wenn das Gebiet erobert wurde. */
export function applyRoll(a: number, d: number, r: Roll) {
  const G = g();
  if (r.la) {
    bus.fx({ type: 'txt', t: a, tx: '−' + r.la, col: '#ff8a7a', dur: 1100 });
    bus.pop(a);
  }
  if (r.ld) {
    bus.fx({ type: 'txt', t: d, tx: '−' + r.ld, col: '#ff8a7a', dur: 1100 });
    bus.pop(d);
  }
  if (G.battle) repRoll(a, d, r);
  G.armies[a]! -= r.la;
  G.armies[d]! -= r.ld;
  G.dice = r;
  recAtt(a, d, r.la, r.ld);
  if (G.battle && r.la && G.owner[a] === G.battle.boss && G.owner[d] === ME) onBossVerlust(r.la);
  if (G.armies[d]! <= 0) {
    conquer(a, d, r.an);
    return true;
  }
  return false;
}

export async function animRoll(a: number, d: number, dur: number) {
  const G = g();
  if (!G.fast && gesehen(a) && gesehen(d) && opt.dice === 'table' && !reduced && diceHooks.roll3D) {
    const tk = G.tok, da = () => !!S.G && S.G.tok === tk;
    // Einmal gewertet zählt der Wurf, auch wenn die Anzeige danach scheitert
    let fertig: Roll | null = null;
    const r3 = await diceHooks.roll3D(a, d, dur, (r) => (da() ? (fertig = modRoll(a, d, r)) : r));
    if (r3 || fertig) return da() ? applyRoll(a, d, (fertig ?? r3)!) : false;
  }
  const r = modRoll(a, d, rollDice(a, d));
  if (G.fast || !gesehen(a) || !gesehen(d) || !diceHooks.show) return applyRoll(a, d, r);
  const T = S.P!.T;
  await diceHooks.show(r, `${T[a]!.name} (${G.armies[a]})`, `${T[d]!.name} (${G.armies[d]})`, dur);
  return applyRoll(a, d, r);
}

export function rec(e: Omit<Ev, 'p'>) {
  const G = g();
  G.hist.push({ ...e, p: G.cur } as Ev);
}
const lastH = () => g().hist[g().hist.length - 1];

function recAtt(a: number, d: number, la: number, ld: number) {
  const G = g(), L = lastH();
  if (L && L.type === 'att' && L.p === G.cur && L.a === a && L.d === d && !L.won) {
    L.la! += la;
    L.ld! += ld;
  } else rec({ type: 'att', a, d, la, ld, won: false, q: G.owner[d] });
}

export function conquer(a: number, d: number, an: number) {
  const G = g(), op = G.owner[d]!, me = G.cur, LH = lastH();
  if (LH && LH.type === 'att' && LH.a === a && LH.d === d) LH.won = true;
  G.owner[d] = me;
  G.armies[d] = 0;
  G.conq = true;
  bus.pop(d);
  const max = G.armies[a]! - 1;
  G.move = { a, d, min: Math.min(an, max), max, v: max };
  logOrt(`${G.players[me]!.name} erobert ${S.P!.T[d]!.name}`, op === ME ? [] : [d], false);
  if (onConquer(d, me, a, op)) return;
  if (op >= 0 && !terrOf(op).length && !keepsAlive(op)) {
    const o = G.players[op]!;
    o.alive = false;
    G.players[me]!.cards.push(...o.cards);
    o.cards = [];
    rec({ type: 'elim', q: op });
    log(`${o.name} ist ausgeschieden`);
  }
  if (!G.battle && alive().every((t) => G.owner[t] === me)) {
    applyMove(G.move.max);
    G.over = true;
    G.phase = 'over';
    bus.save();
    bus.gameOver(me);
  }
}

export function applyMove(v: number) {
  const G = g(), m = G.move;
  if (!m) return;
  v = clamp(v, m.min, m.max);
  const LH = G.hist.slice().reverse().find((e) => e.type === 'att' && e.a === m.a && e.d === m.d);
  if (LH) LH.mv = v;
  G.armies[m.a]! -= v;
  G.armies[m.d]! += v;
  if (G.battle) repMove(G.cur, m.a, m.d, v, 'nachruecken');
  if (G.battle) karawaneZieht(m.a, m.d, v);
  G.move = null;
  G.tgt = -1;
  G.sel = G.armies[m.d]! > 1 ? m.d : G.armies[m.a]! > 1 ? m.a : -1;
}

export function fortify() {
  const G = g(), v = clamp(G.fv, 1, G.armies[G.sel]! - 1);
  infoZu();
  G.armies[G.sel]! -= v;
  G.armies[G.tgt]! += v;
  rec({ type: 'fort', a: G.sel, d: G.tgt, n: v });
  if (G.battle) repMove(G.cur, G.sel, G.tgt, v);
  onArmies(G.tgt);
  karawaneZieht(G.sel, G.tgt, v);
  log(`${G.players[G.cur]!.name} verlegt ${v} nach ${S.P!.T[G.tgt]!.name}`, false);
  if (G.battle && --G.battle.moves > 0) {
    G.sel = G.tgt = -1;
    bus.toast(`Du darfst noch ${G.battle.moves > 1 ? `${G.battle.moves}-mal` : 'einmal'} verschieben`);
    redraw();
    bus.dock();
    bus.save();
    return;
  }
  endTurn();
}

/** Spieler, aus dessen Sicht angezeigt wird (bei KI-Zügen der erste Mensch). */
export function viewer() {
  const G = S.G;
  if (!G) return -1;
  if (!G.players[G.cur]!.ai) return G.cur;
  const h = G.players.findIndex((p) => !p.ai && p.alive);
  return h >= 0 ? h : G.cur;
}

/** Gebiete, die gerade als Ziel leuchten. */
export function targetSet() {
  const s = new Set<number>(), G = S.G;
  if (!G || G.sel < 0 || S.mode !== 'game') return s;
  const p = G.owner[G.sel]!;
  if (G.phase === 'attack') {
    for (const v of S.P!.adj[G.sel]!) if (G.owner[v] !== p) s.add(v);
  } else if (G.phase === 'fortify' && !G.players[G.cur]!.ai) for (const v of reach(G.sel, p, moveDepth(p))) s.add(v);
  return s;
}

/** Tipp auf ein Gebiet während der Partie. */
export function gTap(t: number) {
  const G = S.G;
  if (!G || G.over || G.busy || G.anim) return;
  const p = G.cur, P = S.P!;
  if (G.players[p]!.ai || G.move) return;
  if (G.battle) infoTipp(t);
  if (G.battle && placeTap(t)) {
    redraw();
    bus.dock();
    bus.save();
    return;
  }
  if (G.phase === 'reinforce') {
    if (t >= 0 && G.owner[t] === p) {
      const n = G.step === 'all' ? G.left : Math.min(G.left, G.step);
      G.armies[t]! += n;
      G.left -= n;
      bus.fx({ type: 'txt', t, tx: '+' + n, col: '#ffffff', dur: 800 });
      bus.pop(t);
      if (G.battle) repPlace(p, t, n);
      onArmies(t);
      const L = lastH();
      if (L && L.type === 'rein' && L.p === p && L.t === t) L.n! += n;
      else rec({ type: 'rein', t, n });
      G.sel = t;
      if (G.left <= 0) {
        G.phase = 'attack';
        G.sel = -1;
        G.showRecap = false;
      }
    } else if (t >= 0 && !S.info.offen) bus.toast('Nur eigene Gebiete verstärken');
  } else if (G.phase === 'attack') {
    G.dice = null;
    if (t < 0) G.sel = G.tgt = -1;
    else if (G.owner[t] === p) {
      if (G.armies[t]! > 1) {
        G.sel = t;
        G.tgt = -1;
      } else bus.toast('Zum Angreifen braucht ein Gebiet mindestens 2 Armeen');
    } else if (G.sel >= 0 && P.adj[G.sel]!.includes(t)) G.tgt = t;
    else bus.toast(G.sel < 0 ? 'Wähle zuerst ein eigenes Gebiet' : 'Dieses Gebiet grenzt nicht an');
  } else if (G.phase === 'fortify') {
    if (t < 0 || G.owner[t] !== p) G.sel = G.tgt = -1;
    else if (G.sel >= 0 && t !== G.sel && reach(G.sel, p, moveDepth(p)).has(t)) {
      G.tgt = t;
      G.fv = G.armies[G.sel]! - 1;
      waehleKarawane(G.sel, t);
    } else if (G.armies[t]! > 1) {
      G.sel = t;
      G.tgt = -1;
    } else bus.toast('Hier gibt es nichts zu verschieben');
  }
  redraw();
  bus.dock();
  bus.save();
}

export async function humanAttack(blitz: boolean) {
  const G = S.G;
  if (!G || G.anim || G.sel < 0 || G.tgt < 0 || G.armies[G.sel]! < 2) return;
  const tok = G.tok, a = G.sel, d = G.tgt;
  infoZu();
  G.anim = true;
  preAttack(a, d);
  bus.dock();
  let i = 0, won = false;
  while (G.armies[a]! > 1 && !won) {
    won = await animRoll(a, d, blitz && i >= 2 ? 450 : 950);
    i++;
    redraw();
    bus.dock();
    if (!S.G || S.G.tok !== tok) return;
    if (!blitz || G.over) break;
    await sleep(won ? 0 : 220);
  }
  G.anim = false;
  if (!won && G.armies[a]! < 2) {
    G.sel = G.tgt = -1;
    bus.toast(blitz ? 'Blitzangriff gescheitert' : 'Angriff gescheitert');
  }
  bus.hideDice(won ? 1600 : 2600);
  redraw();
  bus.dock();
  bus.save();
}

/** Rückblick: Züge der Gegner seit dem letzten eigenen Zug nachspielen. */
export async function replay() {
  const G = S.G;
  if (!G || !G.recap) return;
  const tok = G.tok, turn = G.turnStart;
  G.showRecap = true;
  for (let n = 0; n <= G.recap.length; n++) {
    if (!S.G || S.G.tok !== tok || S.G.turnStart !== turn) return;
    G.recapN = n;
    const e = G.recap[n - 1];
    if (e) bus.feed(evText(e));
    if (e && e.d != null) bus.follow(e.d);
    else if (e && e.t != null) bus.follow(e.t);
    flags.dirty = true;
    bus.dock();
    await sleep(n ? 750 : 250);
  }
}

/** Liste der Pfeile, die gerade gezeigt werden. */
export function arrowList(): Ev[] {
  const G = g(), pl = G.players[G.cur]!;
  if (pl.ai || G.busy) return G.hist.slice(G.turnStart || 0).filter(sichtbar);
  if (G.showRecap && G.recap) return G.recap.slice(0, G.recapN);
  return [];
}

export const playerColor = (p: number) => PCOL[p] || '#888888';
