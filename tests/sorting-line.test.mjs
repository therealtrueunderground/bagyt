import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { BIG, QUEUE, verdict } from '../packages/workspace/src/home-puzzles.ts';
import { LANDED, STILL, impacts, poseAt, sensedAt, turnedAt } from '../packages/workspace/src/sorting-line-motion.ts';
import { PLATE, TRAY, pictures, sideOf, solids, thresholds, waysFor } from '../packages/workspace/src/sorting-line-shape.ts';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axes = ([x, y, z, w]) => [
  [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
  [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
  [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
];
const solid = (at, half, q) => ({ at, half, axes: axes(q) });
/** How deep two boxes sit in each other, in metres. Zero or less means they are apart (separating axis theorem). */
function depth(a, b) {
  const gap = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
  if (dot(gap, gap) > (Math.hypot(...a.half) + Math.hypot(...b.half)) ** 2) return -1;
  let least = Infinity;
  const tryAxis = axis => {
    const length = Math.hypot(...axis);
    if (length < 1e-6) return;
    const reach = body => body.axes.reduce((sum, u, i) => sum + Math.abs(dot(u, axis)) * body.half[i], 0);
    least = Math.min(least, (reach(a) + reach(b) - Math.abs(dot(gap, axis))) / length);
  };
  for (const u of a.axes) { tryAxis(u); for (const v of b.axes) tryAxis(cross(u, v)); }
  for (const v of b.axes) tryAxis(v);
  return least;
}
const parts = solids().map(part => solid(part.at, part.size.map(n => n / 2), [Math.sin(part.tilt / 2), 0, 0, Math.cos(part.tilt / 2)]));
parts.push(solid([0, -1, 0], [30, 1, 30], [0, 0, 0, 1]));
const boxAt = (ways, i, time) => {
  const p = poseAt(ways, i, time);
  return p && solid([p.x, p.y, p.z], Array(3).fill(sideOf(QUEUE[i]) / 2), [p.qx, p.qy, p.qz, p.qw]);
};

test('no box ever passes through another box or a part of the line', () => {
  let worst = { by: 0 }, looked = 0;
  for (const ways of pictures) for (let time = 0; time <= STILL; time += 1 / 60) {
    const now = QUEUE.map((_, i) => boxAt(ways, i, time)).map((body, i) => ({ body, i })).filter(x => x.body);
    now.forEach(({ body, i }, n) => {
      for (const other of now.slice(n + 1)) { const by = depth(body, other.body); looked++; if (by > worst.by) worst = { by, ways, time, what: `${QUEUE[i]} и ${QUEUE[other.i]}` }; }
      parts.forEach((part, k) => { const by = depth(body, part); looked++; if (by > worst.by) worst = { by, ways, time, what: `${QUEUE[i]} и часть ${k}` }; });
    });
  }
  assert.ok(looked > 100000);
  assert.ok(worst.by < .008, `зашли на ${(worst.by * 1000).toFixed(1)} мм: ${JSON.stringify(worst)}`);
});

test('every box ends in the tray the sensor chose, and a dead sorter drops them on the floor', () => {
  for (const ways of pictures) QUEUE.forEach((cm, i) => {
    const p = poseAt(ways, i, STILL), bottom = p.y - sideOf(cm) / 2;
    if (ways[i] === 'C') { assert.ok(p.x > 2.9 && p.x < 6.5 && Math.abs(p.z) < 2.6, `${ways} ${cm}: ${JSON.stringify(p)}`); return; }
    const side = ways[i] === 'A' ? -1 : 1;
    // Six boxes overfill one tray, so the last one may stay on the slide of its own side.
    assert.ok(Math.abs(p.x - TRAY.x) < TRAY.width / 2 && p.z * side > PLATE.depth / 2 && p.z * side < TRAY.z + TRAY.depth / 2, `${ways} ${cm} мимо лотка: ${JSON.stringify(p)}`);
    if (waysFor(50) === ways) assert.ok(Math.abs(p.z - side * TRAY.z) < TRAY.depth / 2 && bottom < .9, `${ways} ${cm} не в лотке`);
  });
});

test('boxes come to rest and the result waits for the last one', () => {
  for (const ways of pictures) QUEUE.forEach((_, i) => {
    const a = poseAt(ways, i, STILL), b = poseAt(ways, i, STILL + 5);
    assert.deepEqual(a, b, `${ways} ${QUEUE[i]} ещё движется`);
  });
  QUEUE.forEach((_, i) => assert.ok(sensedAt(i) < turnedAt(i) && turnedAt(i) < LANDED));
  assert.ok(LANDED < 9.5, 'на сцене запуск должен укладываться в девять секунд');
});

test('the picture follows the same rule as the verdict', () => {
  for (const threshold of thresholds) {
    const ways = waysFor(threshold);
    assert.ok(pictures.includes(ways));
    assert.equal([...ways].filter((way, i) => (way === 'A') === (QUEUE[i] >= BIG)).length, verdict(threshold).right);
  }
});

test('the recording belongs to the current shape of the line', () => {
  assert.match(execFileSync(process.execPath, ['scripts/bake-line.mjs', '--check'], { encoding: 'utf8' }), /совпадает/);
});

test('the ruler itself measures an overlap', () => {
  const cube = x => solid([x, 0, 0], [.5, .5, .5], [0, 0, 0, 1]);
  assert.ok(Math.abs(depth(cube(0), cube(.9)) - .1) < 1e-9);
  assert.ok(depth(cube(0), cube(1.2)) < 0);
});

test('every landing is heard once and in order', () => {
  for (const ways of pictures) {
    const heard = impacts(ways);
    assert.equal(new Set(heard.map(hit => hit.index)).size, QUEUE.length, `${ways}: слышны не все`);
    assert.ok(heard.every((hit, i) => hit.force > .9 && hit.time > turnedAt(hit.index) && (!i || hit.time >= heard[i - 1].time)));
  }
});
