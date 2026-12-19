/** Laufende Zeiger-Geste auf der Karte (gemeinsam für Eingabe und Renderer). */
export interface Gesture {
  pinch?: boolean;
  d?: number;
  cx?: number;
  cy?: number;
  x0: number;
  y0: number;
  lx: number;
  ly: number;
  moved: boolean;
  draw: boolean;
  stroke: number[][] | null;
}
export const gest = { g0: null as Gesture | null };
