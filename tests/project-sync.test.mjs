import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { openSchool } from '../server/school/store.mjs';
import { schoolMiddleware } from '../server/school/api.mjs';
import { call } from '../packages/workspace/src/school-sync.mjs';
import { createProjectSync } from '../packages/workspace/src/project-sync.mjs';

const A = 'project:3d41d216-e6fe-43f3-8c43-0b24f76ee127', LEGACY = 'bagyt-spatial-v1';
const doc = (title, note = '') => JSON.stringify({ title, note });
/** The same promises as the IndexedDB shelf: a write needs the stamp it has seen. */
function shelf() {
  const rows = new Map(); let n = 0;
  const put = (slot, text, trashed = false) => { const stamp = 's' + ++n; rows.set(slot, { stamp, trashed, text }); return stamp; };
  return { rows, put, titles: () => [...rows.values()].filter(r => !r.trashed).map(r => JSON.parse(r.text).title).sort(),
    heads: async () => [...rows].map(([slot, { stamp, trashed }]) => ({ slot, stamp, trashed })), read: async slot => ({ ...rows.get(slot) }),
    write: async (slot, expected, text, trashed) => { if ((rows.get(slot)?.stamp ?? null) !== expected) throw new DOMException('changed', 'VersionError'); return put(slot, text, trashed); },
    copy: async text => { const slot = 'project:' + crypto.randomUUID(), data = JSON.parse(text); put(slot, JSON.stringify({ ...data, title: data.title + ' · копия' })); return slot; } };
}
async function setup() {
  const store = openSchool(':memory:'), handle = schoolMiddleware(store);
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port; let cookie = '';
  const net = { before: null }, request = (method, path, body) => call(method, path, body, async (url, init) => {
    await net.before?.(method, path);
    const response = await fetch(base + url, { ...init, headers: { ...init.headers, cookie } }), set = response.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]; return response;
  });
  await request('POST', '/api/register', { role: 'student', login: 'aida', name: 'Аида', password: 'password-1' });
  const device = (busy) => { const data = new Map(), local = shelf(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
    return { local, data, run: createProjectSync({ storage, shelf: local, request, login: 'aida', busy }).run }; };
  return { device, net, request, close: () => { server.close(); server.closeAllConnections(); store.close(); } };
}
const quiet = { pulled: [], waiting: [], refused: [] };

test('a project, its next version and the bin travel between devices', async () => {
  const s = await setup(); try {
    const home = s.device(), phone = s.device();
    home.local.put(A, doc('Линия')); assert.deepEqual(await home.run(), quiet);
    assert.deepEqual((await phone.run()).pulled, [A]); assert.deepEqual(phone.local.titles(), ['Линия']);
    phone.local.put(A, doc('Линия 50')); await phone.run(); await home.run(); assert.deepEqual(home.local.titles(), ['Линия 50']);
    home.local.put(A, doc('Линия 50'), true); await home.run(); await phone.run(); assert.deepEqual(phone.local.titles(), []); assert.equal(phone.local.rows.get(A).trashed, true);
    assert.deepEqual(await home.run(), quiet); assert.deepEqual(await phone.run(), quiet);
  } finally { s.close(); }
});
test('two different edits both survive and the devices agree afterwards', async () => {
  const s = await setup(); try {
    const home = s.device(), phone = s.device();
    home.local.put(A, doc('Линия')); await home.run(); await phone.run();
    home.local.put(A, doc('Дома')); phone.local.put(A, doc('В школе'));
    await home.run(); await phone.run(); await home.run();
    assert.deepEqual(home.local.titles(), ['В школе · копия', 'Дома']); assert.deepEqual(phone.local.titles(), home.local.titles());
    assert.equal(JSON.parse(phone.local.rows.get(A).text).title, 'Дома');
    assert.deepEqual(await home.run(), quiet); assert.deepEqual(await phone.run(), quiet);
  } finally { s.close(); }
});
test('first projects of two devices share a historical slot and are both kept', async () => {
  const s = await setup(); try {
    const home = s.device(), phone = s.device();
    home.local.put(LEGACY, doc('Комната')); phone.local.put(LEGACY, doc('Дорога')); await home.run(); await phone.run(); await home.run();
    assert.deepEqual(home.local.titles(), ['Дорога · копия', 'Комната']); assert.deepEqual(phone.local.titles(), home.local.titles());
  } finally { s.close(); }
});
test('an edited project is never replaced by a removal from another device', async () => {
  const s = await setup(); try {
    const home = s.device(), phone = s.device();
    home.local.put(A, doc('Линия')); await home.run(); await phone.run();
    home.local.put(A, doc('Линия'), true); phone.local.put(A, doc('Линия, важная правка')); await home.run(); await phone.run(); await home.run();
    assert.deepEqual(phone.local.titles(), ['Линия, важная правка · копия']); assert.deepEqual(home.local.titles(), phone.local.titles());
  } finally { s.close(); }
});
test('a project that is being edited waits, and an edit made during the exchange is not lost', async () => {
  const s = await setup(); try {
    let busy = true; const home = s.device(), phone = s.device(() => busy);
    home.local.put(A, doc('1')); await home.run(); busy = false; await phone.run(); busy = true;
    home.local.put(A, doc('2')); await home.run();
    assert.deepEqual((await phone.run()).waiting, [A]); assert.deepEqual(phone.local.titles(), ['1']);
    busy = false; s.net.before = (method, path) => { if (method === 'GET' && path.endsWith(A)) { s.net.before = null; phone.local.put(A, doc('правка')); } };
    assert.deepEqual((await phone.run()).waiting, [A]); assert.deepEqual(phone.local.titles(), ['правка']);
    await phone.run(); assert.deepEqual(phone.local.titles(), ['2', 'правка · копия']);
  } finally { s.close(); }
});
test('one project the account cannot take does not stop the others', async () => {
  const s = await setup(); try {
    const home = s.device();
    home.local.put(A, doc('Большой', 'x'.repeat(1024 * 1024))); home.local.put(LEGACY, doc('Обычный'));
    assert.deepEqual((await home.run()).refused, [{ slot: A, reason: 'size' }]);
    assert.deepEqual((await s.request('GET', '/api/projects')).projects.map(p => p.slot), [LEGACY]);
    s.net.before = () => { throw new TypeError('offline'); }; await assert.rejects(home.run(), { reason: 'network' });
  } finally { s.close(); }
});
