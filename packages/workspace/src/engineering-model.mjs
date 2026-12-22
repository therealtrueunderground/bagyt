/** Pure rules behind the engineering models. No DOM, so every number on screen can be tested. */

export const bandFor = (current, low, high) => current < low ? 'low' : current > high ? 'high' : 'ok';

/** Two ideal lamps on an ideal source. `present` tells which lamps are in their sockets. */
export function twoLamps(volts, r, parallel, present) {
  if (parallel) return r.map((ohm, i) => present[i] ? volts / ohm : 0);
  return present.every(Boolean) ? r.map(() => volts / (r[0] + r[1])) : [0, 0];
}

/** Readings are spread evenly over ±error, so the count does not depend on luck. */
export function sortReadings(small, large, error, threshold, count = 9) {
  const spread = size => Array.from({ length: count }, (_, i) => size - error + 2 * error * i / (count - 1));
  const rows = [...spread(small).map(value => ({ value, large: false })), ...spread(large).map(value => ({ value, large: true }))];
  return rows.map(row => ({ ...row, right: (row.value > threshold) === row.large }));
}

/** Which of `count` boxes are in front of the sensor at a polling moment. Times in milliseconds. */
export function polledBoxes(length, speed, poll, gap = 900, count = 8) {
  const visible = length / speed * 1000;
  return Array.from({ length: count }, (_, i) => {
    const start = 130 + i * gap, end = start + visible;
    return { start, end, seen: Math.ceil(start / poll) * poll <= end };
  });
}

/** Set/reset memory with a dominant stop: run = (start OR run) AND NOT stop. */
export const latch = (run, start, stop) => (start || run) && !stop;

/** Where the box is, relative to the pusher, at the moment the pusher fires. */
export const pushMiss = (distance, speed, delay) => speed * delay - distance;

export function speedSteps(goal, start, gain, count = 14) {
  const rows = [start];
  for (let i = 1; i < count; i++) rows.push(rows[i - 1] + gain * (goal - rows[i - 1]));
  return rows;
}

/* ---------- One broken line. The same day gives everybody the same fault. ---------- */
export const blocks = Object.freeze(['battery', 'switch', 'motor', 'belt', 'sensor', 'rule', 'sorter']);

function mix(seed) {
  let x = seed >>> 0;
  return () => { x = Math.imul(x ^ x >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0; return (x ^ x >>> 13) >>> 0; };
}
const pick = (next, list) => list[next() % list.length];

/** Days since 1970 in the learner's own calendar. */
export const dayNumber = (date = new Date()) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

export function dailyFault(day) {
  const next = mix(day * 7919 + 17);
  const volts = pick(next, [9, 12, 24]), speed = pick(next, [0.4, 0.5, 0.8]), size = pick(next, [60, 70, 80]);
  const threshold = size - pick(next, [15, 20]);
  // Seven days visit all seven blocks, in an order that changes every week.
  const week = Math.floor(day / 7), order = [...blocks], shuffle = mix(week * 104729 + 3);
  for (let i = order.length - 1; i > 0; i--) { const j = shuffle() % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return { day, fault: order[day % 7], volts, speed, size, threshold };
}

/** What each block shows, next to what it should show. `null` means there is nothing to read. */
export function probe(puzzle, block) {
  const { fault, volts, speed, size, threshold } = puzzle, at = blocks.indexOf(fault);
  const powered = i => at > 3 || i < at, moving = at > 3;
  switch (block) {
    case 'battery': return { value: powered(0) ? volts : 0, norm: volts, unit: 'volt' };
    case 'switch': return { value: powered(1) ? volts : 0, norm: volts, unit: 'volt' };
    case 'motor': return { value: powered(2) ? volts / 24 : 0, norm: volts / 24, unit: 'ampere' };
    case 'belt': return { value: moving ? speed : 0, norm: speed, unit: 'speed' };
    case 'sensor': return { value: !moving ? null : fault === 'sensor' ? threshold - 10 : size, norm: size, unit: 'cm' };
    case 'rule': return { value: !moving ? null : fault === 'rule' ? size + 15 : threshold, norm: threshold, unit: 'cm' };
    case 'sorter': return { value: !moving ? null : fault === 'sensor' || fault === 'rule' ? 'B' : 'A', norm: fault === 'sensor' || fault === 'rule' ? 'B' : 'A', unit: 'command', tray: moving ? 'B' : null };
    default: throw new RangeError('Unknown block');
  }
}
export const symptom = puzzle => blocks.indexOf(puzzle.fault) <= 3 ? 'stopped' : 'wrong-tray';
