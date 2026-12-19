/** dist/ unter /map-war/ ausliefern, wie auf GitHub Pages. */
const root = new URL('../dist', import.meta.url).pathname, base = '/map-war/', port = Number(process.env.PORT || 4173);
Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/' || url.pathname === '/map-war') return Response.redirect(base, 302);
    if (!url.pathname.startsWith(base)) return new Response('Nicht gefunden', { status: 404 });
    let p = decodeURIComponent(url.pathname.slice(base.length)) || 'index.html';
    if (p.endsWith('/')) p += 'index.html';
    const f = Bun.file(`${root}/${p}`);
    return (await f.exists()) ? new Response(f) : new Response('Nicht gefunden', { status: 404 });
  },
});
console.log(`Vorschau: http://localhost:${port}${base}`);
