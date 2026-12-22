import { html } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { demo } from '../core/project.ts';
import { DSTY, drawFace } from '../dice/faces.ts';
import { DICE_STYLES, findSet, playerColor, tradeVal, viewer } from '../game/rules.ts';
import { exportMap, loadPreset } from '../persist.ts';
import { SK, skin } from '../skins.ts';
import { S, opt, regMembers } from '../state.ts';
import * as A from './actions.ts';
import { pickImage, pickMap } from './files.ts';
import { icon, type IconName } from './icons.ts';
import { act, openModal } from './modal.ts';
import { abandonRun, openArmy, openOrders } from './run.ts';
import { logButtons, openLogs } from './logexport.ts';

/* ---------- Dialoge ---------- */

export function openSkins() {
  const cur = skin.key;
  void openModal(html`<h3>Design wählen</h3>
    <p class="mute">Du kannst es jederzeit oben über „Design“ wechseln.</p>
    <div class="skins">
      <button class="skinopt ${cur === 'modern' ? 'cur' : ''}" @click=${act(() => A.setSkin('modern'))}>
        <span class="pv pv-m"><em>Holo</em><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></span><b>Holo</b><small>Hologramm-Lagekarte aus Glas und Neonlicht</small>
      </button>
      <button class="skinopt ${cur === 'medieval' ? 'cur' : ''}" @click=${act(() => A.setSkin('medieval'))}>
        <span class="pv pv-k"><em>Krone</em><i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i></span><b>Krone</b><small>Nachtblaue Tafeln, Gold und Wappenschilde</small>
      </button>
    </div>`);
}

const facePreview = new Map<string, string>();
const preview = (k: string, side: 'a' | 'd', fi: number) => {
  const id = k + side + fi;
  let u = facePreview.get(id);
  if (!u) facePreview.set(id, (u = drawFace(k, side, fi, 128).c.toDataURL()));
  return u;
};

export function openDiceStyles() {
  const cur = opt.dstyle;
  void openModal(html`<h3>Deine Würfel</h3>
    <p class="mute">Gilt nur für dich. Computer-Gegner bekommen in jedem Spiel zufällige Würfel.</p>
    <div class="menu">
      ${DICE_STYLES.map(
        (k) => html`<button class="dsty ${k === cur ? 'on' : ''}" @click=${act(() => A.setDiceStyle(k, DSTY[k]!))}>
          <img alt="" src=${preview(k, 'a', 3)} /><img alt="" src=${preview(k, 'd', 4)} /><span>${DSTY[k]}</span>
        </button>`,
      )}
      <button @click=${act(() => {})}>Schließen</button>
    </div>`);
}

const KN: [IconName, string][] = [['inf', 'Fußvolk'], ['cav', 'Reiter'], ['art', 'Geschütz'], ['star', 'Joker']];

export function openCards() {
  const G = S.G!, w = viewer(), pl = G.players[w]!, n = pl.cards.length, set = findSet(pl.cards), can = !!set && w === G.cur && G.phase === 'reinforce' && !pl.ai,
    st = Math.min(22, n > 1 ? 84 / (n - 1) : 22), next = tradeVal(G.trades);
  void openModal(html`<h3>Deine Karten</h3>
    ${n
      ? html`<div class="fan" style=${styleMap({ '--n': String(n), '--st': st + 'deg' })}>
          ${pl.cards.map((c, i) => html`<div class="pcard" style=${styleMap({ '--i': String(i) })}><em>${icon(KN[c]![0])}</em>${icon(KN[c]![0])}<span>${KN[c]![1]}</span><em>${icon(KN[c]![0])}</em></div>`)}
        </div>`
      : ''}
    ${can
      ? html`<p class="mute">Du hast einen vollständigen Satz. Er bringt dir jetzt ${next} Armeen.</p>`
      : html`<div class="info">
          <b>${n ? (set ? 'Du hast einen Satz, kannst ihn aber erst zu Beginn deines nächsten Zuges tauschen.' : 'Noch kein Satz zum Eintauschen.') : 'Du hast noch keine Karten.'}</b>
          Eine Karte bekommst du am Ende jedes Zuges, in dem du mindestens ein Gebiet erobert hast. Drei gleiche oder je eine von jeder Sorte bilden einen Satz, ein Joker ersetzt jede Sorte. Der nächste Tausch bringt ${next} Armeen.
        </div>`}
    <div class="menu">
      ${can ? html`<button class="pri" @click=${act(A.tradeCards)}>Eintauschen für ${next} Armeen</button>` : ''}
      <button @click=${act(() => {})}>Schließen</button>
    </div>`);
}

export function regList() {
  const G = S.G!, P = S.P!;
  void openModal(
    html`<h3>Regionen und Boni</h3>
      ${P.R.map((r, i) => {
        const m = regMembers(i);
        if (!m.length) return '';
        const by = G.players.map((_, p) => m.filter((t) => G.owner[t] === p).length), own = by.findIndex((c) => c === m.length);
        return html`<div class="rrow" style=${styleMap({ '--pc': r.color })}>
          <i class="dot"></i><span style="flex:1">${r.name} <b>+${r.bonus}</b></span>
          <span class="mute"
            >${own >= 0
              ? G.players[own]!.name
              : html`${by.map((c, p) => (c ? html`${p && by.slice(0, p).some(Boolean) ? ' / ' : ''}<span style=${styleMap({ color: playerColor(p) })}>${c}</span>` : ''))} von ${m.length}`}</span
          >
        </div>`;
      })}`,
    ['Schließen'],
  );
}

export function openMenu() {
  const g = S.mode === 'game', G = S.G, P = S.P!;
  if (S.run) {
    const inBattle = !!G?.battle && !G.over;
    void openModal(html`<h3>Kronenfeldzug${inBattle ? `, ${P.name}` : ''}</h3>
      <div class="menu">
        ${S.run.stage !== 'volk' ? html`<button @click=${act(openArmy)}>Heer ansehen</button>` : ''}
        ${inBattle ? html`<button @click=${act(openOrders)}>Befehle</button><button @click=${act(regList)}>Regionen und Boni</button>` : ''}
        ${G?.battle ? logButtons(act) : ''}
        ${S.run.logs?.length ? html`<button @click=${act(openLogs)}>Logs früherer Gefechte</button>` : ''}
        <button @click=${act(openSkins)}>Design wechseln</button>
        ${SK().paint && opt.dice === 'table' ? html`<button @click=${act(openDiceStyles)}>Deine Würfel: ${DSTY[opt.dstyle] || DSTY.lack}</button>` : ''}
        <button @click=${act(A.toggleDiceMode)}>Würfel: ${opt.dice === 'table' ? 'echte 3D-Würfel' : 'kompakt im Kasten'}</button>
        ${S.run.stage !== 'over' && S.run.stage !== 'won' ? html`<button @click=${act(abandonRun)}>Feldzug aufgeben</button>` : ''}
        <button @click=${act(A.toTitle)}>Zum Titelbild</button>
        <button class="pri" @click=${act(() => {})}>Weiter</button>
      </div>`);
    return;
  }
  void openModal(html`<h3>${P.name}${G ? `, Runde ${G.turn}` : ''}</h3>
    <div class="menu">
      ${g && G
        ? html`<button @click=${act(openCards)}>Meine Karten</button><button @click=${act(regList)}>Regionen und Boni</button>`
        : ''}
      <button @click=${act(openSkins)}>Design wechseln</button>
      ${SK().paint && opt.dice === 'table' ? html`<button @click=${act(openDiceStyles)}>Deine Würfel: ${DSTY[opt.dstyle] || DSTY.lack}</button>` : ''}
      <button @click=${act(A.toggleDiceMode)}>Würfel: ${opt.dice === 'table' ? 'echte 3D-Würfel' : 'kompakt im Kasten'}</button>
      ${g
        ? html`<button @click=${act(A.toEdit)}>Karte bearbeiten</button>`
        : html`<button @click=${act(exportMap)}>Karte speichern</button>
            <button @click=${act(pickMap)}>Kartendatei öffnen</button>
            <button @click=${act(pickImage)}>Andere Karte hochladen</button>
            <button @click=${act(demo)}>Neue Beispielkarte</button>
            <button @click=${act(loadPreset)}>Mittelerde laden</button>`}
      ${G ? html`<button @click=${act(A.resetGame)}>Neues Spiel</button>` : ''}
      <button @click=${act(A.toTitle)}>Zum Titelbild</button>
      <button class="pri" @click=${act(() => {})}>Weiter</button>
    </div>`);
}

export function gameOver(me: number) {
  const G = S.G!, P = S.P!;
  setTimeout(() => {
    A.refreshAll();
    void openModal(html`<h3>${G.players[me]!.name} herrscht über ${P.name}!</h3><p class="mute">Nach ${G.turn} Runden ist die Karte erobert.</p>`, ['Karte ansehen', 'Neues Spiel']).then((i) => {
      if (i === 1) {
        S.G = null;
        A.refreshAll();
      }
    });
  }, 50);
}
