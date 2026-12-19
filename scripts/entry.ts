/**
 * Links auf Dateien aus public/ (Icons, Manifest) kennt der Bundler nicht.
 * Sie werden vor dem Bündeln aus index.html genommen und danach wieder eingesetzt.
 */
const root = new URL('..', import.meta.url).pathname;
export const ENTRY = root + 'entry.html';
const PUBLIC_LINK = /^\s*<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>\s*$/;

export async function writeEntry() {
  const lines = (await Bun.file(root + 'index.html').text()).split('\n');
  const links = lines.filter((l) => PUBLIC_LINK.test(l));
  await Bun.write(ENTRY, lines.filter((l) => !PUBLIC_LINK.test(l)).join('\n'));
  return links.join('\n');
}

export const injectLinks = (html: string, links: string) => html.replace('</head>', links + '\n</head>');
