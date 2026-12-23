import {
  NEUTRAL_BASE, NEUTRAL_NAME, NEUTRAL_STEP, RUECK_FAKTOR, RUECK_GEWICHT, RUECK_MAX, RUECK_PASSIV, RUECK_PLUS, RUECK_RUHEND, RUECK_RUNDEN, RUECK_SCHWACH,
} from './data.ts';
import type { BeobArt, Beobachtung, RepEv, Report } from './types.ts';

/* ---------- Rückschau „Was auffiel“: Tatsachen aus dem Analyse-Log, ohne DOM und ohne Spielzustand ---------- */

/** Der Mensch ist im Bericht immer Spieler 0. */
const DU = 0;

/** Stand aller Gebiete: Besitzer und Armeen */
interface Stand {
  r: number;
  o: number[];
  a: number[];
}
const num = (e: RepEv, k: string) => (e.d?.[k] as number | undefined) ?? -1;
/** Stand zu Beginn jeder Runde */
const staende = (R: Report): Stand[] => R.ev.filter((e) => e.k === 'stand').map((e) => ({ r: e.r, o: e.d!.besitzer as number[], a: e.d!.armeen as number[] }));
const endstand = (R: Report): Stand | null => (R.end?.besitzer && R.end.armeen ? { r: R.end.runde + 1, o: R.end.besitzer, a: R.end.armeen } : null);

const name = (R: Report, t: number) => R.head.gebiete.find((g) => g.id === t)?.name ?? String(t);
const nachbarn = (R: Report, t: number) => R.head.gebiete.find((g) => g.id === t)?.nachbarn ?? [];
const armeen = (n: number) => `${n} ${n === 1 ? 'Armee' : 'Armeen'}`;
/** Aufzählung: „A, B und C“ */
export const liste = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}` : (a[0] ?? ''));
const beob = (art: BeobArt, m: string, t: number[], anteil = 1): Beobachtung => ({ art, m, t, w: RUECK_GEWICHT[art] * Math.min(1, anteil) });

const steht = (R: Report, s: Stand) => s.o[R.head.hauptstadt] === DU;
/** So viele Gebiete fehlen der Mission in diesem Stand; 0, wenn sie kein Land braucht. */
function luecke(R: Report, s: Stand) {
  const z = R.head.ziel;
  if (z?.id === 'landnahme') return Math.max(0, (z.anzahl ?? 0) - R.head.gebiete.filter((g) => s.o[g.id] === DU).length);
  if (z?.id === 'region') return (z.gebiete ?? []).filter((t) => s.o[t] !== DU).length;
  return 0;
}
/** Lücke am Ende. Fällt die Hauptstadt, hat nicht fehlendes Land entschieden: dann 0. */
function fehlt(R: Report) {
  const e = endstand(R);
  return e && steht(R, e) ? luecke(R, e) : 0;
}
/** Zählt t für die Mission? Bei Landnahme jedes Gebiet, bei Region nur die Zielgebiete. */
const zaehlt = (R: Report, t: number) => R.head.ziel?.id !== 'region' || !!R.head.ziel.gebiete?.includes(t);
const angriffe = (R: Report, t = -1) => R.ev.filter((e) => e.k === 'angriff' && e.p === DU && (t < 0 || num(e, 'd') === t));

/** Hauptstadt verloren: an wen, von wo und ob der Angriff angekündigt war. */
export function hauptstadtVerloren(R: Report): Beobachtung | null {
  const cap = R.head.hauptstadt, i = R.ev.findLastIndex((e) => e.k === 'erobert' && e.p !== DU && num(e, 'd') === cap);
  if (i < 0 || R.end?.ausgang !== 'niederlage') return null;
  const e = R.ev[i]!, von = num(e, 'a'), plan = R.ev.slice(0, i).findLast((x) => x.k === 'ankuendigung' && x.p === e.p && x.d?.a !== undefined);
  const an = !!plan && num(plan, 'd') === cap && num(plan, 'a') === von;
  return beob('hauptstadt', `Deine Hauptstadt ${name(R, cap)} fiel in Runde ${e.r}. Angreifer: ${R.head.spieler[e.p]} aus ${name(R, von)}, ${an ? `angekündigt in Runde ${plan.r} mit ${armeen(num(plan, 'groesse'))}` : 'ohne Ankündigung'}.`, [cap, von]);
}

/** Freie Lande neben dir, die lange schwach besetzt waren und die du nie angegriffen hast, obwohl Land fehlte. */
export function verpassteGebiete(R: Report): Beobachtung | null {
  const k = fehlt(R), end = endstand(R), frei = R.head.spieler.indexOf(NEUTRAL_NAME), normal = NEUTRAL_BASE + Math.floor(R.head.n / NEUTRAL_STEP);
  if (!k || !end || frei < 0) return null;
  const S = staende(R), schwach = (s: Stand, t: number) => s.o[t] === frei && s.a[t]! <= normal;
  const L = R.head.gebiete.flatMap(({ id: t }) => {
    if (!zaehlt(R, t) || !schwach(end, t) || angriffe(R, t).length) return [];
    // Vom Ende rückwärts: die Runden, in denen es ununterbrochen frei und schwach war
    let von = S.length;
    while (von > 0 && schwach(S[von - 1]!, t)) von--;
    const da = S.slice(von).filter((s) => nachbarn(R, t).some((v) => s.o[v] === DU));
    if (da.length < RUECK_RUNDEN) return [];
    const a = [...da.map((s) => s.a[t]!), end.a[t]!];
    return [{ t, runden: da.length, min: Math.min(...a), max: Math.max(...a) }];
  });
  if (!L.length) return null;
  L.sort((x, y) => x.max - y.max || y.runden - x.runden);
  const top = L.slice(0, 3), eins = top.length === 1, min = Math.min(...top.map((x) => x.min)), max = Math.max(...top.map((x) => x.max));
  return beob('verpasst', `${liste(top.map((x) => name(R, x.t)))} ${eins ? 'grenzte' : 'grenzten'} an dein Land und ${eins ? 'hatte' : 'hatten'} bis zum Ende ${min === max ? 'nur' : 'höchstens'} ${armeen(max)}.`, top.map((x) => x.t), L.length / k);
}

/** Runden ohne einen einzigen Angriff, obwohl der Mission zu Beginn der Runde Land fehlte. */
export function rundenOhneAngriff(R: Report): Beobachtung | null {
  if (!fehlt(R)) return null;
  const S = staende(R), mit = new Set(angriffe(R).map((e) => e.r)), ohne = S.filter((s) => luecke(R, s) > 0 && !mit.has(s.r)).length;
  return ohne >= RUECK_PASSIV ? beob('passiv', `Du hast in ${ohne} von ${S.length} Runden nicht angegriffen.`, [], ohne / S.length) : null;
}

/** Zielgebiet, das neben dir lag, erst schwach war und dann bis zum Ende viel stärker. */
export function staerkerGeworden(R: Report): Beobachtung | null {
  const k = fehlt(R), end = endstand(R);
  if (!k || !end || R.head.ziel?.id !== 'region') return null;
  const S = staende(R);
  let best: { t: number; r: number; a: number; b: number; fest: boolean } | null = null;
  for (const t of R.head.ziel.gebiete ?? []) {
    if (end.o[t] === DU) continue;
    for (let i = 0; i + 1 < S.length; i++) {
      const s = S[i]!, a = s.a[t]!;
      if (s.o[t] === DU || a > RUECK_SCHWACH || !nachbarn(R, t).some((v) => s.o[v] === DU)) continue;
      if (angriffe(R, t).some((e) => e.r <= s.r)) continue;
      const spaeter = [...S.slice(i + 1), end], w = spaeter.map((x) => (x.o[t] === DU ? 0 : x.a[t]!)), b = Math.min(...w);
      if (b < a + RUECK_PLUS || b < a * RUECK_FAKTOR || (best && b - a <= best.b - best.a)) continue;
      best = { t, r: s.r, a, b, fest: w.every((x) => x === b) };
    }
  }
  return best && beob('gewachsen', `${name(R, best.t)} hatte in Runde ${best.r} nur ${armeen(best.a)}, ab Runde ${best.r + 1} waren es ${best.fest ? '' : 'mindestens '}${best.b}.`, [best.t], 1 / k);
}

/** Armeen im Hinterland, während ein erreichbares Gebiet mit weniger Armeen an einen Gegner oder die nächste Welle fiel. */
export function ungenutzteArmeen(R: Report): Beobachtung | null {
  const end = endstand(R);
  if (!end) return null;
  const S = staende(R), weit = R.head.werte.beweglichkeit;
  type Fund = { t: number; n: number; d: number; v: number; r: number; welle: boolean };
  let best: Fund | null = null;
  S.forEach((s, i) => {
    const nach = S[i + 1] ?? end, mein = (t: number) => s.o[t] === DU;
    /** Armeen des Verteidigers, als der Angriff begann, der ihm das Gebiet nahm */
    const fiel = R.ev.flatMap((e) => {
      // Wellen landen vor dem Stand der neuen Runde
      if (e.k === 'welle' && e.r === s.r + 1 && e.p === DU && mein(num(e, 't')) && nach.o[num(e, 't')] !== DU) return [{ d: num(e, 't'), v: num(e, 'vorher'), welle: true }];
      if (e.r !== s.r || e.k !== 'erobert' || e.p === DU || num(e, 'von') !== DU || !mein(num(e, 'd'))) return [];
      const a = R.ev.find((x) => x.r === e.r && x.k === 'angriff' && x.p === e.p && num(x, 'd') === num(e, 'd'));
      return a ? [{ d: num(e, 'd'), v: (a.d!.vorher as number[])[1]!, welle: false }] : [];
    });
    for (const { id: t } of R.head.gebiete) {
      if (t === R.head.hauptstadt || !mein(t) || nach.o[t] !== DU || nachbarn(R, t).some((v) => !mein(v))) continue;
      const n = Math.min(s.a[t]!, nach.a[t]!);
      if (n < RUECK_RUHEND) continue;
      // Über eigenes Land mit einer Verschiebung erreichbar?
      const dist = new Map([[t, 0]]), q = [t];
      for (let h = 0; h < q.length; h++) for (const v of nachbarn(R, q[h]!)) if (!dist.has(v) && mein(v) && dist.get(q[h]!)! < weit) (dist.set(v, dist.get(q[h]!)! + 1), q.push(v));
      for (const f of fiel) if (dist.has(f.d) && f.v < n && (!best || n - f.v > best.n - best.v)) best = { t, n, ...f, r: s.r };
    }
  });
  const b = best as Fund | null;
  return b && beob('ruhend', `In Runde ${b.r} standen ${armeen(b.n)} in ${name(R, b.t)} ohne feindlichen Nachbarn. ${name(R, b.d)} fiel mit ${armeen(b.v)} ${b.welle ? 'an die nächste Welle' : 'in derselben Runde'}.`, [b.t, b.d], fehlt(R) ? 1 / fehlt(R) : 1);
}

/** Die wichtigsten Beobachtungen nach Teilerfolg oder Niederlage, höchstens RUECK_MAX; nach einem Sieg keine. */
export function rueckschau(R: Report): Beobachtung[] {
  if (!R.end || R.end.ausgang === 'sieg') return [];
  return [hauptstadtVerloren, verpassteGebiete, rundenOhneAngriff, staerkerGeworden, ungenutzteArmeen]
    .flatMap((f) => f(R) ?? [])
    .sort((a, b) => b.w - a.w)
    .slice(0, RUECK_MAX);
}
