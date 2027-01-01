import { html, nothing, type TemplateResult } from 'lit';
import { LightElement } from './base.ts';

/** Dialogfenster (#modal) mit Inhalt und optionalen Schaltflächen. */
export class KkModal extends LightElement {
  private body: TemplateResult | null = null;
  private btns: string[] = [];
  private tasten = false;
  private resolve: ((i: number) => void) | null = null;

  /** tasten: Fokus in den Dialog holen, Escape schließt */
  open(body: TemplateResult, btns: string[] = [], tasten = false) {
    this.resolve?.(-1);
    this.body = body;
    this.btns = btns;
    this.hidden = false;
    this.requestUpdate();
    this.tasten = tasten;
    if (tasten) void this.updateComplete.then(() => this.querySelector<HTMLElement>('#mBtns button:last-child')?.focus({ preventScroll: true }));
    return new Promise<number>((r) => (this.resolve = r));
  }

  private taste = (e: KeyboardEvent) => {
    if (!this.tasten || this.hidden) return;
    // Der Dialog hat hier nur eine Schaltfläche: Tab bleibt darauf
    if (e.key === 'Escape') this.close();
    else if (e.key !== 'Tab') return;
    e.preventDefault();
    e.stopPropagation();
  };
  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener('keydown', this.taste);
  }

  close(i = -1) {
    this.hidden = true;
    const r = this.resolve;
    this.resolve = null;
    r?.(i);
  }

  protected override render() {
    if (!this.body) return nothing;
    return html`<div class="box">
      <div id="mBody">${this.body}</div>
      <div id="mBtns" class=${this.btns.length ? 'row stick' : 'row'}>
        ${this.btns.map((b, i) => html`<button class=${i === this.btns.length - 1 ? 'pri' : ''} @click=${() => this.close(i)}>${b}</button>`)}
      </div>
    </div>`;
  }
}
customElements.define('kk-modal', KkModal);

let modalEl: KkModal | null = null;
export const setModal = (m: KkModal) => (modalEl = m);
export const openModal = (body: TemplateResult, btns: string[] = [], tasten = false) => modalEl!.open(body, btns, tasten);
export const modalOffen = () => !!modalEl && !modalEl.hidden;
export const closeModal = () => modalEl?.close();
/** Klick-Handler für Schaltflächen im Dialog: erst schließen, dann ausführen. */
export const act = (fn: () => unknown) => () => {
  closeModal();
  fn();
};
