import assert from 'node:assert/strict'
import test from 'node:test'
import { MAP, regions, spots } from '../src/kz-map-shape.ts'
import { cityIds, cityOf, litCities, shiftsAt, stopOf, stops, streets } from '../src/kz-map-model.ts'
import { rows } from '../src/shift-list.ts'
import { shiftIds } from '../src/shift-model.ts'
import { cityNames } from '../src/kz-map-model.ts'

test('every shift stands on the map once, in the city its row names', () => {
  assert.equal(regions.length, 20)
  assert.deepEqual(stops.flatMap(shiftsAt).sort(), [...shiftIds].sort())
  for (const id of shiftIds) if (id !== 'moon') for (const lang of ['ru', 'kk']) assert.ok(rows[id].place[lang].endsWith(cityNames[cityOf[id]][lang]), `${id} ${lang}`)
  for (const city of cityIds) { const [x, y] = spots[city]; assert.ok(x > 0 && x < MAP.width && y > 0 && y < MAP.height, city) }
  assert.equal(stopOf('apples').id, 'almaty')
})

test('one shift lights its own city only', () => {
  assert.deepEqual(litCities(() => false), [])
  assert.deepEqual(litCities(id => id === 'apples'), ['talgar'])
  assert.deepEqual(litCities(id => id === 'bug'), ['astana'])
  assert.equal(litCities(() => true).length, 8)
  assert.deepEqual(streets('atyrau'), streets('atyrau')); assert.notDeepEqual(streets('atyrau'), streets('astana'))
})
