import { render, svg } from 'lit';
import type { FxText } from '../bus.ts';
import { arrowList, playerColor, targetSet } from '../game/rules.ts';
import { ME, goalTiles, missing, nextWaveSize, planSize, planTarget } from '../run/battle.ts';
import { buildingOf } from '../run/data.ts';
import { SK, type Skin } from '../skins.ts';
import { INS, S, alive, flags, isGame, regMembers, regionView, view } from '../state.ts';
import type { Ev } from '../types.ts';
import { clamp, hex, mixc, reduced, type RGB } from '../util.ts';
import { stepCam, vis } from './camera.ts';
import { R } from './ctx.ts';
import { gest } from './gesture.ts';
import { glowCv, ov, renderOv, tintCv } from './overlay.ts';
import { buildTerrain, drawDetail } from './terrain.ts';
import { drawVec, regionPaths } from './vector.ts';

/* ---------- Kartenzeichnung ---------- */

const FX: FxText[] = [];
const POP: Record<number, number> = {};

export function fx(o: FxText) {
  if (reduced) return;
  o.t0 = performance.now();
  FX.push(o);
  flags.dirty = true;
}
export function pop(t: number) {
  if (!reduced) {
    POP[t] = performance.now();
    flags.dirty = true;
  }
}

/* Grundbild: Originalkarte, eingefärbt oder gemaltes Gelände */
let baseCv: HTMLCanvasElement | null = null, baseFor: unknown = null, baseSkin: Skin | null = null;
function buildBase() {
  const P = S.P!, sk = SK(), img = S.imgEl!;
  baseCv = baseCv || document.createElement('canvas');
  if (sk.paint && !P.raw) {
    buildTerrain(P, baseCv);
  } else {
    const w = (img as HTMLImageElement).naturalWidth || img.width, h = (img as HTMLImageElement).naturalHeight || img.height;
    baseCv.width = w;
    baseCv.height = h;
    const g = baseCv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, w, h);
    if (!sk.paint)
      try {
        const im = g.getImageData(0, 0, w, h), d = im.data, holo = sk.glow;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i]!, gg = d[i + 1]!, b = d[i + 2]!, l = 0.3 * r + 0.59 * gg + 0.11 * b;
          if (holo) {
            const k = Math.max(0, (l - 128) * 1.3 + 112);
            d[i] = k * 0.14;
            d[i + 1] = k * 0.44 + 5;
            d[i + 2] = k * 0.58 + 12;
          } else {
            d[i] = (l + (r - l) * 1.2) * 0.9;
            d[i + 1] = (l + (gg - l) * 1.2) * 0.9;
            d[i + 2] = (l + (b - l) * 1.2) * 0.9;
          }
        }
        g.putImageData(im, 0, 0);
      } catch {
        /* Bild aus fremder Quelle */
      }
  }
  baseFor = img;
  baseSkin = sk;
  flags.baseStale = false;
}

/* Geschwungene Gebietsnamen als SVG (nur Krone) */
let nameFs: number[] = [], nameEls: SVGTextElement[] = [], lastNS = 0, holes: SVGCircleElement[] = [], lholes: SVGGElement | null = null, lastL = '';
/** Zoom-Knöpfe in Zeichenflächen-Koordinaten (für Beschriftungen), je Bild neu gemessen */
let zoomBox: { left: number; top: number; bottom: number } | null = null;
/** Flächen der Markierungs-Beschriftungen in diesem Bild (Bildschirm: x, y, Breite, Höhe) */
const LBL: [number, number, number, number][] = [];
/** Halbmesser der Aussparung um ein Armee-Abzeichen in Bildschirmpunkten (bei Markergröße 1) */
const BADGE_HOLE = 19;
function buildNames() {
  const el = R.names, P = S.P, G = S.G;
  flags.namesDirty = false;
  lastNS = 0;
  nameEls = [];
  nameFs = [];
  if (!SK().paint || !P || !P.lab || P.raw || S.titleOn || (S.mode === 'game' && !G)) {
    render(svg``, el);
    return;
  }
  const game = isGame(), defs = [], tx = [];
  for (const t of alive()) {
    const T = P.T[t]!;
    if (!T.path) continue;
    const nm = T.name.toUpperCase();
    const fs = Math.min(Math.sqrt(T.area!) * 0.2, (T.plen! * 0.94) / (nm.length * 0.9), T.r * 1.05);
    if (fs < 3) continue;
    const [x0, y0, qx, qy, x2, y2] = T.path as [number, number, number, number, number, number], o = game ? fs * 0.8 + 11 : 0;
    defs.push(svg`<path id=${'np' + t} d=${`M${x0} ${y0 + o}Q${qx} ${qy + o} ${x2} ${y2 + o}`}></path>`);
    tx.push(svg`<text font-size=${fs.toFixed(1)}><textPath href=${'#np' + t} startOffset="50%">${nm}</textPath></text>`);
    nameFs.push(+fs.toFixed(1));
  }
  // Im Spiel: Namen blenden unter den Armee-Abzeichen aus, damit die Zahlen lesbar bleiben
  const mask = game
    ? svg`<radialGradient id="nhole"><stop offset="55%" stop-color="#000"></stop><stop offset="100%" stop-color="#fff"></stop></radialGradient>
        <mask id="nmask" maskUnits="userSpaceOnUse" x="-1e5" y="-1e5" width="2e5" height="2e5"><rect x="-1e5" y="-1e5" width="2e5" height="2e5" fill="#fff"></rect>${alive().map((t) => svg`<circle cx=${P.T[t]!.lx + 3} cy=${P.T[t]!.ly + 1} r="10" fill="url(#nhole)"></circle>`)}<g id="lholes"></g></mask>`
    : svg``;
  render(svg`<defs>${defs}${mask}</defs><g id="ng" class=${game ? 'dim' : ''} mask=${game ? 'url(#nmask)' : ''}>${tx}</g>`, el);
  nameEls = [...el.querySelectorAll('text')];
  holes = [...el.querySelectorAll('mask circle')] as SVGCircleElement[];
  lholes = el.querySelector('#lholes');
  lastL = '';
}
export const markNames = () => {
  flags.namesDirty = true;
  flags.dirty = true;
};

/* Armee-Marker: Wappenschild (Krone) oder Chip (Holo) */
function marker(X: number, Y: number, n: number, col: string, st: '' | 'sel' | 'tgt', sc: number, own: number) {
  const C = R.C, sk = SK(), tx = String(n);
  C.save();
  C.translate(X, Y);
  C.scale(R.MK * sc, R.MK * sc);
  if (sk.marker === 'crest') {
    const w = 19, h = 23, t = -h / 2, sh = () => {
      C.beginPath();
      C.moveTo(-w / 2, t);
      C.lineTo(w / 2, t);
      C.lineTo(w / 2, t + h * 0.5);
      C.quadraticCurveTo(w / 2, t + h * 0.86, 0, t + h);
      C.quadraticCurveTo(-w / 2, t + h * 0.86, -w / 2, t + h * 0.5);
      C.closePath();
    };
    C.shadowColor = 'rgba(0,0,0,.6)';
    C.shadowBlur = 5;
    C.shadowOffsetY = 2;
    sh();
    C.fillStyle = col;
    C.fill();
    C.shadowColor = 'transparent';
    C.shadowBlur = 0;
    C.shadowOffsetY = 0;
    C.save();
    sh();
    C.clip();
    C.fillStyle = '#f1e4c0';
    C.strokeStyle = '#f1e4c0';
    C.lineWidth = 4;
    const k = (own || 0) % 6;
    if (k === 0) C.fillRect(-2.6, t, 5.2, h);
    else if (k === 1) C.fillRect(-w / 2, t + 6, w, 5.2);
    else if (k === 2) {
      C.beginPath();
      C.moveTo(-w / 2 - 1, t + h * 0.72);
      C.lineTo(0, t + h * 0.3);
      C.lineTo(w / 2 + 1, t + h * 0.72);
      C.stroke();
    } else if (k === 3) {
      C.fillRect(-2, t, 4, h);
      C.fillRect(-w / 2, t + 6.5, w, 4);
    } else if (k === 4) {
      C.beginPath();
      C.moveTo(-w / 2 - 2, t - 1);
      C.lineTo(w / 2 + 2, t + h);
      C.stroke();
    } else {
      C.lineWidth = 3.2;
      C.beginPath();
      C.moveTo(-w / 2, t);
      C.lineTo(w / 2, t + h * 0.86);
      C.moveTo(w / 2, t);
      C.lineTo(-w / 2, t + h * 0.86);
      C.stroke();
    }
    const g = C.createLinearGradient(0, t, 0, t + h);
    g.addColorStop(0, 'rgba(255,255,255,.22)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,.3)');
    C.fillStyle = g;
    C.fillRect(-w / 2, t, w, h);
    C.restore();
    sh();
    C.lineJoin = 'round';
    C.lineWidth = st ? 4.5 : 3.2;
    C.strokeStyle = '#120d07';
    C.stroke();
    C.lineWidth = st ? 2.4 : 1.3;
    C.strokeStyle = st === 'tgt' ? '#fff' : st === 'sel' ? '#fff3c4' : '#b8975a';
    C.stroke();
    C.font = '700 12px ' + sk.font;
    const r = Math.max(8.5, C.measureText(tx).width / 2 + 4.5), bx = w / 2 + 2, by = h / 2 - 5;
    C.beginPath();
    C.arc(bx, by, r, 0, 7);
    C.fillStyle = '#151a24';
    C.fill();
    C.lineWidth = 1.2;
    C.strokeStyle = '#b8975a';
    C.stroke();
    C.fillStyle = '#f3ead2';
    C.fillText(tx, bx, by + 0.5);
    C.restore();
    return;
  }
  C.font = '700 13px ' + sk.font;
  const w = Math.max(14, C.measureText(tx).width + 4), h = 10;
  C.beginPath();
  C.moveTo(-w / 2 - 6, 0);
  C.lineTo(-w / 2, -h);
  C.lineTo(w / 2, -h);
  C.lineTo(w / 2 + 6, 0);
  C.lineTo(w / 2, h);
  C.lineTo(-w / 2, h);
  C.closePath();
  C.fillStyle = 'rgba(2,10,16,.88)';
  C.fill();
  C.lineWidth = st ? 2.5 : 1.5;
  C.strokeStyle = st === 'tgt' ? '#fff' : col;
  if (st) {
    C.shadowColor = col;
    C.shadowBlur = 12;
  }
  C.stroke();
  C.shadowBlur = 0;
  C.fillStyle = st ? '#fff' : col;
  C.fillText(tx, 0, 1);
  C.restore();
}

/* Pfeile mit verjüngtem Schaft */
function taper(ax: number, ay: number, bx: number, by: number, rgb: RGB, full: boolean, w0: number) {
  const C = R.C, MK = R.MK, dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  if (len < 10) return;
  const ux = dx / len, uy = dy / len, bend = Math.min(len * 0.22, 70), W = w0 * Math.max(0.75, MK), hl = full ? W * 2.1 : 0,
    sx = ax + ux * 5 * MK, sy = ay + uy * 5 * MK, ex = bx - ux * (9 * MK + hl), ey = by - uy * (9 * MK + hl),
    mx = (sx + ex) / 2 - uy * bend, my = (sy + ey) / 2 + ux * bend, te = full ? 1 : 0.6, N = 16, Lp: number[][] = [], Rp: number[][] = [];
  let px = sx, py = sy, nx = 0, ny = 0, tx = ux, ty = uy;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * te, o = 1 - t;
    px = o * o * sx + 2 * o * t * mx + t * t * ex;
    py = o * o * sy + 2 * o * t * my + t * t * ey;
    tx = 2 * o * (mx - sx) + 2 * t * (ex - mx);
    ty = 2 * o * (my - sy) + 2 * t * (ey - my);
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    nx = -ty;
    ny = tx;
    const w = (W * (0.12 + 0.88 * Math.pow(i / N, 0.8))) / 2;
    Lp.push([px + nx * w, py + ny * w]);
    Rp.push([px - nx * w, py - ny * w]);
  }
  const tipx = px + tx * hl, tipy = py + ty * hl;
  C.beginPath();
  C.moveTo(Lp[0]![0]!, Lp[0]![1]!);
  for (const p of Lp) C.lineTo(p[0]!, p[1]!);
  if (full) {
    C.lineTo(px + nx * W * 1.25, py + ny * W * 1.25);
    C.lineTo(tipx, tipy);
    C.lineTo(px - nx * W * 1.25, py - ny * W * 1.25);
  }
  for (let i = N; i >= 0; i--) C.lineTo(Rp[i]![0]!, Rp[i]![1]!);
  C.closePath();
  const g = C.createLinearGradient(sx, sy, tipx, tipy), c = `${rgb[0]},${rgb[1]},${rgb[2]}`;
  g.addColorStop(0, `rgba(${c},.12)`);
  g.addColorStop(0.3, `rgba(${c},.78)`);
  g.addColorStop(full ? 1 : 0.8, `rgba(${c},${full ? 0.96 : 0.6})`);
  if (!full) g.addColorStop(1, `rgba(${c},0)`);
  C.shadowColor = 'rgba(0,0,0,.55)';
  C.shadowBlur = 6;
  C.shadowOffsetY = 2;
  C.fillStyle = g;
  C.fill();
  C.shadowColor = 'transparent';
  C.shadowBlur = 0;
  C.shadowOffsetY = 0;
  const e = C.createLinearGradient(sx, sy, tipx, tipy);
  e.addColorStop(0, 'rgba(12,8,3,0)');
  e.addColorStop(0.3, 'rgba(12,8,3,.7)');
  e.addColorStop(1, full ? 'rgba(12,8,3,.9)' : 'rgba(12,8,3,0)');
  C.lineJoin = 'round';
  C.lineWidth = 1.4;
  C.strokeStyle = e;
  C.stroke();
}

function drawArrows(Sx: (t: number) => [number, number], L: Ev[]) {
  for (const e of L) {
    if (e.type !== 'att' && e.type !== 'fort') continue;
    const [ax, ay] = Sx(e.a!), [bx, by] = Sx(e.d!);
    if (e.type === 'fort') taper(ax, ay, bx, by, [240, 230, 205], true, 8);
    else taper(ax, ay, bx, by, mixc(hex(playerColor(e.p)), 0.22, 255), !!e.won, e.won ? 13 : 10);
  }
}

/** Abstand der Bilder für ruhige Daueranimationen in ms (etwa 12 Bilder pro Sekunde, schont den Akku) */
const AMBIENT_MS = 80;
/** Schraffur der Zielregion: Linienabstand und -breite in Bildschirmpunkten, Deckkraft von/bis, Dauer eines Schimmers in Sekunden */
const HATCH = { gap: 11, w: 4, lo: 0.08, hi: 0.12, dur: 7 };

/** Leichte goldene Schraffur in der Zielregion mit langsam wanderndem Schimmer. Liegt fest auf der Karte, erwartet Kartenkoordinaten. */
function hatch(p: Path2D, now: number) {
  const C = R.C, { W, H } = S.P!, L = W + H, gap = HATCH.gap / view.s, col = (a: number) => `rgba(255,224,138,${a})`;
  C.save();
  C.clip(p);
  // Der Schimmer läuft quer zu den Linien über die ganze Karte
  const g = C.createLinearGradient(0, 0, L / 2, L / 2), q = reduced ? 0.5 : (now / 1000 / HATCH.dur) % 1;
  for (let i = 0; i <= 12; i++) {
    const x = i / 12, d = Math.abs(((x * 2 - q + 1.5) % 1) - 0.5);
    g.addColorStop(x, col(reduced ? (HATCH.lo + HATCH.hi) / 2 : HATCH.lo + (HATCH.hi - HATCH.lo) * Math.max(0, 1 - d * 4)));
  }
  C.beginPath();
  for (let k = gap; k < L; k += gap) {
    C.moveTo(k, 0);
    C.lineTo(k - H, H);
  }
  C.setLineDash([]);
  C.lineWidth = HATCH.w / view.s;
  C.strokeStyle = g;
  C.stroke();
  C.restore();
  if (!reduced && !S.G!.over) flags.ambient = true;
}

/** Bis wann (performance.now) die fehlenden Gebiete der Zielregion hervorgehoben werden */
let showMissing = 0;
export function highlightMissing(ms: number) {
  showMissing = performance.now() + ms;
  flags.dirty = true;
}

/** Kronenfeldzug: Umriss und Schraffur der Zielregion; fehlende Gebiete leuchten nur beim Tipp auf die Mission. */
function regionMarks(now: number) {
  const C = R.C, B = S.G!.battle!, ziel = goalTiles().length ? B.region : -1;
  if (ziel < 0) return;
  const { reg, terr } = regionPaths(), miss = missing(), lit = now < showMissing;
  const line = (p: Path2D | undefined, col: string, w: number, dash: number[] = []) => {
    if (!p) return;
    C.lineWidth = w / view.s;
    C.setLineDash(dash.map((d) => d / view.s));
    C.strokeStyle = col;
    C.stroke(p);
  };
  C.save();
  C.lineJoin = 'round';
  C.translate(view.x, view.y);
  C.scale(view.s, view.s);
  if (lit) {
    flags.dirty = true;
    C.fillStyle = '#ffe08a';
    C.globalAlpha = reduced ? 0.4 : 0.28 + 0.2 * Math.sin(now / 160);
    for (const t of miss) if (terr[t]) C.fill(terr[t]);
    C.globalAlpha = 1;
  }
  if (reg[ziel]) hatch(reg[ziel], now);
  C.globalAlpha = 0.35;
  line(reg[ziel], SK().ink, 3.5);
  C.globalAlpha = 1;
  line(reg[ziel], '#ffe08a', 1.75, [8, 5]);
  C.restore();
}

type Box = [number, number, number, number];
/** Gemerkte Plätze der Regionsnamen in Kartenkoordinaten, damit sie beim Schieben nicht springen */
let namePos: ([number, number] | null)[] = [], namePosFor: unknown = null, namePosS = 0;

/** Ansicht „Regionen“: Name, Bonus und dein Anteil je Region, auf freier Fläche zwischen Abzeichen und Beschriftungen. */
function regionNames(Sx: (t: number) => [number, number], MK: number) {
  const C = R.C, P = S.P!, G = S.G!, B = G.battle!, v = vis(), z = zoomBox, k = MK * 1.15, fs = Math.round(13 * k + 3), lab = P.lab!, goal = goalTiles().length > 0;
  // Neue Karte oder anderer Maßstab: Plätze neu suchen
  if (namePosFor !== lab || Math.abs(view.s / namePosS - 1) > 0.15) {
    namePosFor = lab;
    namePosS = view.s;
    namePos = [];
  }
  // Belegt: Abzeichen (mit Krone und Bau) und alles, was schon beschriftet ist
  const used: Box[] = [...LBL as Box[], ...alive().map((t): Box => {
    const [x, y] = Sx(t);
    return [x - 15 * MK, y - (t === B.capital ? 34 : 17) * MK, 41 * MK, (t === B.capital ? 53 : 36) * MK];
  })];
  if (z) used.push([z.left, z.top, 200, z.bottom - z.top]);
  P.R.forEach((r, i) => {
    const m = regMembers(i);
    if (!m.length) return;
    const l1 = r.name, l2 = `+${r.bonus} · ${m.filter((t) => G.owner[t] === ME).length}/${m.length}`;
    C.font = `700 ${fs}px ${SK().font}`;
    const hw = Math.max(C.measureText(l1).width, C.measureText(l2).width) / 2 + 4, hh = fs * 1.2;
    /** Abstand zum nächsten belegten Feld; negativ bei Überdeckung */
    const gap = (x: number, y: number) => Math.min(...used.map(([a, b, w, h]) => Math.max(a - x - hw, x - hw - a - w, b - y - hh, y - hh - b - h)));
    const inView = (x: number, y: number) => x - hw >= v.x && x + hw <= v.x + v.w && y - hh >= v.y && y + hh <= v.y + v.h;
    const at = (x: number, y: number) => P.T[lab[Math.round(y) * P.W + Math.round(x)] ?? -1]?.region === i;
    let pos = namePos[i];
    const sx = (p: [number, number]): [number, number] => [view.x + p[0] * view.s, view.y + p[1] * view.s];
    if (!pos || !inView(...sx(pos)) || gap(...sx(pos)) < 0) {
      pos = null;
      let best = -1e9;
      for (let y = 8; y < P.H; y += 16)
        for (let x = 8; x < P.W; x += 16) {
          if (!at(x, y)) continue;
          const [X, Y] = sx([x, y]);
          if (!inView(X, Y)) continue;
          // Möglichst frei und mit allen vier Ecken in der eigenen Region
          const dx = hw / view.s, dy = hh / view.s, ends = [[-dx, -dy], [dx, -dy], [-dx, dy], [dx, dy]].filter(([a, b]) => at(clamp(x + a!, 0, P.W - 1), clamp(y + b!, 0, P.H - 1))).length;
          const s = Math.min(40, gap(X, Y)) + 12 * ends;
          if (s > best) {
            best = s;
            pos = [x, y];
          }
        }
      namePos[i] = pos;
    }
    if (!pos) return;
    const [X, Y] = sx(pos), col = goal && i === B.region ? '#ffe08a' : '#ffffff';
    label(l1, X, Y - fs * 0.55, k, col);
    label(l2, X, Y + fs * 0.6, k, col);
    used.push([X - hw, Y - hh, hw * 2, hh * 2]);
  });
}

/** Kronenfeldzug: Pfeile der angekündigten Angriffe in der Farbe des Angreifers, unter den Armee-Abzeichen. */
function planArrows(Sx: (t: number) => [number, number]) {
  const G = S.G!;
  for (const pl of G.battle!.plans) {
    const to = planTarget(pl);
    if (to < 0) continue;
    const [ax, ay] = Sx(pl.from), [bx, by] = Sx(to);
    taper(ax, ay, bx, by, mixc(hex(playerColor(pl.p)), 0.35, 255), true, G.owner[to] === ME ? 15 : 9);
  }
}

/** Beschriftung einer Markierung, mit Kontur und innerhalb des sichtbaren Bereichs; pad = Platz links (Fackel). Gibt die linke Kante zurück. */
function label(tx: string, x: number, y: number, MK: number, col: string, pad = 0) {
  const C = R.C, v = vis(), fs = Math.round(13 * MK + 3);
  C.font = `700 ${fs}px ${SK().font}`;
  const hw = C.measureText(tx).width / 2, m = 4;
  y = clamp(y, v.y + fs, Math.max(v.y + fs, v.y + v.h - fs));
  // Rechts nicht unter die Zoom-Knöpfe, wenn die Zeile auf ihrer Höhe liegt
  const z = zoomBox, right = z && y + fs > z.top && y - fs < z.bottom ? Math.min(v.x + v.w, z.left) : v.x + v.w;
  x = clamp(x, v.x + hw + pad + m, Math.max(v.x + hw + pad + m, right - hw - m));
  C.lineWidth = 3;
  C.strokeStyle = SK().ink;
  C.strokeText(tx, x, y);
  C.fillStyle = col;
  C.fillText(tx, x, y);
  LBL.push([x - hw - 3, y - fs * 0.65, hw * 2 + 6, fs * 1.3]);
  return [x - hw, y] as const;
}

/** Kleine Fackel als Zeichen für Unruhe. */
function torch(x: number, y: number, MK: number, k: number) {
  const C = R.C, s = 5 * MK;
  C.strokeStyle = SK().ink;
  C.lineWidth = 1.4;
  C.fillStyle = '#8a5a2b';
  C.fillRect(x - s * 0.18, y, s * 0.36, s * 1.4);
  C.strokeRect(x - s * 0.18, y, s * 0.36, s * 1.4);
  C.beginPath();
  C.moveTo(x, y - s * (1.2 + 0.2 * k));
  C.quadraticCurveTo(x + s * 0.8, y - s * 0.2, x, y + s * 0.1);
  C.quadraticCurveTo(x - s * 0.8, y - s * 0.2, x, y - s * (1.2 + 0.2 * k));
  C.fillStyle = '#f2c14e';
  C.fill();
  C.stroke();
}

/** Kronenfeldzug: Hauptstadt, angekündigte Wellen, Unruhe und Sturmschild. */
function battleMarks(Sx: (t: number) => [number, number], MK: number, tm: number) {
  const C = R.C, G = S.G!, B = G.battle!, zr = document.getElementById('zoom')?.getBoundingClientRect(), cr = R.cv.getBoundingClientRect();
  LBL.length = 0;
  zoomBox = zr && zr.width ? { left: zr.left - cr.left, top: zr.top - cr.top, bottom: zr.bottom - cr.top } : null;
  if (!reduced && !G.over && (B.waves.length || B.unrest.length)) flags.ambient = true;
  C.save();
  // Kleine Bildschirme: kurze Beschriftungen
  const small = R.cv.clientWidth < 480, ws = B.waves.length && !G.over ? nextWaveSize() : 0;
  const wave = small ? `Welle ${ws}` : `Welle ${ws} · nächste Runde`;
  // Beschriftungen stehen unter dem Armee-Abzeichen, mehrere Zeilen je Gebiet untereinander
  // Im Holo-Stil steht der Gebietsname auf der Karte direkt unter dem Abzeichen: dann erst darunter beginnen
  const sk = SK(), P = S.P!, named = (t: number) => !sk.paint && !P.raw && P.T[t]!.r * view.s > 34;
  const row: Record<number, number> = {}, below = (t: number, y: number) => y + ((named(t) ? 44 : 31) + 16 * (row[t] = (row[t] ?? -1) + 1)) * MK;
  if (!G.over)
    for (const u of B.unrest) {
      const [x, y] = Sx(u.t), k = reduced ? 0 : Math.sin(tm * 4 + u.t) * 0.5 + 0.5;
      C.strokeStyle = '#f2c14e';
      C.globalAlpha = 0.6 + 0.4 * k;
      C.lineWidth = 2.6;
      C.beginPath();
      C.arc(x, y, 23 * MK, 0, 7);
      C.stroke();
      C.globalAlpha = 1;
      const tx = small ? `Unruhe ${u.left}` : `Unruhe · ${u.left} ${u.left === 1 ? 'Runde' : 'Runden'}`;
      const [lx, ly] = label(tx, x + 6 * MK, below(u.t, y), MK, '#f2c14e', 14 * MK);
      torch(lx - 8 * MK, ly - 4 * MK, MK, k);
    }
  // Angekündigte Angriffe: Beschriftung in der Mitte des Pfeils (siehe planArrows)
  if (!G.over)
    for (const pl of B.plans) {
      const to = planTarget(pl);
      if (to < 0) continue;
      const [ax, ay] = Sx(pl.from), [bx, by] = Sx(to), hit = G.owner[to] === ME, dx = bx - ax, dy = by - ay, bend = Math.min(0.11, 35 / Math.max(1, Math.hypot(dx, dy)));
      label(`${hit ? 'Angriff' : 'Marsch'} ${planSize(pl)}`, (ax + bx) / 2 - dy * bend, (ay + by) / 2 + dx * bend, MK, hit ? '#ffb3a6' : '#f0e6cd');
    }
  const goal = goalTiles();
  for (const t of B.waves) {
    const [x, y] = Sx(t), k = reduced ? 0 : Math.sin(tm * 5) * 0.5 + 0.5, mine = G.owner[t] === ME;
    if (mine) {
      // Trifft dich: rot gefüllt und mit eigener Zeile
      C.fillStyle = '#ff3b2b';
      C.globalAlpha = 0.16 + 0.14 * k;
      C.beginPath();
      C.arc(x, y, 27 * MK, 0, 7);
      C.fill();
    }
    C.setLineDash([5 * MK, 4 * MK]);
    C.lineDashOffset = reduced ? 0 : -tm * 18;
    C.strokeStyle = '#ff6b5b';
    C.globalAlpha = 0.55 + 0.45 * k;
    C.lineWidth = mine ? 3.4 : 2.4;
    C.beginPath();
    C.arc(x, y, 27 * MK, 0, 7);
    C.stroke();
    C.setLineDash([]);
    C.globalAlpha = 1;
    // Trifft die Welle dich, ist die Zeile kräftiger rot; auf großen Schirmen mit Zusatzzeile
    if (wave) label(wave, x, below(t, y), MK, mine ? '#ff5a4a' : '#ff8a7a');
    if (mine && !small) label('greift dich an', x, below(t, y), MK, '#ff5a4a');
    if (goal.includes(t)) label(small ? 'Zielregion' : 'liegt in deiner Zielregion', x, below(t, y), MK, '#ffe08a');
  }
  if (B.shield >= 0 && G.turn <= B.shieldUntil) {
    const [x, y] = Sx(B.shield);
    C.strokeStyle = '#9fd8ff';
    C.lineWidth = 3;
    C.globalAlpha = 0.6 + 0.3 * Math.sin(tm * 3);
    C.beginPath();
    C.arc(x, y, 24 * MK, 0, 7);
    C.stroke();
    C.globalAlpha = 1;
  }
  // Bauten: Kürzel oben rechts am Abzeichen, gefallene blass und durchgestrichen
  B.place?.forEach((t, i) => {
    const id = S.run?.buildings[i];
    if (t < 0 || !id) return;
    const [x0, y0] = Sx(t), x = x0 + 21 * MK, y = y0 - 15 * MK, r = 8.5 * MK, gone = B.razed![i] || G.owner[t] !== ME;
    C.globalAlpha = gone ? 0.45 : 1;
    C.beginPath();
    C.arc(x, y, r, 0, 7);
    C.fillStyle = '#10202c';
    C.fill();
    C.lineWidth = 1.6;
    C.strokeStyle = gone ? '#888' : '#9fd8ff';
    C.stroke();
    C.fillStyle = gone ? '#aaa' : '#e8f6ff';
    C.font = `700 ${11 * MK}px ${SK().font}`;
    C.textAlign = 'center';
    C.textBaseline = 'middle';
    C.fillText(buildingOf(id).mark, x, y + 0.5 * MK);
    if (gone) {
      C.beginPath();
      C.moveTo(x - r, y + r);
      C.lineTo(x + r, y - r);
      C.stroke();
    }
    C.globalAlpha = 1;
  });
  if (regionView()) regionNames(Sx, MK);
  if (G.owner[B.capital] === 0) {
    const [x0, y0] = Sx(B.capital), x = x0, y = y0 - 25 * MK, w = 9 * MK, h = 7 * MK;
    C.beginPath();
    C.moveTo(x - w, y + h);
    C.lineTo(x - w, y - h * 0.4);
    C.lineTo(x - w * 0.5, y + h * 0.15);
    C.lineTo(x, y - h);
    C.lineTo(x + w * 0.5, y + h * 0.15);
    C.lineTo(x + w, y - h * 0.4);
    C.lineTo(x + w, y + h);
    C.closePath();
    C.fillStyle = '#f2c14e';
    C.strokeStyle = '#3a2508';
    C.lineWidth = 1.6;
    C.lineJoin = 'round';
    C.fill();
    C.stroke();
  }
  C.restore();
}

export function draw(now: number) {
  flags.dirty = flags.ambient = false;
  const cv = R.cv, C = R.C, dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  C.setTransform(dpr, 0, 0, dpr, 0, 0);
  C.clearRect(0, 0, w, h);
  const P = S.P, G = S.G, sk = SK(), g0 = gest.g0;
  if (!P || !P.lab || !S.imgEl) return;
  if (baseFor !== S.imgEl || baseSkin !== sk || flags.baseStale) buildBase();
  const painting = !!(g0 && g0.stroke && S.tool === 'paint');
  C.save();
  C.translate(view.x, view.y);
  C.scale(view.s, view.s);
  C.imageSmoothingEnabled = true;
  C.drawImage(baseCv!, 0, 0, P.W, P.H);
  const vec = sk.paint && !painting;
  C.imageSmoothingQuality = 'high';
  if (vec) {
    if (!P.raw) drawDetail(P);
    drawVec();
  } else {
    if (flags.ovDirty) {
      renderOv(painting);
      flags.ovDirty = false;
    }
    if (sk.glow) {
      C.globalCompositeOperation = 'lighter';
      C.globalAlpha = 0.75;
      C.drawImage(glowCv, 0, 0, P.W, P.H);
      C.globalAlpha = 1;
      C.globalCompositeOperation = 'source-over';
    }
    if (sk.paint) {
      C.globalCompositeOperation = 'multiply';
      C.globalAlpha = 0.45;
      C.drawImage(tintCv, 0, 0);
      C.globalAlpha = 1;
      C.globalCompositeOperation = 'source-over';
    }
    C.imageSmoothingEnabled = !!sk.paint || view.s < 2.5;
    C.drawImage(ov, 0, 0);
  }
  C.restore();
  if (flags.namesDirty) buildNames();
  // Ansicht „Regionen“ zeigt Regionsnamen statt Gebietsnamen
  const byReg = regionView();
  R.names.style.visibility = byReg ? 'hidden' : '';
  {
    const ng = R.names.querySelector('#ng');
    if (ng) {
      ng.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.s})`);
      if (Math.abs(view.s - lastNS) > lastNS * 0.04) {
        lastNS = view.s;
        nameEls.forEach((e, i) => (e.style.display = nameFs[i]! * view.s < 6 ? 'none' : ''));
        const r = ((BADGE_HOLE * clamp(view.s * 1.9, 0.62, 1)) / view.s).toFixed(1);
        holes.forEach((c) => c.setAttribute('r', r));
      }
    }
  }
  const Sx = (t: number): [number, number] => [view.x + P.T[t]!.lx * view.s, view.y + P.T[t]!.ly * view.s],
    game = isGame(), tg = targetSet(), focus = game ? G!.sel : S.sel >= 0 ? S.sel : S.pick, tm = reduced ? 0 : now / 1000;
  C.lineCap = 'round';
  const MK = (R.MK = clamp(view.s * 1.9, 0.62, 1));
  for (const l of P.links) {
    const [ax, ay] = Sx(l.a), [bx, by] = Sx(l.b), inv = l.a === focus || l.b === focus;
    if (game) {
      if (l.t !== 'land') {
        C.setLineDash(sk.paint ? [1.5, 5] : [5, 6]);
        C.strokeStyle = sk.paint ? 'rgba(245,236,210,.5)' : sk.sea;
        C.lineWidth = sk.paint ? 1.4 : 1.6;
      } else continue;
    } else {
      const all = S.tool === 'link';
      if (l.t === 'land' && !all && !inv) continue;
      C.setLineDash(l.t === 'land' ? [] : [6, 6]);
      C.strokeStyle = l.t === 'man' ? sk.man : l.t === 'sea' ? sk.sea : sk.land;
      C.lineWidth = inv ? 3 : 1.8;
    }
    C.beginPath();
    C.moveTo(ax, ay);
    C.lineTo(bx, by);
    C.stroke();
  }
  C.setLineDash([]);
  C.textAlign = 'center';
  C.textBaseline = 'middle';
  const AR = game ? arrowList() : [];
  if (AR.length) drawArrows(Sx, AR);
  if (game && G!.battle) regionMarks(now);
  if (game && G!.battle && !G!.over) planArrows(Sx);
  if (game) {
    const human = !G!.players[G!.cur]!.ai && !G!.over;
    if (!sk.paint && human && G!.phase !== 'reinforce' && G!.sel >= 0 && G!.tgt < 0)
      for (const t of tg) {
        const [x, y] = Sx(t), k = reduced ? 0.4 : (tm * 1.3 + t * 0.37) % 1;
        C.beginPath();
        C.arc(x, y, (13 + k * 13) * MK, 0, 7);
        C.strokeStyle = sk.hi;
        C.globalAlpha = (1 - k) * 0.85;
        C.lineWidth = 2;
        C.stroke();
        C.globalAlpha = 1;
      }
    if (G!.sel >= 0 && G!.tgt >= 0 && !G!.move) {
      const [ax, ay] = Sx(G!.sel), [bx, by] = Sx(G!.tgt);
      taper(ax, ay, bx, by, sk.paint ? [236, 206, 130] : [94, 242, 255], true, 12);
    }
    if (sk.glow)
      for (const t of alive()) {
        const [x, y] = Sx(t), hg = Math.min(58, 8 + G!.armies[t]! * 4) * MK, gr = C.createLinearGradient(0, y, 0, y - hg);
        gr.addColorStop(0, playerColor(G!.owner[t]!));
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        C.strokeStyle = gr;
        C.lineWidth = 5 * MK;
        C.globalAlpha = 0.8;
        C.beginPath();
        C.moveTo(x, y);
        C.lineTo(x, y - hg);
        C.stroke();
        C.globalAlpha = 1;
      }
    // Namen zuerst, Abzeichen darüber: die Zahlen bleiben immer lesbar
    if (!sk.paint && !P.raw && !byReg)
      for (const t of alive()) {
        if (P.T[t]!.r * view.s <= 34) continue;
        const [x, y] = Sx(t);
        C.font = `${sk.labW} 12px ${sk.mapFont}`;
        const nm = P.T[t]!.name.toUpperCase(), yy = y + 24 * MK;
        C.lineWidth = 3;
        C.lineJoin = 'round';
        C.strokeStyle = sk.halo;
        C.strokeText(nm, x, yy);
        C.fillStyle = sk.lab;
        C.fillText(nm, x, yy);
      }
    for (const t of alive()) {
      const [x, y] = Sx(t);
      let sc = 1;
      const p0 = POP[t];
      if (p0) {
        const q = (now - p0) / 380;
        if (q < 1) {
          sc = 1 + 0.55 * (1 - q) * (1 - q);
          flags.dirty = true;
        } else delete POP[t];
      }
      marker(x, y, G!.armies[t]!, playerColor(G!.owner[t]!), t === G!.sel ? 'sel' : t === G!.tgt ? 'tgt' : '', sc, G!.owner[t]!);
    }
    if (G!.sel >= 0 && human && !sk.paint) {
      const [x, y] = Sx(G!.sel);
      C.strokeStyle = sk.hi;
      if (sk.glow) {
        C.lineWidth = 2;
        const r = 22 * MK;
        for (let k = 0; k < 3; k++) {
          const a0 = tm * 1.6 + k * 2.094;
          C.beginPath();
          C.arc(x, y, r, a0, a0 + 1.25);
          C.stroke();
        }
      } else {
        C.lineWidth = 2.5;
        C.globalAlpha = 0.55 + 0.45 * Math.sin(tm * 4);
        C.beginPath();
        C.arc(x, y, (21 + 1.5 * Math.sin(tm * 4)) * MK, 0, 7);
        C.stroke();
        C.globalAlpha = 1;
      }
    }
    if (G!.battle) battleMarks(Sx, MK, tm);
    // Mehrere Texte auf demselben Gebiet stapeln, statt sie übereinander zu zeichnen
    const cnt: Record<number, number> = {}, row = FX.map((f) => (f.type === 'ring' ? 0 : (cnt[f.t] = (cnt[f.t] ?? -1) + 1)));
    for (let i = FX.length - 1; i >= 0; i--) {
      const f = FX[i]!, q = (now - f.t0!) / f.dur;
      if (q >= 1 || !P.T[f.t]) {
        FX.splice(i, 1);
        continue;
      }
      const [x, y] = Sx(f.t);
      if (f.type === 'ring') {
        C.beginPath();
        C.arc(x, y, (12 + q * 46) * MK, 0, 7);
        C.strokeStyle = f.col;
        C.globalAlpha = 1 - q;
        C.lineWidth = 5 * (1 - q) + 1;
        C.stroke();
      } else {
        C.font = '700 19px ' + sk.font;
        C.globalAlpha = q < 0.65 ? 1 : (1 - q) / 0.35;
        const yy = y - 20 * MK - q * 30 - row[i]! * 22;
        C.lineWidth = 4;
        C.lineJoin = 'round';
        C.strokeStyle = sk.ink;
        C.strokeText(f.tx!, x, yy);
        C.fillStyle = f.col;
        C.fillText(f.tx!, x, yy);
      }
      C.globalAlpha = 1;
      flags.dirty = true;
    }
    if (!reduced && human && G!.sel >= 0 && !sk.paint) flags.dirty = true;
  } else if (S.mode === 'edit' && !S.titleOn && !sk.paint && !P.raw) {
    C.lineJoin = 'round';
    for (const t of alive()) {
      const T = P.T[t]!, [x, y] = Sx(t), rs = T.r * view.s;
      const nm = T.name.toUpperCase();
      let fs = Math.min(rs * 0.44, 26);
      C.font = `${sk.labW} ${fs}px ${sk.mapFont}`;
      const tw = C.measureText(nm).width * 1.12;
      if (tw > rs * 3.1) fs *= (rs * 3.1) / tw;
      if (fs >= 9 || t === S.sel) {
        fs = Math.max(fs, 11);
        C.font = `${sk.labW} ${fs}px ${sk.mapFont}`;
        C.letterSpacing = (fs * 0.07).toFixed(1) + 'px';
        C.lineWidth = fs * 0.26;
        C.strokeStyle = sk.halo;
        C.strokeText(nm, x, y);
        C.fillStyle = sk.lab;
        C.fillText(nm, x, y);
      } else {
        C.beginPath();
        C.arc(x, y, 2.5, 0, 7);
        C.fillStyle = sk.lab;
        C.fill();
      }
    }
    C.letterSpacing = '0px';
  }
  if (g0 && g0.stroke && S.tool === 'split') {
    C.strokeStyle = sk.hi;
    C.lineWidth = 2.5;
    C.setLineDash([8, 5]);
    C.beginPath();
    g0.stroke.forEach(([x, y], i) => {
      const X = view.x + x! * view.s, Y = view.y + y! * view.s;
      if (i) C.lineTo(X, Y);
      else C.moveTo(X, Y);
    });
    C.stroke();
    C.setLineDash([]);
  }
  if (R.callT >= 0 && P.T[R.callT]) {
    const c = document.getElementById('call')!, x = view.x + P.T[R.callT]!.lx * view.s, y = view.y + P.T[R.callT]!.ly * view.s;
    const hw = c.offsetWidth / 2 + 8;
    c.style.left = clamp(x, hw, Math.max(hw, w - hw)) + 'px';
    c.style.top = Math.max(INS.it + 40, y - 26 * MK) + 'px';
  }
  if (S.G?.battle) unblock(w);
  holeLabels();
}

/** Krone: Gebietsnamen (SVG über der Karte) unter den Markierungs-Beschriftungen ausblenden. */
function holeLabels() {
  if (!lholes) return;
  const k = (v: number) => v.toFixed(1), rs = S.G?.battle ? LBL.map(([x, y, w, h]) => [(x - view.x) / view.s, (y - view.y) / view.s, w / view.s, h / view.s]) : [];
  const key = rs.map((r) => r.map(k).join(',')).join(';');
  if (key === lastL) return;
  lastL = key;
  render(svg`${rs.map(([x, y, w, h]) => svg`<rect x=${k(x!)} y=${k(y!)} width=${k(w!)} height=${k(h!)} rx=${k(h! / 2)} fill="#000"></rect>`)}`, lholes);
}

/** Im Gefecht: Meldungen ausblenden, solange sie das gewählte oder erklärte Gebiet verdecken. */
function unblock(w: number) {
  const G = S.G!, P = S.P!, info = document.getElementById('info') as (HTMLElement & { about: number }) | null;
  const f = info && !info.hidden && info.about >= 0 ? info.about : G.tgt >= 0 ? G.tgt : G.sel;
  const T = f >= 0 ? P.T[f] : null, x = T ? view.x + T.lx * view.s : -1e4, y = T ? view.y + T.ly * view.s : -1e4, r = 30 * R.MK;
  for (const id of ['feed', 'toast']) {
    const el = document.getElementById(id);
    if (!el) continue;
    const b = el.getBoundingClientRect(), hit = !!T && x + r > b.left && x - r < b.right && y + r > b.top && y - r < b.bottom && b.width > 0 && b.left < w;
    el.style.visibility = hit ? 'hidden' : '';
  }
}

let looping = false;
export function startLoop() {
  if (looping) return;
  looping = true;
  let last = 0;
  const loop = (now: number) => {
    stepCam(now);
    if (flags.dirty || (flags.ambient && now - last >= AMBIENT_MS)) {
      last = now;
      draw(now);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
