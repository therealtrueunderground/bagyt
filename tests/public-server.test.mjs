import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { dataFile, publicOrigin, staticFiles } from '../scripts/serve.mjs';

test('only finished files are served, with safe headers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bagyt-public-')), out = join(dir, 'out');
  mkdirSync(join(out, 'app', 'assets'), { recursive: true });
  writeFileSync(join(out, 'index.html'), 'site'); writeFileSync(join(out, 'app', 'index.html'), 'web'); writeFileSync(join(out, 'app', 'assets', 'a-12345678.js'), '0123456789');
  writeFileSync(join(out, '.env'), 'secret'); writeFileSync(join(dir, 'secret.txt'), 'secret'); symlinkSync(join(dir, 'secret.txt'), join(out, 'link.txt'));
  const server = createServer(staticFiles(out)); await new Promise(done => server.listen(0, '127.0.0.1', done));
  // node:http keeps the path exactly as written; fetch would tidy it up first.
  const ask = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => request({ port: server.address().port, host: '127.0.0.1', path, headers, method }, res => { let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body })); }).on('error', reject).end());
  try {
    assert.equal((await ask('/')).body, 'site'); assert.equal((await ask('/app/?lang=kk')).body, 'web'); assert.equal((await ask('/app')).headers.location, '/app/');
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/.env', '/link.txt', '/app', '/nothing', '/%00', '/%E0%A4%A', '//', '//x', '/\\\\x', '*']) assert(!(await ask(path)).body.includes('secret'), path);
    assert.equal((await ask('/link.txt')).status, 404); assert.equal((await ask('/app/assets/')).status, 404);
    const asset = await ask('/app/assets/a-12345678.js');
    assert.match(asset.headers['cache-control'], /immutable/); assert.match(asset.headers['content-type'], /javascript/); assert.match(asset.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal((await ask('/')).headers['cache-control'], 'no-cache');
    assert.equal((await ask('/', { 'if-none-match': (await ask('/')).headers.etag })).status, 304);
    const part = await ask('/app/assets/a-12345678.js', { range: 'bytes=2-4' }); assert.deepEqual([part.status, part.body], [206, '234']);
    assert.equal((await ask('/', {}, 'POST')).status, 405);
  } finally { server.close(); rmSync(dir, { recursive: true }); }
});

test('text travels packed when the browser can unpack it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bagyt-packed-')), text = 'const lesson = "Сабақ";\n'.repeat(400), file = join(dir, 'a.js');
  writeFileSync(file, text); writeFileSync(join(dir, 'small.js'), 'let a'); writeFileSync(join(dir, 'photo.jpg'), Buffer.alloc(4000, 7));
  const server = createServer(staticFiles(dir)); await new Promise(done => server.listen(0, '127.0.0.1', done));
  const ask = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => request({ port: server.address().port, host: '127.0.0.1', path, headers, method }, res => { const body = []; res.on('data', c => body.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(body) })); }).on('error', reject).end());
  try {
    const br = await ask('/a.js', { 'accept-encoding': 'gzip, deflate, br, zstd' }), gz = await ask('/a.js', { 'accept-encoding': 'gzip;q=0.8, br;q=0' }), plain = await ask('/a.js');
    assert.deepEqual([br.headers['content-encoding'], gz.headers['content-encoding'], plain.headers['content-encoding']], ['br', 'gzip', undefined]);
    assert.equal(brotliDecompressSync(br.body).toString(), text); assert.equal(gunzipSync(gz.body).toString(), text); assert.equal(plain.body.toString(), text);
    assert(br.body.length * 10 < plain.body.length); assert.equal(+br.headers['content-length'], br.body.length);
    assert.equal(new Set([br, gz, plain].map(x => x.headers.etag)).size, 3); for (const x of [br, gz, plain]) assert.equal(x.headers.vary, 'Accept-Encoding');
    assert.equal((await ask('/a.js', { 'accept-encoding': 'br', 'if-none-match': br.headers.etag })).status, 304);
    const head = await ask('/a.js', { 'accept-encoding': 'br' }, 'HEAD'); assert.equal(head.headers['content-length'], br.headers['content-length']); assert.equal(head.body.length, 0);
    // A piece of a file is always a piece of the original, and what does not shrink goes as it is.
    const part = await ask('/a.js', { 'accept-encoding': 'br', range: 'bytes=0-4' }); assert.deepEqual([part.status, part.headers['content-encoding'], part.body.toString()], [206, undefined, 'const']);
    for (const path of ['/small.js', '/photo.jpg']) assert.equal((await ask(path, { 'accept-encoding': 'br' })).headers['content-encoding'], undefined, path);
    writeFileSync(file, text + '// new'); assert(brotliDecompressSync((await ask('/a.js', { 'accept-encoding': 'br' })).body).toString().endsWith('// new'));
  } finally { server.close(); rmSync(dir, { recursive: true }); }
});

test('a public address must be encrypted', () => {
  assert.equal(publicOrigin('https://bagyt.example/x'), 'https://bagyt.example');
  assert.equal(publicOrigin('http://127.0.0.1:8080'), 'http://127.0.0.1:8080');
  for (const bad of [undefined, 'bagyt.example', 'http://bagyt.example', 'ftp://127.0.0.1']) assert.throws(() => publicOrigin(bad));
  assert.equal(dataFile({ BAGYT_DATA: '/x/y.sqlite' }), '/x/y.sqlite');
});
