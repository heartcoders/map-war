import { applyInsets, fit } from '../render/camera.ts';
import { R } from '../render/ctx.ts';
import { markNames } from '../render/renderer.ts';
import { skin } from '../skins.ts';
import { S } from '../state.ts';
import { updateDocked } from './base.ts';

export type Screen = 'none' | 'title' | 'edit' | 'game' | 'setup';
/** Aktueller Bildschirm; 'none', solange noch keine Karte geladen ist. */
export const screen = (): Screen =>
  !S.P || !S.P.lab ? 'none' : S.titleOn ? 'title' : S.mode === 'edit' ? 'edit' : S.G ? 'game' : 'setup';

let namesKey = '', lastScr = '', pending = false;

/** Oberfläche an den Zustand anpassen (ersetzt das alte renderDock). */
export function dock() {
  if (!S.P || !S.P.lab) return;
  const scr = screen();
  document.body.dataset.scr = scr;
  const k = skin.SK.name + scr;
  if (k !== namesKey) {
    namesKey = k;
    markNames();
  }
  if (scr !== 'game') R.callT = -1;
  if (pending) return;
  pending = true;
  void updateDocked().then(() => {
    pending = false;
    applyInsets();
    const s = screen();
    if (s !== lastScr) {
      lastScr = s;
      requestAnimationFrame(() => {
        if (S.fitted) fit(S.fitWhole);
      });
    }
  });
}
