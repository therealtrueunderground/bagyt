import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { courses, nasaSpotlite } from '../src/learning-catalog.mjs';
import { createLearningStore, learningKey, locales, videoUrls } from '../src/learning-model.mjs';

const lessons = courses.flatMap(c => c.modules.flatMap(m => m.lessons));
const assetOrigin = 'https://assets.science.nasa.gov';

test('Only the reviewed MP4/captions origin is available as external native media, not scripts or frames', () => {
  assert.equal(new URL(nasaSpotlite.officialVideo).origin, assetOrigin);
  assert.equal(new URL(nasaSpotlite.captionsEvidence).origin, assetOrigin);
  for (const host of ['desktop', 'mobile']) {
    const cfg = new URL('../../../apps/' + host + '/src-tauri/tauri.conf.json', import.meta.url);
    const csp = JSON.parse(readFileSync(cfg, 'utf8')).app.security.csp;
    const directives = csp.split(';').map(s => s.trim().split(/\s+/));
    const source = name => directives.filter(([key]) => key === name).map(([, ...values]) => values);
    assert.deepEqual(source('media-src'), [["'self'", assetOrigin]], host);
    assert.deepEqual(source('frame-src'), [["'none'"]], host);
    assert.deepEqual(source('script-src'), [["'self'"]], host);
    assert.deepEqual(source('default-src'), [["'none'"]], host);
    assert.deepEqual(source('connect-src'), [['ipc:', 'http://ipc.localhost', 'https://ipc.localhost']], host);
  }
});

test('Keep the restricted eClips upload out of YouTube and preserve both text-aligned NASA chapters', () => {
  assert.deepEqual(nasaSpotlite.excerpts.map(c => [c.start, c.end]), [[17, 68], [68, 153]]);
  const publicFilm = nasaSpotlite.supplement;
  assert.notEqual(publicFilm.youtubeId, nasaSpotlite.youtubeId);
  for (const language of locales) {
    const embed = new URL(videoUrls(publicFilm, language).embed);
    assert.equal(embed.origin, 'https://www.youtube-nocookie.com');
    assert.equal(embed.pathname, '/embed/u1oZ_2wMtzA');
    assert.equal(embed.searchParams.get('start'), '12');
    assert.equal(embed.searchParams.get('end'), '42');
    assert.equal(embed.searchParams.get('hl'), language);
    for (const opt of ['controls', 'fs', 'playsinline', 'cc_load_policy']) assert.equal(embed.searchParams.get(opt), '1');
    assert.notEqual(embed.searchParams.get('autoplay'), '1');
  }
  for (const bad of [{start:-1}, {end:12}, {end:Infinity}, {youtubeId:'not-a-video/?'}])
    assert.throws(() => videoUrls({ ...publicFilm, ...bad }), RangeError);
});

test('Earth uses the reviewed USGS original and only its local Theora fallback', () => {
  const film = lessons.find(l => l.id === 'earth-layers').video;
  assert.equal(film.status, 'frames_checked');
  assert.equal(film.rights, 'Public Domain');
  assert.equal(film.audio, false);
  assert.equal(film.duration, 272 / 30);
  assert.equal(createHash('sha256').update(readFileSync(film.asset)).digest('hex'), film.sha256);
  assert.equal(film.sha256, '4326f7860a439625b1d74e448c41f53e58c72fbcbcffa0264a6a1d1354cc3b45');
  const fallback = readFileSync(new URL('./shadowzone.ogv', film.asset));
  assert.equal(fallback.subarray(0, 4).toString('ascii'), 'OggS');
  assert.equal(createHash('sha256').update(fallback).digest('hex'), '48baf8ba5a6caca92eac45cfef5cc6edea1f10de806a9d79f8d6230e40e7ae25');
});

test('All lessons preserve bilingual explanations, exercise feedback and an independent draft after navigation', () => {
  const data = new Map();
  const storage = { getItem:key=>data.get(key), setItem:(key, value)=>data.set(key, value) };
  const state = createLearningStore(storage, courses);
  assert.equal(new Set(lessons.map(l => l.id)).size, lessons.length);
  for (const lesson of lessons) {
    assert(lesson.tasks.length && lesson.theory.length, lesson.id);
    for (const language of locales) {
      assert(lesson.title[language] && lesson.why[language] && lesson.theory.every(p=>p[language]));
      for (const task of lesson.tasks) assert(task.prompt[language] && task.hint[language] && task.explanation[language], task.id);
    }
    state.visit(lesson.id);
    state.draft(lesson.id, lesson.tasks[0].id, lesson.id);
    assert.equal(state.summary(lesson.id).done, 0);
  }
  const restored = createLearningStore(storage, courses).snapshot();
  for (const lesson of lessons) assert.equal(restored.lessons[lesson.id].tasks[lesson.tasks[0].id].draft, lesson.id);
});


test('idle lesson tab cannot erase another attempt or draft when it navigates', () => {
  let raw=null;
  const storage={getItem:()=>raw,setItem:(_,data)=>{raw=data;}};
  const a=createLearningStore(storage,courses), b=createLearningStore(storage,courses);
  assert.equal(a.attempt('cover-contrast','transfer','dark'),'correct');
  b.visit('moon-phases');
  b.draft('station-scale','area','0,48 м²');
  a.visit('cover-contrast');
  const out=JSON.parse(raw);
  assert.equal(out.lessons['cover-contrast'].tasks.transfer.attempts[0].status,'correct');
  assert.equal(out.lessons['station-scale'].tasks.area.draft,'0,48 м²');
});

test('an unknown lesson data version remains unchanged even after a new local answer', () => {
  const payload='{"version":2,"lessons":{"custom":{}}}';
  let raw=payload;
  const storage={getItem:(key)=>key===learningKey?raw:null,setItem:(_,data)=>{raw=data;}};
  const a=createLearningStore(storage,courses);
  a.visit('cover-contrast');a.draft('cover-contrast','transfer','dark');
  assert.equal(a.persistenceFailed(),true);
  assert.equal(a.snapshot().lessons['cover-contrast'].tasks.transfer.draft,'dark');
  assert.equal(raw,payload);
});
