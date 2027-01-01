import { html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { armiesOf, income, playerColor, terrOf, viewer } from '../game/rules.ts';
import { S, alive } from '../state.ts';
import * as A from './actions.ts';
import { DockedElement } from './base.ts';
import { openCards, openMenu } from './dialogs.ts';
import { screen } from './dock.ts';
import { icon, type IconName } from './icons.ts';
import { bus } from '../bus.ts';
import { openOrders, openRelics } from './run.ts';
import { landVerdeckt } from '../run/boss.ts';
import { kriegsgold } from '../run/battle.ts';
import { relicSlots } from '../run/run.ts';

/** Kopfleiste (#top): Kartenname in der Werkstatt, Reihenfolge und Vorräte im Spiel. */
export class KkTopbar extends DockedElement {
  private myPrev: number | null = null;
  private resPrev: Record<string, number> = {};

  protected override render() {
    const scr = screen(), P = S.P;
    if (!P || scr === 'title') return nothing;
    const menu = html`<button class="ib" aria-label="Menü" @click=${openMenu}>${icon('menu')}</button>`;
    if (scr === 'run') {
      const run = S.run!;
      return html`${menu}
        <div class="tname"><b>Kronenfeldzug</b><small>${run.stage === 'volk' ? 'Neuer Feldzug' : `Gefecht ${run.n} von ${run.length} · ${run.gold} Gold`}</small></div>`;
    }
    if (scr === 'edit') {
      const sw = P.links.filter((l) => l.t !== 'land').length;
      return html`${menu}
        <div class="tname"><b>${P.name}</b><small>${alive().length} Gebiete, ${P.R.length} Regionen, ${sw} Seewege</small></div>
        <button class="go pri" @click=${() => A.setMode('game')}>${S.G && !S.G.over ? 'Zum Spiel' : 'Spielen'}</button>`;
    }
    if (scr === 'setup')
      return html`<button class="ib" aria-label="Zurück zur Karte" @click=${() => A.setMode('edit')}>${icon('back')}</button>
        <div class="tname"><b>${P.name}</b><small>${alive().length} Gebiete, ${P.R.length} Regionen</small></div>`;
    const G = S.G!, w = viewer(), arm = armiesOf(w), pc = { '--pc': playerColor(w) };
    const bumpMy = this.myPrev !== null && this.myPrev !== arm;
    this.myPrev = arm;
    const B = G.battle, res: [IconName, number | string, string][] = B
      ? [
          ['terr', terrOf(w).length, 'Gebiete'],
          ['heer', arm, 'Armeen'],
          ['coin', kriegsgold(), 'Gold'],
          ['scroll', S.run!.orders.length, 'Befehle'],
          ['star', `${S.run!.relics.length}/${relicSlots(S.run!)}`, 'Relikte'],
          B.limit ? ['round', `${Math.min(G.turn, B.limit)}/${B.limit}`, 'Zug'] : ['round', G.turn, 'Runde'],
        ]
      : [
          ['terr', terrOf(w).length, 'Gebiete'],
          ['army', arm, 'Armeen'],
          ['inc', '+' + income(w), 'Nachschub pro Zug'],
          ['card', G.players[w]!.cards.length, 'Karten'],
          ['round', G.turn, 'Runde'],
        ];
    return html`${menu}
      <div id="order">
        ${G.players.map(
          (p, i) => html`<button
            class="tok ${i === G.cur && !G.over ? 'cur' : ''} ${p.alive ? '' : 'out'}"
            style=${styleMap({ '--pc': playerColor(i) })}
            aria-label=${p.name}
            @click=${() => A.playerInfo(i)}
          >
            <span>${i !== w && landVerdeckt() ? '?' : terrOf(i).length}</span>
          </button>`,
        )}
      </div>
      <div class="my ${bumpMy ? 'bump' : ''}" style=${styleMap(pc)}><b>${icon(B ? 'heer' : 'army')}${arm}</b><span>+${income(w)} pro Zug</span></div>
      <div class="res" style=${styleMap(pc)}>
        <i class="crest"></i>
        ${res.map(([ic, v, l]) => {
          const n = typeof v === 'number' ? v : parseInt(v), bump = this.resPrev[l] !== undefined && this.resPrev[l] !== n;
          this.resPrev[l] = n;
          return html`<button class="rs ${bump ? 'bump' : ''}" aria-label="${l}: ${v}" @click=${() => (l === 'Karten' ? openCards() : l === 'Befehle' ? openOrders() : l === 'Relikte' ? openRelics() : bus.toast(`${l}: ${v}`))}>${icon(ic)}${v}</button>`;
        })}
      </div>`;
  }
}
customElements.define('kk-topbar', KkTopbar);
