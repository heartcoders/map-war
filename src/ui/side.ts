import { html, nothing, type TemplateResult } from 'lit';
import { bus } from '../bus.ts';
import { replay } from '../game/rules.ts';
import { fit, visCenter, zoomAt } from '../render/camera.ts';
import { infoUmschalten, infoWarnung } from '../run/battle.ts';
import { S, flags, opt } from '../state.ts';
import * as A from './actions.ts';
import { DockedElement } from './base.ts';
import { screen } from './dock.ts';
import { icon } from './icons.ts';

/** So lange drücken, bis der Name eines Symbols erscheint (ms) */
const HALTEN_MS = 450;

interface Knopf {
  name: string;
  bild: TemplateResult | string;
  tun: () => unknown;
  /** Schalter: an oder aus (sonst ein einfacher Knopf) */
  an?: boolean;
  /** Zahl oder Punkt an der Ecke */
  marke?: number | '!';
  cls?: string;
}

/** Seitenleiste rechts (#side): Symbole ohne Text, alle gleich groß. Langes Drücken nennt den Namen. */
export class KkSide extends DockedElement {
  private halten: ReturnType<typeof setTimeout> | undefined;
  private nurName = false;

  private knopf(k: Knopf) {
    const start = (e: PointerEvent) => {
      this.nurName = false;
      clearTimeout(this.halten);
      if (e.pointerType === 'touch')
        this.halten = setTimeout(() => {
          this.nurName = true;
          bus.toast(k.name);
        }, HALTEN_MS);
    }, stop = () => clearTimeout(this.halten), tun = () => {
      stop();
      // Langes Drücken erklärt nur
      if (!this.nurName) k.tun();
      this.nurName = false;
      bus.dock();
    };
    return html`<button class="${k.cls ?? ''} ${k.an === undefined ? '' : k.an ? 'an' : 'aus'}" title=${k.name} aria-label=${k.name} aria-pressed=${k.an ?? nothing}
      @pointerdown=${start} @pointerup=${stop} @pointercancel=${stop} @pointerleave=${stop} @contextmenu=${(e: Event) => e.preventDefault()} @click=${tun}
    >${k.bild}${k.marke === undefined ? '' : html`<em class=${k.marke === '!' ? 'punkt' : ''} aria-hidden="true">${k.marke === '!' ? '' : k.marke}</em>`}</button>`;
  }

  protected override render() {
    const scr = screen(), G = S.G, L: Knopf[] = [];
    if (scr !== 'game' && scr !== 'edit') return nothing;
    if (scr === 'game' && G) {
      const mensch = !G.players[G.cur]!.ai && !G.over && !G.busy;
      if (G.battle && !G.over) {
        const w = infoWarnung();
        L.push({ name: w ? 'Info, Gefahr für das gewählte Gebiet' : 'Info', bild: icon('info'), tun: infoUmschalten, an: S.info.offen, cls: 'schlicht', ...(w ? { marke: '!' as const } : {}) });
      }
      if (mensch && G.recap?.length) {
        const lost = G.recap.filter((e) => e.type === 'att' && e.won && e.q === G.cur).length;
        L.push({ name: lost ? `Rückblick, ${lost} ${lost === 1 ? 'Gebiet' : 'Gebiete'} verloren` : 'Rückblick', bild: icon('recap'), tun: () => void replay(), ...(lost ? { marke: lost } : {}) });
        L.push({ name: 'Pfeile des Rückblicks', bild: icon('pfeil'), tun: A.toggleRecap, an: G.showRecap });
      }
      if (G.battle)
        L.push({
          name: 'Regionen', bild: icon('reg'), an: opt.regions,
          tun: () => {
            opt.regions = !opt.regions;
            flags.dirty = true;
          },
        });
    }
    L.push({ name: S.fitted && !S.fitWhole ? 'Ganze Karte' : 'Karte einpassen', bild: icon('fit'), tun: () => fit(S.fitted ? !S.fitWhole : false, true) });
    // Auf Touch-Geräten zoomen zwei Finger, dort blendet das Stylesheet + und − aus
    L.push({ name: 'Hineinzoomen', bild: '+', tun: () => zoomAt(...visCenter(), 1.4), cls: 'maus' }, { name: 'Herauszoomen', bild: '−', tun: () => zoomAt(...visCenter(), 1 / 1.4), cls: 'maus' });
    return L.map((k) => this.knopf(k));
  }
}
customElements.define('kk-side', KkSide);
