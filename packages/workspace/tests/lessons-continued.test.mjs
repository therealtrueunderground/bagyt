import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { courses } from '../src/learning-catalog.mjs';
import { evaluate, mistakeHint } from '../src/learning-model.mjs';
import { numericLessonContract } from '../src/learning-units.mjs';
import { lessonProvenance } from '../src/learning-provenance.mjs';
import { boxes, branchRight, branchWrong, counting, functions, largestRight, largestWrong, outcome } from '../src/lesson-programs.mjs';
import { evidence, phrases, readers, standing } from '../src/lesson-texts.mjs';

const { continued } = createRequire(import.meta.url)('../../../tests/learning-catalog-expectations.cjs');
const ids = new Set(Object.values(continued).flat()), lessons = courses.flatMap(c => c.modules.flatMap(m => m.lessons)).filter(l => ids.has(l.id));
const texts = value => value && typeof value === 'object' ? typeof value.ru === 'string' ? [value] : Object.values(value).flatMap(texts) : [];

test('every new lesson is complete in both languages and teaches before it asks', () => {
  assert.equal(lessons.length, ids.size);
  for (const l of lessons) {
    assert(l.theory.length >= 2 && l.tasks.length >= 3 && l.goal && l.why, l.id);
    assert(lessonProvenance(l), l.id);
    for (const x of texts([l.title, l.why, l.goal, l.theory, l.tasks])) { assert(x.ru.trim() && x.kk.trim(), l.id); assert.doesNotMatch(x.ru, /[әғқңөұүһі]/i, l.id + ': ' + x.ru); }
    for (const lang of ['ru', 'kk']) { assert.equal(l.coach[lang].length, 3); assert(l.coach[lang].every(Boolean)); }
    assert.equal(new Set(l.tasks.map(t => t.id)).size, l.tasks.length);
  }
});
test('answers are accepted, every wrong option explains itself and position gives nothing away', () => {
  const places = [];
  for (const l of lessons) for (const t of l.tasks) {
    const at = l.id + '/' + t.id;
    if (t.kind === 'numeric') for (const v of [t, ...t.variants]) {
      const task = { ...t, traps: undefined, ...v }; assert(numericLessonContract(task), at); assert.equal(evaluate(task, String(v.expected)), 'correct', at);
      for (const trap of v.traps ?? []) { assert.notEqual(evaluate(task, String(trap.value)), 'correct', at); assert.equal(mistakeHint(task, String(trap.value)), trap.hint, at); }
    }
    if (t.kind === 'numeric') assert(t.variants.length >= 2, at);
    if (t.kind === 'choice') {
      places.push(t.options.findIndex(o => o.id === t.expected)); assert.equal(evaluate(t, t.expected), 'correct', at); assert.equal(new Set(t.options.map(o => o.id)).size, t.options.length, at);
      for (const o of t.options) if (o.id !== t.expected) assert(o.why, at + ': ' + o.id); else assert(!o.why, at);
    }
    if (t.kind === 'multiple') assert.equal(evaluate(t, JSON.stringify(t.expected)), 'correct', at);
    if (t.kind === 'match') { assert.equal(evaluate(t, JSON.stringify(t.pairs.map(p => p.expected))), 'correct', at); assert.notDeepEqual(t.pairs.map(p => p.expected), t.options.map(o => o.id), at); }
  }
  assert(Math.max(...[0, 1, 2].map(i => places.filter(p => p === i).length)) < places.length * .6, 'the right answer moves around: ' + places);
});
test('programs on the screen do what the lessons say about them', () => {
  assert.deepEqual([15, 40, 70].map(x => outcome(branchWrong, x).tray), ['S', 'M', 'M']); assert.deepEqual([15, 40, 70].map(x => outcome(branchRight, x).tray), ['S', 'M', 'L']);
  assert.equal(outcome(largestWrong).best, 70); assert.equal(outcome(largestRight).best, Math.max(...boxes)); assert.equal(outcome(functions).print, 6);
  for (const program of [branchWrong, largestRight, functions]) for (const frame of program.frames(70)) assert(program.lines[frame.line].trim());
  assert.equal(counting.frames(55).at(-1).vars.big, 3);
});
test('conclusions fall with their support and shortened phrases keep the facts', () => {
  for (const [id, { sentences, claims }] of Object.entries(evidence)) {
    assert(ids.has(id)); const all = sentences.map((_, i) => i);
    assert(claims.some(c => standing(c, all) === 'absent'), id + ' warns about a guess'); assert(claims.filter(c => c.needs).every(c => standing(c, all) === 'holds' && standing(c, []) === 'falls'), id);
  }
  for (const [id, rows] of Object.entries(phrases)) { assert(ids.has(id)); assert.equal(rows.ru.filter(p => p[1]).length, rows.kk.filter(p => p[1]).length, id); }
  for (const r of readers) { assert.deepEqual([...r.order].sort(), ['back', 'start', 'what']); for (const lang of ['ru', 'kk']) assert(['9:30', '14:00'].every(x => r.lines.some(line => line[lang].includes(x)))); }
});
