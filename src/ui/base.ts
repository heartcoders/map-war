import { LitElement } from 'lit';

/**
 * Basis aller Komponenten: rendert ins Light DOM, damit die globalen
 * Design-Stile (html[data-skin=…]) unverändert greifen.
 */
export class LightElement extends LitElement {
  protected override createRenderRoot() {
    return this;
  }
}

const docked = new Set<LitElement>();
/** Komponenten, die bei jedem Zustandswechsel neu rendern. */
export class DockedElement extends LightElement {
  override connectedCallback() {
    super.connectedCallback();
    docked.add(this);
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    docked.delete(this);
  }
}
export function updateDocked() {
  for (const el of docked) el.requestUpdate();
  return Promise.all([...docked].map((e) => e.updateComplete));
}
