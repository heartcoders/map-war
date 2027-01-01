import { describe, expect, test } from 'bun:test';
import { BUILDINGS, BUILDING_MAX_TIER, FOE_MODS, GENERALS, LAND_GOLD, MERKMALE, ORDERS, RELICS, RELIC_MAX_TIER, STAT_NAMES, VOELKER } from '../src/run/data.ts';
import { chooseVolk, eff, newRun } from '../src/run/run.ts';
import type { FoeModId, Run, StatKey, VolkId } from '../src/run/types.ts';
import { STAT_ZEICHEN, angebotStufen, angebotZeilen, befoerderungZeilen, ZEILEN_MAX, ZEILE_LANG, eliteZeilen, gegnerZeile, generalZeilen, merkmalZeilen, reliktZeilen, vorlesen, wirkung, zeilenText, type Zeile } from '../src/run/wirkung.ts';
import { rng } from '../src/util.ts';

const neu = (volk: VolkId = 'land'): Run => {
  const run = newRun(5);
  chooseVolk(run, volk, rng(1));
  return run;
};
/** Zeile passt auf eine Karte: kurz, kein Satz, kein Emoji */
const kurz = (L: Zeile[], wer: string) => {
  expect(L.length, wer).toBeGreaterThan(0);
  expect(L.length, wer).toBeLessThanOrEqual(ZEILEN_MAX);
  for (const l of L) {
    const t = zeilenText(l);
    expect(t.length, `${wer}: ${t}`).toBeLessThanOrEqual(ZEILE_LANG);
    expect(t, wer).not.toMatch(/\.$|\p{Extended_Pictographic}/u);
    expect(l.z.length, wer).toBeGreaterThan(0);
  }
};
const zahl = (l: Zeile) => +l.wert.replace('−', '-').replace(/[^\d.-]/g, '');

describe('Wirkungen als kurze Zeilen', () => {
  test('alles passt auf jeder Stufe in 3 Zeilen mit höchstens 28 Zeichen', () => {
    for (const r of RELICS) for (let t = 1; t <= RELIC_MAX_TIER; t++) kurz(wirkung({ kind: 'relic', id: r.id, tier: t }), `${r.name} ${t}`);
    for (const g of GENERALS) for (let t = 1; t <= 4; t++) kurz(wirkung({ kind: 'general', id: g.id, tier: t }), `${g.name} ${t}`);
    for (const b of BUILDINGS) for (let t = 1; t <= BUILDING_MAX_TIER; t++) kurz(wirkung({ kind: 'building', id: b.id, tier: t }), `${b.name} ${t}`);
    for (const o of ORDERS) kurz(wirkung({ kind: 'order', id: o.id }), o.name);
    for (const v of VOELKER) kurz(wirkung({ kind: 'volk', id: v.id }), v.name);
    for (const m of MERKMALE) kurz(wirkung({ kind: 'merkmal', id: m.id }), m.name);
    for (const b of BUILDINGS) kurz(merkmalZeilen('baumeisterlich', b.id), b.name);
    kurz(eliteZeilen(), 'Elite');
    for (const f of Object.keys(FOE_MODS) as FoeModId[]) kurz([gegnerZeile(f)], f);
  });

  test('Relikte: Die Zahlen stimmen mit den Regeln überein', () => {
    for (const r of RELICS) for (let t = 1; t <= RELIC_MAX_TIER; t++) {
      const run = neu();
      // Genug Werte, damit keine Untergrenze greift
      run.stats = { heer: 40, nachschub: 20, angriff: 5, verteidigung: 9, beweglichkeit: 9, glueck: 0, steuern: 9 };
      const a = eff(run);
      run.relics = [{ id: r.id, tier: t, paid: 0 }];
      const b = eff(run), L = reliktZeilen(r.id, t, run);
      for (const s of Object.keys(STAT_NAMES) as StatKey[]) {
        const l = L.filter((x) => x.z.length === 1 && x.z[0] === STAT_ZEICHEN[s] && /^[+−]\d+$/.test(x.wert) && !x.zusatz), d = b[s] - a[s];
        if (r.id === 'blutpakt' && (s === 'heer' || s === 'nachschub')) continue;
        expect(l.map(zahl), `${r.name} ${t}: ${s}`).toEqual(d ? [d] : []);
      }
      const wert = (k: string) => L.find((x) => x.k === k), mal = (b.goldMul - a.goldMul) * 100;
      expect(wert('gold') ? zahl(wert('gold')!) : 0).toBeCloseTo(mal);
      expect(wert('land') ? zahl(wert('land')!) : 0).toBeCloseTo((b.landGold - a.landGold) / LAND_GOLD);
      expect(wert('beute') ? zahl(wert('beute')!) : 0).toBeCloseTo((b.lootMul - a.lootMul) * 100);
      expect(wert('neuwurf') ? zahl(wert('neuwurf')!) : 0).toBe(r.id === 'altekarte' ? b.rerolls - a.rerolls : 0);
      if (r.id === 'blutpakt') expect([b.nachschub / a.nachschub, b.heer]).toEqual([zahl(wert('nachschub')!), t > 1 ? 3 : a.heer / 2]);
    }
  });

  test('Generäle: Nachschub und Stürme wie im Gefecht', () => {
    for (let t = 1; t <= 4; t++) {
      const run = neu(), a = eff(run);
      run.generals = [{ id: 'quartier', tier: t }, { id: 'sturm', tier: t }];
      expect(zahl(generalZeilen('quartier', t)[0]!)).toBe(eff(run).nachschub - a.nachschub);
      expect(zahl(generalZeilen('sturm', t)[0]!)).toBe(eff(run).storms);
    }
  });

  test('Nachteile: nur was du wirklich zahlst', () => {
    const run = neu('stein'), text = (id: string, t: number) => reliktZeilen(id, t, run).filter((l) => !l.gut).map(zeilenText);
    // Bewegung ist schon 1: Die Rüstung kostet Heer
    expect(reliktZeilen('ruestung', 1, run).map((l) => l.z[0])).toEqual(['verteidigung', 'heer']);
    expect(text('ruestung', 2)).toEqual(['−4']);
    run.stats.steuern = 0;
    expect(text('kriegskasse', 1)).toEqual([]);
    run.merkmal = 'pluendernd';
    expect(text('grundbuch', 1)).toEqual(['−2 je Eroberung']);
  });

  test('Vorleseprogramme hören ganze Wörter', () => {
    expect(reliktZeilen('blutbanner', 1).map(vorlesen)).toEqual(['Angriff plus 1', 'Nachteil: Verteidigung minus 1']);
    expect(vorlesen({ k: 'x', z: ['verteidigung'], alt: '+1', wert: '+2', gut: true })).toBe('Verteidigung von plus 1 auf plus 2');
    expect(vorlesen(generalZeilen('bogen', 2)[0]!)).toBe('Bei 5 oder mehr: Gegner minus 1 Armee');
    expect(vorlesen(reliktZeilen('waage', 1)[0]!)).toBe('Gold plus 20 Prozent');
    for (const r of RELICS) for (const l of reliktZeilen(r.id, 2)) expect(vorlesen(l)).not.toMatch(/[+−×%→]/);
  });
});

describe('Angebote zeigen, was sich ändert', () => {
  const text = (run: Run, kind: 'relic' | 'general' | 'building', id: string) => angebotZeilen(run, { kind, id }).map(zeilenText);

  test('Stufe II: alter und neuer Wert, Nachteile aus den echten Werten', () => {
    const run = neu('stein');
    run.relics = [{ id: 'ruestung', tier: 1, paid: 0 }];
    expect(angebotStufen(run, { kind: 'relic', id: 'ruestung' })).toBe('I → II');
    expect(text(run, 'relic', 'ruestung')).toEqual(['+1 → +2', '−2 → −4']);
    run.buildings = [{ id: 'mine', tier: 2, paid: 0 }];
    expect(text(run, 'building', 'mine')).toEqual(['+5 → +6 am Ende']);
    expect(text(run, 'relic', 'trommel')).toEqual(['+1']);
  });

  test('Generäle: Zusammenlegen, Summe der Stufen und höchste Stufe', () => {
    const run = neu();
    run.generals = [{ id: 'quartier', tier: 1 }, { id: 'quartier', tier: 2 }];
    expect(angebotStufen(run, { kind: 'general', id: 'quartier' })).toBe('I → III');
    expect(text(run, 'general', 'quartier')).toEqual(['+6 → +8']);
    run.generals = [{ id: 'bogen', tier: 1 }];
    expect(text(run, 'general', 'bogen')).toEqual(['Bei 6 → 5+: Gegner −1 Armee']);
    run.generals = [{ id: 'bogen', tier: 3 }];
    expect(angebotStufen(run, { kind: 'general', id: 'bogen' })).toBe('');
    expect(text(run, 'general', 'bogen')).toEqual(['Bei 4+: Gegner −1 Armee']);
  });

  test('voller Schild steht da statt mehr Verteidigung, bei der Aschenhorde schon bei 2', () => {
    for (const [volk, max] of [['land', 3], ['asche', 2]] as const) {
      const run = neu(volk);
      run.stats.verteidigung = max;
      const voll = `Schild voll (${max}/${max})`;
      expect(text(run, 'relic', 'ruestung')[0]).toBe(voll);
      expect(text(run, 'relic', 'kronbanner')).toContain(voll);
      expect(text(run, 'building', 'festung')).toEqual([voll]);
      expect(befoerderungZeilen(run, { stat: 'verteidigung', v: 1 }).map(zeilenText)).toEqual([voll]);
      run.stats.verteidigung = max - 1;
      expect(text(run, 'relic', 'ruestung')[0]).toBe('+1');
    }
  });

  test('Beförderung nennt deinen Wert vorher und nachher', () => {
    const run = neu('asche'), z = (stat: StatKey, v: number) => befoerderungZeilen(run, { stat, v }).map(zeilenText);
    const vor = eff(run).nachschub, nach = eff({ ...run, stats: { ...run.stats, nachschub: run.stats.nachschub + 1 } }).nachschub;
    expect(z('nachschub', 1)).toEqual(['+1', `${vor} → ${nach}`]);
    // Bewegung, die nur die Rüstung ausgleicht, bringt Heer
    run.stats.beweglichkeit = 1;
    run.relics = [{ id: 'ruestung', tier: 1, paid: 0 }];
    expect(z('beweglichkeit', 1)).toEqual(['+1', `${eff(run).heer} → ${eff(run).heer + 2}`]);
  });

  test('auch mit „alt → neu“ passt jede Zeile auf die Karte', () => {
    for (const volk of ['land', 'stein', 'asche'] as const) for (const def of [0, 3]) for (const bew of [1, 2, 9]) for (const t of [1, 2]) {
      const run = neu(volk);
      Object.assign(run.stats, { verteidigung: def, beweglichkeit: bew, heer: 30, nachschub: 15 });
      for (const r of RELICS) {
        run.relics = [{ id: r.id, tier: t, paid: 0 }];
        kurz(angebotZeilen(run, { kind: 'relic', id: r.id }), `${r.name} ${t}`);
      }
      run.relics = [];
      for (const b of BUILDINGS) {
        run.buildings = [{ id: b.id, tier: t, paid: 0 }];
        kurz(angebotZeilen(run, { kind: 'building', id: b.id }), `${b.name} ${t}`);
      }
      for (const g of GENERALS) for (const voll of [[1], [1, 2], [3], [4, 4, 4, 4, 4, 1]]) {
        run.generals = voll.map((tier) => ({ id: g.id, tier }));
        kurz(angebotZeilen(run, { kind: 'general', id: g.id }), `${g.name} ${voll}`);
      }
    }
  });
});
