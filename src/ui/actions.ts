import { landVerdeckt, nebel } from '../run/boss.ts';
import { html } from 'lit';
import { bus, redraw } from '../bus.ts';
import { autoRegions, calcBonus, computeAdj } from '../core/analysis.ts';
import { doUndo, newPaintTerritory, opDelete, pushUndo } from '../core/edit.ts';
import { DEMO_NAME, runDetect } from '../core/project.ts';
import { hideDice } from '../dice/index.ts';
import { applyMove, armiesOf, endTurn, fortify, gTap, newGame, terrOf, trade } from '../game/rules.ts';
import { fit } from '../render/camera.ts';
import { markNames } from '../render/renderer.ts';
import { infoZu } from '../run/battle.ts';
import { S, opt, setup } from '../state.ts';
import type { Mode, Tool } from '../types.ts';
import { AINAMES, clamp, lsSet } from '../util.ts';
import { openModal } from './modal.ts';

/* ---------- Aktionen der Bedienelemente ---------- */

const G = () => S.G!;
const refresh = () => {
  redraw();
  bus.dock();
};

export function setMode(m: Mode) {
  const was = S.titleOn;
  S.titleOn = false;
  if (m !== S.mode || was) {
    S.mode = m;
    S.sel = S.pick = -1;
    if (S.G) S.G.dice = S.G.move ? S.G.dice : null;
    refresh();
    bus.save();
    requestAnimationFrame(() => {
      if (S.fitted) fit(S.fitWhole);
    });
  }
}

export function setTool(t: Tool) {
  S.tool = t;
  S.pick = -1;
  if (t !== 'select') S.sel = -1;
  refresh();
}

export const undo = () => doUndo();
export function deselect() {
  S.sel = -1;
  refresh();
}
export const deleteSel = () => opDelete(S.sel);

export function newTerritory() {
  const t = newPaintTerritory();
  bus.toast(`Male jetzt ${t.name}`);
  bus.dock();
}
export function eraser() {
  S.paintT = -1;
  bus.dock();
}

export function bonus(i: number, d: number) {
  const r = S.P!.R[i]!;
  r.bonus = Math.max(0, r.bonus + d);
  r.fix = true;
  bus.dock();
  bus.save();
}

export function reregion() {
  pushUndo();
  autoRegions(opt.nreg);
  refresh();
  bus.save();
  bus.toast(`${S.P!.R.length} Regionen verteilt`);
}
export const redetect = () => runDetect(true);

let seaT: ReturnType<typeof setTimeout> | undefined;
export function setSea(v: number) {
  opt.sea = v;
  clearTimeout(seaT);
  seaT = setTimeout(() => {
    computeAdj();
    redraw();
    bus.save();
    bus.dock();
  }, 200);
}

export function renameTerritory(v: string) {
  const t = S.P!.T[S.sel]!;
  t.name = v.trim() || t.name;
  markNames();
  bus.save();
}
export function setTerritoryRegion(r: number) {
  S.P!.T[S.sel]!.region = r;
  calcBonus();
  refresh();
  bus.save();
}
export function renameRegion(i: number, v: string) {
  S.P!.R[i]!.name = v;
  bus.save();
}
export function recolorRegion(i: number, v: string) {
  S.P!.R[i]!.color = v;
  redraw();
  bus.save();
}

export async function endGameAndEdit() {
  const k = await openModal(html`<h3>Spiel beenden?</h3><p class="mute">Der aktuelle Spielstand geht verloren.</p>`, ['Abbrechen', 'Beenden']);
  if (k === 1 && S.G) {
    S.G.tok++;
    S.G = null;
    refresh();
    bus.save();
  }
}

export function addPlayer() {
  if (setup.players.length < 6) {
    setup.players.push({ name: AINAMES[(setup.players.length - 1) % AINAMES.length]!, ai: true });
    bus.dock();
  }
}
export function removePlayer(i: number) {
  setup.players.splice(i, 1);
  bus.dock();
}
export function togglePlayer(i: number) {
  setup.players[i]!.ai = !setup.players[i]!.ai;
  bus.dock();
}
export function setSpeed(i: number) {
  opt.speed = i;
  bus.dock();
}
export const cycleSpeed = () => setSpeed((opt.speed + 1) % 3);
export const startGame = () => newGame();

export async function resetGame() {
  if (S.G && !S.G.over) {
    const k = await openModal(html`<h3>Neues Spiel?</h3><p class="mute">Das laufende Spiel wird beendet.</p>`, ['Abbrechen', 'Neues Spiel']);
    if (k !== 1) return;
  }
  if (S.G) S.G.tok++;
  S.G = null;
  refresh();
  bus.save();
}

export function tradeCards() {
  trade(G().cur);
  bus.dock();
  bus.save();
}
export function toggleRecap() {
  G().showRecap = !G().showRecap;
  G().recapN = G().recap.length;
  refresh();
}
export function confirmMove() {
  applyMove(G().move!.v);
  refresh();
  bus.save();
}
export function cancelAttack() {
  G().tgt = -1;
  G().dice = null;
  refresh();
}
export function toFortify() {
  if (G().anim) return;
  infoZu();
  G().phase = 'fortify';
  G().sel = G().tgt = -1;
  G().dice = null;
  refresh();
}
export const doFortify = () => fortify();
export function endTurnAction() {
  if (!G().anim) endTurn();
}
export function playerInfo(i: number) {
  const p = G().players[i]!;
  if (p.ai && landVerdeckt()) return bus.toast(`${p.name}: Der Nebel verbirgt Gebiete und Armeen`);
  if (p.ai && nebel()) return bus.toast(`${p.name}: ${terrOf(i).length} Gebiete, der Nebel verbirgt die Armeen`);
  bus.toast(`${p.name}: ${terrOf(i).length} Gebiete, ${armiesOf(i)} Armeen${p.cards.length ? ', ' + p.cards.length + ' Karten' : ''}${p.alive ? '' : ' (ausgeschieden)'}`);
}
export function setDiceStyle(k: string, label: string) {
  opt.dstyle = k;
  lsSet('kk-dstyle', k);
  bus.toast('Würfel: ' + label);
}
export function toggleDiceMode() {
  opt.dice = opt.dice === 'table' ? 'tray' : 'table';
  lsSet('kk-dice', opt.dice);
  bus.toast(opt.dice === 'table' ? 'Echte 3D-Würfel mit Physik' : 'Würfel kompakt im Kasten');
}
export function skipAI() {
  G().fast = true;
  hideDice();
}
export function toEdit() {
  S.mode = 'edit';
  S.tool = 'select';
  S.sel = -1;
  refresh();
}
export function toTitle() {
  S.titleOn = true;
  refresh();
}
export function playFromTitle() {
  S.titleOn = false;
  S.mode = S.P!.name === DEMO_NAME ? 'game' : 'edit';
  S.sel = -1;
  refresh();
}
export function cycleStep() {
  const g = G();
  g.step = g.step === 1 ? 5 : g.step === 5 ? 'all' : 1;
  bus.dock();
}
export function reinforceAll() {
  const g = G();
  if (g.sel >= 0 && g.owner[g.sel] === g.cur) {
    const st = g.step;
    g.step = 'all';
    gTap(g.sel);
    if (S.G) S.G.step = st;
  } else bus.toast('Tippe zuerst ein eigenes Gebiet an');
}
export function nudgeMove(d: number) {
  const m = G().move!;
  m.v = clamp(m.v + d, m.min, m.max);
  bus.dock();
}
export function nudgeFortify(d: number) {
  const g = G();
  g.fv = clamp(g.fv + d, 1, g.armies[g.sel]! - 1);
  bus.dock();
}
export const refreshAll = refresh;
