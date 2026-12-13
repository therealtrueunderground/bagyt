import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { clipFor, earthMedia, stations } from '../src/v1-media.ts'

test('local video matches the reviewed USGS file, not merely a matching title or timecode', () => {
  const clip=clipFor('interior')
  assert.equal(clip.status,'frames_checked')
  assert.equal(clip.source,'https://www.usgs.gov/media/videos/shadow-zone')
  assert.equal(clip.rights,'Public Domain')
  assert.equal(clip.asset.protocol,'file:')
  assert.equal(createHash('sha256').update(readFileSync(clip.asset)).digest('hex'),clip.sha256)
  assert.equal(clip.sha256,'4326f7860a439625b1d74e448c41f53e58c72fbcbcffa0264a6a1d1354cc3b45')
  assert.equal(clip.start,0)
  assert.equal(clip.end,272/30)
  assert.equal(clip.end,clip.duration)
  assert.equal(clip.labels,'en')
  assert.equal(clip.audio,false)
  assert.deepEqual(clip.subtitles,[])
  for (const lang of ['ru','kk']) {
    assert.ok(clip.purpose[lang] && clip.alternative[lang])
    assert.ok(stations.every(station=>station[lang]))
  }
  // The plotted rays can reach the far station via the core. Only the
  // middle station should lie inside the USGS P shadow interval.
  assert.deepEqual(stations.filter(({angle})=>angle>104 && angle<140).map(s=>s.angle),[120])
})

test('pending third-party candidates cannot cause a network request or enter another topic', () => {
  for(const item of earthMedia) {
    if (item.status==='needs_human_curation') {
      assert.equal(item.asset,undefined)
      assert.equal(item.source,undefined)
    } else {
      assert.equal(item.asset.protocol,'file:')
      assert.ok(item.start>=0 && item.start<item.end && item.end<=item.duration)
    }
  }
  for (const mode of ['surface','motion','atmosphere']) assert.equal(clipFor(mode),undefined)
})
