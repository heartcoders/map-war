/** Entwicklungsserver mit Hot Reload; liefert zusätzlich public/ aus. */
import { ENTRY, writeEntry } from './entry.ts';

const root = new URL('..', import.meta.url).pathname, port = Number(process.env.PORT || 3000);
await writeEntry();
const page = (await import(ENTRY)).default;
process.on('SIGINT', () => process.exit(0));
Bun.serve({
  port,
  development: { hmr: true, console: true },
  routes: { '/': page, '/index.html': page },
  async fetch(req) {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const f = Bun.file(root + 'public' + p);
    return (await f.exists()) ? new Response(f) : new Response('Nicht gefunden', { status: 404 });
  },
});
console.log(`Entwicklung: http://localhost:${port}/`);
