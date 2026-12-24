import assert from 'node:assert/strict';
import test from 'node:test';
import { courses } from '../src/learning-catalog.mjs';
import { evaluate, mistakeHint } from '../src/learning-model.mjs';
import { numericLessonContract } from '../src/learning-units.mjs';
import { blocks, dailyFault, latch, polledBoxes, probe, pushMiss, sortReadings, speedSteps, symptom, twoLamps } from '../src/engineering-model.mjs';

const course = courses.find(c => c.id === 'engineering');
const lessons = course.modules.flatMap(m => m.lessons), tasks = lessons.flatMap(l => l.tasks.map(task => ({ lesson: l.id, task })));
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('the engineering course is one path with practice in every lesson', () => {
  assert.equal(lessons.length, 18);
  assert.deepEqual(course.modules.map(m => m.lessons.length), [5, 4, 3, 3, 3]);
  for (const l of lessons) assert(l.tasks.length >= 3, l.id);
  assert.equal(new Set(tasks.map(x => x.lesson + '/' + x.task.id)).size, tasks.length);
});

test('every numeric task and every review variant is solvable, and no known slip is accepted', () => {
  for (const { lesson, task } of tasks.filter(x => x.task.kind === 'numeric')) {
    for (const version of [task, ...task.variants ?? []]) {
      const full = { ...task, ...version }, at = lesson + '/' + task.id;
      assert(numericLessonContract(full), at);
      assert.equal(evaluate(full, String(+full.expected.toFixed(4)).replace('.', ',')), 'correct', at + ' ' + full.expected);
      assert(full.explanation.ru.trim() && full.explanation.kk.trim() && !/NaN|undefined|Infinity/.test(JSON.stringify(full)), at);
      for (const slip of full.traps ?? []) {
        const answer = String(+slip.value.toFixed(4)).replace('.', ',');
        assert.equal(evaluate(full, answer), 'incorrect', at + ' trap ' + slip.value);
        assert.equal(mistakeHint(full, answer), slip.hint, at + ' trap text ' + slip.value);
      }
    }
  }
});

test('a wrong option explains itself and a right one never carries a rebuke', () => {
  for (const { lesson, task } of tasks.filter(x => x.task.kind === 'choice')) {
    assert.equal(task.options.find(o => o.id === task.expected).why, undefined, lesson + '/' + task.id);
    for (const o of task.options.filter(o => o.id !== task.expected)) assert(mistakeHint(task, o.id).kk, o.id);
  }
});

test('units with a slash are read, and a wrong quantity is not', () => {
  const speed = tasks.find(x => x.task.id === 'max-speed').task;
  assert.equal(evaluate(speed, '2 м/с'), 'correct');
  assert.equal(evaluate(speed, '200 см/с'), 'correct');
  assert.equal(evaluate(speed, '2 м'), 'unit');
});

test('models agree with the answers of their lessons', () => {
  assert(near(twoLamps(12, [10, 20], false, [true, true])[0], .4));
  assert(near(twoLamps(12, [10, 20], true, [true, true]).reduce((a, b) => a + b), 1.8));
  assert.deepEqual(twoLamps(12, [10, 20], false, [true, false]), [0, 0]);
  assert(near(twoLamps(12, [10, 20], true, [false, true])[1], .6));
  const errors = cut => sortReadings(40, 60, 4, cut).filter(r => !r.right).length;
  assert.equal(errors(50), 0); assert.equal(errors(55), 0); assert(errors(42) > 0); assert(errors(58) > 0);
  for (let cut = 30; cut < 70; cut++) assert(sortReadings(48, 52, 4, cut).some(r => !r.right));
  assert(polledBoxes(.3, 1, 300).every(b => b.seen));
  assert(polledBoxes(.3, 1, 700).some(b => b.seen) && polledBoxes(.3, 1, 700).some(b => !b.seen));
  assert(near(pushMiss(1.2, .6, 2), 0)); assert(pushMiss(1.2, .8, 2) > 0);
  assert.equal(latch(true, false, false), true); assert.equal(latch(false, true, true), false); assert.equal(latch(false, false, false), false);
  assert(near(speedSteps(1, .6, .5)[1], .8));
  const swing = speedSteps(1, .4, 2.2).map(v => Math.abs(v - 1)); assert(swing.at(-1) > swing[0]);
});

test('each week visits every block, and measurements always single out one fault', () => {
  for (let week = 0; week < 60; week++) assert.deepEqual(Array.from({ length: 7 }, (_, i) => dailyFault(week * 7 + i).fault).sort(), [...blocks].sort());
  for (let day = 20000; day < 20400; day++) {
    const puzzle = dailyFault(day);
    assert.deepEqual(dailyFault(day), puzzle);
    const view = p => JSON.stringify([symptom(p), blocks.map(b => probe(p, b))]), mine = view(puzzle);
    for (const other of blocks) if (other !== puzzle.fault) assert.notEqual(view({ ...puzzle, fault: other }), mine, puzzle.fault + '/' + other);
  }
});
