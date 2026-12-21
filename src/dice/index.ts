import { html, render } from 'lit';
import { bus } from '../bus.ts';
import { diceHooks } from '../game/rules.ts';
import { vis } from '../render/camera.ts';
import { opt } from '../state.ts';
import type { Roll } from '../types.ts';
import { $, reduced, sleep } from '../util.ts';
import { PIPS } from './faces.ts';

/* ---------- Würfelanzeige: 3D-Tisch, 2D-Tisch oder kompakter Kasten ---------- */

type GLModule = typeof import('./gl.ts');
let glMod: GLModule | null = null, glLoad: Promise<boolean> | null = null, glBroken = false;

/** 3D-Würfel nachladen; false, wenn WebGL fehlt oder das Laden zu lange dauert. */
export function loadGL(): Promise<boolean> {
  return (glLoad ||= new Promise<boolean>((res) => {
    setTimeout(() => res(!!glMod), 9000);
    import('./gl.ts')
      .then((m) => {
        try {
          m.initGL();
          glMod = m;
          res(true);
        } catch (e) {
          console.warn(e);
          res(false);
        }
      })
      .catch(() => res(false));
  }));
}

/** Drehung, die Augenzahl n nach vorne bringt */
const ROT: Record<number, [number, number]> = { 1: [0, 0], 2: [90, 0], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 6: [0, 180] };
const face = (f: number) => Array.from({ length: 9 }, (_, i) => (PIPS[f]!.includes(i) ? html`<b></b>` : html`<span></span>`));
const cube = (cls: string) => html`<div class="cube ${cls}">${[1, 2, 3, 4, 5, 6].map((f) => html`<i class="f${f}">${face(f)}</i>`)}</div>`;

let trayT: ReturnType<typeof setTimeout> | undefined;

/** Inhalt neu aufbauen; die Würfel werden danach direkt per Stil animiert. */
function fill(el: HTMLElement, tpl: unknown) {
  const frag = document.createDocumentFragment();
  render(tpl, frag);
  el.replaceChildren(frag);
}

/** Würfel rollen in 2D über die Karte. */
function showTableDice(r: Roll, dur: number) {
  const el = $('table'), v = vis(), cx = v.x + v.w / 2, cy = v.y + v.h * 0.6, nA = r.ad.length, vals = r.ad.concat(r.dd), T = Math.max(dur, 720);
  clearTimeout(trayT);
  el.hidden = false;
  fill(el, html`${vals.map(() => html`<b class="tsh"></b>`)}${vals.map((_, i) => html`<div class="td">${cube(i < nA ? 'a' : 'd')}</div>`)}<p id="tres"></p>`);
  const sh = [...el.querySelectorAll<HTMLElement>('.tsh')], td = [...el.querySelectorAll<HTMLElement>('.td')], cu = td.map((n) => n.querySelector<HTMLElement>('.cube')!),
    D = vals.map((val, i) => {
      const att = i < nA, k = att ? i : i - nA, side = att ? -1 : 1, [rx, ry] = ROT[val]!;
      return {
        ex: cx + side * (34 + k * 54), ey: cy + (Math.random() - 0.5) * 26 + (att ? 0 : 8),
        sx: cx + side * (v.w / 2 + 70), sy: cy + 90 + Math.random() * 80,
        rx, ry,
        ax: (2 + ((Math.random() * 2) | 0)) * 360 * (Math.random() < 0.5 ? -1 : 1), ay: (2 + ((Math.random() * 2) | 0)) * 360,
        az: (Math.random() - 0.5) * 900, rz: (Math.random() - 0.5) * 36, ph: Math.random() * 0.25,
      };
    });
  const tres = $('tres');
  tres.style.left = cx + 'px';
  tres.style.top = cy + 46 + 'px';
  return new Promise<void>((res) => {
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - t0) / T)), e = 1 - Math.pow(1 - t, 3), k = 1 - e;
      D.forEach((d, i) => {
        const x = d.sx + (d.ex - d.sx) * e, y = d.sy + (d.ey - d.sy) * e, z = Math.abs(Math.sin((t + d.ph) * Math.PI * 3)) * 72 * Math.pow(1 - t, 1.7);
        td[i]!.style.transform = `translate(${x}px,${y - z}px) scale(${1.3 + z / 240})`;
        cu[i]!.style.transform = `rotateZ(${d.rz + d.az * k}deg) rotateX(${d.rx + d.ax * k}deg) rotateY(${d.ry + d.ay * k}deg)`;
        sh[i]!.style.transform = `translate(${x + z * 0.3}px,${y + 8 + z * 0.2}px) scale(${1.25 - z / 200})`;
        sh[i]!.style.opacity = String(0.75 - z / 160);
      });
      if (t < 1) requestAnimationFrame(step);
      else {
        for (let i = 0; i < Math.min(nA, r.dd.length); i++) (r.ad[i]! > r.dd[i]! || (r.tie && r.ad[i] === r.dd[i]) ? cu[nA + i]! : cu[i]!).classList.add('lost');
        tres.textContent = `Angreifer −${r.la} · Verteidiger −${r.ld}`;
        res();
      }
    };
    step(t0);
  });
}

/** Würfel im kompakten Kasten unten. */
function showDice(r: Roll, an: string, dn: string, dur: number) {
  if (opt.dice === 'table' && !reduced) return showTableDice(r, dur);
  const tray = $('tray');
  clearTimeout(trayT);
  tray.hidden = false;
  $('trA').textContent = an;
  $('trD').textContent = dn;
  $('trRes').textContent = '';
  const dA = $('dA'), dD = $('dD');
  fill(dA, html`${r.ad.map(() => cube('a'))}`);
  fill(dD, html`${r.dd.map(() => cube('d'))}`);
  const ca = [...dA.querySelectorAll<HTMLElement>('.cube')], cd = [...dD.querySelectorAll<HTMLElement>('.cube')], all = ca.concat(cd), vals = r.ad.concat(r.dd);
  all.forEach((c) => {
    c.style.setProperty('--dur', dur + 'ms');
    c.style.transition = 'none';
    c.style.transform = `rotateX(${-200 - Math.random() * 300}deg) rotateY(${-150 - Math.random() * 300}deg)`;
  });
  void tray.offsetWidth;
  all.forEach((c, i) => {
    const [rx, ry] = ROT[vals[i]!]!;
    c.style.transition = '';
    c.style.transform = `rotateX(${rx + 720 + (i % 2) * 360}deg) rotateY(${ry + 360 + (i % 3) * 360}deg)`;
  });
  return sleep(reduced ? 60 : dur).then(() => {
    for (let i = 0; i < Math.min(r.ad.length, r.dd.length); i++) (r.ad[i]! > r.dd[i]! || (r.tie && r.ad[i] === r.dd[i]) ? cd[i]! : ca[i]!).classList.add('lost');
    $('trRes').textContent = `Angreifer −${r.la} · Verteidiger −${r.ld}`;
  });
}

export function hideDice(ms = 0) {
  clearTimeout(trayT);
  const hide = () => {
    $('tray').hidden = true;
    $('table').hidden = true;
    $('gl').hidden = true;
    glMod?.stopGL();
  };
  if (ms) trayT = setTimeout(hide, ms);
  else hide();
}

export function installDice() {
  diceHooks.preload = () => void loadGL();
  diceHooks.roll3D = async (a, d, dur) => {
    // Noch nicht geladen: diesen Wurf in 2D zeigen statt zu warten.
    void loadGL();
    if (!glMod || glBroken) return null;
    clearTimeout(trayT);
    try {
      return await glMod.roll3D(a, d, dur, vis());
    } catch (e) {
      console.warn('3D-Würfel nicht verfügbar', e);
      glBroken = true;
      $('gl').hidden = true;
      return null;
    }
  };
  diceHooks.show = showDice;
  bus.hideDice = hideDice;
}
