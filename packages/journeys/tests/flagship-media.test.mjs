import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { externalFilms, filmCopy, filmTime, filmTopics, planetExcerpt, seasonCaptions, watchLink } from '../src/flagship-films.ts'
import { clipFor, shootMonths } from '../src/v1-media.ts'

test('NASA SVS 20063: bilingual cues cover the reviewed excerpt, including both offline stills',()=>{
  const clip = clipFor('motion')
  assert.equal(seasonCaptions[0].start,clip.start)
  assert.equal(seasonCaptions.at(-1).end,clip.end)
  assert.equal(clip.audio,false)
  assert.equal(clip.asset.protocol,'file:')
  // Zero-based frame indices at 30000/1001 fps, with the first PTS one frame in.
  for (const [i,n] of [269,320,424,520].entries()) {
    const pts = Math.round((n+1)*1001/30)/1000
    assert.equal(seasonCaptions[i].end,pts)
    assert.equal(seasonCaptions[i+1].start,pts)
  }
  for(const [index,month] of shootMonths.entries()) {
    const cue = seasonCaptions.find(x=>month.at>=x.start && month.at<x.end)
    assert.match(cue.ru,index===0?/севере лето/:/севере зима/)
    assert.match(cue.kk,index===0?/Солтүстікте жаз/:/Солтүстікте қыс/)
  }
})

test('NASA caption endpoints, whole-second lead-ins, no account, tracker or embed URL',()=>{
  const {planets,crew} = externalFilms
  assert.equal(watchLink(planets),'https://www.youtube.com/watch?v=y6D3qUPEVGA&t=5s')
  assert.equal(watchLink(crew),'https://www.youtube.com/watch?v=1TtdOVbWjXo&t=99s')
  // JPL EIA-608 groups 4–6 and 7–10; NASA Earth SRT groups 16–17 and 18–19.
  const ranges = x=>x.captions.map(c=>filmTime(c.start)+'–'+filmTime(c.end))
  assert.deepEqual(ranges(planets),['00:05,500–00:13,567','00:14,267–00:21,567'])
  assert.deepEqual(ranges(crew),['01:39,938–01:51','01:51–01:57,979'])
  for(const film of [planets,crew]) {
    assert.match(film.source,/^https:\/\/(www\.jpl|science)\.nasa\.gov\//)
    assert.match(film.sha256,/^[a-f0-9]{64}$/)
    assert.ok(!('asset' in film))
  }
})

test('the silent JPL file is distinct from YouTube; captions follow the trimmed local timeline',()=>{
  const clip = planetExcerpt
  assert.equal(clip.status,'frames_checked')
  assert.equal(clip.audio,false)
  assert.equal(clip.credit,'Courtesy NASA/JPL-Caltech.')
  assert.equal(clip.asset.protocol,'file:')
  const bytes = readFileSync(clip.asset)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),clip.sha256)
  assert.ok(bytes.includes(Buffer.from('V_VP8')))
  assert.equal(clip.start,0)
  const [first,last] = externalFilms.planets.captions
  assert.equal(Math.round(first.start*30),165)
  assert.equal(Math.round(last.end*30),647)
  assert.ok(Math.abs(clip.end-(647-165)/30)<0.001)
  assert.equal(clip.captions.length,2)
  for (const [i,c] of clip.captions.entries()) {
    const original = externalFilms.planets.captions[i]
    for(const field of ['start','end']) assert.ok(Math.abs(c[field]+first.start-original[field])<0.0011)
    assert.ok(c.start<c.end && c.end<=clip.end)
    for(const lang of ['ru','kk']) assert.match(c[lang],i===0?/365/:/687/)
  }
})

test('all three studies offer a bilingual offline comparison, not just a link',()=>{
  assert.deepEqual(filmTopics,['seasons','planets','crew'])
  for (const id of filmTopics) {
    const film = filmCopy[id]
    assert.equal(film.views.length,2)
    assert.equal(film.caption.length,2)
    const cues = id==='seasons'?seasonCaptions:externalFilms[id].captions
    for (const line of [film.title,film.question,film.answer,film.reveal,...film.views,...film.caption,...cues]) {
      for (const key of ['ru','kk']) assert.ok(line[key].trim().length)
      assert.notEqual(line.ru,line.kk)
    }
    for(const lang of ['ru','kk']) assert.notEqual(film.caption[0][lang],film.caption[1][lang])
    for(const cue of cues) assert.ok(cue.start>=0 && cue.start<cue.end)
  }
  // The photo exercise uses the separately credited Apollo 17 file, not a
  // cropped YouTube preview or a purported ISS photograph.
  const src = new URL('../../../ui/media/apollo17-earth.jpg',import.meta.url)
  assert.equal(createHash('sha256').update(readFileSync(src)).digest('hex'),
    'abd85fa8a10f016f5bb8fdc154d9f72e41ef11197d95953a7fcfa41bc8c7c810')
})
