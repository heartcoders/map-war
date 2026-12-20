import { applyInsets, fit } from '../render/camera.ts';
import { R } from '../render/ctx.ts';
import { markNames } from '../render/renderer.ts';
import { skin } from '../skins.ts';
import { S } from '../state.ts';
import { updateDocked } from './base.ts';

export type Screen = 'none' | 'title' | 'edit' | 'game' | 'setup' | 'run';
/** Aktueller Bildschirm; 'none', solange noch keine Karte geladen ist. */
export const screen = (): Screen =>
  !S.P || !S.P.lab
    ? 'none'
    : S.titleOn
      ? 'title'
      : S.run && (S.run.stage !== 'battle' || !S.G?.battle)
        ? 'run'
        : S.mode === 'edit'
          ? 'edit'
          : S.G
            ? 'game'
            : 'setup';

let namesKey = '', lastScr = '', scheduled = false;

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
  // Jeder Aufruf fordert ein Neurendern an; Lit fasst mehrere Anforderungen zusammen.
  // Nie verwerfen: sonst bleibt die Oberfläche auf einem veralteten Stand stehen.
  void updateDocked();
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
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
