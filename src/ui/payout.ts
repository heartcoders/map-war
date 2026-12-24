import { html } from 'lit';
import { reduced } from '../util.ts';
import { LightElement } from './base.ts';

/** Eine Zeile der Auszahlung: Bezeichnung, Betrag, Klasse (z. B. „sum“) */
export interface PayLine {
  label: string;
  v: number;
  cls?: string;
}

/** Abstand zwischen zwei Zeilen und Dauer des Hochzählens (ms) */
const STEP_MS = 520, COUNT_MS = 380;

/**
 * Auszahlung im Stil von Balatro: Zeile für Zeile, jeder Betrag zählt hoch.
 * Ein Tipp zeigt sofort alles; bei reduzierter Bewegung steht alles sofort da.
 * Neu gestartet wird nur, wenn sich der Schlüssel ändert (neues Ergebnis).
 */
export class KkPayout extends LightElement {
  static override properties = { lines: { attribute: false }, key: {} };
  lines: PayLine[] = [];
  key = '';
  private shown = '';
  private t0 = 0;
  private raf = 0;
  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener('click', () => this.skip());
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    cancelAnimationFrame(this.raf);
  }
  skip() {
    this.t0 = -1e9;
    this.requestUpdate();
  }
  protected override willUpdate() {
    if (this.key !== this.shown) {
      this.shown = this.key;
      this.t0 = reduced ? -1e9 : performance.now();
    }
  }
  protected override updated() {
    cancelAnimationFrame(this.raf);
    if (performance.now() - this.t0 < this.lines.length * STEP_MS + COUNT_MS) this.raf = requestAnimationFrame(() => this.requestUpdate());
  }
  protected override render() {
    const dt = performance.now() - this.t0;
    return this.lines.map((l, i) => {
      const q = (dt - i * STEP_MS) / COUNT_MS;
      if (q < 0) return html`<div class="pay wait ${l.cls ?? ''}"><span>${l.label}</span><b></b></div>`;
      const v = q >= 1 ? l.v : Math.round(l.v * (1 - Math.pow(1 - q, 3)));
      return html`<div class="pay ${l.cls ?? ''}"><span>${l.label}</span><b>${l.cls === 'sum' ? v : v < 0 ? `−${-v}` : `+${v}`}</b></div>`;
    });
  }
}
customElements.define('kk-payout', KkPayout);
