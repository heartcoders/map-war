import { besitzerSicht } from '../run/boss.ts';
import { html } from 'lit';
import { playerColor } from '../game/rules.ts';
import { LOOK } from '../look.ts';
import { regionPaths } from '../render/vector.ts';
import { S, alive } from '../state.ts';
import { LightElement } from './base.ts';

/** Kleine Karte des beendeten Gefechts; hebt die Gebiete marks hervor und nennt ihre Namen. */
export class KkMinimap extends LightElement {
  static override properties = { marks: { attribute: false } };
  declare marks: number[];

  constructor() {
    super();
    this.marks = [];
  }

  protected override render() {
    const { W, H } = S.P!;
    return html`<canvas role="img" aria-label=${`Karte mit ${this.marks.map((t) => S.P!.T[t]?.name).join(', ')}`} style="aspect-ratio:${W}/${H}"></canvas>`;
  }

  protected override updated() {
    const cv = this.querySelector('canvas'), P = S.P, G = S.G;
    if (!cv || !P?.lab || !G) return;
    const w = cv.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), s = w / P.W, C = cv.getContext('2d')!, { terr } = regionPaths();
    if (!w) return;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(P.H * s * dpr);
    C.scale(dpr * s, dpr * s);
    C.lineJoin = 'round';
    for (const t of alive()) {
      if (!terr[t]) continue;
      C.globalAlpha = this.marks.includes(t) ? 1 : 0.5;
      C.fillStyle = playerColor(besitzerSicht(t));
      C.fill(terr[t]);
      C.globalAlpha = 1;
      C.strokeStyle = LOOK.ink;
      C.lineWidth = 0.8 / s;
      C.stroke(terr[t]);
    }
    for (const t of this.marks) {
      if (!terr[t]) continue;
      C.strokeStyle = LOOK.ink;
      C.lineWidth = 4.5 / s;
      C.stroke(terr[t]);
      C.strokeStyle = '#ffe08a';
      C.lineWidth = 2.2 / s;
      C.stroke(terr[t]);
    }
    // Namen zuletzt, innerhalb der Karte
    C.font = `700 ${13 / s}px ${LOOK.font}`;
    C.textAlign = 'center';
    C.textBaseline = 'middle';
    for (const t of this.marks) {
      const T = P.T[t];
      if (!T) continue;
      const hw = C.measureText(T.name).width / 2 + 4 / s, x = Math.max(hw, Math.min(P.W - hw, T.lx));
      C.lineWidth = 3.5 / s;
      C.strokeStyle = LOOK.ink;
      C.strokeText(T.name, x, T.ly);
      C.fillStyle = '#fff';
      C.fillText(T.name, x, T.ly);
    }
  }
}
customElements.define('kk-minimap', KkMinimap);
