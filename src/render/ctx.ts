/** Gemeinsame Zeichenfläche der Karte; wird von der Bühne gesetzt. */
export const R = {
  cv: null as unknown as HTMLCanvasElement,
  C: null as unknown as CanvasRenderingContext2D,
  names: null as unknown as SVGSVGElement,
  /** Gebiet, an dem das Etikett (#call) hängt */
  callT: -1,
  /** Maßstab der Marker */
  MK: 1,
};
export function attachCanvas(cv: HTMLCanvasElement, names: SVGSVGElement) {
  R.cv = cv;
  R.C = cv.getContext('2d')!;
  R.names = names;
}
