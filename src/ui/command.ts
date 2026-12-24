import { html, nothing, type TemplateResult } from 'lit';
import { bus } from '../bus.ts';
import { findSet, humanAttack, playerColor, winP } from '../game/rules.ts';
import { R } from '../render/ctx.ts';
import { highlightMissing } from '../render/renderer.ts';
import { S, alive, flags, opt } from '../state.ts';
import { clamp } from '../util.ts';
import * as A from './actions.ts';
import { DockedElement } from './base.ts';
import { openCards } from './dialogs.ts';
import { screen } from './dock.ts';
import { INFO_MS } from './notices.ts';
import { icon } from './icons.ts';
import { openOrders } from './run.ts';
import { autoPlace, canHire, hire, soeldnerFrei, soeldnerPreis, lastRound, missionProgress, moveDepth, nextPlace, nextWaveSize, planSize, planTarget, regionInfo, zeigeHinweis } from '../run/battle.ts';
import { HINWEIS_NACH_MS, buildingOf } from '../run/data.ts';
import { TERRAIN_NAMES } from '../run/mapgen.ts';

const SPEEDS = ['Langsam', 'Normal', 'Schnell'];
const winner = () => {
  const G = S.G!;
  return G.over ? G.owner[alive()[0]!]! : -1;
};

/** Kleiner Knopf für einen Söldner: Preis und wie viele in dieser Runde noch gehen */
function soeldnerKnopf() {
  const k = soeldnerFrei(), p = soeldnerPreis(), name = `Söldner anheuern: +1 Armee für ${p} Gold, noch ${k} in dieser Runde`;
  return html`<button class="pill soeldner" title=${name} aria-label=${name} @click=${hire}>${icon('coin')}+1 · ${p} Gold (${k})</button>`;
}

/** Großer Befehlsknopf unten (#cmd) mit zwei Nebenknöpfen. */
export class KkCommand extends DockedElement {
  /** Keine Eingabe seit HINWEIS_NACH_MS: dann hilft ein Hinweis weiter */
  private pause = false;
  private uhr: ReturnType<typeof setTimeout> | undefined;
  private key = '';
  private eingabe = () => {
    clearTimeout(this.uhr);
    if (this.pause) {
      this.pause = false;
      this.requestUpdate();
    }
    this.uhr = setTimeout(() => {
      this.pause = true;
      this.requestUpdate();
    }, HINWEIS_NACH_MS);
  };
  override connectedCallback() {
    super.connectedCallback();
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, this.eingabe, true);
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    for (const e of ['pointerdown', 'keydown']) window.removeEventListener(e, this.eingabe, true);
    clearTimeout(this.uhr);
  }
  /** Mit jedem neuen Zug und jeder neuen Phase beginnt die Pause von vorn */
  protected override updated() {
    const G = S.G, k = G && screen() === 'game' ? `${G.cur}|${G.turn}|${G.phase}` : '';
    if (k === this.key) return;
    this.key = k;
    this.eingabe();
  }
  protected override render() {
    if (screen() !== 'game') return nothing;
    const G = S.G!, P = S.P!, pl = G.players[G.cur]!, dis = G.anim, w = winner();
    const si = ['reinforce', 'attack', 'fortify'].indexOf(G.phase),
      gems = html`<span class="gems">${[0, 1, 2].map((i) => html`<i class=${i < si ? 'done' : i === si ? 'now' : ''}></i>`)}</span>`,
      ghost = html`<span class="sat ghost"></span>`,
      sat = (fn: () => unknown, ic: unknown, l: string, cls = '') =>
        html`<button class="sat ${cls}" ?disabled=${dis} @click=${fn}><i><span>${ic}</span></i><small>${l}</small></button>`,
      orb = (fn: () => unknown, core: unknown, l: string, cls = '', off = dis) =>
        html`<div class="mid">${gems}<button class="orb ${cls}" ?disabled=${off} @click=${fn}><i class="seal"><span class="core">${core}</span></i><small>${l}</small></button></div>`;
    // hint: nötige Information · tipp: Bedienhinweis
    let hint = '', tipp = '', extra: TemplateResult | string = '', L = ghost, Rt = ghost, O: TemplateResult;
    if (G.over) {
      O = orb(A.resetGame, icon('play'), 'Neues Spiel');
      hint = `${G.players[w]!.name} herrscht über ${P.name}`;
    } else if (pl.ai) {
      O = orb(() => {}, icon('round'), pl.name, 'wait', true);
      L = sat(A.skipAI, icon('skip'), 'Überspringen');
      Rt = sat(A.cycleSpeed, icon('next'), SPEEDS[opt.speed]!);
    } else if (G.battle && G.phase === 'reinforce' && nextPlace() >= 0) {
      const id = S.run!.buildings[nextPlace()]!;
      O = orb(autoPlace, icon('check'), 'Automatisch');
      hint = `Setze ${buildingOf(id).name}: tippe ein eigenes Gebiet`;
    } else if (G.phase === 'reinforce') {
      const set = findSet(pl.cards);
      O = orb(A.reinforceAll, G.left, G.sel >= 0 && G.owner[G.sel] === G.cur ? 'Alle hierhin' : 'Armeen setzen');
      L = sat(A.cycleStep, G.step === 'all' ? 'alle' : '×' + G.step, 'pro Tipp');
      Rt = G.battle
        ? sat(openOrders, icon('scroll'), (S.run?.orders.length || 0) + ' Befehle', S.run?.orders.length || G.battle.storms ? 'glow' : '')
        : sat(openCards, icon('card'), set ? 'Tausch möglich' : pl.cards.length + (pl.cards.length === 1 ? ' Karte' : ' Karten'), set ? 'glow' : '');
      if (G.battle && !canHire()) extra = soeldnerKnopf();
      tipp = 'Tippe deine Gebiete an, um Armeen zu setzen';
    } else if (G.move) {
      const m = G.move;
      O = orb(A.confirmMove, m.v, 'Nachrücken');
      if (m.max > m.min) {
        L = sat(() => A.nudgeMove(-1), '−', 'weniger');
        Rt = sat(() => A.nudgeMove(1), '+', 'mehr');
      }
      hint = `${P.T[m.d]!.name} ist erobert`;
    } else if (G.phase === 'attack') {
      if (G.sel >= 0 && G.tgt >= 0) {
        O = orb(() => humanAttack(false), icon('dice'), 'Würfeln');
        L = sat(A.cancelAttack, icon('x'), 'Abbrechen');
        Rt = sat(() => humanAttack(true), icon('bolt'), 'Blitz');
      } else {
        O = orb(A.toFortify, icon('next'), 'Weiter');
        Rt = sat(A.endTurnAction, icon('check'), 'Zug beenden');
        if (G.battle) L = sat(openOrders, icon('scroll'), 'Befehle');
        tipp = G.sel >= 0 ? 'Tippe ein leuchtendes Nachbargebiet an' : 'Wähle ein eigenes Gebiet mit mindestens 2 Armeen';
      }
    } else if (G.sel >= 0 && G.tgt >= 0) {
      G.fv = clamp(G.fv, 1, G.armies[G.sel]! - 1);
      O = orb(A.doFortify, G.fv, 'Verlegen');
      L = sat(() => A.nudgeFortify(-1), '−', 'weniger');
      Rt = sat(() => A.nudgeFortify(1), '+', 'mehr');
    } else {
      O = orb(A.endTurnAction, icon('check'), 'Zug beenden');
      const depth = moveDepth(G.cur), far = depth === Infinity ? 'zwischen verbundenen Gebieten' : depth === 1 ? 'in ein Nachbargebiet' : `bis zu ${depth} Gebiete weit`;
      tipp = G.sel >= 0 ? 'Tippe das Zielgebiet an' : `Verlege ${G.battle && G.battle.moves > 1 ? `noch ${G.battle.moves}-mal` : 'einmal'} Armeen ${far}`;
      if (G.battle) L = sat(openOrders, icon('scroll'), 'Befehle');
    }
    // Höchstens eine Zeile, die Warnung zur letzten Runde geht vor
    const last = lastRound(), text = last || hint || (zeigeHinweis(this.pause) ? tipp : '');
    return html`${text ? html`<div class="hint ${last ? 'last' : ''}">${text}</div>` : ''}<div class="deck">${L}${O}<div class="rechts">${extra}${Rt}</div></div>`;
  }
}
customElements.define('kk-command', KkCommand);

const WORD = { reinforce: 'Verstärken', attack: 'Angreifen', fortify: 'Verschieben', over: 'Sieg' } as const;

/** Phasentitel oben (#phase), blendet bei jedem Wechsel neu ein. */
export class KkPhase extends DockedElement {
  private key = '';
  /** Fehlende Gebiete der Zielregion auflisten und auf der Karte hervorheben */
  private showGoal = () => {
    bus.info(-1, regionInfo());
    highlightMissing(INFO_MS);
  };
  protected override render() {
    if (screen() !== 'game') {
      this.style.removeProperty('--pc');
      return nothing;
    }
    const G = S.G!, w = winner(), who = G.players[w >= 0 ? w : G.cur]!, B = G.battle;
    this.style.setProperty('--pc', playerColor(w >= 0 ? w : G.cur));
    return html`<small>${who.name}</small><b>${WORD[G.phase]}</b>${B
        ? html`<em>Zug ${Math.min(G.turn, B.limit)}/${B.limit} · ${B.region >= 0 ? html`<button class="goal" @click=${this.showGoal}>${missionProgress()}</button>` : missionProgress()}</em>`
        : ''}`;
  }
  protected override updated() {
    const G = S.G;
    if (screen() !== 'game' || !G) return;
    const k = G.cur + '|' + G.phase;
    if (k !== this.key) {
      this.key = k;
      this.classList.remove('in');
      void this.offsetWidth;
      this.classList.add('in');
    }
  }
}
customElements.define('kk-phase', KkPhase);

/** Etikett über dem gewählten Gebiet (#call) mit Siegchance. */
export class KkCall extends DockedElement {
  protected override render() {
    const G = S.G, human = !!G && screen() === 'game' && !G.players[G.cur]!.ai && !G.over;
    if (!human || G!.sel < 0 || G!.move || G!.phase === 'reinforce') {
      this.hidden = true;
      R.callT = -1;
      return nothing;
    }
    const P = S.P!, a = G!.sel, d = G!.tgt, nm = (t: number) => P.T[t]!.name;
    R.callT = d >= 0 ? d : a;
    this.hidden = false;
    flags.dirty = true;
    const B = G!.battle, tag = (t: number) => (B ? `${t === B.capital ? 'Hauptstadt · ' : ''}${TERRAIN_NAMES[B.terrain[t]!]}${B.coast[t] ? ', Küste' : ''}${B.waves.includes(t) ? ` · Welle ${nextWaveSize()} nächste Runde` : ''}${B.unrest.some((u) => u.t === t) ? ' · Unruhe' : ''}${B.plans.filter((x) => planTarget(x) === t).map((x) => ` · Angriff ${planSize(x)} nach deinem Zug`).join('')}` : '');
    if (d < 0) return html`<b>${nm(a)}</b><span>${G!.armies[a]} Armeen${B ? ' · ' + tag(a) : ''}</span>`;
    if (G!.phase === 'attack')
      return html`<b>${nm(a)} gegen ${nm(d)}</b><span>${G!.armies[a]} zu ${G!.armies[d]}${B && G!.armies[a]! < G!.armies[d]! ? ' · Unterzahl' : ''}${B ? ` · ${tag(d)}` : `, Siegchance ${Math.round(winP(G!.armies[a]! - 1, G!.armies[d]!) * 100)} %`}</span>`;
    return html`<b>${nm(a)} nach ${nm(d)}</b><span>${G!.armies[a]! - 1} verfügbar</span>`;
  }
}
customElements.define('kk-call', KkCall);
