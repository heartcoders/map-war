import { html } from 'lit';
import { bus } from '../bus.ts';
import { doUndo } from '../core/edit.ts';
import { installDice } from '../dice/index.ts';
import { applyInsets, fit, follow, visCenter, zoomAt } from '../render/camera.ts';
import { attachCanvas } from '../render/ctx.ts';
import { attachInput } from '../render/input.ts';
import { fx, pop, startLoop } from '../render/renderer.ts';
import { openImageFile, save, start } from '../persist.ts';
import { infoUmschalten, infoZu } from '../run/battle.ts';
import { S, flags, locked } from '../state.ts';
import { $ } from '../util.ts';
import { LightElement } from './base.ts';
import { gameOver } from './dialogs.ts';
import { dock } from './dock.ts';
import { setModal, openModal, type KkModal } from './modal.ts';
import type { KkFeed, KkToast } from './notices.ts';
import './command.ts';
import './notices.ts';
import './overlay.ts';
import './run.ts';
import './topbar.ts';
import './workshop.ts';

/** Hülle der App: Bühne mit Karte und alle Bedienelemente. */
export class KkApp extends LightElement {
  protected override render() {
    return html`<div id="main">
        <main id="stage">
          <canvas id="cv" aria-label="Spielkarte"></canvas><svg id="names" aria-hidden="true"></svg>
          <div id="fx"></div>
          <kk-phase id="phase"></kk-phase><kk-feed id="feed" aria-live="polite"></kk-feed><kk-call id="call" hidden></kk-call>
          <div id="zoom">
            <button aria-label="Hineinzoomen" @click=${() => zoomAt(...visCenter(), 1.4)}>+</button>
            <button aria-label="Herauszoomen" @click=${() => zoomAt(...visCenter(), 1 / 1.4)}>−</button>
            <button aria-label="Ganze Karte oder Nahansicht" @click=${() => fit(S.fitted ? !S.fitWhole : false, true)}>⤢</button>
            <button class="nurgefecht" aria-label="Info" @click=${() => (infoUmschalten(), dock())}>i</button>
            <kk-regions></kk-regions>
          </div>
          <canvas id="gl" hidden></canvas>
          <div id="table" hidden></div>
          <div id="tray" hidden>
            <div class="side"><small id="trA"></small><div id="dA" class="dice"></div></div>
            <span class="vs">gegen</span>
            <div class="side"><small id="trD"></small><div id="dD" class="dice"></div></div>
            <div id="trRes"></div>
          </div>
          <kk-rail id="rail" role="navigation" aria-label="Werkzeuge"></kk-rail><kk-prop id="prop"></kk-prop>
          <kk-topbar id="top" role="banner"></kk-topbar><kk-command id="cmd"></kk-command><kk-overlay id="ov2"></kk-overlay><kk-run id="runov"></kk-run>
          <div id="busy">Karte wird vorbereitet …</div>
          <kk-toast id="toast" role="status"></kk-toast><kk-info id="info" role="status" hidden></kk-info>
        </main>
      </div>
      <kk-modal id="modal" hidden></kk-modal>`;
  }

  protected override firstUpdated() {
    const cv = $<HTMLCanvasElement>('cv'), stage = $('stage'), busy = $('busy');
    attachCanvas(cv, this.querySelector<SVGSVGElement>('#names')!);
    attachInput(cv);
    setModal($<KkModal>('modal'));
    installDice();
    const feed = $<KkFeed>('feed'), toast = $<KkToast>('toast');
    Object.assign(bus, {
      dock,
      toast: (m: string) => toast.show(m),
      info: (t: number, m: string) => {
        S.info = { offen: true, t, hinweis: m };
        dock();
      },
      feed: (m: string) => feed.push(m),
      busy: (t: string | false) => {
        if (t) busy.textContent = t;
        busy.hidden = !t;
      },
      save,
      fit,
      fx,
      pop,
      follow,
      modal: openModal,
      gameOver,
    });
    new ResizeObserver(() => {
      if (S.needFit || S.fitted) fit(S.fitWhole);
      flags.dirty = true;
    }).observe(stage);
    for (const id of ['cmd', 'prop', 'top']) new ResizeObserver(() => applyInsets()).observe($(id));
    void document.fonts?.ready.then(() => (flags.dirty = true));
    stage.addEventListener('dragover', (e) => e.preventDefault());
    stage.addEventListener('drop', (e) => {
      e.preventDefault();
      const f = e.dataTransfer?.files[0];
      if (f && f.type.startsWith('image/')) openImageFile(f);
    });
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && S.info.offen && $('modal').hidden) {
        infoZu();
        dock();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && S.mode === 'edit' && !locked()) {
        e.preventDefault();
        doUndo();
      }
    });
    // Doppeltipp-Zoom auch auf älteren iOS-Versionen unterbinden
    const editable = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input,select,textarea');
    let lastTouch = 0, startY = 0;
    document.addEventListener('touchstart', (e) => (startY = e.changedTouches[0]!.clientY), { passive: true });
    document.addEventListener('dblclick', (e) => {
      if (!editable(e.target)) e.preventDefault();
    });
    document.addEventListener(
      'touchend',
      (e) => {
        // Schnelles Wischen hintereinander ist kein Doppeltipp und darf keinen Knopf auslösen
        const now = e.timeStamp, still = Math.abs(e.changedTouches[0]!.clientY - startY) < 10;
        if (still && now - lastTouch < 300 && !editable(e.target) && e.target !== cv) {
          e.preventDefault();
          (e.target as HTMLElement).closest<HTMLElement>('button')?.click();
        }
        lastTouch = now;
      },
      { passive: false },
    );
    startLoop();
    void start();
  }
}
customElements.define('kk-app', KkApp);
