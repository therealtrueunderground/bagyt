import {originalLessonMedia} from './learning-original-media.mjs';
import {message as T} from './learning-model.mjs';
import {clipFor} from '../../journeys/src/v1-media.ts';

const phasesSource = 'https://science.nasa.gov/eclips/videos/moon-phases-and-shadows/';
export const nasaSpotlite = Object.freeze({
  author: 'NASA eClips / Arizona State Preparatory Academy',
  language: 'en',
  youtubeId: '_5AG2dFxe4s', // Historical reference only. Never used as an embed.
  supplement:Object.freeze({
    youtubeId:'u1oZ_2wMtzA', start:12, end:42,
    title:T('Фазы Луны за месяц: вид из северного полушария','Бір айдағы Ай фазалары: солтүстік жарты шардан көрініс'),
    source:'https://science.nasa.gov/svs/moon-phase-and-libration-2026/',
  }),
  officialVideo: 'https://assets.science.nasa.gov/content/dam/science/cds/eclips/assets/videos/spotlite-moon-phases-and-shadows/video.mp4',
  source: phasesSource,
  cover: 'https://svs.gsfc.nasa.gov/4720/',
  captionsEvidence: 'https://assets.science.nasa.gov/content/dam/science/cds/eclips/assets/videos/spotlite-moon-phases-and-shadows/video.en.vtt',
  publisherYouTubeLink: 'https://assets.science.nasa.gov/content/dam/science/cds/eclips/assets/documents/nasa-spotlite-interactive-lesson-moon-phases-and-shadows-student.pdf#page=4',
  // Cue boundaries from publisher captions (integer outward rounding).
  // The linked YouTube upload is private; use NASA's public official stream.
  excerpts: Object.freeze([
    { start:17, end:68, title:T('Почему обычная фаза — не затмение','Неліктен кәдімгі фаза тұтылу емес') },
    { start:68, end:153, title:T('Опыт с лампой и мячом','Шам мен доп арқылы тәжірибе') },
  ].map(Object.freeze)),
});

// Lesson data selects a vetted resource ID. It cannot supply a player URL,
// replace the documented right, or turn an external citation into an asset.
const media=Object.freeze({
 ...originalLessonMedia,
 'moon-eclips':Object.freeze({source:phasesSource,rights:'publisher-stream',video:nasaSpotlite}),
 'earth-shadow-zone':Object.freeze({source:'https://www.usgs.gov/media/videos/shadow-zone',rights:'public-domain',video:clipFor('interior')}),
});
const illustrations=Object.freeze({
 'lunar-surface-map':Object.freeze({
  source:'https://svs.gsfc.nasa.gov/4720/',author:'NASA SVS / LROC · Ernie Wright, Noah Petro',
  rights:'NASA Media Usage Guidelines',
  terms:'https://www.nasa.gov/nasa-brand-center/images-and-media/',
  asset:new URL('../../journeys/src/media/lunar-lroc.jpg',import.meta.url).href,width:1024,height:512
 }),
});
export const learningMedia=id=>typeof id==='string'&&Object.hasOwn(media,id)?media[id]:null;
export const learningIllustration=id=>typeof id==='string'&&Object.hasOwn(illustrations,id)?illustrations[id]:null;
