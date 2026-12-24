import assert from 'node:assert/strict'
import test from 'node:test'
import { dayName } from '../src/day-name.ts'

test('months have names in both languages', () => {
  const day = new Date('2026-12-24T00:00:00Z')
  assert.equal(dayName(day, 'kk'), '24 желтоқсан'); assert.equal(dayName(day, 'kk', true), '2026 ж. 24 желтоқсан')
  assert.equal(dayName(day, 'ru'), '24 декабря'); assert.match(dayName(day, 'ru', true), /^24 декабря 2026/)
})
