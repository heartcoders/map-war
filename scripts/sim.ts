/**
 * Kronenfeldzug-Simulation: spielt Gefechte ohne Oberfläche.
 * Ohne Shop-Käufe; vor Gefecht n hat der Bot n−1 zufällige Beförderungen (abschaltbar). Drei Spieler-Bots:
 *   halter (Standard): wie ein vorsichtiger Mensch, hält eine Reserve in der Hauptstadt, greift sonst die schwächsten Ziele an
 *   region: bewacht die Hauptstadt gegen sichtbare Stapel von Fraktionen und Boss und spielt die Mission Region gezielt: verstärkt und greift nur dort an, wo es zur Zielregion führt
 *   ki: die allgemeine KI aus ai.ts, die ihre Hauptstadt nicht schützt
 *
 *   bun scripts/sim.ts [--seeds 200] [--n 1,3,5,10] [--volk land] [--bot halter|region|ki] [--mission region] [--mod winter] [--ohne-befoerderung]
 *   bun scripts/sim.ts --run [--seeds 200] [--volk land] [--profil alles|neu] [--merkmal beritten]
 *   --boss kriegsherr|nebelkoenig|zwillinge: immer dieser Boss; ohne Angabe wie im Spiel ausgelost
 *   --pluendern: Ist die Mission vor dem Zuglimit erfüllt, machen die Bots bis zum Zuglimit weiter; ohne Angabe fahren sie den Sieg sofort ein
 *   --alt: der Bot spielt wie vor dem Umbau und nutzt neue Regeln nicht (Vergleich)
 *   bun scripts/sim.ts --paare [--seeds 200]
 *   bun scripts/sim.ts --missionen [--seeds 200] [--bot region]
 *
 * --run spielt ganze Runs ab Gefecht 1 mit den echten Regeln für Beförderung und Shop:
 *   Mission zufällig, in Elitegefechten Halten, wenn angeboten, sonst die mit weniger Kronen; als General den selteneren;
 *   Beförderung zufällig, im Shop immer das billigste bezahlbare Angebot, Relikte und Generäle zuerst
 *   (Befehlskarten kauft der Bot nicht, weil er sie nicht spielt), kein Neuwürfeln.
 *   Bauten setzt der Bot automatisch; bei voller Reliktleiste kauft er keine neuen Relikte.
 *   Am Ende: wie oft Relikte und Bauten ausgelöst haben und in wie vielen Runs sie dabei waren.
 *
 * --profil alles (Standard): alles freigeschaltet. --profil neu: jeder Run beginnt mit einem leeren Profil wie beim ersten Spielen,
 *   Freischaltungen gelten ab dem Moment, in dem die Bedingung erfüllt ist.
 * --merkmal gibt dem Volk ein Merkmal (Standard: keins), auch ohne --run. --paare spielt ganze Runs mit allen erlaubten Paaren aus Volk und Merkmal
 *   bis zum Boss von Akt 1 und markiert starke Ausreißer gegenüber dem Durchschnitt aller Paare.
 * --missionen spielt mit jedem spielbaren Volk jede Mission in den Gefechten 1–4 und 6–9 (gleiche Seeds) und vergleicht ihren Wert:
 *   Gold aus Gefecht und Mission plus Befehlskarte und Relikt zum Shoppreis; eine Niederlage zählt 0, weil der Run endet.
 * Missionen mit markierten Orten spielen halter und region gezielt: Hauptstadtsturm, Schlüsselorte und Karawane mit einem Stapel, der auf das Ziel zieht.
 *   Sie nutzen nur, was ein Mensch sieht, auch im Nebel: Armeen nur neben dem eigenen Land.
 * --mission x [--mod nebel|winter|ernte]: immer diese Mission; Karten, auf denen sie nicht geht, fallen weg (unter Abbrüche).
 * Bossgefechte: beide Bots halter und region ziehen auf bekannte Throne oder mögliche Orte zu, greifen sie nach echter Siegchance an und
 *   verteidigen die Hauptstadt gegen den angesagten Stapel, wenn das Aussicht hat. Sie nutzen nur, was ein Mensch sieht.
 *   Nach 40 Runden bricht die Simulation ab und zählt das; im Spiel gibt es keine Grenze.
 * --proc k verteilt die Seeds auf k Prozesse (gleiches Ergebnis, nur schneller); --from s beginnt bei Seed s.
 * „Hauptst. R1/R2“: Anteil der Gefechte, in denen die Hauptstadt in dieser Runde fällt.
 * „Je Gefecht“ (immer am Ende): verlorene Gebiete nach Ursache, abgewehrte Wellen, Angriffe auf dich, Runde des Hauptstadtverlusts,
 *   Nachschub je Runde, Gold, und je Mission Erfolg, Belohnung und Hauptstadtverluste.
 * „Wechsel“: durchschnittliche Besitzerwechsel je Gebiet im Gefecht.
 * „Verhältnis“: dein Nachschub durch den der stärksten Fraktion (meiste Armeen zu Beginn der Runde), über alle Runden, in denen beide am Zug waren.
 * „Kette“: Eroberungen hintereinander in einem Zug, jede von dem Gebiet aus, das gerade erobert wurde.
 * --json gibt mit --run nur die Kennzahlen als JSON aus.
 * Karten hängen nur vom Seed ab und liegen im Temp-Ordner, unter dem Hash des Kartencodes; --ohne-speicher erzeugt sie jedes Mal neu.
 * „Überstanden“: der Run geht weiter (Sieg oder Teilerfolg; in Elite- und Bossgefechten nur Sieg).
 * „Gold im Sieg“: Gold aus dem Gefecht samt Missionsbonus, nur über die Siege gemittelt.
 */
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { aiTurn } from '../src/game/ai.ts';
import { animRoll, applyMove, endTurn, reach } from '../src/game/rules.ts';
import { ME, entscheide, frageOffen, attackable, canHire, hire, kriegsgold, missionDone, soeldnerPreis, autoPlace, feindeNebenan, goalTiles, missing, moveDepth, planSize, planTarget, siegChance, startBattle, welleChance, zugLimit } from '../src/run/battle.ts';
import { bekannteThrone, moeglicheOrte, throne } from '../src/run/boss.ts';
import { BOSSES, BUILDINGS, MERKMALE, GEFECHT_MODS, MISSION_AB, RUN_LENGTH, UNREST_NEED, VOELKER, MISSIONS, actRange, buildingOf, generalOf, isPflicht, merkmalOf, orderOf, relicOf, paarErlaubt, paarName } from '../src/run/data.ts';
import { kronen, missionLast } from '../src/run/kronen.ts';
import { distFrom, karten } from '../src/run/mapgen.ts';
import { karawaneKann, karawaneOrt, karawaneZiel, karawaneZieht, missionAngebot, schluessel, sturmZiel, waehleKarawane } from '../src/run/missionen.ts';
import { allesFrei, neuesProfil, setProfil } from '../src/run/profil.ts';
import { afterResult, buy, canBuy, chooseMission, choosePaar, chooseVolk, defaultMission, generalPasst, leaveShop, priceOf, promoOptions, promote, newRun, rollMissions, waehleGeneral } from '../src/run/run.ts';
import type { RepEv, Run } from '../src/run/types.ts';
import type { BossId, GefechtModId, MerkmalId, MissionId, Outcome, VolkId } from '../src/run/types.ts';
import { S, alive, opt } from '../src/state.ts';
import { rng } from '../src/util.ts';

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1]! : d;
};
/** Bossgefechte haben kein Zuglimit: nach so vielen Runden bricht die Simulation ab */
const BOSS_RUNDEN = 40;
const SEEDS = Number(arg('seeds', '200')), FROM = Number(arg('from', '1')), PROC = Number(arg('proc', '1')), RAW = process.argv.includes('--raw'), JSON_AUS = process.argv.includes('--json'), NS = arg('n', '1,3,5,10').split(',').map(Number), BOT = arg('bot', 'halter'), PROFIL = arg('profil', 'alles'), PROMO = !process.argv.includes('--ohne-befoerderung');

let VOLK = arg('volk', 'land') as VolkId, MERKMAL = arg('merkmal', '') as MerkmalId | '';
if (MERKMAL && !merkmalOf(MERKMAL)) throw new Error(`Merkmal ${MERKMAL} gibt es nicht`);

/** Volk und Merkmal festlegen; ohne --merkmal wie ein alter Run */
function start(run: Run, r: () => number) {
  if (!MERKMAL) return chooseVolk(run, VOLK, r);
  choosePaar(run, { volk: VOLK, merkmal: MERKMAL, ...(merkmalOf(MERKMAL)!.startBau ? { bau: BUILDINGS[(r() * BUILDINGS.length) | 0]!.id } : {}) }, r);
}

opt.dice = 'tray';

/** Mission vor dem Zuglimit erfüllt: Die Bots fahren den Sieg ein, mit --pluendern machen sie immer weiter. true, wenn das Gefecht damit vorbei ist. */
const PLUENDERN = process.argv.includes('--pluendern');
function erfolg() {
  if (frageOffen()) entscheide(PLUENDERN);
  return S.G!.over;
}

/* ---------- Kartenspeicher: Kartenbau kostet sonst über 80 % der Zeit ---------- */

if (!process.argv.includes('--ohne-speicher')) {
  const src = `${import.meta.dir}/../src/`, h = new Bun.CryptoHasher('sha1'), erzeugen = karten.neu;
  for (const f of [...readdirSync(`${src}core`).sort().map((x) => `core/${x}`), 'run/mapgen.ts', 'state.ts', 'util.ts']) h.update(readFileSync(src + f));
  const dir = `${tmpdir()}/kartenkrieg-sim-${h.digest('hex').slice(0, 12)}`;
  mkdirSync(dir, { recursive: true });
  karten.neu = (seed, name) => {
    const f = `${dir}/${seed}.json`;
    try {
      return JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      const { P, coast } = erzeugen(seed, name), k = { P: { ...P, px: null, lab: null, dist: undefined }, coast };
      // Erst schreiben, dann umbenennen: andere Prozesse sehen nie eine halbe Datei
      writeFileSync(`${f}.${process.pid}`, JSON.stringify(k));
      renameSync(`${f}.${process.pid}`, f);
      return { P, coast };
    }
  };
}

/** Seeds auf mehrere Prozesse verteilen und deren Rohdaten einsammeln */
async function spread<T>(work: () => Promise<T>): Promise<T[]> {
  if (PROC <= 1) return [await work()];
  const size = Math.ceil(SEEDS / PROC), base = process.argv.slice(2).filter((a, i, all) => !['--proc', '--seeds', '--from'].includes(a) && !['--proc', '--seeds', '--from'].includes(all[i - 1] ?? ''));
  return Promise.all(
    Array.from({ length: PROC }, async (_, i) => {
      const k = Math.min(size, SEEDS - i * size);
      const p = Bun.spawn(['bun', import.meta.path, ...base, '--raw', '--seeds', String(Math.max(0, k)), '--from', String(FROM + i * size)], { stdout: 'pipe', stderr: 'inherit' });
      return JSON.parse(await new Response(p.stdout).text()) as T;
    }),
  );
}
/** Im Kindprozess: Rohdaten ausgeben und beenden */
async function raw(d: unknown) {
  await Bun.write(Bun.stdout, JSON.stringify(d));
  process.exit(0);
}
const realRandom = Math.random;

/* ---------- Spieler-Bot „halter“ ---------- */

/** Feindliche Armeen neben t (Freie Lande ziehen nie und zählen nicht). */
function threat(t: number) {
  const G = S.G!, B = G.battle!;
  return S.P!.adj[t]!.filter((v) => G.owner[v] !== ME && G.owner[v] !== B.neutral && G.owner[v]! >= 0).reduce((s, v) => s + G.armies[v]!, 0);
}
/** Feindliche Armeen neben t, deren Besitzer selbst angreift (Fraktionen und Boss) */
const sichtbar = (t: number) => feindeNebenan(t).reduce((s, v) => s + S.G!.armies[v]!, 0);
/** --alt: der Bot nutzt die neuen Regeln nicht (Vergleich von Regel und Spielweise) */
const ALT = process.argv.includes('--alt');
/** Armeen, die in t bleiben sollen: die befestigte Hauptstadt braucht etwa 70 % der Bedrohung. */
const reserve = (t: number): number => (t === S.G!.battle!.capital ? Math.max(2, Math.ceil((BOT !== 'region' ? threat(t) : ALT ? announced(t) : sichtbar(t)) * 0.7)) : 0);
/** Nur noch mit --alt: Armeen, deren Marsch auf t angesagt ist (Boss) */
const announced = (t: number) => S.G!.battle!.plans.filter((x) => planTarget(x) === t).reduce((s, x) => s + planSize(x), 0);

/** Mission Region: Anteil der Zielregion, der dir schon gehört; 0, wenn t nicht dazugehört. */
function regShare(t: number) {
  const G = S.G!, m = goalTiles();
  return m.includes(t) ? m.filter((v) => G.owner[v] === ME).length / m.length : 0;
}

/** Bot „region“ mit Mission Region: Schritte von jedem Gebiet zum nächsten fehlenden (null: spielt normal) */
function toGoal(): number[] | null {
  const m = BOT === 'region' ? missing() : [];
  if (!m.length) return null;
  const D = m.map((t) => distFrom(S.P!, t));
  return S.P!.T.map((_, t) => Math.min(...D.map((d) => d[t]!)));
}

function pick(): [number, number] | null {
  const G = S.G!, B = G.battle!, P = S.P!, way = toGoal(), near = way && Math.min(...alive().filter((t) => G.owner[t] === ME).map((t) => way[t]!));
  // Region vollständig: nichts mehr riskieren
  if (BOT === 'region' && goalTiles().length && !way) return null;
  let best: [number, number] | null = null, bs = -1e9;
  for (const a of alive().filter((t) => G.owner[t] === ME)) {
    const av = G.armies[a]! - 1 - bleibtDa(a);
    if (av < 1) continue;
    for (const d of P.adj[a]!) {
      if (G.owner[d] === ME || !attackable(d)) continue;
      if (way && way[d]! >= near!) continue;
      const ratio = av / G.armies[d]!, last = G.turn >= zugLimit(B);
      // In der letzten Runde zählt jedes Gebiet: dann auch knappe Angriffe
      if (!(ratio >= 1.3 || (av >= 3 && ratio >= 1.05) || (last && av >= 2 && ratio >= 0.9) || (way && last && av >= 1))) continue;
      const s = ratio + (G.owner[d] === B.neutral ? 0.5 + landZug() : 0) + (G.owner[d] === B.boss ? 2 : 0) + (B.mission.id === 'region' ? 2 * regShare(d) : 0);
      if (s > bs) {
        bs = s;
        best = [a, d];
      }
    }
  }
  return best;
}

/**
 * Söldner: wenn die Hauptstadt mehr braucht, als der Nachschub hergibt, sonst nur,
 * solange danach noch ein gewöhnliches Angebot im Shop bezahlbar bleibt.
 */
function soeldnerBot(need: number) {
  const n = S.G!.battle!.n;
  while (!canHire() && (need > S.G!.left || kriegsgold() - soeldnerPreis() >= priceOf(n, 'relic', 0))) hire();
}
/** Land holen: Zuschlag für jedes Ziel, solange die Mission Land braucht oder der Landbonus in der nächsten Runde noch zählt */
const landZug = () => (ALT ? 0 : S.G!.turn < zugLimit() || (['landnahme', 'blitz'].includes(S.G!.battle!.mission.id) && !missionDone()) ? 0.5 : 0);

/* ---------- Bossgefecht: beide Bots suchen den Thron und verteidigen die Hauptstadt, wenn es sich lohnt ---------- */

/** Ab dieser Siegchance greift der Bot einen Thron an, ein Gebiet auf dem Weg dorthin oder anderes Land */
const THRON_AB = 0.5, WEG_AB = 0.6, LAND_AB = 0.75;
/** Hauptstadt verteidigen: gewünschte Chance, und darunter lohnt es sich nicht mehr */
const HALTE_ZIEL = 0.65, HALTE_AB = 0.35;

/** Was der Bot vom Boss weiß: bekannte Throne, sonst die möglichen Orte */
const bossZiele = () => (bekannteThrone().length ? bekannteThrone() : moeglicheOrte());
/** Schritte von jedem Gebiet zum nächsten Ziel */
const wege = (Z: number[]) => {
  const D = Z.map((t) => distFrom(S.P!, t));
  return S.P!.T.map((_, t) => Math.min(...D.map((d) => d[t]!)));
};
/** Bester eigener Angriff auf t mit seiner Siegchance */
function besterAngriff(t: number) {
  const G = S.G!, L = S.P!.adj[t]!.filter((v) => G.owner[v] === ME && G.armies[v]! > 1).map((v) => ({ v, p: siegChance(v, t) }));
  return L.length ? L.reduce((x, y) => (y.p > x.p ? y : x)) : { v: -1, p: 0 };
}
/** So viele Armeen braucht die Hauptstadt noch, damit sie den angesagten Angriff des Bosses hält; 0, wenn es sich nicht lohnt oder nichts droht */
function wehrBedarf(left: number) {
  const G = S.G!, B = G.battle!, cap = B.capital, pl = B.plans.find((x) => planTarget(x) === cap);
  if (!pl) return 0;
  const vor = G.armies[cap]!, halt = (k: number) => {
    G.armies[cap] = vor + k;
    const p = 1 - siegChance(pl.from, cap);
    G.armies[cap] = vor;
    return p;
  };
  if (halt(left) < HALTE_AB) return 0;
  for (let k = 0; k < left; k++) if (halt(k) >= HALTE_ZIEL) return k;
  return left;
}

/** Zwillingskönige: Darf der erste Thron t fallen? Nur, wenn der andere danach in Reichweite ist. */
function zwillingBereit(t: number) {
  const G = S.G!, u = throne().find((x) => x !== t);
  if (u === undefined) return true;
  if (besterAngriff(u).p >= THRON_AB) return true;
  // Oder der Stapel zieht nach dem ersten Thron weiter: nah genug und mit Reserve für beide
  return distFrom(S.P!, t)[u]! <= 2 && Math.max(...S.P!.adj[t]!.filter((v) => G.owner[v] === ME).map((v) => G.armies[v]!)) > 1.6 * (G.armies[t]! + G.armies[u]!);
}

async function bossZug() {
  const G = S.G!, B = G.battle!, P = S.P!, cap = B.capital, own = () => alive().filter((t) => G.owner[t] === ME);
  G.fast = true;
  let halten = Math.max(0, wehrBedarf(G.left));
  soeldnerBot(halten);
  halten = Math.max(halten, Math.min(Math.ceil(G.left / 2), Math.max(0, reserve(cap) + 1 - G.armies[cap]!) * +!B.plans.some((x) => planTarget(x) === cap)));
  let left = G.left;
  const setze = (t: number, k: number) => ((G.armies[t]! += k), (left -= k));
  setze(cap, Math.min(left, halten));
  for (const t of B.waves) if (G.owner[t] === ME) setze(t, Array.from({ length: Math.min(left, WEHR_MAX) + 1 }, (_, i) => i).find((i) => welleChance(t, G.armies[t]! + i) >= WEHR_AB) ?? 0);
  // Der Rest zum stärksten Stapel, der dem Ziel am nächsten ist; bei zwei Thronen dorthin, wo noch zu wenig steht
  const front = () => {
    const Z = bossZiele(), offen = Z.length > 1 && !moeglicheOrte().length ? Z.filter((t) => besterAngriff(t).p < THRON_AB) : Z, w = wege(offen.length ? offen : Z);
    return own().sort((x, y) => w[x]! * 4 - G.armies[x]! - (w[y]! * 4 - G.armies[y]!))[0]!;
  };
  if (left > 0) setze(front(), left);
  G.left = 0;
  G.phase = 'attack';
  const bleibt = (t: number) => (t === cap ? Math.max(reserve(cap), B.plans.some((x) => planTarget(x) === cap) && halten ? G.armies[cap]! - 1 : 0) : 0);
  for (let it = 0; it < 60; it++) {
    const Z = bossZiele(), T = bekannteThrone(), w = wege(Z);
    let best: [number, number, number] | null = null;
    for (const a of own()) {
      if (G.armies[a]! - 1 - bleibt(a) < 1) continue;
      for (const d of P.adj[a]!) {
        if (G.owner[d] === ME || !attackable(d)) continue;
        const p = siegChance(a, d), thron = T.includes(d), nah = w[d]! < w[a]!;
        if (p < (thron ? THRON_AB : nah ? WEG_AB : LAND_AB) || (thron && T.length > 1 && !zwillingBereit(d))) continue;
        const s = p + (thron ? 10 : nah ? 3 - w[d]! * 0.2 : 0) + G.armies[a]! * 0.01;
        if (!best || s > best[2]) best = [a, d, s];
      }
    }
    if (!best) break;
    const [a, d] = best;
    let won = false;
    while (!won && !G.over && G.armies[a]! - 1 > bleibt(a) && siegChance(a, d) > 0.25) won = await animRoll(a, d, 0);
    if (G.over) return;
    if (won && G.move) applyMove(Math.max(G.move.min, G.move.max - bleibt(a)));
  }
  G.phase = 'fortify';
  // Stapel ohne Ziel nebenan rücken zum Ziel auf
  const w = wege(bossZiele()), hinten = own().filter((t) => t !== cap && G.armies[t]! > 1).sort((x, y) => (G.armies[y]! - 1) * w[y]! - (G.armies[x]! - 1) * w[x]!);
  for (const t of hinten) {
    const to = [...reach(t, ME, moveDepth(ME))].filter((v) => w[v]! < w[t]!).sort((x, y) => w[x]! - w[y]! || G.armies[y]! - G.armies[x]!)[0];
    if (to === undefined) continue;
    G.armies[to]! += G.armies[t]! - 1;
    G.armies[t] = 1;
    if (--B.moves <= 0) break;
  }
  endTurn();
}

/* ---------- Missionen mit markierten Orten: beide Bots spielen sie gezielt, nur mit dem, was ein Mensch sieht ---------- */

/** Schlüsselorte in deinem Besitz, solange sie noch Punkte bringen, und das Gebiet der Karawane: hier bleiben Wachen */
const wachOrte = () => [...schluessel().filter((t) => S.G!.owner[t] === ME), karawaneOrt()].filter((t) => t >= 0);
/** Wohin es gerade geht: markierte Hauptstadt, fehlende Schlüsselorte oder das Ziel der Karawane */
const missionZiele = () => [sturmZiel(), ...schluessel().filter((t) => S.G!.owner[t] !== ME), karawaneZiel()].filter((t) => t >= 0);
/** Wache an einem Ort der Mission: Anteil der sichtbaren Armeen von Fraktionen nebenan, und davon höchstens dieser Anteil des Nachschubs je Ort */
const WACHE = 0.7, WACHE_MAX = 0.5;
/** In der letzten Runde lohnt sich am Ziel auch ein unsicherer Angriff */
const LETZTE_AB = 0.25;
const wache = (t: number) => (wachOrte().includes(t) ? Math.max(1, Math.ceil(sichtbar(t) * WACHE)) : 0);
/** So viele Armeen lässt der Bot in t stehen */
const bleibtDa = (t: number) => Math.max(reserve(t), wache(t));

/** Zug mit Ziel: Hauptstadt und Orte sichern, den Rest zu einem Stapel, der auf das Ziel zieht; die Karawane reist im Stapel mit */
async function zielZug() {
  const G = S.G!, B = G.battle!, P = S.P!, cap = B.capital, own = () => alive().filter((t) => G.owner[t] === ME), w = () => wege(missionZiele());
  G.fast = true;
  // Wie im Bossgefecht: höchstens die Hälfte des Nachschubs für die Hauptstadt, sonst wächst der Stapel nie
  const need = () => Math.min(Math.ceil(G.left / 2), Math.max(0, reserve(cap) + 1 - G.armies[cap]!));
  soeldnerBot(need());
  const setze = (t: number, k: number) => ((G.armies[t]! += k), (G.left -= k));
  setze(cap, Math.min(G.left, need()));
  for (const t of wachOrte()) setze(t, Math.min(Math.ceil(G.left * WACHE_MAX), Math.max(0, wache(t) + 1 - G.armies[t]!)));
  // Front: die Karawane, sonst der stärkste Stapel nah am Ziel
  const W0 = w(), ort = karawaneOrt();
  setze(ort >= 0 ? ort : own().sort((x, y) => W0[x]! * 4 - G.armies[x]! - (W0[y]! * 4 - G.armies[y]!))[0]!, G.left);
  G.phase = 'attack';
  for (let it = 0; it < 60 && missionZiele().length; it++) {
    const W = w(), Z = missionZiele(), K = karawaneOrt();
    let best: [number, number, number] | null = null;
    for (const a of own()) {
      // Mit der Karawane nur vorwärts und nur, solange sie noch Schritte hat: sonst stünde sie ohne Schutz da
      const wagen = a === K, bleibt = wagen && B.karawane!.schritte > 0 ? reserve(a) : bleibtDa(a);
      if (G.armies[a]! - 1 - bleibt < 1) continue;
      for (const d of P.adj[a]!) {
        if (G.owner[d] === ME || !attackable(d) || (wagen && W[d]! >= W[a]!)) continue;
        const p = siegChance(a, d), ziel = Z.includes(d), nah = W[d]! < W[a]!;
        if (p < (ziel ? (G.turn >= zugLimit(B) ? LETZTE_AB : THRON_AB) : nah ? WEG_AB : LAND_AB)) continue;
        const v = p + (wagen ? 20 : 0) + (ziel ? 10 : nah ? 3 - W[d]! * 0.2 : 0) + G.armies[a]! * 0.01;
        if (!best || v > best[2]) best = [a, d, v];
      }
    }
    if (!best) break;
    const [a, d] = best, wagen = a === K, rest = wagen && B.karawane!.schritte > 0 ? reserve(a) : bleibtDa(a);
    let won = false;
    while (!won && !G.over && G.armies[a]! - 1 > rest && siegChance(a, d) > 0.25) won = await animRoll(a, d, 0);
    if (G.over) return;
    if (won && G.move) applyMove(Math.max(G.move.min, G.move.max - (wagen ? reserve(a) : bleibtDa(a))));
    if (erfolg()) return;
  }
  G.phase = 'fortify';
  // Die Karawane zieht über eigenes Land weiter, danach rücken Stapel ohne Feind nebenan auf
  while (B.moves > 0 && missionZiele().length) {
    const W = w(), K = karawaneOrt(), weit = (t: number) => [...reach(t, ME, moveDepth(ME))].filter((v) => W[v]! < W[t]!).sort((x, y) => W[x]! - W[y]! || G.armies[y]! - G.armies[x]!);
    const frei = (t: number) => G.armies[t]! - 1 - bleibtDa(t);
    let a = K, to = K >= 0 && G.armies[K]! - 1 - reserve(K) > 0 ? weit(K).find((v) => karawaneKann(K, v)) : undefined, v = to === undefined ? 0 : G.armies[K]! - 1 - reserve(K);
    if (to === undefined) {
      a = own().filter((t) => t !== cap && t !== K && frei(t) > 0).sort((x, y) => frei(y) * W[y]! - frei(x) * W[x]!).find((t) => (K >= 0 && reach(t, ME, moveDepth(ME)).has(K)) || weit(t).length) ?? -1;
      if (a < 0) break;
      to = K >= 0 && reach(a, ME, moveDepth(ME)).has(K) ? K : weit(a)[0]!;
      v = frei(a);
    }
    G.armies[a]! -= v;
    G.armies[to!]! += v;
    waehleKarawane(a, to!);
    karawaneZieht(a, to!, v);
    if (erfolg()) return;
    B.moves--;
  }
  endTurn();
}

/** Wellen abwehren: ab dieser Chance und mit höchstens so vielen zusätzlichen Armeen */
const WEHR_AB = 0.5, WEHR_MAX = 4;

async function botTurn() {
  if (erfolg()) return;
  if (S.G!.battle!.boss >= 0) return bossZug();
  if (missionZiele().length) return zielZug();
  const G = S.G!, B = G.battle!, P = S.P!, cap = B.capital, own = () => alive().filter((t) => G.owner[t] === ME);
  G.fast = true;
  if (!ALT) soeldnerBot(reserve(cap) + 1 - G.armies[cap]!);
  // Verstärken: erst die Hauptstadt absichern, dann alles auf die beste Angriffsstelle
  let left = G.left;
  const need = reserve(cap) + 1 - G.armies[cap]!;
  if (need > 0) {
    const k = Math.min(left, need);
    G.armies[cap]! += k;
    left -= k;
  }
  // Beide Schlüsselorte gehören dir: bewachen
  for (const t of wachOrte()) {
    const k = Math.min(Math.ceil(left * WACHE_MAX), Math.max(0, wache(t) + 1 - G.armies[t]!));
    G.armies[t]! += k;
    left -= k;
  }
  // Welle auf eigenes Land: aufstocken, wenn wenige Armeen für eine Chance von WEHR_AB reichen
  for (const t of ALT ? [] : B.waves) {
    if (G.owner[t] !== ME) continue;
    const k = Array.from({ length: Math.min(left, WEHR_MAX) + 1 }, (_, i) => i).find((i) => welleChance(t, G.armies[t]! + i) >= WEHR_AB) ?? 0;
    G.armies[t]! += k;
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
    const way = toGoal(), near = way && Math.min(...own().map((t) => way[t]!));
    for (const t of own())
      for (const e of P.adj[t]!) {
        if (G.owner[e] === ME || (way && way[e]! >= near!)) continue;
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
    while (!won && !G.over && G.armies[a]! - 1 > bleibtDa(a)) won = await animRoll(a, d, 0);
    if (G.over) return;
    if (won && G.move) {
      const m = G.move;
      // letzte Runde: breit ausschwärmen, sonst mit dem Stapel weiterziehen
      const spread = G.turn >= zugLimit(B) && P.adj[a]!.some((v) => G.owner[v] !== ME && attackable(v));
      // Bot „region“: Stapel dorthin, wo noch ein fehlendes Gebiet angrenzt
      const way = toGoal(), hat = (t: number) => P.adj[t]!.some((v) => way && way[v] === 0);
      if (way && a !== cap) applyMove(hat(m.d) ? (hat(a) ? Math.ceil((m.min + m.max) / 2) : m.max) : hat(a) ? m.min : m.max);
      else applyMove(a === cap || spread ? m.min : Math.max(m.min, m.max - reserve(a) - (threat(a) > 0 ? Math.floor(m.max / 3) : 0)));
    }
  }
  // Verschieben: größter Stapel im Hinterland an die bedrohteste Grenze
  G.phase = 'fortify';
  const inner = own().filter((t) => t !== cap && !wachOrte().includes(t) && G.armies[t]! > 1 && !B.unrest.some((u) => u.t === t) && P.adj[t]!.every((v) => G.owner[v] === ME)).sort((x, y) => G.armies[y]! - G.armies[x]!);
  for (const t of inner) {
    const R = [...reach(t, ME, moveDepth(ME))].filter((v) => P.adj[v]!.some((w) => G.owner[w] !== ME));
    if (!R.length) continue;
    const gap = (v: number) => (v === cap ? reserve(v) + 1 : threat(v)) - G.armies[v]!;
    R.sort((x, y) => gap(y) - gap(x));
    const v = G.armies[t]! - 1;
    G.armies[t] = 1;
    G.armies[R[0]!]! += v;
    if (--B.moves <= 0) break;
  }
  endTurn();
}

/** Längste Eroberungskette von mir (oder den Fraktionen) in einem Zug */
function kette(ev: RepEv[], meine: boolean) {
  const L: Record<string, number> = {};
  for (const e of ev) if (e.k === 'erobert' && (e.p === ME) === meine) L[`${e.r}:${e.p}:${e.d!.d}`] = (L[`${e.r}:${e.p}:${e.d!.a}`] ?? 0) + 1;
  return Math.max(0, ...Object.values(L));
}
/** Deine Eroberungen von Fraktionen: [alle, davon mit nur 1 Verteidiger zu Beginn des Angriffs] */
function duenn(ev: RepEv[], horde: number): [number, number] {
  const erst: Record<string, number> = {}, L: number[] = [];
  for (const e of ev) {
    const k = `${e.r}:${e.d?.a}-${e.d?.d}`;
    if (e.k === 'angriff' && e.p === ME) erst[k] ??= (e.d!.vorher as number[])[1]!;
    if (e.k === 'erobert' && e.p === ME && (e.d!.von as number) > ME && (e.d!.von as number) < horde) L.push(erst[k]!);
  }
  return [L.length, L.filter((x) => x === 1).length];
}
/** Nachschub der stärksten Fraktion je Runde, 0 ohne Zug; stärkste = meiste Armeen zu Beginn der Runde */
function nachFraktion(ev: RepEv[], horde: number, runden: number) {
  const out = Array.from({ length: runden }, () => 0);
  let stark = -1;
  for (const e of ev) {
    if (e.k === 'summe') stark = (e.d!.spieler as { p: number; armeen: number }[]).filter((x) => x.p > ME && x.p < horde).reduce((a, x) => (x.armeen > a.armeen ? x : a), { p: -1, armeen: 0 }).p;
    if (e.k === 'nachschub' && e.p === stark) out[e.r - 1] = e.d!.summe as number;
  }
  return out;
}

/** Kennzahlen des letzten Gefechts aus dem Analyse-Log: Hauptstadtverlust (Runde, 0 = steht noch), Verluste nach Ursache, Nachschub je Runde */
function fair() {
  const G = S.G!, B = G.battle!, ev = B.rep?.ev ?? [], res = S.run!.result;
  const k = ev.filter((e) => e.k === 'erobert' || (e.k === 'unruhe' && e.d!.armeen === 0) || (e.k === 'welle' && /überrannt/.test(e.m))).length;
  const meine = ev.filter((e) => e.k === 'welle' && e.p === ME), nach = Array.from({ length: B.limit || BOSS_RUNDEN }, () => 0);
  for (const e of ev) if (e.k === 'nachschub' && e.p === ME) nach[e.r - 1] = e.d!.summe as number;
  return {
    boss: B.bossId, runde: G.turn, an: res?.outcome === 'sieg' ? '' : G.owner[B.capital] === B.boss ? 'Boss' : G.owner[B.capital] === B.horde ? 'Welle' : 'Fraktion',
    n: B.n, mission: B.mission.id, outcome: B.outcome!, gold: (res?.earned ?? 0) + (res?.bonus ?? 0) + (res?.sold ?? 0), bonus: res?.bonus ?? 0, relikt: res?.relic ?? '',
    ware: (res?.relic ? priceOf(B.n, 'relic', relicOf(res.relic).rarity) : 0) + (res?.order ? priceOf(B.n, 'order', orderOf(res.order).rarity) : 0) + (res?.bau ? priceOf(B.n, 'building', buildingOf(res.bau.id).rarity) : 0) + (res?.bauGold ?? 0) + (res?.general ? priceOf(B.n, 'general', generalOf(res.general).rarity) : 0),
    mod: B.mission.mod ?? '', rabatt: B.rabatt ? B.rabatt * ev.filter((e) => e.k === 'soeldner').length : -1, angebot: S.run!.missions.map((m) => m.id),
    cap: G.owner[B.capital] === ME ? 0 : Math.min(G.turn, zugLimit(B)), swaps: k / alive().length, nach,
    nachF: nachFraktion(ev, B.horde, nach.length), kette: kette(ev, true), ketteF: kette(ev, false), duenn: duenn(ev, B.horde), mine: res?.parts?.extra?.filter(([q]) => q.startsWith('Mine')).reduce((a, x) => a + x[1], 0) ?? 0,
    welle: meine.filter((e) => /überrannt/.test(e.m)).length, wehr: meine.filter((e) => /zurückgeschlagen/.test(e.m)).length,
    unruhe: ev.filter((e) => e.k === 'unruhe' && e.d!.armeen === 0).length, fraktion: ev.filter((e) => e.k === 'erobert' && e.p !== ME && e.d!.von === ME).length,
    soeldner: ev.filter((e) => e.k === 'soeldner').length,
    raus1: ev.filter((e) => e.r === 1 && e.k === 'meldung' && / ist ausgeschieden$/.test(e.m)).length,
    angriffe: new Set(ev.filter((e) => e.k === 'angriff' && e.p !== ME && e.d!.ziel === ME).map((e) => `${e.r}:${e.p}:${e.d!.a}-${e.d!.d}`)).size,
  };
}
type Fair = ReturnType<typeof fair>;

/** Belohnung Hauptstadtsturm: der seltenere General, bei vollen Plätzen gegen den schwächsten, wenn der seltener nicht ist */
function nimmGeneral(run: Run) {
  const L = run.generalWahl, wert = (id: string) => generalOf(id).rarity;
  if (!L?.length) return;
  const i = L.map((id, k) => ({ id, k })).sort((a, b) => wert(b.id) - wert(a.id))[0]!.k, sell = run.generals.map((g, k) => ({ x: wert(g.id) + g.tier, k })).sort((a, b) => a.x - b.x)[0]?.k ?? -1;
  if (generalPasst(run, L[i]!) || (sell >= 0 && wert(run.generals[sell]!.id) + run.generals[sell]!.tier <= wert(L[i]!) + 1)) waehleGeneral(run, i, sell);
  else waehleGeneral(run, -1);
}

/** So viele Bossgefechte erreichten BOSS_RUNDEN, die technische Grenze der Simulation */
let zuLang = 0;
/** --boss erzwingt für beide Akte diesen Boss, sonst wird er wie im Spiel ausgelost */
const BOSS = arg('boss', '') as BossId | '';
if (BOSS && !BOSSES[BOSS]) throw new Error(`Boss ${BOSS} gibt es nicht`);

/** Kennzahlen je Boss und Akt */
function bossTabelle(F: Fair[]) {
  const L = F.filter((x) => x.boss);
  if (!L.length) return;
  console.log('\nBoss            | Gefecht | Gefechte | Siege | Runden im Schnitt (Sieg) | längstes | verloren an Boss / Fraktion / Welle');
  for (const id of Object.keys(BOSSES) as BossId[]) for (const n of [...new Set(L.map((x) => x.n))].sort((a, b) => a - b)) {
    const r = L.filter((x) => x.boss === id && x.n === n), w = r.filter((x) => !x.an), mw = (X: Fair[]) => (X.length ? X.reduce((a, x) => a + x.runde, 0) / X.length : 0).toFixed(1), an = (k: string) => pct(r.filter((x) => x.an === k).length, r.length).trim();
    if (r.length) console.log(`${id.padEnd(15)} | ${String(n).padStart(7)} | ${String(r.length).padStart(8)} | ${pct(w.length, r.length)} | ${`${mw(r)} (${mw(w)})`.padStart(24)} | ${String(Math.max(...r.map((x) => x.runde))).padStart(8)} | ${an('Boss')} / ${an('Fraktion')} / ${an('Welle')}`);
  }
}

/** Gefecht starten und mit dem Bot zu Ende spielen; false bei Abbruch (Zeitlimit). */
async function fight() {
  startBattle();
  autoPlace();
  const G = S.G!;
  G.fast = true;
  if (BOT === 'ki') {
    G.players[ME]!.ai = true;
    if (G.cur === ME && !G.busy) void aiTurn();
  }
  const t0 = Date.now();
  while (!G.over) {
    if (G.battle!.boss >= 0 && G.turn > BOSS_RUNDEN) return ++zuLang && false;
    if (Date.now() - t0 > 20000) return false;
    if (BOT !== 'ki' && G.cur === ME && G.phase === 'reinforce' && !G.busy) await botTurn();
    else {
      G.fast = true;
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return true;
}

interface One {
  /** Last und Kronen der Mission beim Angebot */
  last: number;
  kronen: number;
  mission: string;
  outcome: Outcome;
  earned: number;
  bonus: number;
  fair: Fair;
}

/** --mod gibt der festen Mission diesen Modifikator */
const MOD = arg('mod', '') as GefechtModId | '';
if (MOD && !GEFECHT_MODS[MOD]) throw new Error(`Modifikator ${MOD} gibt es nicht`);

async function play(n: number, seed: number, MISSION: MissionId | '' = arg('mission', '') as MissionId | ''): Promise<One | null> {
  // Alles Zufällige im Gefecht hängt am Seed, damit Läufe vergleichbar sind
  Math.random = rng(seed * 7919 + n);
  setProfil(PROFIL === 'neu' ? neuesProfil() : allesFrei());
  const run = (S.run = newRun(seed));
  start(run, rng(seed));
  run.n = n;
  if (BOSS) run.bosses = [BOSS, BOSS];
  // Beförderungen der bisherigen Gefechte, zufällig gewählt
  if (PROMO)
    for (let i = 1; i < n; i++) {
      const o = promoOptions(run, rng(seed * 31 + i)), p = o[(rng(seed * 97 + i)() * o.length) | 0]!;
      run.stats[p.stat] += p.v;
    }
  run.missions = rollMissions(run, rng(seed + 1));
  run.mission = run.missions.length ? null : defaultMission(run);
  if (MISSION) {
    // Nur Missionen, die auf dieser Karte möglich sind, wie im Spiel
    const m = missionAngebot(run, MISSION);
    if (!m) return null;
    run.missions = [MOD ? { ...m, mod: MOD } : m];
  }
  chooseMission(run, MISSION ? 0 : seed % 2);
  const last = run.mission!.id === 'boss' ? 0 : missionLast(run, run.mission!), kr = kronen(run, run.mission!);
  if (!(await fight())) return null;
  nimmGeneral(run);
  const G = S.G!;
  return { last, kronen: kr, mission: G.battle!.mission.id, outcome: G.battle!.outcome!, earned: run.result?.earned ?? 0, bonus: run.result?.bonus ?? 0, fair: fair() };
}

const pct = (a: number, b: number) => `${Math.round((a / Math.max(1, b)) * 100)} %`.padStart(6);
const pct1 = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(1)} %`.padStart(6);
const num = (v: number) => v.toFixed(1).padStart(6);

/** Nachschub im Vergleich, Eroberungsketten und Gold */
function vergleich(F: Fair[]) {
  const mw = (L: number[]) => L.reduce((a, x) => a + x, 0) / Math.max(1, L.length), R = [0, 1, 2, 3, 4];
  // Nur Runden, in denen beide Nachschub bekamen
  const V = F.map((x) => x.nach.reduce<[number, number]>(([a, b], v, i) => (v && x.nachF[i] ? [a + v, b + x.nachF[i]!] : [a, b]), [0, 0])).filter((x) => x[1]).map(([a, b]) => a / b);
  return {
    gefechte: F.length, du: R.map((i) => mw(F.map((x) => x.nach[i]!).filter(Boolean))), fraktion: R.map((i) => mw(F.map((x) => x.nachF[i]!).filter(Boolean))),
    verhaeltnis: mw(V), ueber15: V.filter((x) => x > 1.5).length / Math.max(1, V.length), kette: mw(F.map((x) => x.kette)), kette4: F.filter((x) => x.kette >= 4).length / Math.max(1, F.length), ketteMax: Math.max(0, ...F.map((x) => x.kette)),
    fEroberungen: mw(F.map((x) => x.duenn[0])), duenn: F.reduce((a, x) => a + x.duenn[1], 0) / Math.max(1, F.reduce((a, x) => a + x.duenn[0], 0)),
    ketteF: mw(F.map((x) => x.ketteF)), gold: mw(F.filter((x) => x.outcome !== 'niederlage').map((x) => x.gold)), goldMax: Math.max(0, ...F.map((x) => x.gold)), mineMax: Math.max(0, ...F.map((x) => x.mine)),
  };
}
function zeigeVergleich(titel: string, F: Fair[]) {
  const v = vergleich(F), f = (L: number[]) => L.map((x) => x.toFixed(1)).join(' / ');
  console.log(`\n${titel} (${v.gefechte} Gefechte)`);
  for (const [k, x] of [
    ['Nachschub Runde 1 bis 5: du', f(v.du)], ['Nachschub Runde 1 bis 5: stärkste Fraktion', f(v.fraktion)], ['Verhältnis im Schnitt (über 1,5)', `${v.verhaeltnis.toFixed(2)} (${pct(v.ueber15, 1).trim()})`],
    ['Längste Kette im Schnitt: du / Fraktionen', `${v.kette.toFixed(1)} / ${v.ketteF.toFixed(1)}`], ['Kette von 4 oder mehr (längste)', `${pct(v.kette4, 1).trim()} (${v.ketteMax})`], ['Von Fraktionen erobert, davon mit 1 Armee', `${v.fEroberungen.toFixed(2)}, ${pct(v.duenn, 1).trim()}`], ['Gold überstanden (höchstes), höchste Minen', `${v.gold.toFixed(1)} (${v.goldMax}), ${v.mineMax}`],
  ]) console.log(`${k!.padEnd(46)} ${x}`);
}

/** Ausführliche Kennzahlen je Gefecht und je Mission */
function details(F: Fair[]) {
  const mw = (f: (x: Fair) => number, xs = F) => xs.reduce((a, x) => a + f(x), 0) / Math.max(1, xs.length), z = (v: number) => v.toFixed(2), rd = F[0]?.nach.map((_, i) => i + 1) ?? [];
  console.log(`\nJe Gefecht (${F.length} Gefechte)`);
  for (const [k, v] of [
    ['Gebiete verloren an Wellen / Unruhe / Gegner', `${z(mw((x) => x.welle))} / ${z(mw((x) => x.unruhe))} / ${z(mw((x) => x.fraktion))}`],
    ['Wellen auf dich abgewehrt', z(mw((x) => x.wehr))],
    ['Angriffe der Gegner auf dich', z(mw((x) => x.angriffe))],
    ['Fraktionen in Runde 1 ausgeschieden', `${F.reduce((a, x) => a + x.raus1, 0)} in ${F.filter((x) => x.raus1).length} Gefechten (${pct1(F.filter((x) => x.raus1).length, F.length).trim()})`],
    [`Hauptstadt fällt in Runde ${rd.join(' / ')}`, rd.map((r) => pct1(F.filter((x) => x.cap === r).length, F.length).trim()).join(' / ')],
    [`Nachschub in Runde ${rd.join(' / ')}`, rd.map((r) => { const da = F.filter((x) => x.nach[r - 1]! > 0); return mw((x) => x.nach[r - 1]!, da).toFixed(1); }).join(' / ')],
    ['Söldner angeheuert', z(mw((x) => x.soeldner))],
    ['Gold (Gebiete, Beute, Sold, Bonus)', mw((x) => x.gold).toFixed(1)],
  ]) console.log(`${k!.padEnd(46)} ${v}`);
  console.log('\nMission    | Gefechte | Erfolg | Hauptstadt verloren | Bonus im Schnitt | Bonus bei Erfolg | Gold gesamt');
  for (const id of [...new Set(F.map((x) => x.mission))].sort()) {
    const r = F.filter((x) => x.mission === id), w = r.filter((x) => x.outcome === 'sieg');
    console.log(`${id.padEnd(10)} | ${String(r.length).padStart(8)} | ${pct(w.length, r.length)} | ${pct(r.filter((x) => x.cap).length, r.length).padStart(19)} | ${num(mw((x) => x.bonus, r)).padStart(16)} | ${num(mw((x) => x.bonus, w)).padStart(16)} | ${num(mw((x) => x.gold, r)).padStart(11)}`);
  }
}

/** Angebot, Erfolg und Wert je Mission und je Modifikator über ganze Runs, ohne Bossgefechte. Elite zählt getrennt: dort liegt auf jeder Mission noch ein episches Relikt. */
function angebote(F: Fair[]) {
  const L = F.filter((x) => !x.boss), mw = (X: number[]) => X.reduce((a, x) => a + x, 0) / Math.max(1, X.length);
  const zeile = (id: MissionId) => {
    const da = L.filter((x) => x.n >= MISSION_AB[id as keyof typeof MISSION_AB]), g = da.filter((x) => x.angebot.includes(id)), r = L.filter((x) => x.mission === id && !isPflicht(x.n, RUN_LENGTH)), w = r.filter((x) => x.outcome === 'sieg'), e = L.filter((x) => x.mission === id && isPflicht(x.n, RUN_LENGTH));
    return { id, elite: [e.filter((x) => x.outcome === 'sieg').length, e.length] as [number, number], moeglich: da.length, angeboten: g.length, gespielt: r.length, erfolg: w.length, verloren: r.filter((x) => x.outcome === 'niederlage').length, wertErfolg: mw(w.map((x) => x.bonus + x.ware)), wert: mw(r.map((x) => (x.outcome === 'sieg' ? x.bonus + x.ware : 0))) };
  };
  const mod = (id: string) => {
    const r = L.filter((x) => x.mod === id);
    return { id: id || 'ohne', gespielt: r.length, erfolg: r.filter((x) => x.outcome === 'sieg').length, verloren: r.filter((x) => x.outcome === 'niederlage').length };
  };
  const rab = L.filter((x) => x.rabatt >= 0);
  return { missionen: (Object.keys(MISSION_AB) as MissionId[]).map(zeile), mods: ['', ...Object.keys(GEFECHT_MODS)].map(mod), rabatt: [rab.length, mw(rab.map((x) => x.rabatt))] as [number, number] };
}
function zeigeAngebote(F: Fair[]) {
  const a = angebote(F);
  console.log('\nAngebot je Mission (ohne Boss, Anteil an den Gefechten, ab denen es sie gibt)\nMission         | angeboten | gespielt | Erfolg | Run zu Ende | Wert bei Erfolg | Wert je Versuch | Erfolg in Elite');
  for (const m of a.missionen) console.log(`${MISSIONS[m.id].name.padEnd(15)} | ${pct(m.angeboten, m.moeglich).padStart(9)} | ${String(m.gespielt).padStart(8)} | ${pct(m.erfolg, m.gespielt)} | ${pct(m.verloren, m.gespielt).padStart(11)} | ${num(m.wertErfolg).padStart(15)} | ${num(m.wert).padStart(15)} | ${`${pct(...m.elite).trim()} von ${m.elite[1]}`.padStart(15)}`);
  console.log(`Gespielt bis Wert je Versuch: normale Gefechte. Wert: Gold plus Waren zum Shop-Preis, ohne Rabatt. Söldner-Rabatt: ${a.rabatt[0]}-mal, im Schnitt ${a.rabatt[1].toFixed(1)} Gold gespart`);
  console.log('\nModifikator     | gespielt | Erfolg | Run zu Ende');
  for (const m of a.mods) console.log(`${(m.id === 'ohne' ? 'ohne' : GEFECHT_MODS[m.id as GefechtModId].name).padEnd(15)} | ${String(m.gespielt).padStart(8)} | ${pct(m.erfolg, m.gespielt)} | ${pct(m.verloren, m.gespielt).padStart(11)}`);
}

/* ---------- Ganze Runs (--run) ---------- */

interface RunOut {
  /** Gefechte, die erreicht wurden (bei Abbruch: bis dahin) */
  reached: number;
  won: boolean;
  /** Gold je überstandenem Gefecht (Gefecht, Missionsbonus, Sold) */
  gold: { n: number; g: number; earned: number; bonus: number; sold: number }[];
  /** Käufe vor Gefecht 5 */
  bought5: number;
  stuck: boolean;
  fair: Fair[];
}

/** Einfache Shop-Strategie: billigstes bezahlbares Angebot, Relikte und Generäle zuerst, keine Befehlskarten. */
function shopBot(run: Run) {
  let k = 0;
  for (;;) {
    const ok = run.shop.map((o, i) => ({ o, i })).filter(({ o, i }) => o.kind !== 'order' && !canBuy(run, i));
    if (!ok.length) return k;
    ok.sort((a, b) => a.o.price - b.o.price);
    buy(run, ok[0]!.i);
    k++;
  }
}

/** Auslöser je Relikt und Bau über alle Gefechte, und in wie vielen Runs sie gekauft wurden */
const TRIG: Record<string, number> = {}, OWNED: Record<string, number> = {};
function tally() {
  for (const [k, v] of Object.entries(S.G?.battle?.trig || {})) TRIG[k] = (TRIG[k] || 0) + v;
}
function owned(run: Run) {
  for (const id of new Set([...run.relics.map((r) => r.id), ...run.buildings.map((o) => o.id)])) OWNED[id] = (OWNED[id] || 0) + 1;
}

async function playRun(seed: number, bis = Infinity): Promise<RunOut> {
  Math.random = rng(seed * 7919 + 1);
  setProfil(PROFIL === 'neu' ? neuesProfil() : allesFrei());
  const r = rng(seed * 104729 + 3), run = (S.run = newRun(seed));
  start(run, r);
  if (BOSS) run.bosses = [BOSS, BOSS];
  const out: RunOut = { reached: 1, won: false, gold: [], bought5: 0, stuck: false, fair: [] };
  for (;;) {
    out.reached = run.n;
    // Mission: in Pflichtgefechten Halten, wenn angeboten, sonst die mit weniger Kronen (wie ein vorsichtiger Mensch), sonst zufällig
    const h = run.missions.findIndex((m) => m.id === 'halten'), kr = run.missions.map((m) => m.kronen ?? kronen(run, m));
    chooseMission(run, !isPflicht(run.n, run.length) ? (r() < 0.5 ? 0 : 1) : h >= 0 ? h : (kr[1] ?? 3) < kr[0]! ? 1 : 0);
    const g0 = run.gold;
    if (!(await fight())) return { ...out, stuck: true };
    tally();
    nimmGeneral(run);
    out.fair.push(fair());
    if (run.result!.outcome === 'niederlage') return (owned(run), out);
    const res = run.result!;
    out.gold.push({ n: run.n, g: run.gold - g0, earned: res.earned, bonus: res.bonus, sold: res.sold ?? 0 });
    afterResult(run, r);
    if (run.stage === 'won') return (owned(run), { ...out, won: true });
    if (run.stage === 'promo') promote(run, (r() * run.promo.length) | 0, r);
    const k = shopBot(run);
    if (run.n < 5) out.bought5 += k;
    leaveShop(run, r);
    if (run.n > bis) return { ...out, reached: run.n };
  }
}

/* ---------- Alle Paare aus Volk und Merkmal (--paare) ---------- */

if (process.argv.includes('--paare')) {
  const paare = VOELKER.filter((v) => v.playable).flatMap((v) => MERKMALE.filter((m) => paarErlaubt(v.id, m.id)).map((m) => ({ v: v.id, m: m.id })));
  const parts = await spread(async () => {
    const out: RunOut[][] = [];
    for (const { v, m } of paare) {
      VOLK = v;
      MERKMAL = m;
      const L: RunOut[] = [];
      for (let s = FROM; s < FROM + SEEDS; s++) L.push(await playRun(s, actRange(0, RUN_LENGTH)[1]));
      out.push(L);
    }
    return out;
  });
  if (RAW) await raw(parts[0]);
  const rows = paare.map(({ v, m }, i) => {
    const ok = parts.flatMap((p) => p[i]!).filter((x) => !x.stuck), N = ok.length, gold = ok.flatMap((x) => x.gold).filter((g) => g.n <= actRange(0, RUN_LENGTH)[1]);
    return {
      name: paarName(v, m), N, g5: ok.filter((x) => x.reached >= 5).length / N, boss: ok.filter((x) => x.reached > 10).length / N,
      gold: gold.reduce((a, g) => a + g.g, 0) / Math.max(1, gold.length),
    };
  });
  // Ausreißer: weiter als AUS Standardabweichungen des Stichprobenfehlers und mindestens um die Hälfte über oder unter dem Durchschnitt
  const AUS = 3, mark = (k: 'g5' | 'boss') => {
    const mw = rows.reduce((a, r) => a + r[k], 0) / rows.length;
    return (r: (typeof rows)[number]) => (Math.abs(r[k] - mw) > AUS * Math.sqrt((mw * (1 - mw)) / r.N) && (r[k] > mw * 1.5 || r[k] < mw / 1.5) ? (r[k] > mw ? ' ▲' : ' ▼') : '  ');
  };
  const m5 = mark('g5'), mB = mark('boss');
  console.log(`Alle Paare, Bot ${BOT}, Profil ${PROFIL}: ${SEEDS} Seeds je Paar (▲/▼ starker Ausreißer)\n`);
  console.log(`${'Paar'.padEnd(34)} | Gefecht 5 erreicht | Boss 10 besiegt | Gold Akt 1`);
  for (const r of rows) console.log(`${r.name.padEnd(34)} | ${(pct1(r.g5, 1) + m5(r)).padStart(18)} | ${(pct1(r.boss, 1) + mB(r)).padStart(15)} | ${num(r.gold)}`);
  Math.random = realRandom;
  process.exit(0);
}

/* ---------- Missionen im Vergleich (--missionen) ---------- */

if (process.argv.includes('--missionen')) {
  const BLOCK = [[1, 2, 3, 4], [6, 7, 8, 9]], IDS: MissionId[] = ['halten', 'schluessel', 'landnahme', 'region', 'sturm', 'blitz', 'karawane'], voelker = VOELKER.filter((v) => v.playable);
  type Zelle = { sieg: number; aus: number; wert: number; bonus: number; k: number };
  const parts = await spread(async () => {
    const out: Zelle[] = [];
    for (const v of voelker)
      for (const b of BLOCK)
        for (const id of IDS) {
          VOLK = v.id;
          const z: Zelle = { sieg: 0, aus: 0, wert: 0, bonus: 0, k: 0 };
          for (let s = FROM; s < FROM + SEEDS; s++) {
            const x = await play(b[s % b.length]!, s, id);
            if (!x) continue;
            z.k++;
            z.sieg += +(x.outcome === 'sieg');
            z.aus += +(x.outcome === 'niederlage');
            z.wert += x.outcome === 'niederlage' ? 0 : x.earned + x.bonus + x.fair.ware;
            z.bonus += x.bonus + x.fair.ware;
          }
          out.push(z);
        }
    return out;
  });
  if (RAW) await raw(parts[0]);
  console.log(`Missionen im Vergleich, Bot ${BOT}: ${SEEDS} Gefechte je Zeile\n`);
  console.log('Volk         | Gefecht | Mission         | Erfolg | Run zu Ende | Wert der Belohnung | Wert gesamt');
  let i = 0;
  for (const v of voelker)
    for (const b of BLOCK)
      for (const id of IDS) {
        const z = parts.map((p) => p[i]!).reduce((a, x) => ({ sieg: a.sieg + x.sieg, aus: a.aus + x.aus, wert: a.wert + x.wert, bonus: a.bonus + x.bonus, k: a.k + x.k }));
        i++;
        console.log(`${v.name.padEnd(12)} | ${`${b[0]}–${b.at(-1)}`.padEnd(7)} | ${MISSIONS[id].name.padEnd(15)} | ${pct(z.sieg, z.k)} | ${pct(z.aus, z.k).padStart(11)} | ${num(z.bonus / z.k).padStart(18)} | ${num(z.wert / z.k).padStart(11)}`);
      }
  Math.random = realRandom;
  process.exit(0);
}

if (process.argv.includes('--run')) {
  if (!RAW && !JSON_AUS) console.log(`Kronenfeldzug-Simulation ganzer Runs: ${SEEDS} Seeds, Volk ${VOLK}${MERKMAL ? `, Merkmal ${MERKMAL}` : ''}, Bot ${BOT}, Profil ${PROFIL}, Beförderung zufällig, Shop: billigstes Angebot\n`);
  const runs: RunOut[] = [];
  const add = (to: Record<string, number>, from: Record<string, number>) => Object.entries(from).forEach(([k, v]) => (to[k] = (to[k] || 0) + v));
  const parts = await spread(async () => {
    const out: RunOut[] = [];
    for (let s = FROM; s < FROM + SEEDS; s++) out.push(await playRun(s));
    return { zuLang, runs: out, trig: { ...TRIG }, owned: { ...OWNED } };
  });
  if (RAW) await raw(parts[0]);
  for (const o of [TRIG, OWNED]) for (const k of Object.keys(o)) delete o[k];
  zuLang = parts.reduce((a, p) => a + p.zuLang, 0);
  for (const p of parts) runs.push(...p.runs), add(TRIG, p.trig), add(OWNED, p.owned);
  const ok = runs.filter((x) => !x.stuck), N = ok.length, act1 = actRange(0, RUN_LENGTH)[1], fairs = ok.flatMap((x) => x.fair);
  const reach = (n: number) => ok.filter((x) => x.reached >= n).length;
  const survive = (n: number) => ok.filter((x) => x.reached > n || (x.reached === n && (x.won || x.gold.some((g) => g.n === n)))).length;
  const gAll = ok.flatMap((x) => x.gold), gAct1 = gAll.filter((g) => g.n <= act1), avg = (xs: { g: number }[]) => xs.reduce((a, x) => a + x.g, 0) / Math.max(1, xs.length);
  const at5 = ok.filter((x) => x.reached >= 5);
  if (JSON_AUS) {
    const boss = Object.fromEntries((Object.keys(BOSSES) as BossId[]).map((id) => [id, [10, 20].map((n) => fairs.filter((x) => x.boss === id && x.n === n)).map((L) => [L.filter((x) => !x.an).length, L.length])]));
    console.log(JSON.stringify({ N, g5: reach(5) / N, elite5: survive(5) / N, boss10: survive(10) / N, sieg: ok.filter((x) => x.won).length / N, gold: avg(gAct1), abbruch: runs.length - N, angriffe: fairs.reduce((a, x) => a + x.angriffe, 0) / Math.max(1, fairs.length), raus1: [fairs.filter((x) => x.raus1).length, fairs.length], zuLang, boss, angebote: angebote(fairs), alle: vergleich(fairs.filter((x) => !x.boss)), elite: vergleich(fairs.filter((x) => x.n === 5)) }));
    process.exit(0);
  }
  const rows: [string, string][] = [
    ['Gefecht 1 überstanden', pct(survive(1), N)],
    ...[3, 5, 6, 10, 11, 20].map((n) => [`Gefecht ${n} erreicht`, pct(reach(n), N)] as [string, string]),
    ['Elite 5 überstanden', pct(survive(5), N)],
    ['Boss 10 überstanden', pct(survive(10), N)],
    ['Run gewonnen', pct(ok.filter((x) => x.won).length, N)],
    ['Gold je überstandenem Gefecht, Akt 1', num(avg(gAct1))],
    ['  davon Gebiete, Beute, Steuern', num(avg(gAct1.map((g) => ({ g: g.earned }))))],
    ['  davon Missionsbonus', num(avg(gAct1.map((g) => ({ g: g.bonus }))))],
    ['  davon Sold', num(avg(gAct1.map((g) => ({ g: g.sold }))))],
    ['Gold je überstandenem Gefecht, alle', num(avg(gAll))],
    ['Gold Akt 1 in Preisen eines gewöhnlichen Angebots', num(avg(gAct1.map((g) => ({ g: g.g / priceOf(g.n, 'relic', 0) }))))],
    ['Gold je Gefecht 1 / 3 / 5 / 8', [1, 3, 5, 8].map((n) => avg(gAll.filter((g) => g.n === n)).toFixed(0)).join(' / ').padStart(6)],
    ['Käufe bis Gefecht 5 (wer es erreicht)', num(at5.reduce((a, x) => a + x.bought5, 0) / Math.max(1, at5.length))],
    ['Hauptstadt fällt in Runde 1 (je Gefecht)', pct1(fairs.filter((f) => f.cap === 1).length, fairs.length)],
    ['Hauptstadt fällt in Runde 2 (je Gefecht)', pct1(fairs.filter((f) => f.cap === 2).length, fairs.length)],
    ['Besitzerwechsel je Gebiet', avg(fairs.map((f) => ({ g: f.swaps }))).toFixed(2).padStart(6)],
    ['Abbrüche', String(runs.length - N).padStart(6)],
    [`  davon Bossgefechte über ${BOSS_RUNDEN} Runden`, String(zuLang).padStart(6)],
  ];
  for (const [k, v] of rows) console.log(`${k.padEnd(40)} ${v}`);
  details(fairs);
  zeigeAngebote(fairs);
  zeigeVergleich('Alle Gefechte ohne Boss', fairs.filter((x) => !x.boss));
  zeigeVergleich('Elitegefecht 5', fairs.filter((x) => x.n === 5));
  bossTabelle(fairs);
  console.log('\nRelikte und Bauten: in wie vielen Runs gekauft, Auslöser gesamt');
  for (const id of [...new Set([...Object.keys(OWNED), ...Object.keys(TRIG)])].sort()) console.log(`${id.padEnd(14)} ${String(OWNED[id] || 0).padStart(5)} Runs ${String(TRIG[id] || 0).padStart(7)} Auslöser`);
  Math.random = realRandom;
  process.exit(0);
}

const parts = await spread(async () => {
  const out: Record<number, (One | null)[]> = {};
  for (const n of NS) {
    out[n] = [];
    for (let s = FROM; s < FROM + SEEDS; s++) out[n].push(await play(n, s));
  }
  return out;
});
if (RAW) await raw(parts[0]);
console.log(`Kronenfeldzug-Simulation: ${SEEDS} Seeds je Gefecht, Volk ${VOLK}${MERKMAL ? `, Merkmal ${MERKMAL}` : ''}, Bot ${BOT}, ohne Shop, ${PROMO ? 'mit n−1 zufälligen Beförderungen' : 'ohne Beförderung'}\n`);
console.log('Gefecht |   Sieg |   Teil | Niederl. | Überstanden | Gold Gefecht | Missionsbonus | Gold gesamt | Gold im Sieg | Hauptst. R1 | Hauptst. R2 | Wechsel | Abbrüche');
console.log('------- | ------ | ------ | -------- | ----------- | ------------ | ------------- | ----------- | ------------ | ----------- | ----------- | ------- | --------');
const all: One[] = [];
for (const n of NS) {
  const got = parts.flatMap((p) => p[n]!), res = got.filter((o) => !!o), stuck = got.length - res.length;
  all.push(...res);
  const c = (o: Outcome) => res.filter((x) => x.outcome === o).length,
    avg = (f: (x: One) => number, xs = res) => xs.reduce((a, x) => a + f(x), 0) / Math.max(1, xs.length),
    wins = res.filter((x) => x.outcome === 'sieg');
  console.log(
    `${String(n).padStart(7)} | ${pct(c('sieg'), res.length)} | ${pct(c('teil'), res.length)} | ${pct(c('niederlage'), res.length).padStart(8)} | ${pct(res.length - c('niederlage'), res.length).padStart(11)} | ${num(avg((x) => x.earned)).padStart(12)} | ${num(avg((x) => x.bonus)).padStart(13)} | ${num(avg((x) => x.earned + x.bonus)).padStart(11)} | ${num(avg((x) => x.earned + x.bonus, wins)).padStart(12)} | ${pct1(res.filter((x) => x.fair.cap === 1).length, res.length).padStart(11)} | ${pct1(res.filter((x) => x.fair.cap === 2).length, res.length).padStart(11)} | ${avg((x) => x.fair.swaps).toFixed(2).padStart(7)} | ${String(stuck).padStart(8)}`,
  );
}
details(all.map((x) => x.fair));
bossTabelle(all.map((x) => x.fair));
console.log('\nKronen: Erfolg je Mission und angezeigter Schwierigkeit');
for (const id of [...new Set(all.map((x) => x.mission))].sort())
  console.log(`${id.padEnd(10)} ${[1, 2, 3].map((k) => { const r = all.filter((x) => x.mission === id && x.kronen === k); return `${k}: ${pct(r.filter((x) => x.outcome === 'sieg').length, r.length)} von ${String(r.length).padStart(4)}`; }).join(' · ')}`);
if (process.argv.includes('--last')) for (const x of all) console.log('LAST', x.mission, x.last.toFixed(3), x.outcome);
Math.random = realRandom;
process.exit(0);
