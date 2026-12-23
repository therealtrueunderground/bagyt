import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoom, limits } from '../server/together/room.mjs';
import { qr } from '../server/together/qr.mjs';

const setup = () => { let time = 0; const timers = []; const room = createRoom({ now: () => time, later: (f, ms) => { timers.push([time + ms, f]); return 0; } });
  return { room, wait: ms => { time += ms; for (const [at, f] of timers.splice(0)) if (at <= time) f(); else timers.push([at, f]); } }; };

test('one run is on the screen, one waits, the others see theirs at once', () => {
  const { room, wait } = setup(), [a, b, c] = [room.join().id, room.join().id, room.join().id];
  room.attempt(a, 80); room.attempt(b, 50); room.attempt(c, 30);
  assert.deepEqual([a, b, c].map(id => room.phone(id).place), ['screen', 'next', 'own']);
  assert.equal(room.phone(a).last, null, 'the phone does not spoil the run'); assert.equal(room.phone(c).last.right, 5);
  assert.deepEqual(room.screen().solved, [], 'nor does the screen'); assert.deepEqual(room.screen().tries.map(row => row.threshold), [30]);
  const first = room.screen().running; assert.equal(first.threshold, 80); room.finish('other'); assert.equal(room.screen().running.key, first.key);
  room.finish(first.key); assert.equal(room.phone(a).last.hint, 'high'); assert.equal(room.screen().running.threshold, 50);
  room.finish(room.screen().running.key); assert.deepEqual(room.screen().solved.map(n => n.ru), ['Реле']); assert.equal(room.screen().running, null);
  wait(1000); room.attempt(a, 55); assert.equal(room.phone(a).place, 'screen'); wait(limits.show); assert.equal(room.phone(a).solved, true, 'a closed screen holds nobody');
  assert.deepEqual(room.screen().tries, [{ threshold: 30, count: 1, right: false }, { threshold: 50, count: 1, right: true }, { threshold: 55, count: 1, right: true }, { threshold: 80, count: 1, right: false }]);
});
test('wrong values, impatient taps and strangers are refused; a new round keeps the people', () => {
  const { room, wait } = setup(), { id } = room.join();
  for (const bad of [19, 81, 42, 50.5, '50', null, NaN]) assert.throws(() => room.attempt(id, bad), { reason: 'threshold' });
  assert.throws(() => room.attempt('x', 50), { reason: 'unknown' });
  room.attempt(id, 20); assert.throws(() => room.attempt(id, 50), { reason: 'wait' });
  room.finish(room.screen().running.key); assert.throws(() => room.attempt(id, 50), { reason: 'wait' }); wait(limits.pause); room.attempt(id, 50);
  room.again(); assert.deepEqual({ ...room.phone(id), name: 0 }, { round: 2, name: 0, solved: false, count: 0, place: 'own', last: null }); assert.deepEqual(room.screen().tries, []);
  while (room.screen().people < limits.people) room.join(); assert.throws(() => room.join(), { reason: 'full' });
});
test('the code has the size of its version and refuses what does not fit', () => {
  assert.equal(qr('http://10.0.0.2').length, 25); assert.equal(qr('http://192.168.100.100:65535/').length, 29); assert.equal(qr('HELLO').length, 21);
  assert.equal(qr('https://four-words-from-tunnel.trycloudflare.com/').length, 33); assert.equal(qr('x'.repeat(84)).length, 37); assert.equal(qr('x'.repeat(106)).length, 41);
  assert.throws(() => qr('x'.repeat(107)), RangeError);
});
