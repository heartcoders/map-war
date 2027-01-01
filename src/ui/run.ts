import { html, nothing, type TemplateResult } from 'lit';
import { bus, redraw } from '../bus.ts';
import { hideDice } from '../dice/index.ts';
import { fit } from '../render/camera.ts';
import { ME, canUseOrder, startBattle, useOrder, useStorm } from '../run/battle.ts';
import {
  BOSSES, BOSS_EREIGNIS_ALLE, BOSS_GOLD_BIS, BRAND_GOLD, BUILDING_RULE, CLASS_NAMES, ELITE_INFO, ENDE_TEXT, FOE_MODS, GEFECHT_MODS, GENERAL_SLOTS, KARAWANE_GOLD, MISSIONS, OCCUPY_MAX, PROMO_OPTIONS_TEIL, RARITY_NAMES, SET_BONUS, STAT_INFO, STAT_NAMES,
  actEnds, actOf, actRange, buildingOf, generalOf, isBoss, isElite, landRate, merkmalOf, orderOf, paarName, relicOf, volkOf, ZORN_AB,
} from '../run/data.ts';
import { kronen } from '../run/kronen.ts';
import { liste } from '../run/rueckschau.ts';
import { eventBudget, letzteAnsage } from '../run/ereignisse.ts';
import { afterResult, bossOf, buy, canBuy, buildingSlots, chooseMission, choosePaar, defHinweis, defMax, eff, leaveShop, missionFolge, missionLohn, promoZahl, generalPasst, waehleGeneral, newRun, promote, relicSlots, reroll, rerollCost, resolvePending, sellBuilding, sellGeneral, sellRelic, swapBuy, toggleLock } from '../run/run.ts';
import { ART_NAMES, detailInfo } from '../run/info.ts';
import { istFrei, lohnVon, naechste } from '../run/profil.ts';
import { dec, repArchive } from '../run/report.ts';
import { missionKurz, missionRunden, missionZiel } from '../run/missionen.ts';
import type { BattleRecord, BattleResult, Lohn, MissionOffer, Offer, Paar, Run, StatKey } from '../run/types.ts';
import './minimap.ts';
import './payout.ts';
import type { KkPayout, PayLine } from './payout.ts';
import { S } from '../state.ts';
import { DockedElement } from './base.ts';
import { screen } from './dock.ts';
import { openDetail } from './detail.ts';
import { logButtons } from './logexport.ts';
import { icon } from './icons.ts';
import { openKodex } from './kodex.ts';
import { act, openModal } from './modal.ts';
import { zielBalken } from './ziel.ts';
import { STAT_ZEICHEN, angebotStufen, angebotZeilen, bauZeilen, befehlZeilen, befoerderungZeilen, eliteZeilen, gegnerZeile, generalZeilen, gruende, merkmalZeilen, reliktZeilen, volkZeilen, wirkung, type Zeile } from '../run/wirkung.ts';
import { SYMBOL, zeile, zeilen } from './wirkung.ts';

/* ---------- Kronenfeldzug: Bildschirme zwischen den Gefechten ---------- */

const R = () => S.run!;
const upd = () => {
  redraw();
  bus.dock();
  bus.save();
};

/* ---------- Aktionen ---------- */

export function startRun() {
  if (S.G) S.G.tok++;
  S.G = null;
  S.run = newRun();
  S.titleOn = false;
  S.mode = 'game';
  upd();
}

/** Laufenden Feldzug fortsetzen (vom Titelbild). */
export function resumeRun() {
  S.titleOn = false;
  S.mode = 'game';
  if (S.run?.stage === 'battle' && !S.G?.battle) startBattle();
  upd();
  requestAnimationFrame(() => fit(S.fitWhole));
}

export async function abandonRun() {
  const k = await openModal(html`<h3>Feldzug aufgeben?</h3><p class="mute">Der Run ist dann vorbei.</p>`, ['Abbrechen', 'Aufgeben']);
  if (k !== 1 || !S.run) return;
  if (S.G) {
    repArchive();
    S.G.tok++;
    S.G.over = true;
  }
  hideDice();
  S.run.stage = 'over';
  upd();
}

export function runToTitle() {
  if (S.run && (S.run.stage === 'over' || S.run.stage === 'won')) {
    S.run = null;
    if (S.G) S.G.tok++;
    S.G = null;
  }
  S.titleOn = true;
  upd();
}

function pickPaar(p: Paar) {
  choosePaar(R(), p);
  upd();
}

function pickMission(i: number) {
  if (i < 0) return;
  chooseMission(R(), i);
  startBattle();
  upd();
}

function next() {
  afterResult(R());
  upd();
}

function pickPromo(i: number) {
  if (i < 0) return;
  promote(R(), i);
  upd();
}

async function doBuy(i: number) {
  const why = canBuy(R(), i);
  if (why === 'Reliktleiste voll') {
    const run = R(), o = run.shop[i]!;
    const k = await openModal(
      html`<h3>Reliktleiste voll</h3>
        <p class="mute">Für ${relicOf(o.id).name} musst du ein Relikt verkaufen. Du bekommst die Hälfte dessen, was es gekostet hat.</p>`,
      [...run.relics.map((r) => `${relicOf(r.id).name} ${ROMAN[r.tier - 1]} verkaufen (+${Math.floor(r.paid / 2)})`), 'Abbrechen'],
    );
    if (k >= 0 && k < run.relics.length) {
      const name = relicOf(run.relics[k]!.id).name;
      if (swapBuy(run, i, k)) bus.toast(`${name} verkauft`);
    }
    upd();
    return;
  }
  if (why) {
    bus.toast(why);
    return;
  }
  const o = R().shop[i]!, before = R().generals.length, had = R().relics.some((r) => r.id === o.id);
  buy(R(), i);
  if (o.kind === 'general' && R().generals.length <= before) bus.toast(`${generalOf(o.id).name} zusammengelegt`);
  if (o.kind === 'relic' && had) bus.toast(`${relicOf(o.id).name} steigt auf Stufe ${ROMAN[R().relics.find((r) => r.id === o.id)!.tier - 1]}`);
  upd();
}

function doReroll() {
  if (!reroll(R())) bus.toast('Zu wenig Gold');
  upd();
}

function nextBattle() {
  leaveShop(R());
  upd();
}

/* ---------- Bausteine ---------- */

/** Gewählte Karte auf Missionswahl und Beförderung, bis der Knopf in der Fußleiste sie bestätigt */
let choice = { key: '', i: -1 };
const choiceKey = (run: Run) => `${run.seed}:${run.n}:${run.stage}`;
const chosen = (run: Run) => (choice.key === choiceKey(run) ? choice.i : -1);
const choose = (run: Run, i: number) => {
  choice = { key: choiceKey(run), i };
  bus.dock();
};
/** Fußleiste mit der Hauptaktion eines Bildschirms */
const foot = (body: unknown) => html`<div class="rfoot">${body}</div>`;

const RARITY_CLS = ['r0', 'r1', 'r2', 'r3'];
const ROMAN = ['I', 'II', 'III', 'IV'];

/** Reliktleiste: belegte und freie Plätze, Tipp öffnet die Detailansicht. kurz: nur Symbol und Stufe. */
export function relicBar(run: Run, back?: () => void, kurz = false): TemplateResult {
  const free = Math.max(0, relicSlots(run) - run.relics.length);
  return html`<div class="relbar" aria-label="Reliktleiste ${run.relics.length} von ${relicSlots(run)}">
    ${run.relics.map(
      (r) => html`<button class="tag rel ${RARITY_CLS[relicOf(r.id).rarity]}" aria-label="${relicOf(r.id).name} ${ROMAN[r.tier - 1]}" @click=${act(() => openDetail({ kind: 'relic', id: r.id, tier: r.tier }, back))}>
        ${kurz ? reliktZeilen(r.id, r.tier)[0]!.z.map((z) => icon(SYMBOL[z])) : relicOf(r.id).name} <small>${ROMAN[r.tier - 1]}</small>${r.grow ? html` <small>+${r.grow}</small>` : ''}
      </button>`,
    )}
    ${Array.from({ length: free }, () => html`<span class="tag rel empty">${kurz ? '' : 'frei'}</span>`)}
  </div>`;
}
/** „I → II“ hinter dem Namen, wenn der Kauf eine Stufe hebt */
const stufen = (run: Run, o: { kind: Offer['kind']; id: string }) => {
  const s = angebotStufen(run, o);
  return s ? html` <span class="stufe">${s}</span>` : '';
};

const KIND_NAMES = { general: 'General', relic: 'Relikt', order: 'Befehlskarte', building: 'Bau' } as const;

/** Belohnung in Worten, z. B. „4 Gold und eine zufällige Befehlskarte“ */
function lohnText(run: Run, m: MissionOffer) {
  const l = missionLohn(run, m), je = dec(KARAWANE_GOLD * eff(run).goldMul), L = [...(m.id === 'karawane' ? [`${je} Gold je Armee am Ziel, höchstens ${l.gold}`] : l.gold ? [`${l.gold} Gold`] : []), ...(l.generaele ? [`einer von ${l.generaele} Generälen`] : []), ...(l.bau ? ['ein zufälliger Bau'] : []), ...(l.rabatt ? [`Söldner im nächsten Gefecht ${l.rabatt} Gold billiger`] : []), ...(l.befehl ? ['eine zufällige Befehlskarte'] : []), ...(l.relikt !== undefined ? [l.relikt > 1 ? 'ein episches Relikt' : 'ein seltenes Relikt'] : [])];
  return liste(L);
}

/** Schwierigkeit als 1 bis 3 Kronen, für Vorleseprogramme in Worten */
const kronenZeile = (k: number) =>
  html`<span class="kronen" role="img" aria-label="Schwierigkeit ${k} von 3"><small>Schwierigkeit</small>${[1, 2, 3].map((i) => html`<i class=${i <= k ? 'an' : ''}>${icon('crown')}</i>`)}</span>`;

function status(run: Run): TemplateResult {
  return html`<div class="rstat">
    <span>${icon('crown')}Gefecht ${run.n}/${run.length}</span>
    <span>${icon('coin')}${run.gold} Gold</span>
    <span>${paarName(run.volk, run.merkmal)}</span>
    <button class="chip" @click=${openArmy}>Heer ansehen</button>
  </div>`;
}

/* ---------- Run-Übersicht: Akte, Elite und Boss ---------- */

/** Nächstes Gefecht: vor und im Gefecht das aktuelle, danach das folgende. */
const upcoming = (run: Run) => (run.stage === 'mission' || run.stage === 'battle' ? run.n : Math.min(run.length, run.n + 1));

function bossDetails(run: Run, act: number) {
  const b = BOSSES[bossOf(run, act)], at = actRange(act, run.length)[1];
  void openModal(
    html`<h3>${b.name}</h3>
      <p class="mute">Boss von Akt ${act + 1}, Gefecht ${at}</p>
      <p><b>Regel:</b> ${b.rule}. ${b.genau}</p>
      <p><b>Konter:</b> ${b.konter}</p>
      <p><b>Ziel:</b> ${b.ziel}, dann hast du sofort gewonnen. Fällt deine Hauptstadt, endet der Run. Ein Zuglimit gibt es nicht.</p>
      <p><b>Zorn:</b> Ab Runde ${ZORN_AB} bekommt der Boss jede Runde mehr Armeen. Gold aus Beute, Land und Besatzungssold gibt es nur bis Runde ${BOSS_GOLD_BIS}.</p>`,
    ['Schließen'],
  );
}

function eliteDetails(n: number) {
  void openModal(
    html`<h3>Gefecht ${n}: ${ELITE_INFO.name}</h3>
      <p>${ELITE_INFO.rule}.</p>
      <p><b>Belohnung:</b> ${ELITE_INFO.lohn}</p>
      <p><b>Pflichtmission:</b> Die Mission, die du wählst, muss gelingen. Wer sie verfehlt, verliert den Run.</p>`,
    ['Schließen'],
  );
}

/** Fortschrittsleiste des aktuellen Akts mit Bossvorschau; kurz: Regel und Konter erst nach Tipp auf den Boss */
function progress(run: Run, kurz = false): TemplateResult {
  const next = upcoming(run), act = actOf(next, run.length), [from, to] = actRange(act, run.length), boss = BOSSES[bossOf(run, act)];
  const k = to - run.n, before = run.stage === 'mission' || run.stage === 'battle';
  const note = before ? (k === 0 ? 'Jetzt: Bossgefecht' : `Boss in ${k} ${k === 1 ? 'Gefecht' : 'Gefechten'}`) : k === 1 ? 'Boss im nächsten Gefecht' : `Boss in ${k} Gefechten`;
  const cells = [];
  for (let i = from; i <= to; i++) {
    const h = run.history.find((x) => x.n === i), kind = isBoss(i, run.length) ? 'boss' : isElite(i, run.length) ? 'elite' : '';
    const cls = `cell ${kind} ${h ? h.outcome : ''} ${i === next && !h ? 'cur' : ''}`;
    const lbl = `Gefecht ${i}${kind === 'boss' ? `: ${boss.name}` : kind === 'elite' ? `: ${ELITE_INFO.name}` : ''}`;
    cells.push(
      kind
        ? html`<button class=${cls} title=${lbl} aria-label=${lbl} @click=${() => (kind === 'boss' ? bossDetails(run, act) : eliteDetails(i))}>${icon(kind === 'boss' ? 'crown' : 'star')}<i>Pflicht</i></button>`
        : html`<span class=${cls} title=${lbl}>${i}</span>`,
    );
  }
  return html`<div class="prog">
    <small>${act > 0 && next === from && before ? html`<b class="newact">Akt ${act + 1} beginnt</b>` : `Akt ${act + 1} von ${actEnds(run.length).length}`}</small>
    <div class="cells" style="--n:${to - from + 1}">${cells}</div>
    <button class="bossline" @click=${() => bossDetails(run, act)}>
      ${icon('crown')}<b>${boss.name}</b><span>${note}</span>
    </button>
    ${kurz || (k === 0 && before) ? '' : html`<small class="bossinfo">${boss.rule}. <b>Konter:</b> ${boss.konter}.</small>`}
  </div>`;
}

/** Übersicht über Werte, Generäle, Relikte und Befehlskarten. */
export function openArmy() {
  const run = S.run;
  if (!run) return;
  const e = eff(run), mm = merkmalOf(run.merkmal), keys = Object.keys(STAT_NAMES) as StatKey[];
  void openModal(
    html`<h3>Dein Heer: ${paarName(run.volk, run.merkmal)}</h3>
      <div class="army2">${block(volkOf(run.volk).name, volkZeilen(run.volk))}${mm ? block(mm.name, merkmalZeilen(mm.id)) : ''}</div>
      <div class="stats">
        ${keys.map((k) => html`<div><span>${icon(SYMBOL[STAT_ZEICHEN[k]])}${STAT_NAMES[k]}</span><b>${e[k]}${k === 'verteidigung' && e[k] > defMax(run) ? html` <small>(höchstens ${defMax(run)} wirken)</small>` : ''}</b></div>`)}
        ${e.goldMul !== 1 ? html`<div><span>${icon('coin')}Gold</span><b>${e.goldMul > 1 ? '+' : ''}${Math.round((e.goldMul - 1) * 100)} %</b></div>` : ''}
        ${e.rerolls ? html`<div><span>${icon('neuwurf')}Neuwürfe je Zug</span><b>${e.rerolls}</b></div>` : ''}
        <div class="breit"><span>${icon('coin')}Gebietsgold</span><b>${landRate(e.landGold)}</b></div>
        <div class="breit"><span>${icon('coin')}Beute je Eroberung</span><b>${Math.round((e.lootBase + BRAND_GOLD * (e.tiers.brand || 0)) * e.lootMul)}</b></div>
      </div>
      <h4>Generäle ${run.generals.length}/${GENERAL_SLOTS}</h4>
      ${run.generals.length
        ? run.generals.map(
            (g, i) => html`<div class="gen">
              <button class="linkb" @click=${act(() => openDetail({ kind: 'general', id: g.id, tier: g.tier }, openArmy))}><b>${generalOf(g.id).name} <small>${['I', 'II', 'III', 'IV'][g.tier - 1]}</small></b></button>
              ${zeilen(generalZeilen(g.id, g.tier))}
              ${run.stage === 'shop'
                ? html`<button class="chip" @click=${act(() => {
                    sellGeneral(run, i);
                    upd();
                    openArmy();
                  })}>Verkaufen</button>`
                : ''}
            </div>`,
          )
        : html`<p class="mute">Noch keine Generäle.</p>`}
      ${Object.keys(e.sets).length
        ? html`<p class="mute">Set-Boni: ${Object.entries(e.sets).map(([c, lv]) => `${CLASS_NAMES[c as keyof typeof CLASS_NAMES]} ${lv} (${SET_BONUS[c as keyof typeof SET_BONUS].text})`).join(', ')}</p>`
        : ''}
      <h4>Relikte ${run.relics.length}/${relicSlots(run)}</h4>
      ${run.relics.length
        ? run.relics.map(
            (r, i) => html`<div class="gen">
              <button class="linkb" @click=${act(() => openDetail({ kind: 'relic', id: r.id, tier: r.tier }, openArmy))}><b>${relicOf(r.id).name} <small>${ROMAN[r.tier - 1]}</small></b></button>
              ${zeilen(reliktZeilen(r.id, r.tier, run))}
              ${run.stage === 'shop'
                ? html`<button class="chip" @click=${act(() => {
                    sellRelic(run, i);
                    upd();
                    openArmy();
                  })}>Verkaufen (+${Math.floor(r.paid / 2)})</button>`
                : ''}
            </div>`,
          )
        : html`<p class="mute">Noch keine Relikte.</p>`}
      <h4>Bauten ${run.buildings.length}/${buildingSlots(run)}</h4>
      ${run.buildings.length
        ? run.buildings.map(
            (o, i) => html`<div class="gen">
              <button class="linkb" @click=${act(() => openDetail({ kind: 'building', id: o.id, tier: o.tier }, openArmy))}><b>${buildingOf(o.id).name} <small>${ROMAN[o.tier - 1]}</small></b></button>
              ${zeilen(bauZeilen(o.id, o.tier))}
              ${run.stage === 'shop'
                ? html`<button class="chip" @click=${act(() => {
                    sellBuilding(run, i);
                    upd();
                    openArmy();
                  })}>Verkaufen (+${Math.floor(o.paid / 2)})</button>`
                : ''}
            </div>`,
          )
        : html`<p class="mute">Keine. Es gibt sie im Shop.</p>`}
      <h4>Befehlskarten</h4>
      ${run.orders.length ? run.orders.map((id) => html`<div class="gen"><button class="linkb" @click=${act(() => openDetail({ kind: 'order', id }, openArmy))}><b>${orderOf(id).name}</b></button>${zeilen(befehlZeilen(id))}</div>`) : html`<p class="mute">Keine.</p>`}`,
    ['Schließen'],
  );
}

/** Reliktleiste im Gefecht (Knopf in der Kopfleiste). */
export function openRelics() {
  const run = S.run;
  if (!run) return;
  void openModal(html`<h3>Relikte ${run.relics.length}/${relicSlots(run)}</h3>${relicBar(run, openRelics)}<p class="mute small">Tippe ein Relikt für Wirkung und Nachteil an.</p>`, ['Schließen']);
}

/** Befehlskarten und Sturmrufer im Gefecht. */
export function openOrders() {
  const run = S.run, G = S.G, B = G?.battle;
  if (!run || !G || !B) return;
  const sel = G.sel >= 0 && G.owner[G.sel] === ME ? G.sel : -1;
  void openModal(
    html`<h3>Befehle</h3>
      ${run.orders.length ? '' : html`<p class="mute">Du hast keine Befehlskarten. Es gibt sie im Shop.</p>`}
      <div class="menu">
        ${run.orders.map((id, i) => {
          const why = canUseOrder(id);
          return html`<button ?disabled=${!!why} @click=${act(() => useOrder(i))}><b>${orderOf(id).name}</b>${zeilen(befehlZeilen(id))}${why ? html`<small class="mute">${why}</small>` : ''}</button>`;
        })}
        ${B.storms > 0
          ? html`<button ?disabled=${sel < 0 || G.cur !== ME} @click=${act(() => useStorm(sel))}>
              <b>Sturmrufer</b>${zeilen([{ k: 'sturm', z: ['sturm'], wert: `${B.storms}×`, zusatz: 'Gebiet geschützt', gut: true }])}<small class="mute">${sel >= 0 ? `${S.P!.T[sel]!.name} bis zu deinem nächsten Zug unangreifbar machen` : 'Wähle zuerst ein eigenes Gebiet'}</small>
            </button>`
          : ''}
        <button class="pri" @click=${act(() => {})}>Schließen</button>
      </div>`,
  );
}

/* ---------- Bildschirme ---------- */

/** Wirkung von Volk oder Merkmal unter seinem Namen */
const block = (name: string, L: Zeile[]) => html`<span class="wirk"><small>${name}</small>${zeilen(L)}</span>`;

/** Alles zu einem Paar, was nicht auf die Karte passt */
function paarDetails(p: Paar) {
  const v = volkOf(p.volk), m = merkmalOf(p.merkmal)!;
  void openModal(
    html`<div class="detail"><h3>${paarName(p.volk, p.merkmal)}</h3>
      ${[v, m].map((x) => html`<h4>${x.name}</h4><p class="plus">${x.staerke}</p><p class="minus"><b>Nachteil:</b> ${x.schwaeche}</p><p class="mute">Spielweise: ${x.stil}.</p>`)}
      ${p.bau ? html`<h4>Dein Bau: ${buildingOf(p.bau).name}</h4><p>${buildingOf(p.bau).text(1)}. ${BUILDING_RULE}</p>` : ''}</div>`,
    ['Schließen'],
  );
}

/** Wahl vor dem Run: eins von drei Paaren aus Volk und Merkmal */
function volkScreen(run: Run) {
  const sel = chosen(run), L = run.wahl ?? [], p = L[sel];
  return html`<div class="rsheet">
    <h1>Wähle dein Heer</h1>
    <p class="mute">Volk und Merkmal gelten für den ganzen Feldzug. <button class="linkb" @click=${openKodex}>Kodex</button></p>
    <div class="cards paare">
      ${L.map((x, i) => {
        const v = volkOf(x.volk), m = merkmalOf(x.merkmal)!;
        return html`<div class="rcard mission ${sel === i ? 'sel' : ''}">
          <button class="waehl" aria-pressed=${sel === i} @click=${() => choose(run, i)}>
            <b>${paarName(x.volk, x.merkmal)}</b>
            <span class="wirks">${block(v.name, volkZeilen(v.id))}${block(m.name, merkmalZeilen(m.id, x.bau))}</span>
          </button>
          <button class="mehr" aria-label="Mehr zu ${paarName(x.volk, x.merkmal)}" @click=${() => paarDetails(x)}>Mehr</button>
        </div>`;
      })}
    </div>
    ${foot(html`<button class="tbtn pri" ?disabled=${!p} @click=${() => p && pickPaar(p)}>${p ? 'Feldzug beginnen' : 'Heer wählen'}</button>`)}
  </div>`;
}

/** Wie viele Ereignisse in diesem Gefecht drohen, bei einem Zuglimit von limit Runden (0: Boss) */
function ereignisText(run: Run, limit: number) {
  const was = merkmalOf(run.merkmal)?.ruhig ? 'eine Welle' : 'eine Welle oder Unruhe', k = eventBudget(run.n);
  if (!limit) return `Kein Zuglimit, Zorn ab Runde ${ZORN_AB}. Höchstens alle ${BOSS_EREIGNIS_ALLE} Runden droht ${was}, eine Runde vorher angekündigt.`;
  if (!k) return 'In diesem Gefecht gibt es keine Wellen und keine Unruhe.';
  return `${k > 1 && letzteAnsage(limit) > 1 ? `Bis zu ${k}-mal` : 'Höchstens einmal'} droht ${was}, eine Runde vorher angekündigt, zuletzt in Runde ${letzteAnsage(limit)}.`;
}

/** Alles zur Mission, was nicht auf die Karte passt */
function missionDetails(run: Run, m: MissionOffer) {
  const def = MISSIONS[m.id], mod = m.mod && GEFECHT_MODS[m.mod];
  void openModal(
    html`<h3>${def.name}</h3>
      ${kronenZeile(m.kronen ?? kronen(run, m))}
      <p><b>Ziel:</b> ${missionZiel(m)}.${m.region ? ` Dazu gehören ${liste(m.region.gebiete)}. ${m.region.own} von ${m.region.gebiete.length} hast du schon.` : ''}</p>
      <p><b>Schwer, weil:</b> ${def.schwer}.</p>
      <p><b>Belohnung:</b> ${lohnText(run, m)}.</p>
      <p>${missionFolge(run, m)}${m.id === 'halten' ? '' : ' Fällt deine Hauptstadt, endet der Feldzug in jedem Fall.'}</p>
      ${mod ? html`<p><b>${mod.name}:</b> ${mod.genau}</p>` : ''}
      <p><b>Dauer:</b> ${missionRunden(m.id)} Runden. ${ereignisText(run, missionRunden(m.id))}</p>`,
    ['Schließen'],
  );
}

/** Missionskarte: Tipp wählt, „Mehr“ öffnet die Einzelheiten */
const missionKarte = (run: Run, m: MissionOffer, i: number, sel: number) => html`<div class="rcard mission ${sel === i ? 'sel' : ''}">
  <button class="waehl" aria-pressed=${sel === i} @click=${() => choose(run, i)}>
    <span class="kopf"><b>${MISSIONS[m.id].name}</b>${kronenZeile(m.kronen ?? kronen(run, m))}</span>
    <span>${missionKurz(m)}</span>
    <span class="plus"><small>Belohnung:</small> ${lohnText(run, m)}</span>
    ${m.mod ? html`<span class="mod"><b>${GEFECHT_MODS[m.mod].name}:</b> ${GEFECHT_MODS[m.mod].text}</span>` : ''}
    ${m.id === 'halten' && !isElite(run.n, run.length) ? html`<span class="minus ende">${ENDE_TEXT}</span>` : ''}
  </button>
  <button class="mehr" aria-label="Mehr zu ${MISSIONS[m.id].name}" @click=${() => missionDetails(run, m)}>Mehr</button>
</div>`;

function missionScreen(run: Run) {
  const boss = isBoss(run.n, run.length), elite = isElite(run.n, run.length), sel = chosen(run);
  return html`<div class="rsheet ${boss ? '' : 'wahl'}">
    ${status(run)} ${progress(run, !boss)}
    <h1>Gefecht ${run.n}${boss ? ': Boss' : elite ? ': Elite' : ''}</h1>
    ${run.foe.length || elite
      ? html`<div class="foe">
          <b>Die Gegner sind verstärkt:</b>
          ${elite ? html`<button class="tag" @click=${() => eliteDetails(run.n)}>${zeilen(eliteZeilen())}</button>` : ''}${run.foe.map((f) => html`<button class="tag" @click=${() => void openModal(html`<h3>${FOE_MODS[f].name}</h3><p>In diesem Gefecht: ${FOE_MODS[f].text}.</p>`, ['Schließen'])}><small>${FOE_MODS[f].name}</small>${zeile(gegnerZeile(f))}</button>`)}
        </div>`
      : ''}
    ${boss
      ? html`<p class="mute">${ereignisText(run, 0)}</p>
          <div class="rcard boss">
            <b>${icon('crown')}${BOSSES[bossOf(run)].name}</b>
            <span class="minus">${BOSSES[bossOf(run)].rule}</span>
            <span>Konter: ${BOSSES[bossOf(run)].konter}</span>
            <span class="plus">Ziel: ${BOSSES[bossOf(run)].ziel}</span>
          </div>
          ${foot(html`<button class="tbtn pri" @click=${() => pickMission(0)}>In die Schlacht</button>`)}`
      : html`${elite ? html`<p class="pflicht">${ENDE_TEXT}</p>` : ''}
          <div class="cards two">${run.missions.map((m, i) => missionKarte(run, m, i, sel))}</div>
          ${foot(html`<button class="tbtn pri" ?disabled=${sel < 0} @click=${() => pickMission(sel)}>${sel < 0 ? 'Mission wählen' : 'In die Schlacht'}</button>`)}`}
  </div>`;
}

/** Beobachtungen zum gerade beendeten Gefecht; nach dem Neuladen aus den gespeicherten Logs */
const auffiel = (run: Run) => (S.G?.battle?.rep ?? run.logs?.findLast((x) => x.head.n === run.n))?.end?.auffiel ?? [];

/** Angetippte Beobachtung, deren Gebiete die kleine Karte zeigt */
let shown = { key: '', i: -1 };

/** „Was auffiel“: höchstens zwei Tatsachen nach Teilerfolg oder Niederlage; Antippen zeigt die Gebiete auf einer kleinen Karte. */
function reviewBox(run: Run) {
  const L = auffiel(run);
  if (!L.length) return '';
  const key = choiceKey(run), on = shown.key === key ? shown.i : -1, tap = (i: number) => {
    shown = { key, i: on === i ? -1 : i };
    bus.dock();
  };
  return html`<div class="auffiel">
    <h2>Was auffiel</h2>
    ${L.map((b, i) =>
      b.t.length && S.G?.battle
        ? html`<button class="fakt" aria-expanded=${on === i} @click=${() => tap(i)}><span>${b.m}</span>${icon('terr')}</button>${on === i ? html`<kk-minimap .marks=${b.t}></kk-minimap>` : ''}`
        : html`<p>${b.m}</p>`,
    )}
  </div>`;
}

const OUT = { sieg: 'Sieg!', teil: 'Teilerfolg', niederlage: 'Niederlage' } as const;

/** Zeilen der Auszahlung: Gebiete, Beute, Sold, Steuern, Missionsbonus, Summe. Alte Spielstände ohne Aufschlüsselung zeigen eine Zeile. */
function payLines(r: BattleResult): PayLine[] {
  const p = r.parts, sold = r.sold ?? 0, out: PayLine[] = [];
  if (p) {
    out.push({ label: `Gebiete: ${p.landN} (${landRate(p.rate)})`, v: p.land });
    out.push({ label: `Beute: ${p.lootN} ${p.lootN === 1 ? 'Eroberung' : 'Eroberungen'}`, v: p.loot });
    if (p.hold) out.push({ label: `Besatzungssold: ${p.holdN} gehalten, höchstens ${OCCUPY_MAX} Gold`, v: p.hold });
  } else out.push({ label: 'Gold aus dem Gefecht', v: r.earned });
  out.push({ label: 'Sold fürs Überstehen', v: sold });
  if (p) out.push({ label: 'Steuern', v: p.tax });
  for (const [label, v] of p?.extra ?? []) out.push({ label, v });
  out.push({ label: 'Missionsbonus', v: r.bonus });
  if (r.bauGold) out.push({ label: 'Alle Bauten auf höchster Stufe', v: r.bauGold });
  out.push({ label: 'Summe', v: r.earned + sold + r.bonus + (r.bauGold ?? 0), cls: 'sum' });
  return out;
}

/** Belohnung des Hauptstadtsturms: einer von zwei Generälen. Sind alle Plätze belegt, geht dafür ein anderer. */
function generalWahl(run: Run) {
  const L = run.generalWahl;
  if (!L) return '';
  const nimm = async (i: number) => {
    let sell = -1;
    if (i >= 0 && !generalPasst(run, L[i]!)) {
      sell = await openModal(
        html`<h3>Alle Plätze für Generäle sind belegt</h3><p class="mute">Für ${generalOf(L[i]!).name} musst du einen General verkaufen.</p>`,
        [...run.generals.map((g) => `${generalOf(g.id).name} ${ROMAN[g.tier - 1]} verkaufen`), 'Abbrechen'],
      );
      if (sell < 0 || sell >= run.generals.length) return;
    }
    waehleGeneral(run, i, sell);
    upd();
  };
  return html`<div class="pending">
    <p><b>Wähle deinen General.</b></p>
    <div class="cards two">
      ${L.map((id, i) => html`<div class="rcard offer ${RARITY_CLS[generalOf(id).rarity]}">
        <button class="karte" @click=${() => openDetail({ kind: 'general', id })}>
          <small class="kind">${CLASS_NAMES[generalOf(id).cls]}</small><b>${generalOf(id).name}${stufen(run, { kind: 'general', id })}</b>${zeilen(angebotZeilen(run, { kind: 'general', id }))}
        </button>
        <button class="pri" @click=${() => nimm(i)}>Nehmen</button>
      </div>`)}
    </div>
    <button class="tag rel" @click=${() => nimm(-1)}>Auslassen</button>
  </div>`;
}

function resultScreen(run: Run) {
  const r = run.result!, G = S.G;
  // Tipp irgendwo auf das Blatt zeigt die Auszahlung sofort vollständig
  const skip = (e: Event) => (e.currentTarget as HTMLElement).querySelector<KkPayout>('kk-payout')?.skip();
  return html`<div class="rsheet bottom ${r.outcome}" @click=${skip}>
    ${r.outcome !== 'niederlage' && run.n < run.length ? progress(run) : ''}
    <h1>${OUT[r.outcome]}</h1>
    ${r.progress ? html`<p class="prog-line">${r.progress}</p>` : ''}
    ${r.missing ? html`<p class="miss">Dir fehlten: ${r.missing}</p>` : ''}
    <p class="mute">
      ${r.outcome === 'niederlage'
        ? r.reason === 'pflicht'
          ? 'Pflichtmission verfehlt. Der Feldzug ist vorbei.'
          : 'Deine Hauptstadt ist gefallen. Der Feldzug ist vorbei.'
        : r.outcome === 'teil'
          ? `Die Hauptstadt steht, aber die Mission ist nicht erfüllt: kein Missionsbonus, nur ${promoZahl(run, PROMO_OPTIONS_TEIL)} Beförderungen zur Wahl.`
          : `Mission erfüllt${G ? ` nach ${Math.min(G.turn, G.battle?.limit || G.turn)} ${G.turn === 1 ? 'Zug' : 'Zügen'}` : ''}.`}
    </p>
    ${reviewBox(run)}
    <div class="gold">
      <kk-payout .lines=${payLines(r)} key=${`${run.seed}:${run.n}:${r.outcome}`}></kk-payout>
      ${r.relic ? html`<div><span>Belohnung</span><button class="linkb" @click=${(e: Event) => (e.stopPropagation(), openDetail({ kind: 'relic', id: r.relic! }))}><b>${relicOf(r.relic).name}</b></button></div>` : ''}
      ${r.order ? html`<div><span>Befehlskarte</span><button class="linkb" @click=${(e: Event) => (e.stopPropagation(), openDetail({ kind: 'order', id: r.order! }))}><b>${orderOf(r.order).name}</b></button></div>` : ''}
      ${r.bau ? html`<div><span>Bau</span><button class="linkb" @click=${(e: Event) => (e.stopPropagation(), openDetail({ kind: 'building', id: r.bau!.id, tier: r.bau!.tier }))}><b>${buildingOf(r.bau.id).name} ${ROMAN[r.bau.tier - 1]}</b></button></div>` : ''}
      ${r.general ? html`<div><span>General</span><button class="linkb" @click=${(e: Event) => (e.stopPropagation(), openDetail({ kind: 'general', id: r.general! }))}><b>${generalOf(r.general).name}</b></button></div>` : ''}
      ${r.rabatt ? html`<div><span>Söldner im nächsten Gefecht</span><b>${r.rabatt} Gold billiger</b></div>` : ''}
      <div class="sum"><span>Kasse</span><b>${run.gold}</b></div>
    </div>
    ${run.pending
      ? html`<div class="pending">
          <p><b>Reliktleiste voll.</b> Verkaufe ein Relikt für ${relicOf(run.pending.id).name} oder lass die Belohnung aus.</p>
          <div class="relbar">
            ${run.relics.map(
              (x, i) => html`<button class="tag rel" @click=${() => (resolvePending(run, i), upd())}>${relicOf(x.id).name} ${ROMAN[x.tier - 1]} verkaufen (+${Math.floor(x.paid / 2)})</button>`,
            )}
            <button class="tag rel" @click=${() => (resolvePending(run, -1), upd())}>Auslassen</button>
          </div>
        </div>`
      : ''}
    ${generalWahl(run)}
    <div class="row logrow">${logButtons()}</div>
    ${foot(html`<button class="tbtn pri" ?disabled=${!!run.pending || !!run.generalWahl} @click=${next}>${run.generalWahl ? 'General wählen' : 'Weiter'}</button>`)}
  </div>`;
}

function promoScreen(run: Run) {
  const sel = chosen(run), wahl = run.promo[sel];
  return html`<div class="rsheet">
    ${status(run)}
    ${progress(run)}
    <h1>Beförderung</h1>
    <p class="mute">${run.result?.outcome === 'teil' ? 'Teilerfolg: weniger Auswahl als nach einem Sieg. ' : ''}Wähle eine Verbesserung.</p>
    <div class="cards">
      ${run.promo.map(
        (o, i) => html`<button class="rcard ${sel === i ? 'sel' : ''}" aria-pressed=${sel === i} @click=${() => choose(run, i)}>
          <b>${STAT_NAMES[o.stat]}</b>
          ${zeilen(befoerderungZeilen(run, o))}
        </button>`,
      )}
    </div>
    <p class="mute small erkl" aria-live="polite">${wahl ? `${STAT_NAMES[wahl.stat]}: ${STAT_INFO[wahl.stat]}. ${defHinweis(run, { kind: 'promo', id: wahl.stat })}` : ''}</p>
    ${foot(html`<button class="tbtn pri" ?disabled=${sel < 0} @click=${() => pickPromo(sel)}>${sel < 0 ? 'Verbesserung wählen' : 'Befördern'}</button>`)}
  </div>`;
}

/** Regeln zum Shop, die nicht auf den Bildschirm passen */
const shopHinweise = () =>
  void openModal(
    html`<h3>So funktioniert der Shop</h3>
      <p>Tippe eine Karte an, dann steht dort alles im Einzelnen.</p>
      <p><b>Schloss:</b> Gesperrte Angebote bleiben beim Neuwürfeln und für den nächsten Shop liegen.</p>
      <p><b>Generäle:</b> Zwei gleiche derselben Stufe werden automatisch zu einem der nächsten Stufe.</p>
      <p><b>Relikte und Bauten:</b> Ein zweites Exemplar hebt die Stufe und braucht keinen Platz.</p>`,
    ['Schließen'],
  );

function shopScreen(run: Run) {
  const rc = rerollCost(run);
  return html`<div class="rsheet">
    ${status(run)}
    ${progress(run, true)}
    <h1>Shop <button class="ibtn" aria-label="Hinweise zum Shop" @click=${shopHinweise}>${icon('info')}</button></h1>
    ${relicBar(run, undefined, true)}
    <div class="cards shop">
      ${run.shop.map((o, i) => {
        const why = o.sold ? null : canBuy(run, i), kaufbar = !why || (why === 'Reliktleiste voll' && run.gold >= o.price);
        return html`<div class="rcard offer ${RARITY_CLS[o.rarity]} ${o.sold ? 'sold' : ''}">
          <button class="karte" @click=${() => openDetail({ kind: o.kind, id: o.id }, undefined, o.sold ? [] : [...gruende(run, o), ...(why && !kaufbar && why !== 'Zu wenig Gold' ? [why] : [])])}>
            <small class="kind">${KIND_NAMES[o.kind]} · ${RARITY_NAMES[o.rarity]}</small>
            <b>${detailInfo(o).name}${o.sold ? '' : stufen(run, o)}</b>
            ${o.sold ? '' : zeilen(angebotZeilen(run, o))}
          </button>
          ${o.sold
            ? html`<em>gekauft</em>`
            : html`<div class="buyrow">
                <button class="pri" ?disabled=${!kaufbar} aria-label="${why && why !== 'Reliktleiste voll' ? why : 'Kaufen'}: ${o.price} Gold" @click=${() => doBuy(i)}>${icon('coin')}${o.price}</button>
                <button class="lockb ${o.locked ? 'on' : ''}" aria-label=${o.locked ? 'Entsperren' : 'Sperren'} @click=${() => {
                  toggleLock(run, i);
                  upd();
                }}>${icon(o.locked ? 'lock' : 'unlock')}</button>
              </div>`}
        </div>`;
      })}
    </div>
    ${foot(html`<div class="row shoprow">
      <button @click=${doReroll} ?disabled=${run.gold < rc}>${icon('reroll')}Neu würfeln (${rc})</button>
      <button class="pri" @click=${nextBattle}>Nächstes Gefecht ${icon('next')}</button>
    </div>`)}
  </div>`;
}

/** Eine Freischaltung zum Antippen: Art, Name und Wirkung; öffnet die Detailansicht */
const lohnKnopf = (l: Lohn) => {
  const i = detailInfo({ kind: l.art, id: l.id });
  return html`<button class="lohn" @click=${() => openDetail({ kind: l.art, id: l.id })}>
    <span><small>${ART_NAMES[l.art]}</small><b>${i.name}</b>${zeilen(wirkung({ kind: l.art, id: l.id }))}</span>${icon('next')}
  </button>`;
};

/** Nach dem Run: neu Freigeschaltetes, dann die nächsten Ziele */
function unlockBox(run: Run) {
  const neu = run.neu ?? [], L = naechste();
  return html`${neu.length ? html`<div class="neu"><h2>Neu freigeschaltet</h2>${neu.map((k) => lohnKnopf(lohnVon(k)))}</div>` : ''}
    ${L.length
      ? html`<div class="ziele">
          <h2>Nächste Ziele</h2>
          ${L.map((u) => html`<div>${zielBalken(u)}${u.lohn.filter((l) => !istFrei(l.art, l.id)).map(lohnKnopf)}</div>`)}
        </div>`
      : ''}`;
}

/** Angetippter Kreis im Verlauf: Seed des Runs und Gefecht */
let kreis = { seed: -1, n: 0 };
const ZEICHEN = { sieg: '✓', teil: '½', niederlage: '✕' } as const;
const AUSGANG = { sieg: 'Sieg', teil: 'Teilerfolg', niederlage: 'Niederlage' } as const;

/** Verlauf des Feldzugs: Form und Zeichen zeigen den Ausgang, Antippen nennt Gefecht, Mission und Ergebnis. */
function verlaufBox(run: Run) {
  const an = kreis.seed === run.seed ? run.history.find((h) => h.n === kreis.n) : undefined;
  const text = (h: BattleRecord) => `Gefecht ${h.n} · ${h.mission ? MISSIONS[h.mission].name : 'Mission unbekannt'} · ${AUSGANG[h.outcome]}, ${h.gold} Gold`;
  return html`<div class="hist">
      ${run.history.map((h) => html`<button class="h ${h.outcome}" aria-pressed=${an === h} aria-label=${text(h)} @click=${() => {
        kreis = { seed: run.seed, n: an === h ? 0 : h.n };
        bus.dock();
      }}><span><b>${h.n}</b><i aria-hidden="true">${ZEICHEN[h.outcome]}</i></span></button>`)}
    </div>
    ${run.history.length ? html`<p class="histtext ${an ? '' : 'mute'}" aria-live="polite">${an ? text(an) : 'Tippe ein Gefecht an, um Mission und Ergebnis zu sehen.'}</p>` : ''}`;
}

function endScreen(run: Run, won: boolean) {
  const wins = run.history.filter((h) => h.outcome === 'sieg').length, gold = run.history.reduce((s, h) => s + h.gold, 0);
  return html`<div class="rsheet">
    <h1>${won ? 'Die Krone ist dein!' : 'Der Feldzug ist vorbei'}</h1>
    <p class="mute">${paarName(run.volk, run.merkmal)}: ${run.history.length} ${run.history.length === 1 ? 'Gefecht' : 'Gefechte'}, ${wins} ${wins === 1 ? 'Sieg' : 'Siege'}, ${gold} Gold erbeutet.</p>
    ${verlaufBox(run)}
    ${unlockBox(run)}
    ${foot(html`<button class="tbtn pri" @click=${startRun}>Neuer Feldzug</button>
      <button class="tbtn" @click=${runToTitle}>Zum Titelbild</button>`)}
  </div>`;
}

/** Vollbild-Ebene (#runov) für den Feldzug. */
export class KkRun extends DockedElement {
  private last = '';
  /** Neuer Bildschirm beginnt oben, nicht an der Scrollposition des vorigen */
  protected override updated() {
    const k = S.run && screen() === 'run' ? choiceKey(S.run) : '';
    if (k !== this.last) this.scrollTop = 0;
    this.last = k;
  }
  protected override render() {
    const run = S.run;
    if (screen() !== 'run' || !run) {
      document.body.dataset.rstage = '';
      return nothing;
    }
    document.body.dataset.rstage = run.stage;
    switch (run.stage) {
      case 'volk':
        return volkScreen(run);
      case 'mission':
        return missionScreen(run);
      case 'result':
        return run.result ? resultScreen(run) : nothing;
      case 'promo':
        return promoScreen(run);
      case 'shop':
        return shopScreen(run);
      case 'over':
        return endScreen(run, false);
      case 'won':
        return endScreen(run, true);
      default:
        return html`<div class="rsheet"><button class="tbtn pri" @click=${resumeRun}>Gefecht fortsetzen</button></div>`;
    }
  }
}
customElements.define('kk-run', KkRun);
