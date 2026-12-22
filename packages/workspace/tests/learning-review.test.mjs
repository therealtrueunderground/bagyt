import assert from 'node:assert/strict';
import test from 'node:test';
import { courses } from '../src/learning-catalog.mjs';
import { createLearningStore } from '../src/learning-model.mjs';
import { createReviewStore, dailyLimit, reviewKey } from '../src/learning-review.mjs';

const memory = () => { const data = new Map(); return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }; };
const text = x => String(+x.toFixed(4)).replace('.', ',');

test('an answered task returns tomorrow with new numbers, then less and less often', () => {
  const storage = memory(), lessons = createLearningStore(storage, courses), review = createReviewStore(storage, courses);
  assert.equal(lessons.attempt('gear-ratio', 'driven-speed', '60'), 'correct');
  review.collect(lessons.snapshot(), 100, 1);
  assert.deepEqual(review.due(100), []);
  const first = review.due(101)[0];
  assert.equal(first.key, 'gear-ratio/driven-speed');
  assert.notEqual(first.task.prompt.ru, first.lesson.tasks[0].prompt.ru);
  assert.equal(review.answer(first, text(first.task.expected), 101), 'correct');
  assert.deepEqual(review.due(103), []);
  const second = review.due(104)[0];
  assert.notEqual(second.task.prompt.ru, first.task.prompt.ru);
  assert.equal(review.answer(second, '1', 104), 'incorrect');
  assert.equal(review.due(105).length, 1);
  // Lesson progress is not touched by a forgotten answer.
  assert.equal(createLearningStore(storage, courses).summary('gear-ratio').done, 1);
});

test('a correction on the same day does not count twice, and unreadable input costs nothing', () => {
  const storage = memory(), lessons = createLearningStore(storage, courses), review = createReviewStore(storage, courses);
  lessons.attempt('gear-ratio', 'driven-speed', '60'); review.collect(lessons.snapshot(), 10, 1);
  const row = review.due(11)[0];
  assert.equal(review.answer(row, 'abc', 11), 'format');
  assert.equal(review.due(11).length, 1);
  assert.equal(review.answer(row, '1', 11), 'incorrect');
  assert.equal(review.answer(row, text(row.task.expected), 11), 'correct');
  assert.equal(JSON.parse(storage.getItem(reviewKey)).items[row.key].step, 0);
  assert.equal(JSON.parse(storage.getItem(reviewKey)).days[11].reviewed, 1);
});

test('a long pause does not turn into a pile: at most a handful of questions a day', () => {
  const storage = memory(), lessons = createLearningStore(storage, courses), review = createReviewStore(storage, courses);
  for (const c of courses) for (const m of c.modules) for (const l of m.lessons) for (const t of l.tasks) if (t.kind === 'choice') lessons.attempt(l.id, t.id, t.expected);
  review.collect(lessons.snapshot(), 1);
  assert.equal(review.due(300).length, dailyLimit);
  for (const row of review.due(300)) review.answer(row, row.task.expected, 300);
  assert.equal(review.due(300).length, 0);
  assert.equal(review.due(301).length, dailyLimit);
});

test('the fault of the day is recorded once and unknown data is never overwritten', () => {
  const storage = memory(), review = createReviewStore(storage, courses);
  assert.equal(review.solveFault(50, { probes: ['motor'], tries: 1 }), true);
  assert.equal(review.solveFault(50, { probes: [], tries: 9 }), false);
  assert.deepEqual(review.fault(50), { probes: ['motor'], tries: 1 });
  assert.deepEqual(review.week(52).filter(d => d.active).map(d => d.day), [50]);
  const future = '{"version":2,"secret":true}'; storage.setItem(reviewKey, future);
  assert.equal(review.solveFault(51, { probes: [], tries: 1 }), false);
  assert.equal(storage.getItem(reviewKey), future);
});

test('work done before is due at once, and a later look does not postpone it', () => {
  const storage = memory(), lessons = createLearningStore(storage, courses), review = createReviewStore(storage, courses);
  lessons.attempt('gear-ratio', 'driven-speed', '60');
  review.collect(lessons.snapshot(), 20); assert.equal(review.due(20).length, 1);
  review.collect(lessons.snapshot(), 20, 1); assert.equal(review.due(20).length, 1);
});
