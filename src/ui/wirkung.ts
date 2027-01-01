import { html } from 'lit';
import { vorlesen, zeilenText, type Zeichen, type Zeile } from '../run/wirkung.ts';
import { icon, type IconName } from './icons.ts';

/** Festes Symbol je Zeichen, überall dasselbe: Karten, Heer, Kodex und Gefecht */
export const SYMBOL: Record<Zeichen, IconName> = {
  angriff: 'sword', verteidigung: 'shield', nachschub: 'nachschub', heer: 'heer', bewegung: 'bewegung', glueck: 'glueck', steuern: 'steuern', gold: 'coin', neuwurf: 'neuwurf',
  unterzahl: 'unterzahl', wuerfel: 'dice', sturm: 'storm', auge: 'auge', welle: 'welle', uhr: 'round', krone: 'crown', bau: 'bau', relikt: 'star',
};

/** Eine Wirkung: Symbole und kurzer Text, für Vorleseprogramme ganze Wörter */
export const zeile = (l: Zeile) =>
  html`<span class="wz ${l.voll ? 'voll' : l.gut ? 'plus' : 'minus'}"><span class="nurton">${vorlesen(l)}</span><i aria-hidden="true">${l.z.map((z) => icon(SYMBOL[z]))}</i><span aria-hidden="true">${zeilenText(l)}</span></span>`;
/** Alle Wirkungen untereinander */
export const zeilen = (L: Zeile[]) => html`<span class="wzl">${L.map(zeile)}</span>`;
