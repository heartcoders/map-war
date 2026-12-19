import { html, nothing } from 'lit';
import { S, locked, opt, regMembers } from '../state.ts';
import type { Tool } from '../types.ts';
import { key } from '../util.ts';
import * as A from './actions.ts';
import { DockedElement } from './base.ts';
import { screen } from './dock.ts';
import { icon, type IconName } from './icons.ts';

/* ---------- Werkstatt: Werkzeugleiste (#rail) und Eigenschaften (#prop) ---------- */

const TOOLS: [Tool, string, IconName][] = [
  ['select', 'Wählen', 'sel'],
  ['paint', 'Pinsel', 'paint'],
  ['split', 'Teilen', 'split'],
  ['merge', 'Vereinen', 'merge'],
  ['link', 'Verbinden', 'link'],
  ['regions', 'Regionen', 'reg'],
  ['detect', 'Erkennung', 'wand'],
];

export class KkRail extends DockedElement {
  protected override render() {
    if (screen() !== 'edit' || locked()) return nothing;
    return html`${TOOLS.map(
        ([k, l, ic]) => html`<button class="tool ${S.tool === k ? 'act' : ''}" @click=${() => A.setTool(k)}><i>${icon(ic)}</i><small>${l}</small></button>`,
      )}<button class="tool" ?disabled=${!S.undo.length} @click=${A.undo}><i>${icon('undo')}</i><small>Zurück</small></button>`;
  }
}
customElements.define('kk-rail', KkRail);

type OptKey = 'target' | 'tol' | 'line' | 'sea' | 'nreg';

export class KkProp extends DockedElement {
  private slider(f: OptKey | 'brush', label: string, min: number, max: number, step = 1) {
    const v = f === 'brush' ? S.brush : opt[f], shown = f === 'nreg' ? v || 'auto' : v;
    const onInput = (e: Event) => {
      const n = +(e.target as HTMLInputElement).value;
      if (f === 'brush') S.brush = n;
      else if (f === 'sea') A.setSea(n);
      else opt[f] = n;
      this.requestUpdate();
    };
    return html`<label class="f">${label} <output>${shown}</output><input type="range" min=${min} max=${max} step=${step} .value=${String(v)} @input=${onInput} /></label>`;
  }

  protected override render() {
    if (screen() !== 'edit') return nothing;
    const P = S.P!, T = P.T;
    if (locked())
      return html`<p class="big">Ein Spiel läuft</p>
        <p class="mute">Solange gespielt wird, ist die Karte gesperrt.</p>
        <div class="row"><button class="pri" @click=${() => A.setMode('game')}>Zurück zum Spiel</button><button @click=${A.endGameAndEdit}>Spiel beenden und bearbeiten</button></div>`;
    const sel = S.sel, pick = S.pick;
    switch (S.tool) {
      case 'select': {
        if (sel < 0 || !T[sel] || T[sel]!.dead)
          return html`<p class="mute">Alles wurde automatisch erkannt. Tippe ein Gebiet an, um es umzubenennen. Fehler korrigierst du mit den Werkzeugen links.</p>`;
        const t = T[sel]!, nb = P.adj[sel]!.map((v) => T[v]!.name + (P.links.find((l) => key(l.a, l.b) === key(sel, v))!.t === 'land' ? '' : ' (See)'));
        return html`<div class="row">
            <label class="f">Name<input .value=${t.name} maxlength="40" @input=${(e: Event) => A.renameTerritory((e.target as HTMLInputElement).value)} /></label>
            <label class="f"
              >Region<select @change=${(e: Event) => A.setTerritoryRegion(+(e.target as HTMLSelectElement).value)}>
                ${P.R.map((r, i) => html`<option value=${i} ?selected=${i === t.region}>${r.name} (+${r.bonus})</option>`)}
              </select></label
            >
          </div>
          <p class="mute">Nachbarn: ${nb.join(', ') || 'keine'}</p>
          <div class="row"><button @click=${A.deselect}>Fertig</button><button @click=${A.deleteSel}>Zu Wasser machen</button></div>`;
      }
      case 'paint':
        return html`<p class="mute">Kurz tippen wählt das Zielgebiet, ziehen malt die Grenze neu. Zwei Finger verschieben die Karte.</p>
          <p>Ziel: <b>${S.paintT >= 0 && T[S.paintT] ? T[S.paintT]!.name : S.paintT === -1 ? 'Wasser' : 'noch keins'}</b></p>
          <div class="row"><button @click=${A.newTerritory}>Neues Gebiet</button><button class=${S.paintT === -1 ? 'on' : ''} @click=${A.eraser}>Wasser malen</button></div>
          ${this.slider('brush', 'Pinselgröße', 4, 60)}`;
      case 'split':
        return html`<p class="mute">Zieh eine Linie ganz quer durch ein Gebiet. Es wird entlang der Linie geteilt.</p>`;
      case 'merge':
        return html`<p class="mute">
          ${pick >= 0 ? html`Erstes Gebiet: <b>${T[pick]!.name}</b>. Tippe jetzt das Gebiet an, das dazukommt.` : 'Tippe zwei Gebiete nacheinander an. Sie werden eins, der erste Name bleibt.'}
        </p>`;
      case 'link':
        return html`<p class="mute">
          ${pick >= 0 ? html`Von <b>${T[pick]!.name}</b> aus: tippe das zweite Gebiet an.` : 'Tippe zwei Gebiete an, um einen Seeweg oder eine Brücke zu setzen oder zu entfernen.'}
        </p>`;
      case 'regions':
        return html`<p class="mute">Wer alle Gebiete einer Region hält, bekommt ihren Bonus.</p>
          ${P.R.map(
            (r, i) => html`<div class="rrow">
              <input type="color" .value=${r.color} aria-label="Farbe" @input=${(e: Event) => A.recolorRegion(i, (e.target as HTMLInputElement).value)} />
              <input .value=${r.name} aria-label="Regionsname" @input=${(e: Event) => A.renameRegion(i, (e.target as HTMLInputElement).value)} />
              <span class="mute">${regMembers(i).length}</span>
              <span class="step"
                ><button aria-label="Bonus senken" @click=${() => A.bonus(i, -1)}>−</button><b>+${r.bonus}</b
                ><button aria-label="Bonus erhöhen" @click=${() => A.bonus(i, 1)}>+</button></span
              >
            </div>`,
          )}
          <div class="row">${this.slider('nreg', 'Anzahl Regionen (0 = automatisch)', 0, 12)}<button @click=${A.reregion}>Neu verteilen</button></div>`;
      case 'detect':
        return html`${this.slider('target', 'Ziel-Anzahl Gebiete', 8, 120)}${this.slider('tol', 'Farbtoleranz', 8, 70)}${this.slider('line', 'Empfindlichkeit für Grenzlinien', 0, 100)}${this.slider('sea', 'Seeweg-Reichweite in %', 0, 15, 0.5)}
          <label class="row"><input type="checkbox" .checked=${opt.water} @change=${(e: Event) => (opt.water = (e.target as HTMLInputElement).checked)} /> Blaue Flächen sind Wasser</label>
          <button class="pri wide" @click=${A.redetect}>Neu erkennen</button>`;
    }
  }
}
customElements.define('kk-prop', KkProp);
