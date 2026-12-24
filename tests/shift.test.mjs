import assert from 'node:assert/strict';
import test from 'node:test';
import { probe } from '../packages/workspace/src/engineering-model.mjs';
import { courses } from '../packages/workspace/src/learning-catalog.mjs';
import { search } from '../packages/workspace/src/garland.mjs';
import { BUG, broken, can, faultOf, fresh, press, repeats, replay, reviewBug, spare, steps } from '../packages/workspace/src/bug-model.ts';
import { CUT, exchange, free, orders, pack, piecesOf, placings, reviewCut, saw, used } from '../packages/workspace/src/cut-model.ts';
import { LEAK, blank, fixOrder, fixes, holds, reviewLeak, soundSpot, spotText, spots } from '../packages/workspace/src/leak-model.ts';
import { bestCoins, coins, greedyCoins, mayOpen, noteSteps, runNote, toyPrint } from '../packages/workspace/src/lesson-safety.mjs';
import { RING, RULES, SUMO, bout, hallOf, ourPush, reviewSumo, rivalOf, rivalPush, starts, stock, tour, weightOf } from '../packages/workspace/src/sumo-model.ts';
import { behind, DECK, fixed, lampAt, lampBox, lampNumbers, LIFT, liftAt, liftBoxes, SHOULDER } from '../packages/workspace/src/lamps-shape.ts';
import { lessons } from '../packages/workspace/src/shift-lessons.ts';
import { places, rows } from '../packages/workspace/src/shift-list.ts';
import { pictures } from '../packages/workspace/src/sorting-line-shape.ts';
import {
  APPLES, LAMPS, LINE, MOON, NEWS, ROBOT, WIRE, area, belt, burntLamp, cameraTurn, claims, crates, descent, judge, lineShow, lineTask, onTable, papers, parked, parts, photos, printed, reviewSearch, reviewWire, right,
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
  // The answer given before the shift lives next to the answer after it; a record without it opens as before.
  data.clear(); store.save('lamps', { day: 20811, intime: true, left: 7, before: 'no' }); store.save('lamps', { feel: 'more' });
  assert.deepEqual(store.read().lamps, { day: 20811, intime: true, left: 7, times: 1, before: 'no', feel: 'more' });
  data.set('bagyt-shifts-v1', '{"line":{"day":1,"intime":true,"left":4,"times":1,"before":"да","feel":"fine"}}'); assert.deepEqual(store.read(), { line: { day: 1, intime: true, left: 4, times: 1, feel: 'fine' } });
});

test('the board counts its shifts itself', () => {
  assert.deepEqual([shiftIds.length, places.ru, places.kk], [10, 'Десять рабочих мест', 'Он жұмыс орны']);
  assert.deepEqual(Object.keys(rows).sort(), [...shiftIds].sort());
});

test('halving catches the concert for any lamp, walking along the wire does not', () => {
  const rest = WIRE.off + WIRE.swap + WIRE.on;
  for (let round = 0; round < 7; round++) {
    const burnt = burntLamp(round), path = []; assert.ok(burnt >= 1 && burnt <= LAMPS);
    for (;;) { const { from, to } = search(burnt, path); if (from === to) break; path.push(from + (to - from + 1) / 2 - 1); }
    assert.ok(path.length * WIRE.measure + rest <= WIRE.time, String(burnt)); assert.deepEqual(reviewWire(burnt, path, [burnt]), { kind: 'halves', count: 4 });
  }
  assert.equal(new Set(Array.from({ length: 7 }, (_, i) => burntLamp(i))).size, 7);
  // The first garland: lamp after lamp from the switch takes far too long, and so does changing them one by one.
  assert.ok(burntLamp(0) * WIRE.measure + rest > WIRE.time); assert.ok(5 * rest > WIRE.time);
});

test('the master looks at the measurements, not only at the lamp', () => {
  assert.deepEqual(reviewWire(11, [8, 4, 12, 10, 11], [11]), { kind: 'needless', count: 1 });
  assert.equal(reviewWire(11, [8, 12, 9, 10, 11], [11]).kind, 'steps'); assert.equal(reviewWire(11, [10, 11], [11]).kind, 'luck');
  assert.equal(reviewWire(11, [8, 12], [11]).kind, 'guessed', 'the right lamp without proof is a guess'); assert.equal(reviewWire(11, [8, 12, 10, 11], [9, 11]).kind, 'guessed');
});

test('the lift and the electrician never pass through the stage or the lamps', () => {
  const meet = (a, b) => [0, 1, 2].every(i => a.min[i] < b.max[i] - 1e-9 && b.min[i] < a.max[i] - 1e-9), still = [...fixed.filter(b => b.name !== 'deck'), ...lampNumbers.map(lampBox)];
  for (const [i, a] of still.entries()) for (const b of still.slice(i + 1)) assert.ok(!meet(a, b), `${a.name} / ${b.name}`);
  const stops = [{ x: 0, y: LIFT.low }, ...lampNumbers.map(liftAt)];
  for (const from of stops) for (const to of stops) for (let k = 0; k <= 1; k += .125) for (const part of liftBoxes(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k)) for (const other of still) assert.ok(!meet(part, other), `${part.name} / ${other.name}`);
  for (const n of lampNumbers) {
    const lift = liftAt(n), spot = behind(n), lamp = lampAt(n); assert.ok(lift.y >= DECK + .5, 'the platform is above its own wheels');
    // The hand goes over the rail, and a tester with an arm is long enough.
    const reach = Math.hypot(spot.x - lift.x, spot.y - lift.y - SHOULDER.up, SHOULDER.z), over = SHOULDER.up + (spot.y - lift.y - SHOULDER.up) * (SHOULDER.z - (LIFT.z - LIFT.deep / 2)) / SHOULDER.z;
    assert.ok(reach < 1.75, `${n}: ${reach}`); assert.ok(over > LIFT.rail + .05, `${n}: ${over}`); assert.ok(Math.abs(spot.x - lamp.x) === .5);
  }
});

test('every outcome of a shift leads to a lesson that exists', () => {
  const known = new Map(courses.flatMap(c => c.modules.flatMap(m => m.lessons)).map(l => [l.id, l.title]));
  for (const [key, row] of Object.entries(lessons)) { assert.deepEqual({ ...known.get(row.id) }, { ...row.title }, key); assert.ok(row.why.ru && row.why.kk, key); assert.ok(shiftIds.includes(key.split('-')[0]), key); }
  for (const id of shiftIds) { const own = Object.entries(lessons).filter(([key]) => key.startsWith(id + '-')); assert.ok(own.length >= 2, id); assert.equal(own.filter(([, row]) => row.further).length, 1, id); }
  // A link that names a lesson opens this lesson, not the whole list.
  for (const id of shiftIds) for (const way of rows[id].next) if (way.name.ru.startsWith('Урок')) assert.ok(known.has(way.href.replace('#learn/', '')), way.href);
});

const tuned = round => ({ limit: [410, 350, 490][round % 3], speed: .45, turn: 150, ballast: 70, seat: 'wheels' });
const won = bouts => bouts.filter(b => b.won).length === RULES.wins;
test('the sumo robot wins by its settings and not by luck', () => {
  for (let round = 0; round < 6; round++) {
    const good = tuned(round), old = stock(round), both = ['black', 'white'];
    assert.ok(weightOf(good) <= RULES.grams); assert.ok(won(tour(good, round)), 'round ' + round); assert.equal(reviewSumo(good, round, tour(good, round), both), 'clean');
    assert.ok(!won(tour(old, round))); assert.deepEqual(tour(good, round), tour(good, round), 'the same settings give the same tour');
    // Yesterday's threshold does not see the line at all, a threshold between the strips and the black sees a line where there is none.
    assert.ok(old.limit < hallOf(round).white); assert.equal(reviewSumo({ ...good, limit: old.limit }, round, tour({ ...good, limit: old.limit }, round), both), 'line');
    assert.equal(reviewSumo(good, round, tour(good, round), []), 'guess', 'a threshold without measurements is a guess');
    // Too fast slides over the edge, too light is pushed out.
    const fast = tour({ ...good, speed: .8 }, round), light = tour({ ...good, ballast: 0 }, round); assert.ok(fast.some(b => b.end === 'slid'), 'fast ' + round); assert.ok(!won(light), 'light ' + round); assert.ok(ourPush({ ...good, ballast: 0 }) < rivalPush(rivalOf(round)) && ourPush(good) > rivalPush(rivalOf(round)));
  }
  assert.ok(2 * SUMO.read + SUMO.ballast + SUMO.trial * 3 + SUMO.inspect < SUMO.time);
});
test('two sumo robots never stand inside each other and start as the rules say', () => {
  for (let round = 0; round < 3; round++) for (let i = 0; i < starts.length; i++) for (const setup of [tuned(round), stock(round)]) {
    const { frames, time } = bout(setup, round, i), { us, them } = frames[0]; assert.ok(time <= RULES.round);
    assert.ok(us.x * them.x + us.y * them.y < 0, 'opposite quarters'); assert.ok(Math.cos(us.a - them.a) < -.99, 'opposite directions'); assert.ok(Math.hypot(us.x, us.y) + RULES.side / 2 < RING.radius);
    for (const f of frames) assert.ok(Math.hypot(f.us.x - f.them.x, f.us.y - f.them.y) > RULES.side - .006, `${round}/${i}: ${f.t}`);
  }
});

test('the diary is safe only after the right repair, tried again', () => {
  for (let round = 0; round < 4; round++) {
    const sound = soundSpot(round), work = blank(); assert.equal(reviewLeak(round, work, 5).open.length, 4); assert.ok(!reviewLeak(round, work, 5).open.includes(sound));
    for (const s of spots) { for (const f of ['weak', 'blind']) assert.equal(holds(round, s, f), s === sound); assert.ok(holds(round, s, 'right')); assert.deepEqual([...fixOrder(round, s)].sort(), [...fixes].sort()); }
    for (const s of spots) if (s !== sound) work[s] = { fix: 'right', seen: null, tries: 1, repairs: 1 };
    assert.equal(reviewLeak(round, work, 5).kind, 'unproved'); for (const s of spots) work[s].seen = 'shut';
    assert.equal(reviewLeak(round, work, 5).kind, 'clean'); assert.equal(reviewLeak(round, work, -1).kind, 'late'); work.search.fix = 'weak'; if (sound !== 'search') assert.equal(reviewLeak(round, work, 5).kind, 'search');
  }
  // One try everywhere, four repairs and four more tries fit into the time with something to spare.
  assert.ok(spots.length * LEAK.attempt + 4 * (LEAK.fix + LEAK.attempt) < LEAK.time - 4); assert.ok(new Set(spots.map(s => fixOrder(0, s).indexOf('right'))).size > 1, 'the right answer moves');
  for (const s of spots) for (const code of Object.values(spotText[s].code)) assert.ok(code.mark < code.lines.length, s);
});

test('every mistake of the ticket application has one shortest way to it', () => {
  const shortest = { discount: ['school', 'more', 'pay', 'buy'], double: ['pay', 'back', 'pay', 'buy'], hour: ['late', 'lang', 'pay', 'buy'] };
  for (let round = 0; round < 3; round++) {
    const fault = faultOf(round), way = shortest[fault]; assert.ok(repeats(fault, way)); assert.equal(spare(fault, way), 0);
    // Nothing shorter shows the mistake, and an ordinary purchase shows nothing.
    const walk = (phone, path) => { if (path.length > 3) return; for (const step of steps) if (can(phone, step)) { const next = press(fault, phone, step), all = [...path, step]; assert.ok(!broken(next) || all.length > 3, all.join()); walk(next, all); } }; walk(fresh, []);
    assert.ok(!repeats(fault, ['window', 'pay', 'buy'])); assert.equal(spare(fault, ['window', ...way]), 1);
    assert.equal(reviewBug(fault, way, 'fact', 'fact', 3).kind, 'clean'); assert.equal(reviewBug(fault, ['window', ...way], 'fact', 'fact', 3).kind, 'noise'); assert.equal(reviewBug(fault, way, 'vague', 'fact', 3).kind, 'vague'); assert.equal(reviewBug(fault, way.slice(1), 'fact', 'fact', 3).kind, 'closed'); assert.equal(reviewBug(fault, way, 'fact', 'fact', -1).kind, 'late');
    assert.equal(replay(fault, ['buy']).stuck, 0, 'a report is read literally');
  }
  assert.ok(BUG.clean * 2 + BUG.replay * 2 < BUG.time);
});

/** One exchange and one move that empty the fifth bar, found the slow way. */
function rescue(plan) {
  const last = plan.at(-1)[0], rest = plan.slice(0, -1);
  for (const a of rest.flat()) for (const z of rest.flat()) { if (a.id === z.id) continue; const next = exchange(plan, a.id, { piece: z.id }, CUT.kerf).plan; if (next) for (let bar = 0; bar < CUT.stock; bar++) { const done = exchange(next, last.id, { bar }, CUT.kerf).plan; if (done?.length === CUT.stock) return done; } }
  return null;
}
test('no cutting program fits the order into four bars, and a person can', () => {
  for (let round = 0; round < 3; round++) {
    const pieces = piecesOf(round); assert.equal(pieces.length, 13);
    for (const o of orders) for (const p of placings) { const plan = pack(pieces, o, p, CUT.kerf); assert.ok(plan.length > CUT.stock, `${round} ${o} ${p}`); assert.equal(plan.flat().length, 13); assert.equal(reviewCut(plan, 5), 'stock'); }
    const plan = pack(pieces, 'long', 'tight', CUT.kerf), done = rescue(plan); assert.ok(done, 'round ' + round); assert.equal(reviewCut(done, 5), 'clean'); assert.equal(reviewCut(done, -1), 'late'); assert.deepEqual(done.flat().map(p => p.id).sort((a, b) => a - b), pieces.map(p => p.id));
    // Metal is neither made nor lost: parts, dust and the rest are the whole bar.
    for (const [i, bar] of saw(done).bars.entries()) assert.equal(used(done[i], CUT.kerf) + bar.rest, CUT.bar);
    // A program that knows nothing about the width of the cut makes a part shorter than the drawing.
    const naive = orders.flatMap(o => placings.map(p => pack(pieces, o, p, 0))).filter(plan => reviewCut(plan, 5) === 'kerf'); assert.ok(naive.length, 'round ' + round); assert.ok(naive.every(plan => saw(plan).short.every(m => m.short > 0)));
    const crowd = exchange(plan, plan[0][0].id, { bar: 1 }, CUT.kerf); assert.ok(crowd.plan === null ? crowd.lack > 0 : crowd.plan.every(row => free(row, CUT.kerf) >= 0));
  }
  assert.ok(CUT.test + CUT.run * 2 + CUT.swap * 6 < CUT.time);
});

test('the models of the new lessons do what the lessons say', () => {
  assert.deepEqual([greedyCoins(6), bestCoins(6)], [[4, 1, 1], [3, 3]]); for (let sum = 1; sum <= 14; sum++) for (const list of [greedyCoins(sum), bestCoins(sum)]) { assert.equal(list.reduce((a, b) => a + b, 0), sum); assert.ok(list.every(c => coins.includes(c))); }
  assert.ok(mayOpen(17, 18, false) && !mayOpen(17, 18, true) && mayOpen(17, 17, true));
  const ids = noteSteps.map(s => s.id); assert.ok(runNote(ids).lost && runNote(['open', 'write', 'turn', 'save']).lost && !runNote(['open', 'write', 'save']).lost); assert.equal(runNote(['write', 'save']).stuck, 'write');
  assert.equal(toyPrint('kaz2026'), toyPrint('kaz2026')); assert.notEqual(toyPrint('kaz2026k7'), toyPrint('kaz2026q2')); assert.match(toyPrint('barsik'), /^[0-9a-f]{8}$/);
});
