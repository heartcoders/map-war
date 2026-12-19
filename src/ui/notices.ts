import { html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { S } from '../state.ts';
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
