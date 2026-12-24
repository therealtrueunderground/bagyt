import test from 'node:test'
import assert from 'node:assert/strict'
import { MOON_SPEED, QUEUE, determinant, flightEnd, speedFor, trayFor, verdict } from '../src/home-puzzles.ts'

test('the sorting puzzle starts broken, explains the direction and has a solution', () => {
  assert.deepEqual(verdict(80), { right: 3, total: 6, hint: 'high' })
  assert.deepEqual(verdict(25), { right: 4, total: 6, hint: 'low' })
  for (const cm of [40, 45, 50, 55]) assert.equal(verdict(cm).hint, null, `${cm} cm must solve the line`)
  // A box exactly at the threshold is not "larger than" it.
  assert.equal(verdict(60).hint, 'high')
  assert.equal(trayFor(60, 60), 'B')
  assert.equal(QUEUE.length, 6)
})

test('the flight puzzle follows the rocket equation', () => {
  assert.ok(speedFor(94) < MOON_SPEED && speedFor(95) >= MOON_SPEED)
  assert.ok(Math.abs(speedFor(85) - 8.347) < .01)
  assert.deepEqual([70, 88, 89, 94, 95, 97].map(fuel => flightEnd(speedFor(fuel))), ['fall', 'fall', 'orbit', 'orbit', 'moon', 'moon'])
})

test('the matrix tile reports the determinant with orientation', () => {
  assert.equal(determinant([1, 0], [0, 1]), 1)
  assert.equal(determinant([0, 1], [1, 0]), -1)
  assert.equal(determinant([2, 1], [4, 2]), 0)
})
