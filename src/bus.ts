import type { TemplateResult } from 'lit';
import { flags } from './state.ts';

export interface FxText {
  type: 'txt' | 'ring';
  t: number;
  tx?: string;
  col: string;
  dur: number;
  t0?: number;
}

/**
 * Verbindungsstellen zwischen Spiellogik und Oberfläche.
 * Die Logik ruft nur diese Funktionen auf; die UI-Schicht belegt sie beim Start.
 * So bleibt die Logik ohne DOM testbar.
 */
export const bus = {
  dock: () => {},
  toast: (_m: string) => {},
  /** Info-Karte zu Gebiet t am unteren Rand; m = null schließt sie, bleibt = offen bis zum nächsten Tipp */
  info: (_t: number, _m: string | null, _bleibt = false) => {},
  feed: (_m: string) => {},
  busy: (_t: string | false) => {},
  save: () => {},
  fit: (_whole?: boolean, _anim?: boolean) => {},
  fx: (_o: FxText) => {},
  pop: (_t: number) => {},
  follow: (_t: number) => {},
  modal: (_body: TemplateResult, _btns: string[]): Promise<number> => Promise.resolve(0),
  /** Würfelanzeige nach ms ausblenden (0 = sofort) */
  hideDice: (_ms?: number) => {},
  gameOver: (_winner: number) => {},
};

export function redraw() {
  flags.ovDirty = flags.dirty = true;
}
