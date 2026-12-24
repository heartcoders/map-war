import { html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { S } from '../state.ts';
import { applyInsets, follow } from '../render/camera.ts';
import { LightElement } from './base.ts';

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

/** So lange bleibt die Info-Karte mindestens offen (ms), längere Texte so viele ms je Zeichen */
export const INFO_MS = 5000;
const LESEN_MS = 45;
/** Ein Tipp daneben schließt die Karte erst nach dieser Zeit (ms): erklärt er selbst ein Gebiet, wechselt nur der Text */
const WECHSEL_MS = 300;

/** Info-Karte (#info): am unteren Rand über der Befehlsleiste, verdeckt nie das erklärte Gebiet. */
export class KkInfo extends LightElement {
  private text = '';
  private t: ReturnType<typeof setTimeout> | undefined;
  /** Gebiet, das die Karte erklärt (-1 = keins) */
  about = -1;
  constructor() {
    super();
    // Tipp außerhalb schließt die Karte
    document.addEventListener('pointerdown', (e) => {
      if (this.about < 0 || this.contains(e.target as Node)) return;
      clearTimeout(this.t);
      this.t = setTimeout(() => this.hide(), WECHSEL_MS);
    }, true);
  }
  show(t: number, m: string | null, bleibt = false) {
    if (!m) return this.hide();
    this.text = m;
    this.about = t;
    this.hidden = false;
    this.requestUpdate();
    clearTimeout(this.t);
    if (!bleibt) this.t = setTimeout(() => this.hide(), Math.max(INFO_MS, m.length * LESEN_MS));
    void this.updateComplete.then(() => {
      applyInsets();
      if (t >= 0) follow(t, 24);
    });
  }
  hide() {
    if (this.hidden) return;
    clearTimeout(this.t);
    this.about = -1;
    this.hidden = true;
    applyInsets();
  }
  protected override render() {
    // Zahl und Prozentzeichen bleiben in einer Zeile
    return this.text.replaceAll(' %', '\u00a0%').split('\n').map((z) => html`<p class=${this.about < 0 ? 'lang' : ''}>${z}</p>`);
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
