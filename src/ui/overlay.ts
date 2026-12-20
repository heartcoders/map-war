import { html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { DEMO_NAME } from '../core/project.ts';
import { loadPreset } from '../persist.ts';
import { PCOL, skin } from '../skins.ts';
import { S, opt, setup } from '../state.ts';
import * as A from './actions.ts';
import { DockedElement } from './base.ts';
import { screen } from './dock.ts';
import { pickImage, pickMap } from './files.ts';
import { icon } from './icons.ts';
import { openModal } from './modal.ts';
import { resumeRun, startRun } from './run.ts';

async function confirmNewRun() {
  const k = await openModal(html`<h3>Neuer Kronenfeldzug?</h3><p class="mute">Der laufende Feldzug geht verloren.</p>`, ['Abbrechen', 'Neu beginnen']);
  if (k === 1) startRun();
}

/** Vollbild-Ebene (#ov2): Titelbild oder Spielerauswahl vor der Partie. */
export class KkOverlay extends DockedElement {
  protected override render() {
    const scr = screen(), P = S.P;
    if (!P) return nothing;
    if (scr === 'title') {
      const cur = skin.key, demoMap = P.name === DEMO_NAME, run = S.run, runOn = !!run && run.stage !== 'over' && run.stage !== 'won';
      return html`<div class="title">
        <h1 class="mega"><span>Karten</span><span>krieg</span></h1>
        <p class="lead">Lade irgendeine Karte hoch. Sie wird zum Schlachtfeld.</p>
        ${runOn
          ? html`<button class="tbtn pri" @click=${resumeRun}>Kronenfeldzug fortsetzen<small>Gefecht ${run.n} von ${run.length}</small></button>
              <button class="tbtn" @click=${confirmNewRun}>Neuer Kronenfeldzug</button>`
          : html`<button class="tbtn pri" @click=${startRun}>Kronenfeldzug starten<small>Roguelite: 20 kurze Gefechte</small></button>`}
        <button class="tbtn" @click=${pickImage}>Eigene Karte hochladen</button>
        ${S.G?.battle ? '' : html`<button class="tbtn" @click=${A.playFromTitle}>${demoMap ? 'Beispielwelt spielen' : 'Weiter auf ' + P.name}</button>`}
        <button class="tbtn" @click=${loadPreset}>Mittelerde spielen</button>
        <button class="tbtn" @click=${pickMap}>Kartendatei öffnen</button>
        <div class="skinsw">
          <button class=${cur === 'modern' ? 'on' : ''} @click=${() => A.setSkin('modern')}>Holo</button>
          <button class=${cur === 'medieval' ? 'on' : ''} @click=${() => A.setSkin('medieval')}>Krone</button>
        </div>
      </div>`;
    }
    if (scr !== 'setup') return nothing;
    const n = setup.players.length;
    return html`<div class="council">
      <h1>Wer zieht in den Krieg?</h1>
      <p class="mute">Tippe ein Wappen an, um zwischen Mensch und Computer zu wechseln.</p>
      <div class="seats">
        ${setup.players.map(
          (p, i) => html`<div class="seat" style=${styleMap({ '--pc': PCOL()[i]! })}>
            <button class="crest" aria-label="Spieler ${i + 1} umschalten" @click=${() => A.togglePlayer(i)}>${icon(p.ai ? 'cpu' : 'human')}</button>
            <input .value=${p.name} maxlength="24" aria-label="Name von Spieler ${i + 1}" @input=${(e: Event) => (p.name = (e.target as HTMLInputElement).value)} />
            <button class="kind ${p.ai ? '' : 'on'}" @click=${() => A.togglePlayer(i)}>${p.ai ? 'Computer' : 'Mensch'}</button>
            ${n > 2 ? html`<button class="x" aria-label="Spieler ${i + 1} entfernen" @click=${() => A.removePlayer(i)}>✕</button>` : ''}
          </div>`,
        )}
        ${n < 6 ? html`<button class="seat add" @click=${A.addPlayer}>+<small>Spieler</small></button>` : ''}
      </div>
      <div class="row">
        <span class="mute">Tempo der Computer</span>
        ${['Langsam', 'Normal', 'Schnell'].map((l, i) => html`<button class="chip ${opt.speed === i ? 'on' : ''}" @click=${() => A.setSpeed(i)}>${l}</button>`)}
      </div>
      <button class="orb" @click=${A.startGame}><i class="seal"><span class="core">${icon('play')}</span></i><small>Spiel starten</small></button>
    </div>`;
  }
}
customElements.define('kk-overlay', KkOverlay);
