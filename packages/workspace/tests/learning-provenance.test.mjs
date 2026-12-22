import expectations from '../../../tests/learning-catalog-expectations.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import {courses,nasaSpotlite} from '../src/learning-catalog.mjs';
import {readLessonCitation,readLessonMedia,lessonProvenance} from '../src/learning-provenance.mjs';
import {numericLessonContract,evaluateLessonQuantity,quantityUnitOmitted} from '../src/learning-units.mjs';
import {createLearningStore,learningKey} from '../src/learning-model.mjs';
import photometry from '../src/learning-photometry.json' with {type:'json'};
import {validateCourse} from '../src/learning-course-schema.mjs';

const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons));
test('each delivered lesson identifies its material origins and uses only admitted citations',()=>{
 expectations.expectCatalog(lessons.map(l=>l.id));
 for(const l of lessons){
  const meta=lessonProvenance(l);
  assert.equal(meta.missingSource,false,l.id);
  assert.equal(meta.missingMedia,false,l.id);
  assert.equal(meta.sources.length,l.sources.length,l.id);
  assert(meta.sources.every(s=>s.rights==='link-only'),l.id);
 }
 assert.equal(lessonProvenance(lessons.find(l=>l.id==='signal-delay')).data,'reference-calculation');
 assert.equal(lessonProvenance(lessons.find(l=>l.id==='observation-data')).data,'classroom');
 assert.equal(lessonProvenance(lessons.find(l=>l.id==='sample-variation')).data,'classroom');
 assert.deepEqual(lessons.filter(l=>l.video).map(l=>[l.id,lessonProvenance(l).media.kind]),[
  ['moon-phases','official-stream'],['earth-layers','public-domain-local'],
  ['sample-variation','original-local'],['stellar-distance','original-local']]);
 // Original BAĞYT clips are bundled files with authorship, never a remote stand-in.
 for(const l of lessons.filter(l=>lessonProvenance(l).media?.kind==='original-local')){
  const media=lessonProvenance(l).media;
  assert.equal(media.author,'BAĞYT',l.id);
  assert(media.source.startsWith('file:')&&fs.statSync(new URL(media.source)).size>0,l.id);
 }
});
test('unit factors and dimensions cannot be invented by one lesson; conversions keep exact tolerance',()=>{
 const numeric=(lesson)=>lessons.find(l=>l.id===lesson).tasks.find(t=>t.kind==='numeric');
 const cases=[
  ['station-scale','4800 cm²','0,48 м'],
  ['station-volume','27000 L','27 м²'],
  ['station-resources','450 min','7,5 м'],
  ['signal-delay','1280 мс','1,28 км'],
  ['observation-data','17 нүкте','17 мин'],
  ['virtual-circuit','250 mA','0,25 м'],
  ['conveyor-motion','600 см','6 м²'],
  ['plan-scale','30000 см','300 см²'],
  ['time-limit','30 мин','0,5 м'],
 ];
 // Lessons written in code check their own givens and variants: engineering-course.test.mjs and lessons-continued.test.mjs.
 const inCode=[...expectations.engineering,...Object.values(expectations.continued).flat()];
 assert.deepEqual(lessons.filter(l=>!inCode.includes(l.id)&&l.tasks.some(t=>t.kind==='numeric')).map(l=>l.id).sort(),cases.map(c=>c[0]).sort());
 for(const [lesson,valid,incompatible] of cases){
  const task=numeric(lesson);assert(numericLessonContract(task));assert.equal(evaluateLessonQuantity(task,valid),'correct',lesson);
  assert.equal(evaluateLessonQuantity(task,incompatible),'unit',lesson);
  assert.equal(evaluateLessonQuantity({...task,units:[['м',42]]},valid),'unavailable',lesson);
 }
 assert.equal(evaluateLessonQuantity(numeric('station-scale'),'0,485 м²'),'correct');
 assert.equal(evaluateLessonQuantity(numeric('station-scale'),'0,485001 м²'),'incorrect');
 assert.equal(evaluateLessonQuantity(numeric('observation-data'),'17,5 нүкте'),'range');
 assert.equal(evaluateLessonQuantity(numeric('conveyor-motion'),'−6 м'),'range');
 // A bare number is read in the task's base unit; the UI then recommends writing the unit.
 for(const [lesson] of cases){
  const task=numeric(lesson),bare=String(task.expected).replace('.',',');
  assert.equal(evaluateLessonQuantity(task,bare),'correct',lesson);
  assert.equal(evaluateLessonQuantity(task,' '+bare+' '),'correct',lesson);
  assert.equal(quantityUnitOmitted(task,bare),true,lesson);
  assert.equal(evaluateLessonQuantity(task,String(task.expected*3+1)),'incorrect',lesson);
 }
 assert.equal(evaluateLessonQuantity(numeric('virtual-circuit'),'0.25'),'correct');
 assert.equal(evaluateLessonQuantity(numeric('virtual-circuit'),'250'),'incorrect');
 assert.equal(quantityUnitOmitted(numeric('virtual-circuit'),'0,25 А'),false);
 assert.equal(quantityUnitOmitted(numeric('virtual-circuit'),'abc'),false);
 assert.equal(evaluateLessonQuantity(numeric('conveyor-motion'),'−6'),'range');
 assert.equal(evaluateLessonQuantity(numeric('observation-data'),'17,5'),'range');
 for(const bad of ['','abc','1 2','0,25 А А','--1'])assert.equal(evaluateLessonQuantity(numeric('virtual-circuit'),bad),'format',bad);
 const invalid=structuredClone(photometry);
 invalid.course.modules[0].lessons[0].steps.find(s=>s.kind==='formula').terms[0].unit={ru:'см',kk:'см'};
 assert(validateCourse(invalid).includes('formula.dimensions/provenance'));
});
test('missing attribution can neither offer a media link nor record a new numeric result',()=>{
 const original=lessons.find(l=>l.id==='signal-delay');
 const bad={...original,sources:original.sources.slice(1)};
 assert.equal(lessonProvenance(bad).missingDataSource,true);
 assert.equal(readLessonCitation({...original.sources[0],href:'https://missing-reference.invalid/moon'}),null);
 assert.equal(readLessonMedia({...nasaSpotlite,source:''}),null);
 const originalMedia=lessons.find(l=>l.id==='earth-layers').video;
 assert.equal(readLessonMedia({...originalMedia,rights:''}),null);
 const storage={raw:null,getItem(k){assert.equal(k,learningKey);return this.raw},setItem(k,v){assert.equal(k,learningKey);this.raw=v}};
 const withLesson=l=>[{modules:[{lessons:[l]}]}];
 let store=createLearningStore(storage,withLesson(original));
 assert.equal(store.attempt(original.id,'one-way','1,28 с'),'correct');
 const old=storage.raw;
 store=createLearningStore(storage,withLesson(bad));
 assert.equal(store.attempt(bad.id,'one-way','1,28 с'),'unavailable');
 assert.equal(storage.raw,old);
 assert.equal(store.snapshot().lessons[bad.id].tasks['one-way'].attempts.length,1);
 const invalid=structuredClone(photometry);
 invalid.sources[0].href='https://missing-reference.invalid/formula';
 assert(validateCourse(invalid).includes('source.title/credit/href/rights'));
});
