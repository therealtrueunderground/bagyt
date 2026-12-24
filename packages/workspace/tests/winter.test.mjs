import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { WINTER_KEY, bulbsOn, winterChoice, winterSeason, winterWanted } from '../src/winter-core.ts'

const shelf = value => ({ getItem: key => key === WINTER_KEY ? value : null, setItem() {} })

test('winter comes by itself in December and January only', () => {
  const months = Array.from({ length: 12 }, (_, m) => winterSeason(new Date(2026, m, 15)))
  assert.deepEqual(months.map((on, m) => on ? m : -1).filter(m => m >= 0), [0, 11])
  assert.equal(winterSeason(new Date(2026, 11, 1)), true)
  assert.equal(winterSeason(new Date(2027, 1, 1)), false)
})

test('the decision of a person is stronger than the calendar', () => {
  assert.equal(winterWanted('off', new Date(2026, 11, 25)), false)
  assert.equal(winterWanted('on', new Date(2026, 6, 1)), true)
  assert.equal(winterWanted(undefined, new Date(2026, 6, 1)), false)
})

test('a spoiled or closed storage means no decision', () => {
  assert.equal(winterChoice(shelf('on')), 'on')
  assert.equal(winterChoice(shelf('off')), 'off')
  assert.equal(winterChoice(shelf('maybe')), undefined)
  assert.equal(winterChoice(undefined), undefined)
  assert.equal(winterChoice({ getItem() { throw new Error('closed') }, setItem() {} }), undefined)
})

test('bulbs stay on the wire at any width', () => {
  assert.deepEqual(bulbsOn(0), [])
  assert.deepEqual(bulbsOn(Number.NaN), [])
  for (const width of [1, 320, 390, 768, 1440, 3840]) {
    const bulbs = bulbsOn(width)
    assert.ok(bulbs.length >= 2, `${width}`)
    for (const b of bulbs) { assert.ok(b.x > 0 && b.x < width); assert.ok(b.y >= 2 && b.y <= 17); assert.ok(b.hue >= 0 && b.hue < 4) }
    assert.ok(bulbs.every((b, i) => !i || b.x > bulbs[i - 1].x))
  }
})

test('nothing in the theme greets with a holiday', () => {
  for (const file of ['winter.tsx', 'winter.css', 'winter-core.ts', 'winter-scene.ts']) assert.doesNotMatch(readFileSync(new URL('../src/' + file, import.meta.url), 'utf8'), /рождеств|christmas|новы[йм] год/i, file)
})
