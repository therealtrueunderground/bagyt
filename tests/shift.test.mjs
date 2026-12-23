import assert from 'node:assert/strict';
import test from 'node:test';
import { probe } from '../packages/workspace/src/engineering-model.mjs';
import { pictures } from '../packages/workspace/src/sorting-line-shape.ts';
import {
  APPLES, LINE, MOON, NEWS, ROBOT, area, belt, cameraTurn, claims, crates, descent, judge, lineShow, lineTask, onTable, papers, parked, parts, photos, printed, reviewSearch, right,
  ruling, shiftIds, shiftStore, taken, troubleOf,
} from '../packages/workspace/src/shift-model.ts';

test('seven shifts on the line bring seven different faults, and each can be found by measuring', () => {
  assert.deepEqual([...Array(7).keys()].map(i => lineTask(i).fault).sort(), [...parts].sort());
  for (let round = 0; round < 7; round++) {
    const task = lineTask(round), show = lineShow(task, false), off = parts.filter(part => { const r = probe(task, part); return r.value !== null && (r.value !== r.norm || (r.tray && r.unit === 'command' && r.tray !== r.value)); });
    // The first part in the chain with a wrong reading is the broken one.
    assert.equal(off[0], task.fault, task.fault);
    assert.ok(show.ways === null || pictures.includes(show.ways));
    assert.equal(lineShow(task, true).ways, 'ABABAB');
    assert.equal(show.ways === null, troubleOf(task.fault) === 'still');
  }
});

test('the truck can be caught by measuring everything, but not by replacing at random', () => {
  assert.ok(LINE.time - parts.length * LINE.measure - LINE.repair >= 0);
  assert.ok(LINE.time - 5 * LINE.repair <= 0);
});

test('the mentor reads the order of the measurements', () => {
  assert.deepEqual(reviewSearch('sorter', ['battery', 'motor', 'rule', 'sorter'], ['sorter']), { kind: 'needless', count: 2 });
  assert.equal(reviewSearch('sorter', ['rule', 'sorter'], ['sorter']).kind, 'sharp');
  assert.equal(reviewSearch('switch', [], ['motor', 'switch']).kind, 'guessed');
  assert.equal(reviewSearch('motor', ['battery', 'switch', 'motor'], ['motor']).kind, 'walked');
  assert.equal(reviewSearch('motor', ['switch', 'motor'], ['motor']).kind, 'sharp');
  assert.equal(reviewSearch('switch', ['switch', 'sensor'], ['switch']).kind, 'needless');
});

test('the lunar engine started exactly at the calculated height has no margin for the altimeter', () => {
  const soft = lie => { const good = []; for (let h = 600; h <= 1400; h += 10) if (descent(h, lie).end === 'soft') good.push(h); return good; };
  const ideal = soft(0), real = soft(MOON.error);
  assert.ok(ideal.length >= 5 && real.length >= 4, `${ideal} | ${real}`);
  // The lowest height that works on the simulator crashes in reality: that is the lesson of the shift.
  assert.equal(descent(ideal[0], MOON.error).end, 'hard');
  assert.ok(real[0] - ideal[0] >= 20 && real[0] - ideal[0] <= 30);
  assert.ok(real.some(h => ideal.includes(h)));
  assert.equal(descent(600).end, 'hard');
  assert.equal(descent(1300).end, 'dry');
  // Free fall in vacuum: v² = v₀² + 2gs, checked against the simulated ignition point.
  const { track } = descent(900), start = track.find(m => m.burn > 0);
  assert.ok(Math.abs(start.v - Math.sqrt(MOON.speed ** 2 + 2 * MOON.gravity * (MOON.height - start.h))) < .4);
});

test('the apple model fails for two different reasons and needs both repairs', () => {
  const fixed = photos.map(p => ({ ...p, label: p.truth }));
  assert.equal(photos.filter(p => p.label !== p.truth).length, 3);
  assert.ok(right(photos) <= 7, String(right(photos)));
  assert.ok(right(fixed) > right(photos) && right(fixed) < APPLES.goal, String(right(fixed)));
  assert.ok(right([...photos, ...crates.yellow]) < APPLES.goal);
  assert.equal(right([...fixed, ...crates.yellow]), belt.length);
  // More of what the model already knows does not help.
  assert.equal(right([...fixed, ...crates.red]), right(fixed));
  assert.equal(right([...fixed, ...crates.green]), right(fixed));
  assert.deepEqual(belt.filter(a => judge(fixed, a) !== a.truth).map(a => a.yellow > 70), [true, true, true]);
  // Checking every photograph costs more time than there is.
  assert.ok(photos.length * APPLES.check + APPLES.collect + APPLES.train > APPLES.time);
  assert.ok(6 * APPLES.check + APPLES.collect + 2 * APPLES.train <= APPLES.time);
});

test('the newsroom has time for every real paper, and a repeated story proves nothing', () => {
  assert.equal(NEWS.time / NEWS.read, papers.length);
  assert.ok(claims.every(c => ruling[c].paper !== 'blog'));
  const good = { park: 'keep', heritage: 'fix', summer: 'fix', deeper: 'cut' };
  assert.deepEqual(printed(good, ['decree', 'unesco', 'photo', 'depth']), { wrong: [], unproved: [], lost: [] });
  assert.deepEqual(printed(good, ['blog']).unproved, [...claims]);
  assert.deepEqual(printed({ ...good, heritage: 'keep', park: 'cut' }, [...papers]), { wrong: ['park', 'heritage'], unproved: [], lost: ['park'] });
});

test('the robot takes the parts only when both arrows are right', () => {
  for (let round = 0; round < 3; round++) {
    const truth = cameraTurn(round); let full = 0;
    for (const x of [0, 1, 2, 3]) for (const y of [0, 1, 2, 3]) if (taken(truth, { x, y }).every(Boolean)) { full++; assert.deepEqual({ x, y }, truth); }
    assert.equal(full, 1); assert.equal(Math.abs(area(truth)), 1);
    assert.ok(!taken(truth, { x: 0, y: 1 }).every(Boolean), 'без настройки робот промахивается');
    assert.ok(parked.every(p => onTable(truth, p).every(n => Math.abs(n) <= 2)));
  }
  assert.ok(Math.floor(ROBOT.time / ROBOT.run) >= 3);
});

test('a shift is remembered, and a damaged record is ignored', () => {
  const data = new Map(), store = shiftStore({ getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });
  assert.deepEqual(store.read(), {});
  store.save('line', { day: 20810, intime: true, left: 9 }); store.save('line', { feel: 'more', note: 'Плита не поворачивалась.' });
  assert.deepEqual(store.read().line, { day: 20810, intime: true, left: 9, times: 1, feel: 'more', note: 'Плита не поворачивалась.' });
  data.set('bagyt-shifts-v1', '{"moon":{"day":"вчера"},"line":{"day":1,"intime":false,"left":-4,"times":2,"feel":"да"}}');
  assert.deepEqual(store.read(), { line: { day: 1, intime: false, left: -4, times: 2 } });
  data.set('bagyt-shifts-v1', 'сломано'); assert.deepEqual(store.read(), {});
  assert.equal(shiftStore({ getItem: () => null, setItem: () => { throw new Error('quota'); } }).save('moon', { day: 1 }), false);
  assert.equal(shiftIds.length, 5);
});
