import { html } from 'lit';
import { bus } from '../bus.ts';
import { logText } from '../run/battle.ts';
import { S } from '../state.ts';

/** Gefechtslog mit Überschrift (Gefecht und Karte) */
function text() {
  const b = S.G?.battle;
  return b ? logText(b, `Kronenfeldzug · Gefecht ${b.n} · ${S.P?.name ?? ''}`) : '';
}

/** Log in die Zwischenablage kopieren */
export async function copyLog() {
  try {
    await navigator.clipboard.writeText(text());
    bus.toast('Log kopiert');
  } catch {
    bus.toast('Kopieren nicht möglich');
  }
}

/** Log als .txt herunterladen (wie exportMap) */
export function saveLog() {
  const b = S.G?.battle;
  if (!b) return;
  try {
    const url = URL.createObjectURL(new Blob([text()], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
    a.href = url;
    a.download = `kronenfeldzug-gefecht-${b.n}.txt`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    bus.toast('Log gespeichert');
  } catch {
    bus.toast('Speichern nicht möglich');
  }
}

/** Zwei Schaltflächen „Log kopieren“ und „Log speichern“ */
export const logButtons = (wrap: (fn: () => unknown) => () => void = (fn) => () => void fn()) =>
  html`<button @click=${wrap(copyLog)}>Log kopieren</button><button @click=${wrap(saveLog)}>Log speichern</button>`;
