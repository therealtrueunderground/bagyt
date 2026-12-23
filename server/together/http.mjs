// Two doors to one room. Phones on the network get a single page and four requests; the big screen
// and the rest of BAĞYT answer only on this computer.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { NotNow } from './room.mjs';
import { qr } from './qr.mjs';

const root = resolve(import.meta.dirname, '../..'), bars = join(root, 'packages/workspace/src/media/bars'), fonts = join(root, 'ui/fonts');
const files = new Map([
  ['/', [join(import.meta.dirname, 'phone.html'), 'text/html; charset=utf-8']], ['/phone.js', [join(import.meta.dirname, 'phone.js'), 'text/javascript; charset=utf-8']],
  ...['engineer', 'point', 'think', 'joy', 'oops'].map(pose => [`/${pose}.webp`, [join(bars, pose + '.webp'), 'image/webp']]),
  ...['inter', 'montserrat'].map(font => [`/${font}.woff2`, [join(fonts, font + '.woff2'), 'font/woff2']]),
]);
export const safety = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" };
export const send = (res, status, value) => { res.writeHead(status, { ...safety, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(value === undefined ? '' : JSON.stringify(value)); };

export async function body(req) {
  if (req.headers['content-type'] !== 'application/json') throw new NotNow('type', 415);
  let text = ''; for await (const chunk of req) { text += chunk; if (text.length > 512) throw new NotNow('size', 413); }
  try { const value = JSON.parse(text); if (value && typeof value === 'object') return value; } catch { /* below */ }
  throw new NotNow('body', 400);
}
/** Sends `read()` now and after every change. */
export function follow(room, req, res, read) {
  res.writeHead(200, { ...safety, 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  let before = ''; const push = () => { const text = JSON.stringify(read()); if (text !== before) res.write(`data: ${before = text}\n\n`); };
  const stop = room.subscribe(push), pulse = setInterval(() => res.write(': \n\n'), 15000); push();
  req.once('close', () => { stop(); clearInterval(pulse); });
}
export const guarded = handle => (req, res, next) => handle(req, res, next).catch(error => {
  if (res.headersSent) return res.destroy();
  if (error instanceof NotNow) return send(res, error.status, { error: error.reason });
  console.error(error); send(res, 500, { error: 'server' });
});

export function phoneDoor(room) {
  let streams = 0;
  return guarded(async (req, res) => {
    const url = new URL(req.url, 'http://phone'), route = req.method + ' ' + url.pathname;
    if (route === 'POST /join') { await body(req); return send(res, 200, room.join()); }
    if (route === 'POST /try') { const { id, threshold } = await body(req); room.attempt(id, threshold); return send(res, 200, {}); }
    if (route === 'GET /events') {
      const id = url.searchParams.get('id');
      if (!room.phone(id)) { res.writeHead(200, { ...safety, 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); return res.end('event: unknown\ndata: {}\n\n'); }
      if (streams >= 400) throw new NotNow('full', 503);
      streams++; req.once('close', () => { streams--; }); return follow(room, req, res, () => room.phone(id));
    }
    const file = files.get(url.pathname);
    if (!file || !['GET', 'HEAD'].includes(req.method)) return send(res, 404, { error: 'missing' });
    res.writeHead(200, { ...safety, 'content-type': file[1], 'cache-control': file[1].startsWith('text/') ? 'no-cache' : 'max-age=86400' });
    res.end(req.method === 'HEAD' ? undefined : await readFile(file[0]));
  });
}

/** `addresses()` lists where phones can reach the page; the network may change while the program runs. */
export function screenDoor(room, addresses) {
  const codes = new Map(), code = address => { if (!codes.has(address)) codes.set(address, qr(address)); return codes.get(address); };
  return guarded(async (req, res, next) => {
    const path = req.url.split('?')[0];
    if (!path.startsWith('/api/together')) return next();
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host ?? '')) throw new NotNow('host', 403);
    const route = req.method + ' ' + path.slice(13);
    if (route === 'GET ') return follow(room, req, res, () => ({ ...room.screen(), addresses: addresses().map(address => ({ address, code: code(address) })) }));
    if (req.method === 'POST' && req.headers.origin !== 'http://' + req.headers.host) throw new NotNow('origin', 403);
    if (route === 'POST /done') { room.finish((await body(req)).key); return send(res, 200, {}); }
    if (route === 'POST /again') { await body(req); room.again(); return send(res, 200, {}); }
    throw new NotNow('missing', 404);
  });
}
