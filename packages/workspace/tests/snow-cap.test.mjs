import assert from 'node:assert/strict'
import test from 'node:test'
import { snowCap } from '../src/snow-cap.ts'

const points = path => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]])

test('snow fits its picture and stays short enough to leave the text free', () => {
  for (const size of [.45, .5, .8, 1]) for (const width of [40, 130, 390, 1366]) for (let seed = 0; seed < 40; seed++) {
    const cap = snowCap(width, seed, size)
    for (const [x, y] of points(cap.body)) {
      assert.ok(x >= 0 && x <= width && y >= 0 && y <= cap.height, `${width} ${seed} ${size}: ${x} ${y}`)
      assert.ok(y - cap.base <= 30 * size, `an icicle of ${y - cap.base} px, size ${size}`)
    }
  }
})

test('one card always wears the same snow, two cards do not', () => {
  assert.deepEqual(snowCap(300, 7), snowCap(300, 7))
  assert.notEqual(snowCap(300, 7).body, snowCap(300, 8).body)
})
