import { bus, redraw } from '../bus.ts';
import { PCOL } from '../look.ts';
import { S, opt, regMembers } from '../state.ts';
import { clamp, sleep } from '../util.ts';
import { animRoll, applyMove, endTurn, findSet, log, logOrt, reach, rec, terrOf, trade } from './rules.ts';
import { announceBoss, bleibt, bossMove, gesehen, istThron } from '../run/boss.ts';
import { ME, angriffAb, attackable, belagert, draengt, inGrace, isFaction, moveDepth, siegChance, worthIt, zugLimit } from '../run/battle.ts';
import { dec, rep, repMove, repPlace, who } from '../run/report.ts';
import { sturmZiel, zielGarnison, zielLust } from '../run/missionen.ts';
import { prozent } from '../run/ereignisse.ts';
import { relicTier } from '../run/run.ts';
import { AI_ABBRUCH_UNTER, AI_BLOCK_AB, AI_CAPITAL_BIAS, AI_CAPITAL_LUST, AI_GARNISON, AI_HAUPT_ANTEIL, AI_STAPEL_AB, AI_UEBERMACHT, AI_ZIEL_STREUUNG, SIEGE_LUST } from '../run/data.ts';

/* ---------- Computer-Gegner ---------- */

/** Wie sehr will Spieler p die Region des Gebiets e? */
function regWant(e: number, p: number) {
  const G = S.G!, P = S.P!, r = P.T[e]!.region, m = regMembers(r);
  if (!m.length) return 0;
  const own = m.filter((t) => G.owner[t] === p).length;
  return own / m.length + (P.R[r]?.bonus || 0) * 0.04 - (m.length > 12 ? 0.2 : 0);
}

/* ---------- Fraktionen im Kronenfeldzug halten ihr Land ---------- */

/** Stapel neben t, die p gefährlich werden: deine und die anderer Fraktionen. Der Boss zählt nicht, er zieht ohnehin zu deiner Hauptstadt. */
const stapelNebenan = (t: number, p: number) => S.P!.adj[t]!.filter((v) => S.G!.owner[v] !== p && (S.G!.owner[v] === ME || isFaction(S.G!.owner[v]!)) && S.G!.armies[v]! >= AI_STAPEL_AB);
/** So viele Armeen lässt p beim Abziehen in t zurück, in Gebieten, auf die es bei der Mission ankommt, mehr */
export const garnison = (t: number, p: number) => Math.max(zielGarnison(t, p), isFaction(p) && stapelNebenan(t, p).length ? AI_GARNISON : 1);
/** Hauptstadtsturm: die markierte Hauptstadt, wenn p sie hält, sonst -1. Sie wird aufgefüllt, aus ihr greift p nur an, wenn sonst nichts mehr p gehört. */
const kern = (p: number) => (isFaction(p) && S.G!.owner[sturmZiel()] === p ? sturmZiel() : -1);

/** f berechnen, als stünden k Armeen mehr auf t */
function mitArmeen<T>(t: number, k: number, f: () => T): T {
  const G = S.G!, n = G.armies[t]!;
  G.armies[t] = n + k;
  try {
    return f();
  } finally {
    G.armies[t] = n;
  }
}
/** Beste Siegchance eines Stapels nebenan gegen t mit k Armeen mehr; nur = dich: nur deine Stapel, die weit größer sind */
const gefahr = (t: number, p: number, k = 0, nurDu = false) =>
  mitArmeen(t, k, () => Math.max(0, ...stapelNebenan(t, p).filter((v) => !nurDu || (S.G!.owner[v] === ME && S.G!.armies[v]! >= AI_UEBERMACHT * S.G!.armies[t]!)).map((v) => siegChance(v, t))));
/** Ist t gegen einen übermächtigen Stapel von dir auch mit k Armeen mehr nicht zu halten? */
const verloren = (t: number, p: number, k = 0) => gefahr(t, p, k, true) >= AI_BLOCK_AB;
/** Lohnt sich von t aus mit k Armeen mehr ein Angriff auf deine Hauptstadt? Dann bleibt der Stapel dafür stehen. */
const willHauptstadt = (t: number, k = 0) => {
  const c = S.G!.battle!.capital;
  return S.G!.owner[c] === ME && S.P!.adj[t]!.includes(c) && attackable(c) && mitArmeen(t, k, () => siegChance(t, c)) >= angriffAb(S.G!.owner[t]!, c);
};

/** Wenigste Armeen (1 bis max), mit denen t den Stapeln nebenan eher standhält als nicht, 0, wenn auch max nicht reicht. Halbiert die Spanne, weil die Chance bei Riesenstapeln teuer zu berechnen ist. */
function bedarf(t: number, p: number, max: number) {
  const faellt = (k: number) => gefahr(t, p, k) >= AI_BLOCK_AB;
  if (max < 1 || faellt(max)) return 0;
  let zuWenig = 0, k = max;
  while (k - zuWenig > 1) {
    const m = (zuWenig + k) >> 1;
    if (faellt(m)) zuWenig = m;
    else k = m;
  }
  return k;
}

/** Gebiet, in dem p deinem übermächtigen Stapel den Weg versperren kann, und die Armeen dafür (höchstens max); am liebsten dort, wo am meisten eigenes Land dahinter liegt */
function sperre(p: number, max: number): { t: number; k: number } | null {
  const G = S.G!, P = S.P!;
  return terrOf(p)
    .filter((t) => verloren(t, p))
    .map((t) => ({ t, k: bedarf(t, p, max), w: P.adj[t]!.filter((v) => G.owner[v] === p).length }))
    .filter((x) => x.k)
    .sort((x, y) => y.w - x.w || x.k - y.k)[0] ?? null;
}

/**
 * n Armeen Nachschub verteilen. Fraktionen im Kronenfeldzug: erst die Besatzung einer markierten Hauptstadt auffüllen, dann höchstens AI_HAUPT_ANTEIL an den Hauptstapel (oder erst an eine Sperre),
 * der Rest füllt bedrohte Grenzen auf AI_GARNISON auf und geht dann dorthin, wo er am meisten hilft. Alle anderen: alles auf ein Gebiet.
 */
export function aiVerteilung(p: number, n: number): [number, number][] {
  const G = S.G!, P = S.P!, own = terrOf(p);
  if (!isFaction(p) || own.length < 2 || n < 2) return [[aiReinforceTarget(p), n]];
  const plus = new Map<number, number>(), haupt = Math.max(1, Math.round(n * AI_HAUPT_ANTEIL)), gib = (t: number, k: number) => {
    if (k > 0) plus.set(t, (plus.get(t) ?? 0) + k), (G.armies[t]! += k), (n -= k);
  };
  const vor = G.armies.slice(), k0 = kern(p), voll = k0 < 0 ? 0 : clamp(zielGarnison(k0, p) - G.armies[k0]!, 0, haupt);
  gib(k0, voll);
  const sp = sperre(p, haupt - voll);
  if (sp) {
    rep('ki', `${who(p)} versperrt den Weg in ${P.T[sp.t]!.name} mit +${sp.k}`, p, { t: sp.t, n: sp.k });
    gib(sp.t, sp.k);
  }
  const mehr = haupt - voll - (sp?.k ?? 0), front = mehr ? aiReinforceTarget(p, mehr) : (sp?.t ?? k0);
  gib(front, mehr);
  const grenze = own.filter((t) => t !== front && t !== k0 && t !== sp?.t && P.adj[t]!.some((v) => G.owner[v] !== p)), staerke = (t: number) => Math.max(0, ...stapelNebenan(t, p).map((v) => G.armies[v]!));
  for (const t of grenze.filter(staerke).sort((x, y) => staerke(y) - staerke(x))) gib(t, Math.min(n, Math.max(AI_GARNISON, zielGarnison(t, p)) - G.armies[t]!));
  if (n > 0) {
    // Der Rest dorthin, wo er die Gefahr am stärksten senkt; droht nirgends etwas, an die schwächste Grenze; ohne weitere Grenze bleibt er beim Hauptstapel
    const hilft = grenze.map((t) => ({ t, v: staerke(t) ? gefahr(t, p) - gefahr(t, p, n) : 0 })).sort((x, y) => y.v - x.v || G.armies[x.t]! - G.armies[y.t]!)[0];
    gib(hilft?.t ?? front, n);
  }
  G.armies = vor;
  return [...plus];
}

/** Deinem übermächtigen Stapel mit der Verschiebung den Weg versperren: Armeen aus dem größten Gebiet, die dafür reichen, ohne es selbst zu verlieren */
function aiVersperren(p: number) {
  if (!isFaction(p)) return false;
  const G = S.G!, front = aiFront(p), frei = (t: number) => (willHauptstadt(t) ? 0 : G.armies[t]! - garnison(t, p)), quellen = terrOf(p).filter((t) => frei(t) > 0).sort((x, y) => +(x === front) - +(y === front) || frei(y) - frei(x));
  if (!quellen.length) return false;
  const sp = sperre(p, Math.max(...quellen.map(frei)));
  for (const a of sp ? quellen : []) {
    if (a === sp!.t || frei(a) < sp!.k || !reach(a, p, moveDepth(p)).has(sp!.t) || (!verloren(a, p) && verloren(a, p, -sp!.k))) continue;
    rep('ki', `${who(p)} versperrt den Weg in ${S.P!.T[sp!.t]!.name} mit ${sp!.k} aus ${S.P!.T[a]!.name}`, p, { t: sp!.t, n: sp!.k });
    verlege(p, a, sp!.t, sp!.k);
    return true;
  }
  return false;
}

/** v Armeen von a nach d verlegen, mit Pfeil und Log */
function verlege(p: number, a: number, d: number, v: number) {
  const G = S.G!;
  G.armies[a]! -= v;
  G.armies[d]! += v;
  G.sel = a;
  G.tgt = d;
  rec({ type: 'fort', a, d, n: v });
  if (G.battle) repMove(p, a, d, v);
  logOrt(`${G.players[p]!.name} verlegt ${v} nach ${S.P!.T[d]!.name}`, [d], false);
}

/**
 * Kronenfeldzug: Durchbruch statt Verteilen. Das eigene Gebiet an deiner Grenze, wo die Übermacht
 * am größten ist; Gebiete neben deiner Hauptstadt haben Vorrang.
 * Gebiete, die ein übermächtiger Stapel von dir auch mit k Armeen mehr überrennt, kommen nur infrage, wenn es sonst keins gibt. -1, wenn es keine Grenze zu dir gibt.
 */
export const aiFront = (p: number) => frontPick(p).t;
/** Belagerung: die Hauptstadt zieht alle Fraktionen noch stärker an */
const siegeLust = () => (belagert() ? SIEGE_LUST : 0);
/** Durchbruchsgebiet mit Ziel und Wertung, wenn dort k Armeen dazukommen */
function frontPick(p: number, k = 0) {
  const G = S.G!, P = S.P!, B = G.battle;
  if (!B || !isFaction(p)) return { t: -1, e: -1, s: 0 };
  let best = -1, to = -1, bs = -1e9;
  const amDu = terrOf(p).filter((t) => t !== kern(p) && P.adj[t]!.some((v) => G.owner[v] === ME)), sicher = amDu.filter((t) => !verloren(t, p, k) || willHauptstadt(t, k));
  for (const t of sicher.length ? sicher : amDu)
    for (const e of P.adj[t]!) {
      if (G.owner[e] !== ME) continue;
      const s = G.armies[t]! - G.armies[e]! + (P.adj[B.capital]!.includes(t) ? AI_CAPITAL_BIAS + siegeLust() : 0) + zielLust(e, p) + Math.random() * 0.3;
      if (s > bs) {
        bs = s;
        best = t;
        to = e;
      }
    }
  return { t: best, e: to, s: bs };
}

export function aiReinforceTarget(p: number, k = 0) {
  const { t: front, e: to, s: val } = frontPick(p, k);
  if (front >= 0) {
    const G = S.G!, T = S.P!.T;
    rep('ki', `${who(p)} Durchbruch: ${T[front]!.name} ${G.armies[front]} → Ziel ${T[to]!.name}${to === G.battle!.capital ? ' (Hauptstadt)' : ''} ${G.armies[to]}, Wert ${dec(val)}`, p, { a: front, d: to, wert: val });
    return front;
  }
  const G = S.G!, P = S.P!, alle = terrOf(p), own = alle.length > 1 ? alle.filter((t) => t !== kern(p)) : alle;
  let best = own[0]!, bs = -1e9;
  for (const t of own)
    for (const e of P.adj[t]!) {
      if (G.owner[e] === p) continue;
      const s = (G.armies[t]! - G.armies[e]!) * 0.25 + regWant(e, p) * 4 + zielLust(e, p) + Math.random() * 0.3;
      if (s > bs) {
        bs = s;
        best = t;
      }
    }
  return best;
}

/** Lohnende Angriffe von p, der beste zuerst. Fraktionen urteilen nach der echten Siegchance, die letzte wagt nach ruhigen Runden mehr; lohnt sich nichts, sammeln sie Armeen. Der Thron eines Bosses gehört dir: ihn greifen sie nie an. Im Kronenfeldzug zieht deine Hauptstadt Fraktionen an, in der Schonrunde lassen sie dich in Ruhe. */
export function attackTargets(p: number) {
  const G = S.G!, P = S.P!, fac = isFaction(p), out: { a: number; d: number; s: number }[] = [];
  const own = terrOf(p), k0 = kern(p);
  for (const t of own) {
    if (G.armies[t]! < 2 || (t === k0 && own.length > 1)) continue;
    for (const e of P.adj[t]!) {
      if (G.owner[e] === p || (fac && (inGrace(e) || istThron(e) || !!G.battle!.orte?.includes(e))) || !attackable(e)) continue;
      const a = G.armies[t]! - 1, d = G.armies[e]!;
      // Letztes Gebiet ist die markierte Hauptstadt: nur mit dem, was über der Besatzung steht
      if (t === k0 && G.armies[t]! - garnison(t, p) <= d) continue;
      if (fac ? siegChance(t, e) < angriffAb(p, e) : !worthIt(a, d)) continue;
      out.push({ a: t, d: e, s: a / d + regWant(e, p) * 2 + (terrOf(G.owner[e]!).length <= 2 ? 1.5 : 0) + (fac && e === G.battle!.capital && G.owner[e] === ME ? AI_CAPITAL_LUST + siegeLust() : 0) + zielLust(e, p) });
    }
  }
  // Die letzte Fraktion drängt: Kann sie dich angreifen, lässt sie Freie Lande liegen
  const dich = out.some((x) => G.owner[x.d] === ME) && draengt(p);
  return (dich ? out.filter((x) => G.owner[x.d] !== G.battle!.neutral) : out).sort((x, y) => y.s - x.s);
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
  if (aiVersperren(p) || aiGather(p)) return;
  const G = S.G!, P = S.P!, own = terrOf(p), threat = (t: number) => P.adj[t]!.filter((v) => G.owner[v] !== p).reduce((s, v) => s + G.armies[v]!, 0);
  const bleibt = (t: number) => Math.max(1, zielGarnison(t, p)), inner = own.filter((t) => G.armies[t]! > bleibt(t) && threat(t) === 0).sort((a, b) => G.armies[b]! - G.armies[a]!);
  for (const t of inner) {
    const R = [...reach(t, p, moveDepth(p))].filter((v) => threat(v) > 0);
    if (!R.length) continue;
    R.sort((a, b) => threat(b) - G.armies[b]! - (threat(a) - G.armies[a]!));
    verlege(p, t, R[0]!, G.armies[t]! - bleibt(t));
    return;
  }
}

/** Kronenfeldzug: den größten erreichbaren Stapel zum Durchbruchsgebiet verlegen. */
function aiGather(p: number) {
  const G = S.G!, P = S.P!, front = aiFront(p);
  if (front < 0) return false;
  const src = terrOf(p)
    .filter((t) => t !== front && G.armies[t]! > garnison(t, p) && !P.adj[t]!.some((v) => G.owner[v] === ME) && reach(t, p, moveDepth(p)).has(front))
    .sort((a, b) => G.armies[b]! - G.armies[a]!)[0];
  if (src === undefined) return false;
  verlege(p, src, front, G.armies[src]! - garnison(src, p));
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
    const rest = boss ? bleibt(mv[0]) : mv[0] === kern(p) ? garnison(mv[0], p) : 1;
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
      // Fraktionen lassen neben einem Stapel eine Garnison zurück, soweit die Regeln es zulassen (applyMove hält das Minimum ein)
      applyMove(boss ? m.max : Math.min(danger ? Math.max(m.min, Math.ceil(m.max * 0.6)) : m.max, G.armies[m.a]! - garnison(m.a, p)));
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
    const L = aiVerteilung(p, G.left), haupt = L.reduce((x, y) => (y[1] > x[1] ? y : x))[0];
    bus.follow(haupt);
    for (const [t, n] of L) {
      rec({ type: 'rein', t, n });
      bus.fx({ type: 'txt', t, tx: '+' + n, col: PCOL[p]!, dur: 1300 });
      bus.pop(t);
      G.armies[t]! += n;
      if (G.battle) repPlace(p, t, n);
      logOrt(`${pl.name} verstärkt ${P.T[t]!.name} (+${n})`, [t], false);
    }
    G.left = 0;
    G.sel = haupt;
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
