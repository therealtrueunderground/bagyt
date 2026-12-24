import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, request } from 'node:http';
import { openSchool } from '../server/school/store.mjs';
import { schoolMiddleware } from '../server/school/api.mjs';

async function school(options = {}) {
  let time = Date.parse('2026-12-22T09:00:00Z');
  const store = openSchool(':memory:', { now: () => time }), asked = [];
  const handle = schoolMiddleware(store, { key: () => 'sk-test', ask: async x => { asked.push(x); return 'Подсказка'; }, ...options });
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const base = 'http://127.0.0.1:' + server.address().port;
  const person = () => {
    let cookie = '';
    return async (method, path, data, headers = {}) => {
      const response = await fetch(base + path, { method, headers: { ...(method === 'GET' ? {} : { 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}), ...headers }, ...(method === 'GET' ? {} : { body: JSON.stringify(data ?? {}) }) });
      const set = response.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      return { status: response.status, set, ...await response.json() };
    };
  };
  return { person, asked, wait: ms => { time += ms; }, close: () => { server.close(); server.closeAllConnections(); store.close(); } };
}
const learning = (lessons, extra = {}) => JSON.stringify({ version: 1, lastLesson: null, lessons, ...extra });
const solved = value => ({ draft: value, attempts: [{ value, status: 'correct' }] });

test('a learner keeps progress across devices, and a stale device cannot overwrite it', async () => {
  const s = await school(); try {
    const home = s.person(), phone = s.person();
    const made = await home('POST', '/api/register', { role: 'student', login: 'Айгерім', name: 'Айгерім', password: 'длинный пароль' });
    assert.equal(made.status, 201); assert.match(made.recovery, /^\w{4}-\w{4}-\w{4}$/); assert.match(made.set, /HttpOnly; SameSite=Lax/);
    const body = learning({ 'gear-ratio': { tasks: { 'driven-speed': solved('60') } } });
    assert.equal((await home('PUT', '/api/progress', { kind: 'learning', base: 0, body })).rev, 1);
    assert.equal((await phone('POST', '/api/login', { login: 'айгерім', password: 'длинный пароль' })).user.name, 'Айгерім');
    assert.equal((await phone('GET', '/api/progress')).learning.body, body);
    const stale = await phone('PUT', '/api/progress', { kind: 'learning', base: 0, body: learning({}) });
    assert.deepEqual([stale.status, stale.error, stale.rev, stale.body], [409, 'conflict', 1, body]);
    for (const bad of ['{}', 'null', '{"version":2,"lessons":{}}', 'x']) assert.equal((await phone('PUT', '/api/progress', { kind: 'learning', base: 1, body: bad })).status, 400);
    await phone('POST', '/api/logout'); assert.equal((await phone('GET', '/api/progress')).status, 401);
    assert.equal((await home('GET', '/api/progress')).status, 200);
    s.wait(31 * 86400000); assert.equal((await home('GET', '/api/me')).user, null);
  } finally { s.close(); }
});

test('a teacher sees assigned lessons only, and nobody sees a class that is not theirs', async () => {
  const s = await school(); try {
    const teacher = s.person(), stranger = s.person(), pupil = s.person();
    for (const [who, login] of [[teacher, 'teacher'], [stranger, 'stranger']]) await who('POST', '/api/register', { role: 'teacher', login, name: login, password: 'password-1' });
    const room = await teacher('POST', '/api/classes', { name: '8 «Б»' });
    assert.match(room.code, /^[A-HJKMNP-Z2-9]{6}$/);
    assert.equal((await pupil('POST', '/api/register', { role: 'student', login: 'daniyar', name: 'Данияр', password: 'password-2', code: room.code.toLowerCase() })).classes[0].name, '8 «Б»');
    await teacher('POST', `/api/classes/${room.id}/assignments`, { lesson: 'gear-ratio', due: '2026-12-25' });
    assert.deepEqual((await pupil('GET', '/api/me')).assignments, [{ lesson: 'gear-ratio', due: '2026-12-25', class: '8 «Б»' }]);
    await pupil('PUT', '/api/progress', { kind: 'learning', base: 0, body: learning({ 'gear-ratio': { tasks: { 'driven-speed': solved('60') } }, 'reading-evidence': { tasks: { paraphrase: solved('личный ответ') } } }) });
    const view = await teacher('GET', '/api/classes/' + room.id);
    assert.deepEqual(view.students[0].work, { 'gear-ratio': { 'driven-speed': { tries: 1, solved: true, last: { value: '60', status: 'correct' } } } });
    assert(!JSON.stringify(view).includes('личный ответ'));
    const id = view.students[0].id;
    for (const who of [stranger, pupil]) for (const [method, path] of [['GET', ''], ['DELETE', ''], ['POST', '/assignments'], ['DELETE', '/assignments/gear-ratio'], ['DELETE', '/students/' + id], ['POST', `/students/${id}/password`]])
      assert.equal((await who(method, '/api/classes/' + room.id + path, { lesson: 'gear-ratio' })).status, 404, method + path);
    assert.equal((await pupil('POST', '/api/classes', { name: 'x' })).status, 403);
    const fresh = await teacher('POST', `/api/classes/${room.id}/students/${id}/password`);
    assert.equal((await pupil('GET', '/api/progress')).status, 401);
    assert.equal((await pupil('POST', '/api/login', { login: 'daniyar', password: fresh.password })).status, 200);
    await pupil('POST', '/api/leave', { class: room.id });
    assert.equal((await teacher('GET', '/api/classes/' + room.id)).students.length, 0);
    assert.equal((await teacher('POST', `/api/classes/${room.id}/students/${id}/password`)).status, 404);
  } finally { s.close(); }
});

test('foreign origins, guessed passwords and weak input are refused', async () => {
  const s = await school(); try {
    const a = s.person(), b = s.person();
    const made = await a('POST', '/api/register', { role: 'student', login: 'nurlan', name: 'Нурлан', password: 'password-3' });
    assert.equal((await b('POST', '/api/register', { role: 'student', login: 'NURLAN', name: 'x', password: 'password-3' })).error, 'taken');
    for (const bad of [{ login: 'ab' }, { login: 'a b c' }, { name: ' ' }, { password: 'short' }, { role: 'admin' }, { code: 'ZZZZZZ' }])
      assert((await b('POST', '/api/register', { role: 'student', login: 'fresh-one', name: 'x', password: 'password-3', ...bad })).status >= 400, JSON.stringify(bad));
    assert.equal((await a('POST', '/api/leave', {}, { origin: 'https://evil.example' })).error, 'origin');
    assert.equal((await a('POST', '/api/leave', {}, { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await b('POST', '/api/recover', { login: 'nurlan', recovery: 'AAAA-AAAA-AAAA', password: 'password-4' })).status, 401);
    assert.equal((await b('POST', '/api/recover', { login: 'nurlan', recovery: made.recovery.toLowerCase(), password: 'password-4' })).status, 200);
    assert.equal((await a('GET', '/api/progress')).status, 401);
    const statuses = []; for (let i = 0; i < 12; i++) statuses.push((await s.person()('POST', '/api/login', { login: 'nurlan', password: 'guess-' + i })).status);
    assert.deepEqual([statuses[0], statuses[9], statuses[10]], [401, 401, 429]);
    assert.equal((await b('DELETE', '/api/me', { password: 'wrong-one' })).status, 401);
    assert.equal((await b('DELETE', '/api/me', { password: 'password-4' })).status, 200);
    assert.equal((await b('POST', '/api/register', { role: 'student', login: 'nurlan', name: 'x', password: 'password-3' })).status, 201);
  } finally { s.close(); }
});

test('the paid helper needs an account and stops at the daily limit', async () => {
  const s = await school({ ai: { perUser: 2, total: 3 } }); try {
    const a = s.person(), b = s.person();
    assert.equal((await a('POST', '/__bagyt/ai/ask', {})).status, 401);
    assert.equal((await a('POST', '/__bagyt/ai/status', {})).configured, false);
    for (const [who, login] of [[a, 'one'], [b, 'two']]) await who('POST', '/api/register', { role: 'student', login, name: login, password: 'password-5' });
    assert.equal((await a('POST', '/__bagyt/ai/status', {})).configured, true);
    assert.deepEqual([(await a('POST', '/__bagyt/ai/ask', {})).text, (await a('POST', '/__bagyt/ai/ask', {})).status, (await a('POST', '/__bagyt/ai/ask', {})).status], ['Подсказка', 200, 429]);
    assert.deepEqual([(await b('POST', '/__bagyt/ai/ask', {})).status, (await b('POST', '/__bagyt/ai/ask', {})).status], [200, 429]);
    assert.equal(s.asked.length, 3);
  } finally { s.close(); }
});

test('odd request lines do not stop the server', async () => {
  const store = openSchool(':memory:'), handle = schoolMiddleware(store);
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const ask = path => new Promise((resolve, reject) => request({ port: server.address().port, host: '127.0.0.1', path }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); }).on('error', reject).end());
  try {
    for (const path of ['//', '//evil', '*', 'http://[bad', '/%']) assert.equal(await ask(path), 404, path);
    assert.equal(await ask('/api/me'), 200);
  } finally { server.close(); store.close(); }
});

test('a public server marks the cookie secure and answers only on its own address', async () => {
  const s = await school({ origins: ['https://bagyt.example'] }); try {
    assert.equal((await s.person()('GET', '/api/me')).status, 403);
  } finally { s.close(); }
});

test('one server on two addresses: the cookie is secure only on the encrypted one', async () => {
  const origins = ['https://laptop.example:8443'], store = openSchool(':memory:'), handle = schoolMiddleware(store, { origins }), server = createServer((req, res) => handle(req, res, () => res.end()));
  await new Promise(done => server.listen(0, '127.0.0.1', done)); const port = server.address().port; origins.push('http://127.0.0.1:' + port);
  const post = (host, path, data) => new Promise((resolve, reject) => { const ask = request({ port, host: '127.0.0.1', path, method: 'POST', headers: { host, 'content-type': 'application/json' } }, res => { res.resume(); res.on('end', () => resolve({ status: res.statusCode, cookie: res.headers['set-cookie']?.[0] ?? '' })); }); ask.on('error', reject); ask.end(JSON.stringify(data)); });
  try {
    const here = await post('127.0.0.1:' + port, '/api/register', { role: 'student', login: 'aida', name: 'Аида', password: 'password-1' }), phone = await post('laptop.example:8443', '/api/login', { login: 'aida', password: 'password-1' });
    assert.equal(here.status, 201); assert.match(here.cookie, /^bagyt-school=/); assert(!here.cookie.includes('Secure'));
    assert.equal(phone.status, 200); assert.match(phone.cookie, /^__Host-bagyt-school=.*; Secure$/);
    assert.equal((await post('other.example', '/api/login', { login: 'aida', password: 'password-1' })).status, 403);
  } finally { server.close(); server.closeAllConnections(); store.close(); }
});

test('laboratory projects follow the learner, keep both sides of a conflict and stay private', async () => {
  const s = await school(); try {
    const home = s.person(), phone = s.person(), other = s.person(), teacher = s.person();
    await teacher('POST', '/api/register', { role: 'teacher', login: 'teacher', name: 'Учитель', password: 'password-1' });
    const room = await teacher('POST', '/api/classes', { name: '8 Б' });
    await home('POST', '/api/register', { role: 'student', login: 'aida', name: 'Аида', password: 'password-1', code: room.code });
    await phone('POST', '/api/login', { login: 'aida', password: 'password-1' });
    await other('POST', '/api/register', { role: 'student', login: 'bek', name: 'Бек', password: 'password-1' });
    const path = '/api/projects/project:3d41d216-e6fe-43f3-8c43-0b24f76ee127', first = JSON.stringify({ v: 2, title: 'Линия' }), second = JSON.stringify({ v: 2, title: 'Линия, порог 50' });
    assert.equal((await home('PUT', path, { base: 0, trashed: false, body: first })).rev, 1);
    assert.deepEqual((await phone('GET', '/api/projects')).projects.map(p => [p.slot, p.rev, p.trashed]), [['project:3d41d216-e6fe-43f3-8c43-0b24f76ee127', 1, false]]);
    assert.equal((await phone('GET', path)).body, first);
    assert.equal((await phone('PUT', path, { base: 1, trashed: true, body: second })).rev, 2);
    const stale = await home('PUT', path, { base: 1, trashed: false, body: first });
    assert.deepEqual([stale.status, stale.error, stale.rev, stale.trashed, stale.body], [409, 'conflict', 2, true, second]);
    assert.equal((await other('GET', path)).status, 404); assert.deepEqual((await other('GET', '/api/projects')).projects, []);
    assert.equal((await teacher('GET', path)).status, 404); assert.doesNotMatch(JSON.stringify(await teacher('GET', '/api/classes/' + room.id)), /Линия/);
    for (const bad of [{ base: 2, trashed: false, body: 'x' }, { base: 2, trashed: false, body: '[]' }, { base: 2, trashed: 1, body: first }, { base: -1, trashed: false, body: first }, { base: 2, trashed: false, body: '{}' }]) assert.equal((await home('PUT', path, bad)).status, 400);
    assert.equal((await home('PUT', '/api/projects/other', { base: 0, trashed: false, body: first })).status, 400);
    assert.equal((await home('PUT', path, { base: 2, trashed: false, body: JSON.stringify({ title: 'x'.repeat(1024 * 1024) }) })).status, 413);
    await home('DELETE', '/api/me', { password: 'password-1' });
    assert.equal((await phone('GET', '/api/projects')).status, 401);
  } finally { s.close(); }
});
