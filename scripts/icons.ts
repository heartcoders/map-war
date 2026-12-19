/**
 * Erzeugt App-Icon, Favicon, PNG-Größen und Vorschaubild im Krone-Design.
 * Aufruf: bun run icons
 */
import sharp from 'sharp';

const OUT = new URL('../public/', import.meta.url).pathname;
const C = { night: '#151a24', deep: '#07090d', gold: '#b8975a', goldHi: '#f3d27c', goldLo: '#7d6030', seal: '#a3262b', sealHi: '#c8434a', sealLo: '#5c1013', parch: '#ece3cc', ink: '#2a1a08' };

/** Wachssiegel mit gewelltem Rand als Pfad */
function sealPath(cx: number, cy: number, r: number, bumps = 22, depth = 0.055) {
  const pts: string[] = [];
  const n = bumps * 8;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, rr = r * (1 - depth / 2 + (depth / 2) * Math.cos(a * bumps));
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return 'M' + pts.join('L') + 'Z';
}

const defs = `<defs>
  <radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#232b3c"/><stop offset=".6" stop-color="${C.night}"/><stop offset="1" stop-color="${C.deep}"/></radialGradient>
  <radialGradient id="wax" cx="42%" cy="34%" r="72%"><stop offset="0" stop-color="${C.sealHi}"/><stop offset=".55" stop-color="${C.seal}"/><stop offset="1" stop-color="${C.sealLo}"/></radialGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.goldHi}"/><stop offset=".55" stop-color="#d8b464"/><stop offset="1" stop-color="${C.goldLo}"/></linearGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.goldHi}"/><stop offset=".5" stop-color="${C.gold}"/><stop offset="1" stop-color="${C.goldLo}"/></linearGradient>
</defs>`;

/** Siegel mit Krone im 512er-Raster */
const emblem = `
  <path d="${sealPath(256, 262, 178)}" fill="#000" opacity=".35" transform="translate(0 8)"/>
  <path d="${sealPath(256, 256, 178)}" fill="url(#wax)"/>
  <circle cx="256" cy="256" r="136" fill="none" stroke="${C.sealLo}" stroke-width="7" opacity=".7"/>
  <circle cx="256" cy="258" r="136" fill="none" stroke="${C.sealHi}" stroke-width="2.5" opacity=".45"/>
  <g stroke="${C.ink}" stroke-width="7" stroke-linejoin="round">
    <path d="M150 312 L158 196 L208 250 L256 158 L304 250 L354 196 L362 312 Z" fill="url(#gold)"/>
    <rect x="144" y="302" width="224" height="46" rx="10" fill="url(#gold)"/>
    <circle cx="158" cy="186" r="15" fill="url(#gold)"/>
    <circle cx="256" cy="146" r="17" fill="url(#gold)"/>
    <circle cx="354" cy="186" r="15" fill="url(#gold)"/>
  </g>
  <path d="M168 296 L172 226 L206 262" fill="none" stroke="#fff4cf" stroke-width="5" stroke-linecap="round" opacity=".55"/>
  <circle cx="256" cy="325" r="12" fill="${C.seal}" stroke="${C.ink}" stroke-width="4"/>
  <circle cx="200" cy="325" r="8" fill="${C.night}" stroke="${C.ink}" stroke-width="3"/>
  <circle cx="312" cy="325" r="8" fill="${C.night}" stroke="${C.ink}" stroke-width="3"/>
  <path d="M256 214 l14 24 -14 24 -14 -24z" fill="${C.seal}" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round"/>`;

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="14" y="14" width="484" height="484" rx="100" fill="none" stroke="url(#rim)" stroke-width="5" opacity=".7"/>${emblem}
</svg>`;

const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(256 256) scale(.76) translate(-256 -256)">${emblem}</g>
</svg>`;

/** Vereinfachtes Favicon: bleibt bei 16 px als Krone lesbar */
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="${C.night}"/>
  <circle cx="16" cy="16.5" r="12.5" fill="${C.seal}"/>
  <g fill="#e9c46a" stroke="#3e0a0d" stroke-width=".9" stroke-linejoin="round">
    <path d="M8.2 20.5 L8.8 12 L12.4 15.6 L16 8.8 L19.6 15.6 L23.2 12 L23.8 20.5 Z"/>
    <rect x="7.6" y="19.6" width="16.8" height="3.8" rx="1"/>
  </g>
</svg>`;

const og = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">${defs}
  <radialGradient id="ogbg" cx="30%" cy="40%" r="90%"><stop offset="0" stop-color="#202838"/><stop offset=".55" stop-color="${C.night}"/><stop offset="1" stop-color="${C.deep}"/></radialGradient>
  <rect width="1200" height="630" fill="url(#ogbg)"/>
  <rect x="24" y="24" width="1152" height="582" fill="none" stroke="${C.gold}" stroke-width="2" opacity=".6"/>
  <rect x="34" y="34" width="1132" height="562" fill="none" stroke="${C.gold}" stroke-width="1" opacity=".3"/>
  <g transform="translate(90 105) scale(.82)">${emblem}</g>
  <text x="560" y="285" font-family="Cinzel, Georgia, 'Times New Roman', serif" font-size="74" font-weight="700" textLength="560" lengthAdjust="spacingAndGlyphs" fill="${C.parch}">KARTENKRIEG</text>
  <rect x="564" y="318" width="556" height="3" fill="url(#rim)"/>
  <text x="562" y="378" font-family="Georgia, 'Times New Roman', serif" font-size="34" fill="${C.gold}">Eroberungsstrategie auf jeder Karte</text>
  <text x="562" y="440" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="27" fill="#aaa28d">Lade irgendeine Karte hoch.</text>
  <text x="562" y="478" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="27" fill="#aaa28d">Sie wird zum Schlachtfeld.</text>
</svg>`;

await Bun.write(OUT + 'icon.svg', icon);
await Bun.write(OUT + 'icon-maskable.svg', maskable);
await Bun.write(OUT + 'favicon.svg', favicon);
const png = (svg: string, size: number, file: string, h = size) =>
  sharp(Buffer.from(svg), { density: 384 }).resize(size, h).png({ compressionLevel: 9 }).toFile(OUT + file);
await Promise.all([
  png(favicon, 32, 'favicon-32.png'),
  png(icon, 180, 'apple-touch-icon.png'),
  png(icon, 192, 'icon-192.png'),
  png(icon, 512, 'icon-512.png'),
  png(maskable, 512, 'icon-maskable-512.png'),
  png(og, 1200, 'og-image.png', 630),
]);
console.log('Icons geschrieben nach', OUT);
