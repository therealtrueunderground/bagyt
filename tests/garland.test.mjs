import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { LAMPS, ENOUGH, honest, reaches, review, search, useful } from '../packages/workspace/src/garland.mjs';
import { garlandPhone, garlandScreen } from '../server/together/garland/http.mjs';
import { localFolder } from '../server/together/garland/folder.mjs';
import { createGarland, limits } from '../server/together/garland/room.mjs';
import { openTunnel, published } from '../server/together/tunnel.mjs';
import { EventEmitter } from 'node:events';

/** Always measures in the middle of what is still open. */
const halves = burnt => { const path = []; for (;;) { const { from, to } = search(burnt, path); if (from === to) return path; path.push(from + Math.floor((to - from + 1) / 2) - 1); } };

test('halving finds any burnt lamp in four measurements', () => {
  for (let burnt = 1; burnt <= LAMPS; burnt++) { const path = halves(burnt); assert.equal(path.length, ENOUGH, String(burnt)); assert.deepEqual(search(burnt, path), { from: burnt, to: burnt }); assert(honest(burnt, path)); assert.equal(review(path), 'halves'); }
  assert.equal(reaches(5, 4), true); assert.equal(reaches(5, 5), false); assert.equal(reaches(5, 6), false);
  assert.equal(review([1, 2, 3, 4, 5]), 'steps'); assert.equal(review([5, 4]), 'luck'); assert.equal(review([1, 2, 3, 4]), 'luck', 'four in a row is not halving'); assert.equal(review([8, 12, 11, 10]), 'luck');
});
test('a path is honest only when every step taught something and the last one gave the answer', () => {
  assert(honest(5, [5, 4])); assert(honest(3, [1, 2, 3])); assert(!honest(3, [1, 2]), 'not found yet'); assert(!honest(5, [8, 9, 4]), 'the ninth was known after the eighth');
  assert(!honest(5, [5, 4, 4])); for (const bad of [null, {}, [], '54', [5, '4'], [0], [17], Array(16).fill(1)]) assert(!honest(5, bad)); assert(useful({ from: 1, to: 16 }, 15)); assert(!useful({ from: 1, to: 16 }, 16), 'the end of a dark garland is dark for sure');
});
const setup = (random = () => .5) => { let time = 0; const room = createGarland({ now: () => time, random }); return { room, wait: ms => { time += ms; } }; };
test('people gather, repair, shine and answer', () => {
  const { room, wait } = setup(), ids = Array.from({ length: 10 }, () => room.join().id), { burnt } = room.phone(ids[0]); assert(burnt > 1 && burnt < LAMPS);
  assert.throws(() => room.solve(ids[0], halves(burnt)), { reason: 'early' }); room.to('work'); assert.equal(room.screen().left, limits.minute); wait(20000); assert.equal(room.phone(ids[1]).left, 40000);
  assert.throws(() => room.solve(ids[0], [1]), { reason: 'path' }); assert.throws(() => room.solve('x', [1]), { reason: 'unknown' });
  const seen = []; for (const id of ids) { room.solve(id, halves(burnt)); seen.push(room.screen().lit); } assert.deepEqual(seen.slice(0, 7), [2, 5, 7, 9, 11, 14, 16]); assert.equal(seen.at(-1), 16); assert.equal(room.screen().solved, 10); assert.deepEqual(room.screen().latest[0], { number: 10, count: 4 });
  room.solve(ids[0], [1]); assert.equal(room.screen().solved, 10, 'a repeated answer changes nothing');
  assert.throws(() => room.feel(ids[0], 'more'), { reason: 'early' }); room.to('ask'); room.feel(ids[0], 'more'); room.feel(ids[1], 'no'); room.feel(ids[0], 'fine'); assert.throws(() => room.feel(ids[2], 'great'), { reason: 'feel' }); assert.deepEqual(room.screen().feels, { more: 0, fine: 1, no: 1 });
  room.again(); assert.deepEqual({ ...room.phone(ids[0]), burnt: 0 }, { round: 2, stage: 'join', left: null, number: 1, burnt: 0, solved: false, feel: null }); assert.equal(room.screen().people, 10); assert.equal(room.screen().lit, 0);
});
test('late guests never put the light out, the end of the minute lights everything', () => {
  const { room, wait } = setup(), a = room.join().id; room.to('work'); room.solve(a, halves(room.phone(a).burnt)); assert.equal(room.screen().lit, 16);
  for (let i = 0; i < 9; i++) room.join(); assert.equal(room.screen().lit, 16); wait(limits.minute + 1); assert.equal(room.screen().left, 0);
  const other = setup(); other.room.join(); other.room.to('work'); other.room.to('light'); assert.equal(other.room.screen().lit, 16); assert.throws(() => other.room.to('party'), { reason: 'stage' });
  while (room.screen().people < limits.people) room.join(); assert.throws(() => room.join(), { reason: 'full' });
});
test('the network gets one page; the screen and the deck answer only here', async () => {
  const base = await mkdtemp(join(tmpdir(), 'garland-')); await mkdir(join(base, 'deck')); await writeFile(join(base, 'deck/index.html'), 'deck'); await writeFile(join(base, 'deck/film.mp4'), '0123456789'); await writeFile(join(base, 'secret.html'), 'secret'); await symlink(join(base, 'secret.html'), join(base, 'deck/link.html')); await writeFile(join(base, 'deck/.env'), 'x');
  const room = createGarland(), deck = localFolder(join(base, 'deck'), '/show'), screen = garlandScreen(room, () => ['http://192.168.1.5:4191/']);
  const servers = [createServer(garlandPhone(room)), createServer((q, s) => screen(q, s, () => deck(q, s, () => { s.writeHead(404); s.end(); })))]; for (const s of servers) await new Promise(done => s.listen(0, '127.0.0.1', done)); const [phone, inner] = servers.map(s => `http://127.0.0.1:${s.address().port}`);
  try {
    const say = (url, value, head = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...head }, body: JSON.stringify(value) });
    assert.equal((await fetch(phone + '/')).status, 200); for (const path of ['/garland/', '/screen.js', '/show/', '/stage', '/dark.webp', '/../package.json', '/.env']) assert.equal((await fetch(phone + path)).status, 404, path);
    const { id } = await (await say(phone + '/join', {})).json(); assert.equal((await (await fetch(phone + '/state?id=' + id)).json()).number, 1); assert.equal((await fetch(phone + '/state?id=nobody')).status, 404); assert.equal((await say(phone + '/solved', { id, path: [1] })).status, 409); assert.equal((await say(phone + '/stage', { to: 'work' })).status, 404, 'a phone does not run the show');
    assert.equal((await say(inner + '/garland/stage', { to: 'work' })).status, 403, 'no origin'); assert.equal((await say(inner + '/garland/stage', { to: 'work' }, { origin: 'http://evil.example' })).status, 403); assert.equal((await say(inner + '/garland/stage', { to: 'work' }, { origin: inner })).status, 200); assert.equal((await say(phone + '/solved', { id, path: [1] })).status, 400);
    assert.equal(await (await fetch(inner + '/show/')).text(), 'deck'); const part = await fetch(inner + '/show/film.mp4', { headers: { range: 'bytes=2-5' } }); assert.equal(part.status, 206); assert.equal(await part.text(), '2345'); assert.equal(part.headers.get('content-range'), 'bytes 2-5/10'); assert.equal((await fetch(inner + '/show/film.mp4', { headers: { range: 'bytes=99-' } })).status, 416);
    for (const path of ['/show/link.html', '/show/.env', '/show/%2e%2e/secret.html', '/show/none.html', '/show/film.exe']) assert.equal((await fetch(inner + path)).status, 404, path);
  } finally { for (const s of servers) { s.closeAllConnections(); s.close(); } }
});

test('an outside address is shown only when phones can open it, and goes away with the program', async () => {
  const made = [], seen = [], said = []; let ready = false;
  const start = () => { const child = Object.assign(new EventEmitter(), { stderr: new EventEmitter(), killed: null, kill(signal) { child.killed = signal; } }); made.push(child); return child; };
  const soon = async test => { for (let i = 0; i < 200 && !test(); i++) await new Promise(done => setTimeout(done, 5)); assert(test()); };
  const tunnel = openTunnel({ port: 1, changed: address => seen.push(address), say: text => said.push(text), start, known: async () => ready, every: 5, patience: 20 });
  made[0].stderr.emit('data', 'INF |  https://first-lamp.trycloudflare.com  |'); await soon(() => said.length === 1); assert.equal(tunnel.address, null, 'the name exists, phones cannot open it yet'); assert.match(said[0], /Не перезапускай/);
  ready = true; await soon(() => tunnel.address); assert.deepEqual(seen, ['https://first-lamp.trycloudflare.com/']);
  // The connection breaks: the old address leaves the screen, a new one takes its place.
  ready = false; made[0].emit('exit'); assert.equal(tunnel.address, null); await soon(() => made.length === 2); made[1].stderr.emit('data', 'https://second-lamp.trycloudflare.com'); ready = true; await soon(() => tunnel.address === 'https://second-lamp.trycloudflare.com/');
  tunnel.stop(); assert.equal(made[1].killed, 'SIGKILL'); made[1].emit('exit'); await new Promise(done => setTimeout(done, 25)); assert.equal(made.length, 2, 'nothing starts after the end');
  const book = answers => async url => ({ json: async () => url.includes('google') ? answers[1] : answers[0] }), yes = { Status: 0, Answer: [{ data: '104.16.230.132' }] }, no = { Status: 3 };
  assert.equal(await published('a.b', book([yes, yes])), true); assert.equal(await published('a.b', book([yes, no])), false, 'half of the phones would see an error'); assert.equal(await published('a.b', book([no, no])), false);
  assert.equal(await published('a.b', async url => { if (url.includes('google')) throw new Error('closed'); return { json: async () => yes }; }), true, 'one of the books may be closed in this network');
});
