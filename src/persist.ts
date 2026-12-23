import { bus, redraw } from './bus.ts';
import { demo, endGame, loadProj, ser, setImage } from './core/project.ts';
import { aiTurn } from './game/ai.ts';
import { fixRegion } from './run/battle.ts';
import { behalten } from './run/profil.ts';
import { migrateRun } from './run/run.ts';
import { S } from './state.ts';
import type { Game, Snapshot } from './types.ts';

/* ---------- Spielstand im Browser (IndexedDB) und Kartendateien ---------- */

export function snap(): Snapshot {
  if (!S.P || !S.P.lab) return {};
  let g: Game | null = null;
  if (S.G) {
    g = JSON.parse(JSON.stringify(S.G)) as Game;
    g.busy = false;
    g.anim = false;
  }
  return { proj: ser(), game: g, mode: S.mode, tool: 'select', run: S.run };
}

const idb = () =>
  new Promise<IDBDatabase>((res, rej) => {
    try {
      const r = indexedDB.open('kartenkrieg', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch (e) {
      rej(e);
    }
  });

let saveT: ReturnType<typeof setTimeout> | undefined;
export function save() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    try {
      const db = await idb();
      db.transaction('s', 'readwrite').objectStore('s').put(snap(), 'last');
    } catch {
      /* Speicher nicht verfügbar */
    }
  }, 1500);
}

async function idbGet(): Promise<Snapshot | null> {
  try {
    const db = await idb();
    return await new Promise((r) => {
      const q = db.transaction('s').objectStore('s').get('last');
      q.onsuccess = () => r(q.result as Snapshot);
      q.onerror = () => r(null);
    });
  } catch {
    return null;
  }
}

function restore(v: Snapshot) {
  loadProj(v.proj, () => {
    if (v.game) {
      const G = (S.G = v.game);
      G.tok = (G.tok || 0) + 1;
      G.busy = false;
      G.anim = false;
      G.hist = G.hist || [];
      G.recap = G.recap || [];
      G.turnStart = G.turnStart || 0;
      if (G.battle) {
        G.battle.unrest = G.battle.unrest || [];
        G.battle.log = G.battle.log || [];
        G.battle.foe = G.battle.foe || [];
        G.battle.plans = G.battle.plans || [];
        fixRegion();
      }
    }
    S.run = v.run ? migrateRun(v.run) : null;
    if (S.run) behalten(S.run);
    S.mode = v.mode || 'edit';
    S.titleOn = !(S.G && !S.G.over);
    redraw();
    bus.dock();
    if (S.G && !S.G.over && S.G.players[S.G.cur]!.ai) void aiTurn();
  });
}

/** Letzten Stand laden, sonst Titelbild mit Beispielwelt. */
export async function start() {
  const v = await idbGet();
  if (v && v.proj) restore(v);
  else {
    S.titleOn = true;
    demo();
  }
}

/** Karte als Datei herunterladen. */
export function exportMap() {
  const P = S.P;
  if (!P || !P.lab) return;
  try {
    const blob = new Blob([JSON.stringify(ser())], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url;
    a.download = (P.name || 'karte').replace(/[^\wäöüÄÖÜß -]/g, '') + '.kartenkrieg.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    bus.toast('Karte gespeichert');
  } catch {
    bus.toast('Speichern nicht möglich');
  }
}

export function openImageFile(f: File) {
  S.titleOn = false;
  const url = URL.createObjectURL(f), im = new Image();
  bus.busy('Bild wird geladen …');
  im.onload = () => {
    setImage(im, f.name.replace(/\.[^.]+$/, ''));
    URL.revokeObjectURL(url);
  };
  im.onerror = () => {
    bus.busy(false);
    bus.toast('Dieses Bild kann der Browser nicht lesen');
  };
  im.src = url;
}

export function openMapFile(f: File) {
  void f.text().then((t) => {
    let o: unknown;
    try {
      o = JSON.parse(t);
    } catch {
      bus.toast('Datei ist kein gültiges JSON');
      return;
    }
    endGame();
    S.titleOn = false;
    S.mode = 'edit';
    S.tool = 'select';
    loadProj(o, () => bus.toast('Karte geöffnet'));
  });
}

/** Mitgelieferte Mittelerde-Karte laden und direkt zum Spiel. */
export function loadPreset() {
  bus.busy('Mittelerde wird geladen …');
  fetch('./maps/mittelerde.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    })
    .then((o) => {
      endGame();
      S.titleOn = false;
      S.mode = 'game';
      S.tool = 'select';
      loadProj(o, () => save());
    })
    .catch(() => {
      bus.busy(false);
      S.titleOn = false;
      bus.dock();
      bus.toast('Die Karte konnte nicht geladen werden');
    });
}
