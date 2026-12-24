import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, copies, restore } from '../scripts/laptop.mjs';
import { createPanel } from '../server/laptop/panel.mjs';
import { openSchool } from '../server/school/store.mjs';

test('a copy is whole, comes back, and a wrong file changes nothing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bagyt-laptop-')), file = join(dir, 'school.sqlite'), folder = join(dir, 'backups');
  try {
    assert.equal(backup(file, folder), null);
    let store = openSchool(file); await store.register({ role: 'student', login: 'aida', name: 'Аида', password: 'password-1' });
    const copy = backup(file, folder, new Date('2026-12-24T10:00:00Z')); assert.equal(statSync(copy).mode & 0o777, 0o600);
    await store.register({ role: 'student', login: 'bek', name: 'Бек', password: 'password-1' }); store.close();
    writeFileSync(join(dir, 'junk'), 'junk'); assert.throws(() => restore(join(dir, 'junk'), file), /ничего не изменено/);
    store = openSchool(file); await store.login({ login: 'bek', password: 'password-1' }); store.close();
    const before = restore(copy, file); assert.equal(readdirSync(folder).length, 2);
    store = openSchool(file); await store.login({ login: 'aida', password: 'password-1' }); await assert.rejects(async () => store.login({ login: 'bek', password: 'password-1' })); store.close();
    restore(before, file); store = openSchool(file); await store.login({ login: 'bek', password: 'password-1' }); store.close();
    for (let day = 1; day < 25; day++) backup(file, folder, new Date(Date.UTC(2027, 0, day)));
    assert.equal(copies(folder).length, 14); assert.match(copies(folder)[0], /20270124/);
  } finally { rmSync(dir, { recursive: true }); }
});

test('only this computer sees the page of the server and presses its buttons', async () => {
  const done = [], panel = createPanel({ host: '127.0.0.1:1', assets: '/nowhere', picture: '/nowhere', state: async () => ({ phone: 'https://laptop.example:8443/app/' }), actions: { stop: () => { done.push('stop'); } } });
  const server = createServer((req, res) => panel(req, res, () => { res.statusCode = 404; res.end(); })); await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  const ask = (path, headers = {}, method = 'GET') => new Promise((resolve, reject) => { const r = request({ port: server.address().port, host: '127.0.0.1', path, method, headers: { host: '127.0.0.1:1', ...headers } }, res => { let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, body })); }); r.on('error', reject); r.end(); });
  try {
    assert.match((await ask('/laptop')).body, /BAĞYT на/); assert.equal(JSON.parse((await ask('/laptop/state')).body).code.length > 20, true);
    assert.equal((await ask('/laptop', { host: 'laptop.example:8443' })).status, 404); assert.equal((await ask('/laptop', { 'x-forwarded-for': '100.64.0.2' })).status, 404); assert.equal((await ask('/app/')).status, 404);
    for (const headers of [{}, { origin: 'https://evil.example' }]) assert.equal((await ask('/laptop/stop', headers, 'POST')).status, 403);
    assert.equal((await ask('/laptop/constructor', { origin: 'http://127.0.0.1:1' }, 'POST')).status, 403); assert.deepEqual(done, []);
    assert.equal((await ask('/laptop/stop', { origin: 'http://127.0.0.1:1' }, 'POST')).status, 200); assert.deepEqual(done, ['stop']);
  } finally { server.close(); server.closeAllConnections(); }
});
