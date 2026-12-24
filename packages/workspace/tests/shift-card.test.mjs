import assert from 'node:assert/strict'
import test from 'node:test'
import { MOST, asks, cardOf, cardText, tried } from '../src/shift-card-model.ts'
import { shiftIds } from '../src/shift-model.ts'

const records = { line: { day: 5, intime: false, left: -6, times: 2, feel: 'no', note: 'секрет' }, news: { day: 6, intime: true, left: 1, times: 1, feel: 'more' }, robot: { day: 7, intime: true, left: 1, times: 1, feel: 'more' }, moon: { day: 9, intime: true, left: 1, times: 1 } }

test('the card starts with what was liked and keeps notes and lateness out', () => {
  assert.deepEqual(tried(records), ['robot', 'news', 'moon', 'line'])
  const text = cardText(cardOf(records, ['line', 'news', 'robot'], 'ru'))
  assert.match(text, /Программист робота \(Цех, Караганда\): хочется ещё[\s\S]*Наладчик[^\n]*: не моё/)
  assert.match(text, /Почему робот хватал пустоту/); assert.doesNotMatch(text, /секрет|опозд|минут|Луны/)
})

test('both languages, every shift and no more rows than fit', () => {
  const all = Object.fromEntries(shiftIds.map((id, i) => [id, { day: i, intime: true, left: 0, times: 1 }]))
  assert.equal(cardOf(all, shiftIds, 'ru').rows.length, MOST)
  for (const id of shiftIds) { assert.ok(asks[id].ru.endsWith('?') && asks[id].kk.endsWith('?')); assert.doesNotMatch(cardText(cardOf(all, [id], 'kk')), /[ёщъ]|смен/) }
})
