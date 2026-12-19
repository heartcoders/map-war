/** Produktionsbuild nach dist/ (für GitHub Pages, relative Pfade). */
import { cp, rename, rm } from 'node:fs/promises';
import { ENTRY, injectLinks, writeEntry } from './entry.ts';

const root = new URL('..', import.meta.url).pathname, out = root + 'dist';
await rm(out, { recursive: true, force: true });
const links = await writeEntry();
const res = await Bun.build({
  entrypoints: [ENTRY],
  outdir: out,
  minify: true,
  splitting: true,
  sourcemap: 'linked',
  conditions: ['production'],
  define: { 'process.env.NODE_ENV': '"production"' },
  naming: { entry: '[name].[ext]', chunk: 'assets/[name]-[hash].[ext]', asset: 'assets/[name]-[hash].[ext]' },
});
await rm(ENTRY, { force: true });
if (!res.success) {
  for (const l of res.logs) console.error(l);
  process.exit(1);
}
await rename(out + '/entry.html', out + '/index.html');
await Bun.write(out + '/index.html', injectLinks(await Bun.file(out + '/index.html').text(), links));
await cp(root + 'public', out, { recursive: true });
await Bun.write(out + '/.nojekyll', '');
for (const o of res.outputs) console.log(o.path.replace(out, 'dist').replace('entry.html', 'index.html'), (o.size / 1024).toFixed(1) + ' KB');
