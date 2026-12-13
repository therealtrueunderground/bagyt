import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { clipFor, earthMedia, shootMonths, shootWindows, stations } from '../src/v1-media.ts'
import { initialEarth } from '../src/earth-model.ts'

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
  for (const mode of ['surface','atmosphere']) assert.equal(clipFor(mode),undefined)
})

test('NASA #20063: one illustrated northern cycle, exact reviewed offline frames and source',()=>{
  const clip=clipFor('motion')
  const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
  assert.equal(clip.status,'frames_checked')
  assert.equal(clip.source,'https://svs.gsfc.nasa.gov/20063/')
  assert.match(clip.original,/^https:\/\/svs\.gsfc\.nasa\.gov\/vis\/a020000\/a020000\/a020063\/seasons_NTSC\.webmhd\.webm$/)
  assert.equal(clip.labels,'en')
  assert.equal(clip.audio,false)
  assert.deepEqual(clip.subtitles,[])
  assert.deepEqual([clip.start,clip.end,clip.duration],[7.5,19.5,30.063])
  assert.equal(hash(clip.asset),clip.sha256)
  assert.equal(clip.sha256,'19362a289d34d2e47f16b85d646103bde76814fd94da6bc08b6e375ca196432c')
  assert.deepEqual(shootMonths.map(x=>[x.at,hash(x.frame)]),[
    [7.5,'5b70176286b0b01c2a17abde6e3b56c5d46195753a2447ec838f5fab909f8a85'],
    [13,'66827758a2684a57ec1355251e387028c2b43b5efc9fae67f8efeb7cb8ee6906']
  ])
  for (const lang of ['ru','kk']) assert.ok(clip.purpose[lang] && clip.alternative[lang])
})

test('photographer uses the current latitude and tilt, not the English season captions',()=>{
  const view=Object.freeze(initialEarth('motion'))
  const options=overrides=>shootWindows({...view,...overrides}).map(x=>x.result)
  assert.deepEqual(options({}),['enough','short'])
  assert.deepEqual(options({latitude:-33.92,longitude:18.42}),['short','enough'])
  assert.deepEqual(options({latitude:0}),['enough','enough'])
  assert.deepEqual(options({latitude:30.84}),['enough','border'])
  assert.deepEqual(options({latitude:-80}),['short','enough'])
  assert.deepEqual(options({tilt:0}),['enough','enough'])
  assert.deepEqual(options({tilt:0,latitude:90}),['horizon','horizon'])
  for (const latitude of [-90,-46,-10,0,15,60,90]) {
    const [june,december]=shootWindows({...view,latitude})
    assert.ok(Math.abs(june.daylightHours+december.daylightHours-24)<1e-8)
  }
})
