import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFile} from 'node:fs/promises'
import {courses} from '../packages/workspace/src/learning-catalog.mjs'
import {validateCourse} from '../packages/workspace/src/learning-course-schema.mjs'
import {originalLessonMedia,isOriginalLessonVideo} from '../packages/workspace/src/learning-original-media.mjs'
import {learningMedia} from '../packages/workspace/src/learning-material-registry.mjs'
import {lessonProvenance,readLessonMedia} from '../packages/workspace/src/learning-provenance.mjs'
import {originalFrame,originalSeek} from '../packages/workspace/src/learning-original-video-window.mjs'
import photometry from '../packages/workspace/src/learning-photometry.json' with {type:'json'}
import sampling from '../packages/workspace/src/learning-statistics.json' with {type:'json'}

const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons))
test('origins are original and exact IDs; changing the scientific source or inserting a URL does not grant media rights',()=>{
 for(const [id,spec,task,pkg] of [
  ['original-distance-signal','stellar-distance','twice-distance',photometry],
  ['original-sample-means','sample-variation','sample-result',sampling],
 ]){
  assert.deepEqual(validateCourse(pkg),[])
  const lesson=lessons.find(x=>x.id===spec),media=originalLessonMedia[id],video=media.video
  assert(lesson&&lesson.tasks.some(x=>x.id===task))
  assert.equal(lesson.video,media.video)
  assert.equal(video.lesson,spec);assert.equal(video.task,task)
  assert.equal(learningMedia(id),media);assert.equal(media.rights,'original')
  assert.equal(video.duration,40);assert.equal(video.fps,25)
  assert.equal(isOriginalLessonVideo(video),true)
  assert.equal(isOriginalLessonVideo({...video}),false)
  assert.equal(readLessonMedia({...video,source:'https://example.org/movie.mp4'}),null)
  const provenance=lessonProvenance(lesson)
  assert.equal(provenance.media.kind,'original-local');assert.equal(provenance.media.author,'BAĞYT')
  assert.equal(provenance.missingMedia,false)
  assert(provenance.sources.every(x=>x.rights==='link-only'))
  for(const edit of [{id:'bad-id'},{id,source:lesson.sourceIds[0]},{id,src:'https://example.org/movie.mp4'},
   {id:id==='original-distance-signal'?'original-sample-means':'original-distance-signal'}]){
   const malformed=structuredClone(pkg)
   malformed.course.modules.flatMap(m=>m.lessons).find(x=>x.id===spec).media=edit
   assert(validateCourse(malformed).some(x=>x.startsWith('lesson.media/')))
  }
 }
 assert.equal(lessonProvenance(lessons.find(l=>l.id==='moon-phases')).media.kind,'official-stream')
 assert.equal(lessonProvenance(lessons.find(l=>l.id==='earth-layers')).media.kind,'public-domain-local')
})
const stamp=t=>[0,Math.floor(t/60),t%60].map(x=>String(x).padStart(2,'0')).join(':')+'.000'
test('both real VTT files match the original localized transcript, exact clip boundaries and schema',async()=>{
 for(const {video} of Object.values(originalLessonMedia)){
  assert.deepEqual(video.intervals.map(({start,end})=>[start,end]),[[0,20],[20,40]])
  assert.equal(video.scenes.length,8)
  for(const lang of ['ru','kk']){
   const text=await readFile(new URL(video.captions[lang]),'utf8')
   const expected='WEBVTT\n\n'+video.scenes.map((s,i)=>[i+1,stamp(s.from)+' --> '+stamp(s.to),...s[lang]].join('\n')).join('\n\n')+'\n'
   assert.equal(text,expected)
   assert(video.scenes.every((s,i)=>s.from===i*5&&s.to===s.from+5&&s[lang].length<=2&&s[lang].every(line=>line.length<=44)))
  }
 }
})
test('allow a genuine in-clip seek and clamp both directions to the last in-clip frame',()=>{
 const first={start:0,end:20},second={start:20,end:40}
 assert.equal(originalFrame(first,25),19.96)
 assert.equal(originalFrame(second,25),39.96)
 assert.deepEqual(originalSeek(15,second,25),{position:20,boundary:'before'})
 assert.deepEqual(originalSeek(25,first,25),{position:19.96,boundary:'after'})
 assert.deepEqual(originalSeek(39.5,second,25),{position:39.5,boundary:null})
 assert.deepEqual(originalSeek(39.96,second,25),{position:39.96,boundary:null})
 for(const [part,fps,time] of [[null,25,0],[{start:-1,end:1},25,0],[first,0,0],[first,25,Infinity]]){
  assert.deepEqual(originalSeek(time,part,fps),{position:null,boundary:'invalid'})
 }
})
