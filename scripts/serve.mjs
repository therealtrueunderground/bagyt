// The public server: Site at /, Web at /app/, accounts, classes and Bagyt AI on one address.
// Put it behind a TLS proxy. Everything it stores is one SQLite file.
//
//   BAGYT_ORIGIN=https://bagyt.example node scripts/serve.mjs --build
//
// BAGYT_ORIGIN       public address, required; plain http is accepted for loopback only
// BAGYT_HOST, PORT   where to listen, 127.0.0.1:8080 by default
// BAGYT_DATA         database file, ~/.local/share/bagyt-web/school.sqlite by default
// BAGYT_TRUST_PROXY  1 when the proxy sets X-Forwarded-For
// OPENAI_API_KEY     optional, from the environment or .env; BAGYT_AI_DAILY limits all questions per day
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, realpathSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlib, gzip } from 'node:zlib';
import { loadOpenAiKey } from './bagyt-ai-server.mjs';

const root = resolve(import.meta.dirname, '..');
export const dataFile = (env = process.env) => resolve(env.BAGYT_DATA || join(env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'bagyt-web', 'school.sqlite'));

/** Accounts for the local Web launcher. Loopback only; the AI bridge there needs no account. */
export function schoolPlugin() {
  return { name: 'bagyt-school', async configurePreviewServer(server) {
    const [{ openSchool }, { schoolMiddleware }] = await Promise.all([import('../server/school/store.mjs'), import('../server/school/api.mjs')]);
    const store = openSchool(dataFile());
    server.middlewares.use(schoolMiddleware(store));
    server.httpServer?.once('close', () => store.close());
  } };
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.vtt': 'text/vtt; charset=utf-8', '.ogv': 'video/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json' };
/** Everything comes from this address, except the lesson films that a person starts: NASA and, in a frame, YouTube. */
export const policy = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob: https://assets.science.nasa.gov; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

// Text shrinks three to four times, which a phone feels. Every file is packed once and kept until it changes.
const pack = {
  br: data => promisify(brotliCompress)(data, { params: { [zlib.BROTLI_PARAM_QUALITY]: 9, [zlib.BROTLI_PARAM_SIZE_HINT]: data.length } }),
  gzip: data => promisify(gzip)(data, { level: 8 }),
};
const wordy = /^(?:text\/|image\/svg|application\/(?:json|manifest|wasm))/;
function chooseCoding(header = '') {
  const offered = new Map(header.toLowerCase().split(',').map(part => { const [name, ...rest] = part.trim().split(';'); return [name.trim(), !rest.some(x => /^\s*q=0(?:\.0*)?\s*$/.test(x))]; }));
  return offered.get('br') ? 'br' : offered.get('gzip') ? 'gzip' : null;
}

/** Serves finished files below `dir` and nothing else: no listings, dot files or links outside. */
export function staticFiles(dir, { https = false, framed = false } = {}) {
  const base = realpathSync(dir), kept = new Map();
  const packed = (file, etag, coding) => {
    const id = coding + ' ' + file, known = kept.get(id);
    if (known?.etag === etag) return known.data;
    const data = readFile(file).then(pack[coding]);
    kept.set(id, { etag, data }); data.catch(() => kept.delete(id));
    return data;
  };
  return async (req, res) => {
    const headers = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': framed ? policy.replace("; frame-ancestors 'none'", '') : policy, 'permissions-policy': 'camera=(), geolocation=(), payment=()', ...(https ? { 'strict-transport-security': 'max-age=31536000' } : {}) };
    const fail = (code, more = {}) => { res.writeHead(code, { ...headers, ...more, 'content-type': 'text/plain; charset=utf-8' }); res.end(code === 404 ? 'Страница не найдена' : ''); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, { allow: 'GET, HEAD' });
    try {
      let path = decodeURIComponent(req.url.split('?')[0]);
      if (path === '/app') { res.writeHead(308, { ...headers, location: '/app/' }); return res.end(); }
      if (path.includes('\0') || path.split('/').some(part => part.startsWith('.'))) return fail(404);
      if (path.endsWith('/')) path += 'index.html';
      const file = realpathSync(join(base, path));
      if (!file.startsWith(base + sep)) return fail(404);
      const info = await stat(file);
      if (!info.isFile()) return fail(404);
      const type = types[extname(file).toLowerCase()] ?? 'application/octet-stream', wide = wordy.test(type) && info.size > 1024;
      const coding = wide && !req.headers.range ? chooseCoding(req.headers['accept-encoding']) : null, version = `${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}`;
      const etag = `"${version}${coding ? '-' + coding : ''}"`;
      const frozen = /\/assets\/.+-[\w-]{8}\.\w+$/.test(path);
      Object.assign(headers, { etag, 'cache-control': frozen ? 'public, max-age=31536000, immutable' : 'no-cache', ...(wide ? { vary: 'Accept-Encoding' } : {}) });
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
      headers['content-type'] = type;
      if (coding) {
        const data = await packed(file, version, coding);
        res.writeHead(200, { ...headers, 'content-encoding': coding, 'content-length': data.length });
        return res.end(req.method === 'HEAD' ? undefined : data);
      }
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), start = range ? +range[1] : 0, end = range?.[2] ? Math.min(+range[2], info.size - 1) : info.size - 1;
      if (range && start > end) return fail(416, { 'content-range': `bytes */${info.size}` });
      res.writeHead(range ? 206 : 200, { ...headers, 'accept-ranges': 'bytes', 'content-length': info.size ? end - start + 1 : 0, ...(range ? { 'content-range': `bytes ${start}-${end}/${info.size}` } : {}) });
      if (req.method === 'HEAD' || !info.size) return res.end();
      createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
    } catch { fail(404); }
  };
}

export function publicOrigin(value) {
  let url; try { url = new URL(value); } catch { throw new Error('BAGYT_ORIGIN: нужен публичный адрес, например https://bagyt.example'); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw new Error('BAGYT_ORIGIN: без https пароли учеников пойдут открытым текстом. http допустим только для 127.0.0.1.');
  return url.origin;
}

export async function build(out) {
  const vite = async (app, args, env) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build', 'apps/' + app, ...args], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', VITE_BAGYT_SYNTHETIC_ACCOUNTS: '0', ...env } });
    const [code] = await once(child, 'exit'); if (code !== 0) throw new Error('Сборка остановилась: ' + app);
  };
  // Site goes first: it empties the directory that Web is placed into.
  await vite('site', ['--outDir', out, '--emptyOutDir'], { VITE_BAGYT_WEB_URL: '/app/', VITE_BAGYT_PREVIEW_WEB_ORIGIN: '' });
  await vite('web', ['--outDir', join(out, 'app'), '--emptyOutDir', '--base', '/app/'], {});
}

/** Site, Web, accounts and Bagyt AI in one server. `origins` may grow later: the list is read on every request. */
export async function openPublic({ origins, out, data = dataFile(), trustProxy = false, first = (_req, _res, next) => next() }) {
  loadOpenAiKey(root);
  const [{ openSchool }, { schoolMiddleware }] = await Promise.all([import('../server/school/store.mjs'), import('../server/school/api.mjs')]);
  const total = Number(process.env.BAGYT_AI_DAILY ?? 1500);
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('BAGYT_AI_DAILY: нужно целое число.');
  const store = openSchool(data), files = staticFiles(out, { https: origins.every(origin => origin.startsWith('https:')) });
  const school = schoolMiddleware(store, { origins, trustProxy, ai: { perUser: 40, total } });
  const server = createServer({ requestTimeout: 30000, headersTimeout: 10000, maxHeaderSize: 16384 }, (req, res) => {
    if (req.url === '/healthz') { res.writeHead(204, { 'cache-control': 'no-store' }); return res.end(); }
    first(req, res, () => school(req, res, () => files(req, res)).catch(error => { console.error(error); res.destroy(); }));
  });
  const close = () => new Promise(done => { server.close(() => { store.close(); done(); }); server.closeIdleConnections(); setTimeout(() => server.closeAllConnections(), 5000).unref(); });
  return { server, store, close };
}

async function main() {
  const origin = publicOrigin(process.env.BAGYT_ORIGIN), out = join(root, 'dist', 'public');
  if (process.argv.includes('--build')) await build(out);
  await stat(join(out, 'app', 'index.html')).catch(() => { throw new Error('Нет готовой сборки. Запусти с --build.'); });
  const { server, close } = await openPublic({ origins: [origin], out, trustProxy: process.env.BAGYT_TRUST_PROXY === '1' });
  server.listen(Number(process.env.PORT ?? 8080), process.env.BAGYT_HOST ?? '127.0.0.1');
  await once(server, 'listening');
  console.log(`BAĞYT: ${origin}/ · слушает ${process.env.BAGYT_HOST ?? '127.0.0.1'}:${server.address().port} · данные ${dataFile()}`);
  const stop = () => close().then(() => process.exit(0));
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
