import { html } from 'lit';
import { nebel } from '../run/boss.ts';
import { bus } from '../bus.ts';
import { logText } from '../run/battle.ts';
import { reportFile, reportText } from '../run/report.ts';
import type { Report } from '../run/types.ts';
import { S } from '../state.ts';
import { act, openModal } from './modal.ts';

/** Im Nebel verriete das Log laufender Gefechte, was du nicht siehst: Es gibt es erst danach. */
const gesperrt = (R?: Report) => {
  const zu = nebel() && R === S.G?.battle?.rep;
  if (zu) bus.toast('Das Log gibt es nach dem Gefecht, der Nebel verbirgt noch vieles');
  return zu;
};

/** Kurzes Log mit Überschrift, für Gefechte aus alten Spielständen ohne Analyse-Log */
function shortText() {
  const b = S.G?.battle;
  return b ? logText(b, `Kronenfeldzug · Gefecht ${b.n} · ${S.P?.name ?? ''}`) : '';
}

/** Log in die Zwischenablage kopieren (Standard: aktuelles Gefecht) */
export async function copyLog(R: Report | undefined = S.G?.battle?.rep) {
  if (gesperrt(R)) return;
  try {
    await navigator.clipboard.writeText(R ? reportText(R) : shortText());
    bus.toast('Log kopiert');
  } catch {
    bus.toast('Kopieren nicht möglich');
  }
}

/** Log als .txt herunterladen: Text, danach dieselben Daten als JSON (wie exportMap) */
export function saveLog(R: Report | undefined = S.G?.battle?.rep) {
  const n = R?.head.n ?? S.G?.battle?.n;
  if (!n || gesperrt(R)) return;
  try {
    const url = URL.createObjectURL(new Blob([R ? reportFile(R) : shortText()], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
    a.href = url;
    a.download = `kronenfeldzug-${R ? `${R.head.seed}-` : ''}gefecht-${n}.txt`;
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
  html`<button @click=${wrap(() => copyLog())}>Log kopieren</button><button @click=${wrap(() => saveLog())}>Log speichern</button>`;

/** Logs der letzten Gefechte dieses Feldzugs, das neueste zuerst */
export function openLogs() {
  const logs = (S.run?.logs ?? []).slice().reverse(), name = { sieg: 'Sieg', teil: 'Teilerfolg', niederlage: 'Niederlage' };
  void openModal(
    html`<h3>Gefechtslogs</h3>
      ${logs.length ? '' : html`<p class="mute">Noch kein Gefecht beendet.</p>`}
      ${logs.map(
        (R) => html`<div class="gen">
          <b>Gefecht ${R.head.n}${R.end ? `: ${name[R.end.ausgang]}` : ''}</b><span class="mute">${R.end?.grund ?? 'abgebrochen'}</span>
          <div class="row"><button class="chip" @click=${act(() => copyLog(R))}>Kopieren</button><button class="chip" @click=${act(() => saveLog(R))}>Speichern</button></div>
        </div>`,
      )}`,
    ['Schließen'],
  );
}
