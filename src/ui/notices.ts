import { html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { S } from '../state.ts';
import { applyInsets, follow } from '../render/camera.ts';
import { infoInhalt } from '../run/battle.ts';
import { DockedElement, LightElement } from './base.ts';
import { screen } from './dock.ts';

/** Ereignisliste links (#feed): höchstens drei Meldungen, die von selbst verblassen. */
export class KkFeed extends LightElement {
  private items: { id: number; text: string; gone: boolean }[] = [];
  private seq = 0;
  push(text: string) {
    const it = { id: ++this.seq, text, gone: false };
    this.items = [...this.items, it].slice(-3);
    this.requestUpdate();
    setTimeout(() => {
      it.gone = true;
      this.requestUpdate();
      setTimeout(() => {
        this.items = this.items.filter((x) => x !== it);
        this.requestUpdate();
      }, 420);
    }, 4300);
  }
  protected override render() {
    if (!this.items.length) return nothing;
    return repeat(this.items, (i) => i.id, (i) => html`<div class=${i.gone ? 'gone' : ''}>${i.text}</div>`);
  }
}
customElements.define('kk-feed', KkFeed);

/** So lange leuchten fehlende Gebiete nach dem Tipp auf die Mission (ms) */
export const INFO_MS = 5000;

/** Info-Karte (#info): am unteren Rand über der Befehlsleiste, so hoch wie ihr Inhalt, verdeckt nie das erklärte Gebiet. */
export class KkInfo extends DockedElement {
  private key = '';
  protected override render() {
    const k = screen() === 'game' ? infoInhalt() : null;
    this.hidden = !k;
    if (!k) return nothing;
    // Zahl und Prozentzeichen bleiben in einer Zeile
    return html`${k.titel ? html`<b>${k.titel}</b>` : ''}${k.zeilen.map((z) => html`<p>${z.replaceAll(' %', '\u00a0%')}</p>`)}`;
  }
  protected override updated() {
    const key = this.hidden ? '' : `${S.info.t}|${this.offsetHeight}`;
    if (key === this.key) return;
    this.key = key;
    applyInsets();
    if (S.info.t >= 0) follow(S.info.t, 24);
  }
}
customElements.define('kk-info', KkInfo);

/** Kurze Rückmeldung (#toast). */
export class KkToast extends LightElement {
  private text = '';
  private t: ReturnType<typeof setTimeout> | undefined;
  show(m: string) {
    if (S.titleOn) return;
    this.text = m;
    this.requestUpdate();
    this.classList.add('show');
    clearTimeout(this.t);
    this.t = setTimeout(() => this.classList.remove('show'), 2400);
  }
  protected override render() {
    return this.text;
  }
}
customElements.define('kk-toast', KkToast);
