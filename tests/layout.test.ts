import { describe, expect, test } from 'bun:test';

const css = await Bun.file(new URL('../src/styles/app.css', import.meta.url)).text();

describe('Sichere Ränder', () => {
  test('env(safe-area-inset-*) steht nur in der Definition auf :root', async () => {
    const treffer: string[] = [];
    for (const f of new Bun.Glob('{src/**/*.{ts,css},index.html}').scanSync(new URL('..', import.meta.url).pathname)) {
      const L = (await Bun.file(new URL('../' + f, import.meta.url)).text()).split('\n');
      L.forEach((z, i) => z.includes('safe-area-inset') && !z.startsWith(':root{--sat:') && treffer.push(`${f}:${i + 1}`));
    }
    expect(treffer).toEqual([]);
  });
  test('alle vier Ränder sind mit 0px als Rückfallwert festgelegt', () => {
    for (const [v, k] of [['sat', 'top'], ['sar', 'right'], ['sab', 'bottom'], ['sal', 'left']]) expect(css).toContain(`--${v}:env(safe-area-inset-${k},0px)`);
  });
  test('kein fester Abstand für die Kopfleiste', () => {
    expect(css).not.toMatch(/top:56px/);
  });
});
