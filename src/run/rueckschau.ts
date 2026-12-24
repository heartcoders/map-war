import { HORDE_NAME, NEUTRAL_NAME, SCHLUESSEL_PUNKTE, RUECK_FAKTOR, RUECK_FAST, RUECK_GEWICHT, RUECK_MAX, RUECK_PLUS, RUECK_RUHEND, RUECK_SCHWACH } from './data.ts';
import { worthIt } from './battle.ts';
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
/** Stand nach jedem deiner Züge, mit der Stelle im Verlauf */
const zugenden = (R: Report) => R.ev.flatMap((e, i) => (e.k === 'zugende' ? [{ i, r: e.r, o: e.d!.besitzer as number[], a: e.d!.armeen as number[] }] : []));
const endstand = (R: Report): Stand | null => (R.end?.besitzer && R.end.armeen ? { r: R.end.runde + 1, o: R.end.besitzer, a: R.end.armeen } : null);

const name = (R: Report, t: number) => R.head.gebiete.find((g) => g.id === t)?.name ?? String(t);
const nachbarn = (R: Report, t: number) => R.head.gebiete.find((g) => g.id === t)?.nachbarn ?? [];
const armeen = (n: number) => `${n} ${n === 1 ? 'Armee' : 'Armeen'}`;
/** Aufzählung: „A, B und C“ */
export const liste = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}` : (a[0] ?? ''));
/** Name mit Artikel im 4. Fall: „die Sturmmark“, „den Salzbund“, „Haus Vorrn“ */
export const akkusativ = (n: string) => n.replace(/^Die /, 'die ').replace(/^Der /, 'den ').replace(/^Das /, 'das ').replace(/^Freie /, 'die Freien ');
const beob = (art: BeobArt, m: string, t: number[], anteil = 1): Beobachtung => ({ art, m, t, w: RUECK_GEWICHT[art] * Math.min(1, anteil) });

/** Missionen, bei denen bestimmte Gebiete zählen; die Karawane hat zwar ein Ziel, braucht aber kein Land am Ende */
const mitGebieten = (R: Report) => ['region', 'sturm', 'schluessel'].includes(R.head.ziel?.id ?? '');
const steht = (R: Report, s: Stand) => s.o[R.head.hauptstadt] === DU;
/** So viele Gebiete fehlen der Mission in diesem Stand; 0, wenn sie kein Land braucht. */
function luecke(R: Report, s: Stand) {
  const z = R.head.ziel;
  if (z?.id === 'landnahme' || z?.id === 'blitz') return Math.max(0, (z.anzahl ?? 0) - R.head.gebiete.filter((g) => s.o[g.id] === DU).length);
  if (mitGebieten(R)) return (z!.gebiete ?? []).filter((t) => s.o[t] !== DU).length;
  return 0;
}
/** Lücke am Ende. Fällt die Hauptstadt, hat nicht fehlendes Land entschieden: dann 0. */
function fehlt(R: Report) {
  const e = endstand(R);
  return e && steht(R, e) ? luecke(R, e) : 0;
}
/** Zählt t für die Mission? Bei Landnahme und Blitzkrieg jedes Gebiet, sonst nur die Zielgebiete. */
const zaehlt = (R: Report, t: number) => !mitGebieten(R) || !!R.head.ziel?.gebiete?.includes(t);
const angriffe = (R: Report, t = -1) => R.ev.filter((e) => e.k === 'angriff' && e.p === DU && (t < 0 || num(e, 'd') === t));

/** Armeen neben t, deren Besitzer selbst angreift (nicht Grenzhorden und Freie Lande); je Stapel bleibt eine zurück */
const bedrohung = (R: Report, s: Stand, t: number) =>
  nachbarn(R, t).filter((v) => s.o[v]! > DU && ![HORDE_NAME, NEUTRAL_NAME].includes(R.head.spieler[s.o[v]!]!)).reduce((n, v) => n + s.a[v]! - 1, 0);
/**
 * Freie Armeen in deinem Gebiet t: so viele hätten gehen können, ohne dass sich danach ein Angriff
 * der sichtbaren Stapel nebenan auf t gelohnt hätte. Mindestens eine bleibt immer.
 */
function freie(R: Report, s: Stand, t: number) {
  const feind = bedrohung(R, s, t);
  let bleibt = 1;
  while (feind > 0 && worthIt(feind, bleibt)) bleibt++;
  return Math.max(0, s.a[t]! - bleibt);
}
/** „ohne starken Feind nebenan“ stimmt nur, wenn der größere Teil frei war */
const lage = (R: Report, s: Stand, t: number) => (freie(R, s, t) * 2 > s.a[t]! ? ' ohne starken Feind nebenan' : `, ${freie(R, s, t)} davon frei`);

/** Hauptstadt verloren: wann, an wen, von wo, und was nach deinem Zug dort und nebenan stand. */
export function hauptstadtVerloren(R: Report): Beobachtung | null {
  const cap = R.head.hauptstadt, i = R.ev.findLastIndex((e) => e.k === 'erobert' && e.p !== DU && num(e, 'd') === cap);
  if (i < 0 || R.end?.ausgang !== 'niederlage') return null;
  const e = R.ev[i]!, von = num(e, 'a'), s = zugenden(R).findLast((x) => x.i < i);
  const stand = s && s.o[cap] === DU && s.o[von] === e.p ? ` Nach deinem Zug standen dort ${armeen(s.a[cap]!)}, in ${name(R, von)} ${s.a[von]}.` : '';
  return beob('hauptstadt', `Deine Hauptstadt ${name(R, cap)} fiel in Runde ${e.r} an ${akkusativ(R.head.spieler[e.p]!)} aus ${name(R, von)}.${stand}`, [cap, von]);
}

/** Ziel erreicht oder fast erreicht und wieder verloren: der beste Stand und wohin die Gebiete danach gingen. */
export function verlauf(R: Report): Beobachtung | null {
  const k = fehlt(R), Z = zugenden(R);
  if (!k || !Z.length) return null;
  const best = Z.reduce((x, y) => (luecke(R, y) <= luecke(R, x) ? y : x)), l = luecke(R, best);
  if (l > RUECK_FAST || l >= k) return null;
  const weg = new Map<string, number>(), t: number[] = [];
  for (const e of R.ev.slice(best.i + 1)) {
    const welle = e.k === 'welle' && e.p === DU && /überrannt/.test(e.m), unruhe = e.k === 'unruhe' && num(e, 'armeen') === 0;
    const an = welle ? 'Wellen' : unruhe ? 'Unruhe' : e.k === 'erobert' && e.p !== DU && num(e, 'von') === DU ? akkusativ(R.head.spieler[e.p]!) : '', g = num(e, an && !welle && !unruhe ? 'd' : 't');
    if (!an || !zaehlt(R, g)) continue;
    weg.set(an, (weg.get(an) ?? 0) + 1);
    t.push(g);
  }
  if (!weg.size) return null;
  const alle = mitGebieten(R) ? R.head.ziel!.gebiete!.length : R.head.ziel!.anzahl!, L = [...weg].sort((a, b) => b[1] - a[1]).map(([an, n]) => `${n} an ${an}`);
  const verloren = L.length > 2 ? `${liste(L)} verloren` : `${L[0]} verloren${L[1] ? ` und ${L[1]}` : ''}`;
  // Bei Landnahme können es auch mehr als nötig gewesen sein
  const hatte = mitGebieten(R) ? alle - l : R.head.gebiete.filter((x) => best.o[x.id] === DU).length;
  return beob('verlauf', `Nach Runde ${best.r} hattest du ${hatte} von ${alle} ${mitGebieten(R) ? 'Zielgebieten' : 'Gebieten'}. Danach ${weg.size === 1 && L[0]!.startsWith('1 ') ? 'ging' : 'gingen'} ${verloren}.`, [...new Set(t)]);
}

/** Ein Gebiet, das der Mission fehlte und das freie Armeen nebenan leicht hätten angreifen können; angegriffen hast du es nie. */
export function verpassteGebiete(R: Report): Beobachtung | null {
  const k = fehlt(R), end = endstand(R);
  if (!k || !end) return null;
  type Fund = { s: Stand; t: number; v: number; frei: number; runden: number };
  const L: Fund[] = [];
  for (const { id: t } of R.head.gebiete) {
    if (!zaehlt(R, t) || end.o[t] === DU || angriffe(R, t).length) continue;
    for (const v of nachbarn(R, t)) {
      const S = zugenden(R).filter((s) => s.o[t] !== DU && s.o[v] === DU && worthIt(freie(R, s, v), s.a[t]!)), s = S[S.length - 1];
      if (s) L.push({ s, t, v, frei: freie(R, s, v) - s.a[t]!, runden: S.length });
    }
  }
  if (!L.length) return null;
  const { s, t, v } = L.reduce((x, y) => (y.runden - x.runden || y.frei - x.frei) > 0 ? y : x);
  return beob('verpasst', `In ${name(R, v)} standen ${armeen(s.a[v]!)}${lage(R, s, v)}. ${name(R, t)} daneben hatte nur ${s.a[t]}.`, [v, t], 1 / k);
}

/** Zielgebiet, das neben dir lag, erst schwach war und dann bis zum Ende viel stärker; nur wenn du damals genug freie Armeen hattest. */
export function staerkerGeworden(R: Report): Beobachtung | null {
  const k = fehlt(R), end = endstand(R);
  if (!k || !end || !mitGebieten(R)) return null;
  const S = zugenden(R);
  let best: { t: number; r: number; a: number; b: number; fest: boolean } | null = null;
  for (const t of R.head.ziel!.gebiete ?? []) {
    if (end.o[t] === DU) continue;
    for (let i = 0; i < S.length; i++) {
      const s = S[i]!, a = s.a[t]!;
      if (s.o[t] === DU || a > RUECK_SCHWACH || !nachbarn(R, t).some((v) => s.o[v] === DU && worthIt(freie(R, s, v), a))) continue;
      if (angriffe(R, t).some((e) => e.r <= s.r)) continue;
      const w = [...S.slice(i + 1), end].map((x) => (x.o[t] === DU ? 0 : x.a[t]!)), b = Math.min(...w);
      if (b < a + RUECK_PLUS || b < a * RUECK_FAKTOR || (best && b - a <= best.b - best.a)) continue;
      best = { t, r: s.r, a, b, fest: w.every((x) => x === b) };
    }
  }
  return best && beob('gewachsen', `${name(R, best.t)} hatte nach deinem Zug in Runde ${best.r} nur ${armeen(best.a)}, danach waren es ${best.fest ? '' : 'mindestens '}${best.b}.`, [best.t], 1 / k);
}

/** Freie Armeen, auch in der Hauptstadt, während ein erreichbares Gebiet mit weniger Armeen an einen Gegner oder die nächste Welle fiel. */
export function ungenutzteArmeen(R: Report): Beobachtung | null {
  if (!endstand(R)) return null;
  const S = zugenden(R), weit = R.head.werte.beweglichkeit;
  type Fund = { s: Stand; t: number; frei: number; d: number; v: number; welle: boolean };
  let best: Fund | null = null;
  S.forEach((s, i) => {
    const mein = (t: number) => s.o[t] === DU;
    /** Was bis zu deinem nächsten Zug fiel, mit den Armeen, die dort nach deinem Zug standen */
    const fiel = R.ev.slice(s.i + 1, S[i + 1]?.i).flatMap((e) => {
      if (e.k === 'welle' && e.p === DU && /überrannt/.test(e.m)) return [{ d: num(e, 't'), welle: true }];
      return e.k === 'erobert' && e.p !== DU && num(e, 'von') === DU ? [{ d: num(e, 'd'), welle: false }] : [];
    }).filter((f) => mein(f.d));
    for (const { id: t } of R.head.gebiete) {
      const frei = mein(t) ? freie(R, s, t) : 0;
      if (frei < RUECK_RUHEND) continue;
      // Über eigenes Land mit einer Verschiebung erreichbar?
      const dist = new Map([[t, 0]]), q = [t];
      for (let h = 0; h < q.length; h++) for (const v of nachbarn(R, q[h]!)) if (!dist.has(v) && mein(v) && dist.get(q[h]!)! < weit) (dist.set(v, dist.get(q[h]!)! + 1), q.push(v));
      for (const f of fiel) if (f.d !== t && dist.has(f.d) && s.a[f.d]! < frei && (!best || frei - s.a[f.d]! > best.frei - best.v)) best = { s, t, frei, v: s.a[f.d]!, ...f };
    }
  });
  const b = best as Fund | null;
  return b && beob('ruhend', `In Runde ${b.s.r} standen in ${name(R, b.t)} ${armeen(b.s.a[b.t]!)}${lage(R, b.s, b.t)}. ${name(R, b.d)} fiel mit ${armeen(b.v)} ${b.welle ? 'an die nächste Welle' : 'in derselben Runde'}.`, [b.t, b.d], fehlt(R) ? 1 / fehlt(R) : 1);
}

/** Gute Verteidigung, die zählte: die Hauptstadt hielt einem Angriff stand, und der Feldzug geht weiter. */
export function guteWehr(R: Report): Beobachtung | null {
  const end = endstand(R), cap = R.head.hauptstadt;
  if (!end || !steht(R, end) || R.end!.ausgang !== 'teil') return null;
  // Erster Wurf je Angriff: so viele Armeen kamen an
  const L = R.ev.filter((e, i) => e.k === 'angriff' && e.p !== DU && num(e, 'd') === cap && !R.ev.slice(0, i).some((x) => x.k === 'angriff' && x.r === e.r && x.p === e.p && num(x, 'a') === num(e, 'a') && num(x, 'd') === cap));
  if (!L.length) return null;
  const n = (e: RepEv) => (e.d!.vorher as number[])[0]! - 1, e = L.reduce((x, y) => (n(y) > n(x) ? y : x));
  return beob('wehr', `Gut verteidigt: ${name(R, cap)} hielt in Runde ${e.r} ${armeen(n(e))} aus ${name(R, num(e, 'a'))} stand, der Feldzug geht weiter.`, [cap, num(e, 'a')]);
}

/** Woran Hauptstadtsturm, Karawane oder Schlüsselorte scheiterten: stärkster Angriff, letzter Ort der Karawane, Punkte je Ort. */
export function missionVerpasst(R: Report): Beobachtung | null {
  const end = endstand(R), z = R.head.ziel, Z = zugenden(R), orte = z?.gebiete ?? [];
  if (!end || !steht(R, end) || !orte.length) return null;
  if (z!.id === 'sturm') {
    const t = orte[0]!, vorher = (e: RepEv) => e.d!.vorher as number[], L = angriffe(R, t);
    if (!L.length) return beob('ziel', `Die Hauptstadt ${name(R, t)} hast du nie angegriffen.`, [t]);
    const e = L.reduce((x, y) => (vorher(y)[0]! > vorher(x)[0]! ? y : x));
    return beob('ziel', `Dein stärkster Angriff auf die Hauptstadt ${name(R, t)} kam in Runde ${e.r} aus ${name(R, num(e, 'a'))}: ${armeen(vorher(e)[0]!)} gegen ${vorher(e)[1]}.`, [num(e, 'a'), t]);
  }
  if (z!.id === 'schluessel') {
    const L = R.ev.filter((e) => e.k === 'punkte'), k = L.length ? num(L[L.length - 1]!, 'punkte') : 0, n = (t: number) => L.filter((e) => (e.d!.orte as number[]).includes(t)).length;
    return beob('ziel', `Die Schlüsselorte brachten ${k} von ${SCHLUESSEL_PUNKTE} Punkten: ${liste(orte.map((t) => `${name(R, t)} ${n(t)}`))}.`, orte.slice());
  }
  if (z!.id !== 'karawane') return null;
  const K = R.ev.filter((e) => e.k === 'karawane'), weg = K.find((e) => e.d!.verloren);
  if (weg) {
    const t = num(weg, 't'), i = R.ev.indexOf(weg), e = R.ev.slice(0, i).findLast((x) => x.k === 'erobert' && x.r === weg.r && num(x, 'd') === t), s = Z.findLast((x) => x.i < i);
    return beob('ziel', `Deine Karawane fiel in Runde ${weg.r} in ${name(R, t)}${e ? ` an ${akkusativ(R.head.spieler[e.p]!)} aus ${name(R, num(e, 'a'))}` : ''}.${s?.o[t] === DU ? ` Nach deinem Zug standen dort ${armeen(s.a[t]!)}.` : ''}`, [t, ...(e ? [num(e, 'a')] : [])]);
  }
  const t = K.length ? num(K[K.length - 1]!, 'd') : R.head.hauptstadt, D = new Map([[t, 0]]), q = [t], still = Z.filter((s) => !K.some((e) => e.r === s.r)).length;
  for (let h = 0; h < q.length; h++) for (const v of nachbarn(R, q[h]!)) if (!D.has(v)) (D.set(v, D.get(q[h]!)! + 1), q.push(v));
  const k = D.get(orte[0]!) ?? 0;
  return beob('ziel', `Deine Karawane kam bis ${name(R, t)}, bis ${name(R, orte[0]!)} ${k === 1 ? 'fehlte noch 1 Gebiet' : `fehlten noch ${k} Gebiete`}.${still ? ` In ${still} von ${Z.length} Zügen stand sie still.` : ''}`, [t, orte[0]!]);
}

/** Die wichtigsten Beobachtungen nach Teilerfolg oder Niederlage, höchstens RUECK_MAX; nach einem Sieg keine. Lob steht nie allein: es erklärt das Ergebnis nicht. */
export function rueckschau(R: Report): Beobachtung[] {
  if (!R.end || R.end.ausgang === 'sieg') return [];
  const verpasst = verpassteGebiete(R), L = [hauptstadtVerloren(R), missionVerpasst(R), verlauf(R), verpasst, staerkerGeworden(R), verpasst ? null : ungenutzteArmeen(R)]
    .filter((b): b is Beobachtung => !!b)
    .filter((b) => b.art !== 'gewachsen' || !verpasst?.t.includes(b.t[0]!));
  if (!L.length) return [];
  return [...L, ...[guteWehr(R)].filter((b): b is Beobachtung => !!b)].sort((a, b) => b.w - a.w).slice(0, RUECK_MAX);
}
