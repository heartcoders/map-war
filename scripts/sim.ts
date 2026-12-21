/**
 * Kronenfeldzug-Simulation: spielt Gefechte ohne Oberfläche.
 * Ohne Shop-Käufe; vor Gefecht n hat der Bot n−1 zufällige Beförderungen (abschaltbar). Zwei Spieler-Bots:
 *   halter (Standard): wie ein vorsichtiger Mensch, hält eine Reserve in der Hauptstadt, greift sonst die schwächsten Ziele an
 *   ki: die allgemeine KI aus ai.ts, die ihre Hauptstadt nicht schützt
 *
 *   bun scripts/sim.ts [--seeds 200] [--n 1,3,5,10] [--volk land] [--bot halter|ki] [--ohne-befoerderung] [--missionen]
 *
 * „Überstanden“: der Run geht weiter (Sieg oder Teilerfolg; in Elite- und Bossgefechten nur Sieg).
 * „Gold im Sieg“: Gold aus dem Gefecht samt Missionsbonus, nur über die Siege gemittelt.
 */
import { aiTurn } from '../src/game/ai.ts';
import { animRoll, applyMove, endTurn, reach } from '../src/game/rules.ts';
import { ME, attackable, moveDepth, startBattle } from '../src/run/battle.ts';
import { UNREST_NEED } from '../src/run/data.ts';
import { chooseMission, chooseVolk, defaultMission, promoOptions, newRun, rollMissions } from '../src/run/run.ts';
import type { Outcome, VolkId } from '../src/run/types.ts';
import { S, alive, opt, regMembers } from '../src/state.ts';
import { rng } from '../src/util.ts';

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1]! : d;
};
const SEEDS = Number(arg('seeds', '200')), NS = arg('n', '1,3,5,10').split(',').map(Number), VOLK = arg('volk', 'land') as VolkId, BOT = arg('bot', 'halter'), PROMO = !process.argv.includes('--ohne-befoerderung');

opt.dice = 'tray';
const realRandom = Math.random;

/* ---------- Spieler-Bot „halter“ ---------- */

/** Feindliche Armeen neben t (Freie Lande ziehen nie und zählen nicht). */
function threat(t: number) {
  const G = S.G!, B = G.battle!;
  return S.P!.adj[t]!.filter((v) => G.owner[v] !== ME && G.owner[v] !== B.neutral && G.owner[v]! >= 0).reduce((s, v) => s + G.armies[v]!, 0);
}
/** Armeen, die in t bleiben sollen: die befestigte Hauptstadt braucht etwa 70 % der Bedrohung. */
const reserve = (t: number) => (t === S.G!.battle!.capital ? Math.max(2, Math.ceil(threat(t) * 0.7)) : 0);

/** Mission Region: Anteil der Region von t, der dir schon gehört. */
function regShare(t: number) {
  const G = S.G!, m = regMembers(S.P!.T[t]!.region);
  return m.length ? m.filter((v) => G.owner[v] === ME).length / m.length : 0;
}

function pick(): [number, number] | null {
  const G = S.G!, B = G.battle!, P = S.P!;
  let best: [number, number] | null = null, bs = -1e9;
  for (const a of alive().filter((t) => G.owner[t] === ME)) {
    const av = G.armies[a]! - 1 - reserve(a);
    if (av < 1) continue;
    for (const d of P.adj[a]!) {
      if (G.owner[d] === ME || !attackable(d)) continue;
      const ratio = av / G.armies[d]!, last = G.turn >= B.limit;
      // In der letzten Runde zählt jedes Gebiet: dann auch knappe Angriffe
      if (!(ratio >= 1.3 || (av >= 3 && ratio >= 1.05) || (last && av >= 2 && ratio >= 0.9))) continue;
      const s = ratio + (G.owner[d] === B.neutral ? 0.5 : 0) + (G.owner[d] === B.boss ? 2 : 0) + (B.mission.id === 'region' ? 2 * regShare(d) : 0);
      if (s > bs) {
        bs = s;
        best = [a, d];
      }
    }
  }
  return best;
}

async function botTurn() {
  const G = S.G!, B = G.battle!, P = S.P!, cap = B.capital, own = () => alive().filter((t) => G.owner[t] === ME);
  G.fast = true;
  // Verstärken: erst die Hauptstadt absichern, dann alles auf die beste Angriffsstelle
  let left = G.left;
  const need = reserve(cap) + 1 - G.armies[cap]!;
  if (need > 0) {
    const k = Math.min(left, need);
    G.armies[cap]! += k;
    left -= k;
  }
  // Unruhe niederschlagen, wenn es billig ist
  for (const u of B.unrest) {
    const k = UNREST_NEED - G.armies[u.t]!;
    if (G.owner[u.t] === ME && k > 0 && k <= left) {
      G.armies[u.t]! += k;
      left -= k;
    }
  }
  if (left > 0) {
    let base = cap, bs = -1e9;
    for (const t of own())
      for (const e of P.adj[t]!) {
        if (G.owner[e] === ME) continue;
        const s = G.armies[t]! - G.armies[e]! + (G.owner[e] === B.neutral ? 3 : 0);
        if (s > bs) {
          bs = s;
          base = t;
        }
      }
    G.armies[base]! += left;
  }
  G.left = 0;
  G.phase = 'attack';
  // Angreifen
  for (let it = 0; it < 60; it++) {
    const mv = pick();
    if (!mv) break;
    const [a, d] = mv;
    let won = false;
    while (!won && !G.over && G.armies[a]! - 1 > reserve(a)) won = await animRoll(a, d, 0);
    if (G.over) return;
    if (won && G.move) {
      const m = G.move;
      // letzte Runde: breit ausschwärmen, sonst mit dem Stapel weiterziehen
      const spread = G.turn >= B.limit && P.adj[a]!.some((v) => G.owner[v] !== ME && attackable(v));
      applyMove(a === cap || spread ? m.min : Math.max(m.min, m.max - reserve(a) - (threat(a) > 0 ? Math.floor(m.max / 3) : 0)));
    }
  }
  // Verschieben: größter Stapel im Hinterland an die bedrohteste Grenze
  G.phase = 'fortify';
  const inner = own().filter((t) => t !== cap && G.armies[t]! > 1 && !B.unrest.some((u) => u.t === t) && P.adj[t]!.every((v) => G.owner[v] === ME)).sort((x, y) => G.armies[y]! - G.armies[x]!);
  for (const t of inner) {
    const R = [...reach(t, ME, moveDepth(ME))].filter((v) => P.adj[v]!.some((w) => G.owner[w] !== ME));
    if (!R.length) continue;
    const gap = (v: number) => (v === cap ? reserve(v) + 1 : threat(v)) - G.armies[v]!;
    R.sort((x, y) => gap(y) - gap(x));
    const v = G.armies[t]! - 1;
    G.armies[t] = 1;
    G.armies[R[0]!]! += v;
    break;
  }
  endTurn();
}

interface One {
  mission: string;
  outcome: Outcome;
  earned: number;
  bonus: number;
}

async function play(n: number, seed: number): Promise<One | null> {
  // Alles Zufällige im Gefecht hängt am Seed, damit Läufe vergleichbar sind
  Math.random = rng(seed * 7919 + n);
  const run = (S.run = newRun(seed));
  chooseVolk(run, VOLK, rng(seed));
  run.n = n;
  // Beförderungen der bisherigen Gefechte, zufällig gewählt
  if (PROMO)
    for (let i = 1; i < n; i++) {
      const o = promoOptions(run, rng(seed * 31 + i)), p = o[(rng(seed * 97 + i)() * o.length) | 0]!;
      run.stats[p.stat] += p.v;
    }
  run.missions = rollMissions(run, rng(seed + 1));
  run.mission = run.missions.length ? null : defaultMission(run);
  chooseMission(run, seed % 2);
  startBattle();
  const G = S.G!;
  G.fast = true;
  if (BOT === 'ki') {
    G.players[ME]!.ai = true;
    if (G.cur === ME && !G.busy) void aiTurn();
  }
  const t0 = Date.now();
  while (!G.over) {
    if (Date.now() - t0 > 20000) return null;
    if (BOT !== 'ki' && G.cur === ME && G.phase === 'reinforce' && !G.busy) await botTurn();
    else {
      G.fast = true;
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return { mission: G.battle!.mission.id, outcome: G.battle!.outcome!, earned: run.result?.earned ?? 0, bonus: run.result?.bonus ?? 0 };
}

const pct = (a: number, b: number) => `${Math.round((a / Math.max(1, b)) * 100)} %`.padStart(6);
const num = (v: number) => v.toFixed(1).padStart(6);

console.log(`Kronenfeldzug-Simulation: ${SEEDS} Seeds je Gefecht, Volk ${VOLK}, Bot ${BOT}, ohne Shop, ${PROMO ? 'mit n−1 zufälligen Beförderungen' : 'ohne Beförderung'}\n`);
console.log('Gefecht |   Sieg |   Teil | Niederl. | Überstanden | Gold Gefecht | Missionsbonus | Gold gesamt | Gold im Sieg | Abbrüche');
console.log('------- | ------ | ------ | -------- | ----------- | ------------ | ------------- | ----------- | ------------ | --------');
const all: One[] = [];
for (const n of NS) {
  const res: One[] = [];
  let stuck = 0;
  for (let s = 1; s <= SEEDS; s++) {
    const o = await play(n, s);
    if (o) res.push(o), all.push(o);
    else stuck++;
  }
  const c = (o: Outcome) => res.filter((x) => x.outcome === o).length,
    avg = (f: (x: One) => number, xs = res) => xs.reduce((a, x) => a + f(x), 0) / Math.max(1, xs.length),
    wins = res.filter((x) => x.outcome === 'sieg');
  console.log(
    `${String(n).padStart(7)} | ${pct(c('sieg'), res.length)} | ${pct(c('teil'), res.length)} | ${pct(c('niederlage'), res.length).padStart(8)} | ${pct(res.length - c('niederlage'), res.length).padStart(11)} | ${num(avg((x) => x.earned)).padStart(12)} | ${num(avg((x) => x.bonus)).padStart(13)} | ${num(avg((x) => x.earned + x.bonus)).padStart(11)} | ${num(avg((x) => x.earned + x.bonus, wins)).padStart(12)} | ${String(stuck).padStart(8)}`,
  );
}
if (process.argv.includes('--missionen')) {
  console.log('\nSiegquote je Mission (alle Gefechte zusammen)');
  for (const id of new Set(all.map((x) => x.mission))) {
    const r = all.filter((x) => x.mission === id);
    console.log(`${id.padEnd(10)} ${pct(r.filter((x) => x.outcome === 'sieg').length, r.length)} von ${r.length}`);
  }
}
Math.random = realRandom;
process.exit(0);
