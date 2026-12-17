import cards from './learning-original-media/cards.json' with {type:'json'};

// These two original BAĞYT works are bundled assets, not licensed copies of
// publisher media. Scientific citations stay in the lesson, not in this record.
const entry=(id,card,asset,diagram,ru,kk)=>Object.freeze({
 rights:'original',
 video:Object.freeze({...card,id,kind:'original-local',mediaRevision:1,author:'BAĞYT',
  asset,diagram,captions:Object.freeze({ru,kk})})
});
export const originalLessonMedia=Object.freeze({
 'original-distance-signal':entry('original-distance-signal',cards.photometry,
   new URL('./learning-original-media/photometry.mp4',import.meta.url).href,
   new URL('./learning-original-media/photometry.svg',import.meta.url).href,
   new URL('./learning-original-media/photometry.ru.vtt',import.meta.url).href,
   new URL('./learning-original-media/photometry.kk.vtt',import.meta.url).href),
 'original-sample-means':entry('original-sample-means',cards.sampling,
   new URL('./learning-original-media/sampling.mp4',import.meta.url).href,
   new URL('./learning-original-media/sampling.svg',import.meta.url).href,
   new URL('./learning-original-media/sampling.ru.vtt',import.meta.url).href,
   new URL('./learning-original-media/sampling.kk.vtt',import.meta.url).href)
});
export const isOriginalLessonVideo=video=>Object.values(originalLessonMedia).some(m=>m.video===video);
