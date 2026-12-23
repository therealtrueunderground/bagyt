// Two doors again: phones on the network get one page and four requests, the big screen answers only on this computer.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { NotNow } from '../room.mjs';
import { qr } from '../qr.mjs';
import { body, follow, guarded, safety, send } from '../http.mjs';

const root = resolve(import.meta.dirname, '../../..'), here = name => join(import.meta.dirname, name), fonts = join(root, 'ui/fonts');
const js = 'text/javascript; charset=utf-8', html = 'text/html; charset=utf-8', rules = join(root, 'packages/workspace/src/garland.mjs');
const shared = [['/garland.mjs', [rules, js]], ...['inter', 'montserrat'].map(font => [`/${font}.woff2`, [join(fonts, font + '.woff2'), 'font/woff2']])];
const phoneFiles = new Map([['/', [here('phone.html'), html]], ['/phone.js', [here('phone.js'), js]], ...shared]);
const screenFiles = new Map([['/', [here('screen.html'), html]], ...['screen', 'steppe', 'ayaz'].map(name => [`/${name}.js`, [here(name + '.js'), js]]), ...['dark', 'lit'].map(name => [`/${name}.webp`, [here(`media/${name}.webp`), 'image/webp']]), ...shared]);

async function give(req, res, files, path, extra = {}) {
  const file = files.get(path);
  if (!file || !['GET', 'HEAD'].includes(req.method)) return send(res, 404, { error: 'missing' });
  const bytes = await readFile(file[0]);
  res.writeHead(200, { ...safety, ...extra, 'content-type': file[1], 'content-length': bytes.length, 'cache-control': file[1].startsWith('text/') ? 'no-cache' : 'max-age=86400' });
  res.end(req.method === 'HEAD' ? undefined : bytes);
}

export function garlandPhone(room) {
  return guarded(async (req, res) => {
    const url = new URL(req.url, 'http://phone'), route = req.method + ' ' + url.pathname;
    if (route === 'POST /join') { await body(req); return send(res, 200, room.join()); }
    if (route === 'POST /solved') { const { id, path } = await body(req); room.solve(id, path); return send(res, 200, {}); }
    if (route === 'POST /feel') { const { id, value } = await body(req); room.feel(id, value); return send(res, 200, {}); }
    // Phones ask once a second instead of keeping a line open: it survives a switch between networks and works through any proxy.
    if (route === 'GET /state') { const state = room.phone(url.searchParams.get('id')); return state ? send(res, 200, state) : send(res, 404, { error: 'unknown' }); }
    return give(req, res, phoneFiles, url.pathname);
  });
}

/** `addresses()` lists where phones can reach the page; the network may change while the program runs. */
export function garlandScreen(room, addresses) {
  const codes = new Map(), code = address => { if (!codes.has(address)) codes.set(address, qr(address)); return codes.get(address); };
  return guarded(async (req, res, next) => {
    const path = new URL(req.url, 'http://screen').pathname;
    if (!path.startsWith('/garland')) return next();
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host ?? '')) throw new NotNow('host', 403);
    if (path === '/garland') { res.writeHead(302, { location: '/garland/' }); return res.end(); }
    const route = req.method + ' ' + path.slice(8);
    if (route === 'GET /state') return follow(room, req, res, () => ({ ...room.screen(), addresses: addresses().map(address => ({ address, code: code(address) })) }));
    if (req.method === 'POST') {
      if (req.headers.origin !== 'http://' + req.headers.host) throw new NotNow('origin', 403);
      const value = await body(req);
      if (route === 'POST /stage') { room.to(value.to); return send(res, 200, {}); }
      if (route === 'POST /again') { room.again(); return send(res, 200, {}); }
    }
    // A slide deck on this computer may show the screen inside a slide.
    return give(req, res, screenFiles, path.slice(8), { 'content-security-policy': safety['content-security-policy'].replace("frame-ancestors 'none'", "frame-ancestors 'self'") });
  });
}
