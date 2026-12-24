// The public copy of BAĞYT: the site and the application as plain files for any static host.
//
//   node scripts/pages.mjs [--base /bagyt/] [--origin https://therealtrueunderground.github.io] [--out .cache/pages]
//
// There is no server behind it, so there are no accounts and no language model:
// the helper answers with the hints from the lessons, and everything a person makes stays in their browser.
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { policy } from './serve.mjs';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({ options: { base: { type: 'string', default: '/bagyt/' }, origin: { type: 'string', default: 'https://therealtrueunderground.github.io' }, out: { type: 'string', default: '.cache/pages' } } });
const { base } = values, origin = new URL(values.origin).origin, out = resolve(root, values.out);
if (!/^\/(?:[a-z0-9][a-z0-9-]{0,60}\/)?$/.test(base)) throw new Error('--base is / or one folder: /bagyt/');
if (!relative(root, out) || !relative(out, root).startsWith('..')) throw new Error('--out must not contain the project');

function build(app, at, dir, env = {}) {
  const { status } = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', 'apps/' + app, '--base', at, '--outDir', dir, '--emptyOutDir', '--logLevel', 'warn'],
    { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', VITE_BAGYT_SYNTHETIC_ACCOUNTS: '0', ...env } });
  if (status !== 0) throw new Error('Build failed: ' + app);
}
build('site', base, out, { VITE_BAGYT_WEB_URL: './app/', VITE_BAGYT_PREVIEW_WEB_ORIGIN: '' });
build('web', base + 'app/', join(out, 'app'));

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
// A static host sends no headers of ours: the same rules travel inside the page.
const rules = `<meta http-equiv="Content-Security-Policy" content="${policy.replace("; frame-ancestors 'none'", '')}">`;
for (const file of files.filter(name => name.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8'), page = relative(out, file).replaceAll('\\', '/').replace(/index\.html$/, ''), site = !page.startsWith('app/');
  const head = [rules, `<link rel="canonical" href="${origin}${base}${page}">`, ...(site ? [`<meta property="og:url" content="${origin}${base}${page}">`, `<meta property="og:image" content="${origin}${base}share.jpg">`,
    '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', '<meta name="twitter:card" content="summary_large_image">'] : [])];
  if (!html.includes('<meta charset="UTF-8">')) throw new Error('Unexpected page: ' + page);
  writeFileSync(file, html.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n    ' + head.join('\n    ')));
}
// Any unknown address shows the site's own "no such page"; its files have absolute addresses, so depth does not matter.
writeFileSync(join(out, '404.html'), readFileSync(join(out, 'index.html'), 'utf8').replace(/\n\s*<link rel="canonical"[^>]*>/, '\n    <meta name="robots" content="noindex">'));
writeFileSync(join(out, '.nojekyll'), '');
for (const [from, to] of [['LICENSE', 'LICENSE.txt'], ['NOTICE', 'NOTICE.txt'], ['ui/licenses.txt', 'licenses.txt']]) copyFileSync(join(root, from), join(out, to));
const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
console.log(`Public copy: ${relative(root, out)}, ${files.length} files, ${(total / 1e6).toFixed(1)} MB, for ${origin}${base}`);
