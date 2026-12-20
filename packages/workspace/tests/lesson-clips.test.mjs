import test from 'node:test'
import assert from 'node:assert/strict'
import {clipEmbed,clipLength,clipPlaces,clipsFor,stamp} from '../src/lesson-clips-data.ts'
import {courses} from '../src/learning-catalog.mjs'

test('lesson clips: every interval is valid, bounded and short enough to watch in a lesson', () => {
  assert.deepEqual(clipPlaces.sort(), ['intelligence-matrix','reading-evidence','space-delta-v','virtual-circuit'])
  for (const place of clipPlaces) for (const clip of clipsFor(place)) {
    assert.match(clip.youtubeId, /^[\w-]{11}$/)
    assert.ok(Number.isInteger(clip.start) && clip.start >= 0 && clip.end > clip.start, place)
    assert.ok(clip.end - clip.start <= 300, place + ' clip longer than 5 min')
    assert.ok(clip.title.ru && clip.title.kk && clip.channel, place)
    const url = new URL(clipEmbed(clip, 'ru', true))
    assert.equal(url.hostname, 'www.youtube-nocookie.com')
    assert.equal(url.searchParams.get('start'), String(clip.start))
    assert.equal(url.searchParams.get('end'), String(clip.end))
    assert.equal(url.searchParams.get('autoplay'), '1')
  }
  assert.deepEqual(clipsFor('constructor'), [])
  assert.deepEqual(clipsFor('missing'), [])
})

test('lesson clips: lesson places exist in the catalog', () => {
  const ids = new Set(courses.flatMap(c => c.modules.flatMap(m => m.lessons.map(l => l.id))))
  for (const id of ['virtual-circuit','reading-evidence']) assert.ok(ids.has(id), id)
})

test('lesson clips: time labels', () => {
  assert.equal(stamp(124), '2:04')
  assert.equal(stamp(20), '0:20')
  assert.equal(clipLength({start:124,end:272}), '2 мин 28 с')
  assert.equal(clipLength({start:223,end:243}), '20 с')
  assert.equal(clipLength({start:0,end:120}), '2 мин')
})
