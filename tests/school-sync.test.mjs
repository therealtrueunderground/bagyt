import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { openSchool } from '../server/school/store.mjs';
import { schoolMiddleware } from '../server/school/api.mjs';
import { accountKey, call, createSchool, mergeProgress } from '../packages/workspace/src/school-sync.mjs';
import { createLearningStore, learningKey } from '../packages/workspace/src/learning-model.mjs';
import { courses } from '../packages/workspace/src/learning-catalog.mjs';

const memory = () => { const data = new Map(); return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k) }; };
async function setup() {
  const store = openSchool(':memory:'), handle = schoolMiddleware(store);
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end('page'); }));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port;
  const device = () => {
    let cookie = ''; const storage = memory(), net = { on: true, before: null };
    const school = createSchool({ storage, request: (method, path, body) => call(method, path, body, async (url, init) => {
      if (!net.on) throw new TypeError('offline');
      await net.before?.(method, path);
      const response = await fetch(base + url, { ...init, headers: { ...init.headers, ...(cookie ? { cookie } : {}) } });
      const set = response.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      return response;
    }) });
    return { school, storage, net, lessons: () => createLearningStore(storage, courses) };
  };
  return { device, close: () => { server.close(); server.closeAllConnections(); store.close(); } };
}
const person = login => ({ role: 'student', login, name: login, password: 'password-1' });
const done = (device, lesson) => device.lessons().summary(lesson).done;

test('two devices answer apart and both answers survive', async () => {
  const s = await setup(); try {
    const home = s.device(), phone = s.device();
    home.lessons().attempt('gear-ratio', 'driven-speed', '60');
    assert.equal(home.school.guestWork(), true);
    assert.match(await home.school.register(person('aida'), true), /-/);
    await phone.school.login({ login: 'aida', password: 'password-1' }, false);
    assert.equal(done(phone, 'gear-ratio'), 1);
    home.net.on = phone.net.on = false;
    home.lessons().attempt('gear-ratio', 'gear-direction', 'opposite');
    phone.lessons().attempt('gear-ratio', 'gear-trade', 'slow-strong');
    assert.equal(await home.school.sync(), false); assert.equal(home.school.snapshot().sync, 'failed');
    home.net.on = phone.net.on = true;
    await home.school.sync(); await phone.school.sync(); await home.school.sync();
    assert.equal(done(home, 'gear-ratio'), 3); assert.equal(done(phone, 'gear-ratio'), 3);
    assert.equal(home.school.changed(), false); assert.equal(phone.school.changed(), false);
  } finally { s.close(); }
});

test('an answer given while a request is on its way is not lost', async () => {
  const s = await setup(); try {
    const a = s.device(); await a.school.register(person('bek'), false);
    a.lessons().attempt('gear-ratio', 'driven-speed', '60');
    a.net.before = method => { if (method === 'PUT') { a.net.before = null; a.lessons().attempt('gear-ratio', 'gear-direction', 'opposite'); } };
    await a.school.sync();
    assert.equal(done(a, 'gear-ratio'), 2); assert.equal(a.school.changed(), true);
    await a.school.sync(); assert.equal(a.school.changed(), false);
    const b = s.device(); await b.school.login({ login: 'bek', password: 'password-1' }, false);
    assert.equal(done(b, 'gear-ratio'), 2);
  } finally { s.close(); }
});

test('people sharing one browser never get each other\'s work', async () => {
  const s = await setup(); try {
    const pc = s.device();
    pc.lessons().attempt('gear-ratio', 'driven-speed', '60'); // a guest
    await pc.school.register(person('first'), false);
    assert.equal(done(pc, 'gear-ratio'), 0);
    pc.lessons().attempt('line-rate', 'bottleneck', 'sorter');
    assert.equal(await pc.school.leave(), true);
    assert.equal(done(pc, 'gear-ratio'), 1); assert.equal(done(pc, 'line-rate'), 0);
    await pc.school.register(person('second'), false);
    assert.equal(done(pc, 'line-rate'), 0); assert.equal(done(pc, 'gear-ratio'), 0);
    await pc.school.leave(); await pc.school.login({ login: 'first', password: 'password-1' }, false);
    assert.equal(done(pc, 'line-rate'), 1);
  } finally { s.close(); }
});

test('leaving without a connection asks first and keeps unsent answers for the next sign-in', async () => {
  const s = await setup(); try {
    const pc = s.device(); await pc.school.register(person('dana'), false);
    pc.lessons().attempt('gear-ratio', 'driven-speed', '60'); pc.net.on = false;
    assert.equal(await pc.school.leave(), false); assert.equal(pc.school.snapshot().user.login, 'dana');
    assert.equal(await pc.school.leave(true), true); assert.equal(done(pc, 'gear-ratio'), 0);
    pc.net.on = true; await pc.school.login({ login: 'dana', password: 'password-1' }, false);
    assert.equal(done(pc, 'gear-ratio'), 1);
    const other = s.device(); await other.school.login({ login: 'dana', password: 'password-1' }, false);
    assert.equal(done(other, 'gear-ratio'), 1);
  } finally { s.close(); }
});

test('unknown data and a missing service change nothing', async () => {
  const s = await setup(); try {
    const pc = s.device(); await pc.school.register(person('erlan'), false);
    const future = '{"version":9,"lessons":{}}'; pc.storage.setItem(learningKey, future);
    await pc.school.sync(); assert.equal(pc.storage.getItem(learningKey), future);
  } finally { s.close(); }
  const storage = memory(), school = createSchool({ storage, request: (m, p, b) => call(m, p, b, async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })) });
  await school.refresh();
  assert.equal(school.snapshot().phase, 'off'); assert.equal(storage.getItem(accountKey), null);
});

test('a solved task stays solved however long the other history is', () => {
  const row = (value, status) => ({ value, status });
  const local = { version: 1, lessons: { a: { tasks: { t: { draft: 'x', attempts: Array.from({ length: 20 }, (_, i) => row('l' + i, 'incorrect')) } } } } };
  const remote = { version: 1, lessons: { a: { tasks: { t: { draft: '', attempts: [row('60', 'correct')] } } }, b: { tasks: {} } } };
  const merged = mergeProgress('learning', local, remote), t = merged.lessons.a.tasks.t;
  assert.equal(t.attempts.length, 20); assert(t.attempts.some(a => a.status === 'correct')); assert(merged.lessons.b);
  const review = mergeProgress('review', { version: 1, items: { k: { due: 9, step: 2 } }, days: { 5: { reviewed: 1 } } }, { version: 1, items: { k: { due: 6, step: 0 }, z: { due: 1, step: 0 } }, days: { 5: { reviewed: 3, fault: { probes: [], tries: 1 } } } });
  assert.deepEqual([review.items.k.due, review.items.z.due, review.days[5].reviewed, review.days[5].fault.tries], [9, 1, 3, 1]);
});
