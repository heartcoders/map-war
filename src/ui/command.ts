import { html, nothing, type TemplateResult } from 'lit';
import { zornText } from '../run/boss.ts';
import { bus } from '../bus.ts';
import { findSet, humanAttack, playerColor } from '../game/rules.ts';
import { highlightMissing } from '../render/renderer.ts';
import { S, alive, opt } from '../state.ts';
import { clamp } from '../util.ts';
import * as A from './actions.ts';
import { DockedElement } from './base.ts';
import { openCards } from './dialogs.ts';
import { screen } from './dock.ts';
import { INFO_MS } from './notices.ts';
import { icon } from './icons.ts';
import { openOrders } from './run.ts';
import { modalOffen, openModal } from './modal.ts';
import { autoPlace, canHire, entscheide, frageOffen, hire, soeldnerFrei, soeldnerPreis, lastRound, missionProgress, moveDepth, nextPlace, zeigeHinweis } from '../run/battle.ts';
import { HINWEIS_NACH_MS, KARAWANE_SCHRITTE, PLUENDERN_NACHSCHUB } from '../run/data.ts';
import { karawaneKann, karawaneMuede, missionInfo } from '../run/missionen.ts';
import { bauName } from '../run/run.ts';
import { type Seite, type Zeile, kampfZeile, sg } from '../run/anzeige.ts';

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

/** Symbol mit Zahl: Schwert für Angriff, Schild für Verteidigung; 0 bleibt weg */
const bonus = (k: number | undefined, art: 'Angriff' | 'Verteidigung') =>
  k ? html`<span class="plus" role="img" aria-label="${art} ${sg(k)}">${icon(art === 'Angriff' ? 'sword' : 'shield')}${sg(k)}</span>` : '';
const seite = (s: Seite) => html`<b>${s.name}</b>${s.text ? html`<span>${s.text}</span>` : ''}${bonus(s.angriff, 'Angriff')}${bonus(s.verteidigung, 'Verteidigung')}`;
/** Schmale Zeile: Lange Namen werden gekürzt, bevor etwas umbricht. */
const zeile = (z: Zeile, letzte: boolean) =>
  html`<div class="hint zeile">${letzte ? html`<em>Letzte Runde</em>` : ''}${seite(z.von)}${z.nach ? html`<i aria-label="nach">→</i>${seite(z.nach)}` : ''}${z.zusatz.length ? html`<small>· ${z.zusatz.join(' · ')}</small>` : ''}</div>`;

/** Mission vor dem Zuglimit erfüllt: einmal fragen, ob das Gefecht jetzt enden soll. Schließt ein anderer Dialog die Frage, kommt sie danach wieder. */
async function frageNachErfolg() {
  const G = S.G!, rest = G.battle!.limit - G.turn;
  const k = await openModal(
    html`<h3>Mission erfüllt!</h3>
      <p><b>Sieg einfahren:</b> Das Gefecht endet jetzt, du bekommst die volle Belohnung.</p>
      <p><b>Weiter plündern:</b> ${rest > 0 ? `Es geht weiter bis Runde ${G.battle!.limit}.` : 'Die letzte Runde läuft zu Ende.'} Jede Fraktion bekommt ab jetzt +${PLUENDERN_NACHSCHUB} Nachschub pro Runde. Fällt deine Hauptstadt, endet der Feldzug.</p>`,
    ['Weiter plündern', 'Sieg einfahren'],
  );
  if (k >= 0 && S.G === G) entscheide(k === 0);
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
  /** Schalter „Karawane zieht mit“ beim Nachrücken und Verlegen aus ihrem Gebiet; hat sie keine Schritte mehr, steht das statt des Schalters da. */
  private karawane() {
    const G = S.G!, k = G.battle?.karawane, [a, d] = G.move ? [G.move.a, G.move.d] : G.phase === 'fortify' ? [G.sel, G.tgt] : [-1, -1];
    if (!k || G.over || G.players[G.cur]!.ai) return '';
    if (karawaneMuede(a, d)) return html`<div class="hint">Karawane: in diesem Zug noch ${k.schritte} von ${KARAWANE_SCHRITTE} Gebieten</div>`;
    if (!karawaneKann(a, d)) return '';
    return html`<button class="pill karawane ${k.mit ? 'an' : ''}" role="switch" aria-checked=${!!k.mit} @click=${() => {
      k.mit = !k.mit;
      bus.dock();
    }}>${icon('wagen')}Karawane zieht mit<i>${k.mit ? icon('check') : icon('x')}</i></button>`;
  }
  /** Mit jedem neuen Zug und jeder neuen Phase beginnt die Pause von vorn */
  protected override updated() {
    const G = S.G, k = G && screen() === 'game' ? `${G.cur}|${G.turn}|${G.phase}` : '';
    if (k && !G!.anim && !modalOffen() && frageOffen()) void frageNachErfolg();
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
      const bau = S.run!.buildings[nextPlace()]!;
      O = orb(autoPlace, icon('check'), 'Automatisch');
      hint = `Setze ${bauName(bau)}: tippe ein eigenes Gebiet`;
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
    const last = lastRound(), z = hint ? null : kampfZeile(), text = last || hint || (zeigeHinweis(this.pause) ? tipp : '');
    return html`${this.karawane()}${z ? zeile(z, !!last) : text ? html`<div class="hint ${last ? 'last' : ''}">${text}</div>` : ''}<div class="deck">${L}${O}<div class="rechts">${extra}${Rt}</div></div>`;
  }
}
customElements.define('kk-command', KkCommand);

const WORD = { reinforce: 'Verstärken', attack: 'Angreifen', fortify: 'Verschieben', over: 'Sieg' } as const;

/** Phasentitel oben (#phase), blendet bei jedem Wechsel neu ein. */
export class KkPhase extends DockedElement {
  private key = '';
  /** Einzelheiten zur Mission zeigen und die Gebiete, auf die es ankommt, auf der Karte hervorheben */
  private showGoal = () => {
    bus.info(-1, missionInfo());
    highlightMissing(INFO_MS);
    if (S.G!.battle!.mission.orte) bus.fit(true);
  };
  protected override render() {
    if (screen() !== 'game') {
      this.style.removeProperty('--pc');
      return nothing;
    }
    const G = S.G!, w = winner(), who = G.players[w >= 0 ? w : G.cur]!, B = G.battle;
    this.style.setProperty('--pc', playerColor(w >= 0 ? w : G.cur));
    return html`<small>${who.name}</small><b>${WORD[G.phase]}</b>${B
        ? html`<em>${B.limit ? `Zug ${Math.min(G.turn, B.limit)}/${B.limit}` : `Runde ${G.turn}`} · ${B.boss < 0 ? html`<button class="goal" @click=${this.showGoal}>${missionProgress()}</button>` : missionProgress()}${B.boss >= 0 ? html` · ${zornText()}` : ''}</em>`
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
