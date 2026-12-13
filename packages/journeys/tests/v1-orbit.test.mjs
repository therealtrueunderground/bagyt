import assert from 'node:assert/strict'
import test from 'node:test'
import { circularOrbit, heights, maxMinutes } from '../src/v1-orbit.ts'

test('rounded periods agree with NASA Aqua and synchronous examples', () => {
  // https://science.nasa.gov/earth/earth-observatory/catalog-of-earth-satellite-orbits/
  assert.equal(Math.round(circularOrbit(705, 60).period), 99)
  assert.ok(Math.abs(circularOrbit(35786, 60).period * 60 - 86164) < 1)
  assert.equal(circularOrbit(705, 0).fraction, 0)
  assert.equal(Math.round(circularOrbit(705, 60).fraction * 100), 61)
  assert.equal(Math.round(circularOrbit(35786, 60).fraction * 100), 4)
})

test('radius from the centre drives time, speed and disc scale across the entire slider', () => {
  const low = circularOrbit(heights[0], maxMinutes)
  let previous = low
  for (let h = heights[0] + 1; h <= heights[2]; h++) {
    const current = circularOrbit(h, maxMinutes)
    assert.ok(current.fraction > 0 && current.fraction < previous.fraction && previous.fraction < 1)
    assert.ok(current.speed < previous.speed && current.earthRatio < previous.earthRatio)
    const ratio = (6378.1366 + h) / (6378.1366 + 705)
    assert.ok(Math.abs(current.period / low.period - ratio ** 1.5) < 1e-11)
    assert.ok(Math.abs(current.earthRatio * (6378.1366 + h) - 6378.1366) < 1e-8)
    previous = current
  }
})

test('no non-finite inputs or ambiguous multi-turn arcs', () => {
  for (const bad of [-1, NaN, Infinity, '705', null, undefined]) {
    assert.throws(() => circularOrbit(bad, 60), RangeError)
    assert.throws(() => circularOrbit(705, bad), RangeError)
  }
  assert.throws(() => circularOrbit(704, 60), RangeError)
  assert.throws(() => circularOrbit(35787, 60), RangeError)
  assert.throws(() => circularOrbit(705, 91), RangeError)
})
