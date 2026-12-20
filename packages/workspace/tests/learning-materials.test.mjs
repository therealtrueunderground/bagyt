import assert from 'node:assert/strict';
import {test} from 'node:test';
import sky from '../src/learning-sky.json' with {type:'json'};
import programming from '../src/learning-programming.json' with {type:'json'};
import {attachCourses,validateCourse} from '../src/learning-course-schema.mjs';
import {createLearningStore} from '../src/learning-model.mjs';

const lessons=(pkg)=>pkg.course.modules.flatMap(m=>m.lessons);
const step=(pkg,kind)=>lessons(pkg).flatMap(l=>l.steps).find(s=>s.kind===kind);
test('mixed editors resolve only correctly attributed local assets and cannot replace them by a URL',()=>{
 assert.deepEqual(validateCourse(sky),[]);
 assert.deepEqual(validateCourse(programming),[]);
 const source=structuredClone(sky);
 const result=attachCourses([],[source,programming]);
 assert.equal(result.rejected.length,0);
 const [moon,earth]=result.courses[0].modules[0].lessons;
 assert.deepEqual(moon.steps.map(s=>s.kind),['figure','chart']);
 assert.deepEqual(earth.steps.map(s=>s.kind),['table','sequence']);
 assert.match(moon.steps[0].image.asset,/lunar-lroc\.jpg$/);
 assert.equal(earth.video.rights,'Public Domain');
 assert.equal(earth.video.sha256,'4326f7860a439625b1d74e448c41f53e58c72fbcbcffa0264a6a1d1354cc3b45');
 assert.equal(earth.practice.route,'atlas:earth');
 step(source,'chart').points[0].value=99;
 assert.equal(moon.steps[1].points[0].value,0);
 assert.deepEqual(earth.related.map(x=>x.kind).sort(),['Concept','Profession','Skill']);
 const task=lessons(programming)[0].tasks.find(t=>t.kind==='rule');
 assert.equal(task.id,'threshold-code');assert.equal(task.runtime,'integer-comparison-v1');
 for(const [mutate,failure]of [
  [x=>step(x,'figure').asset='missing-illustration','step.figure.asset/alt/source/rights'],
  [x=>delete step(x,'figure').alt.kk,'step.figure.asset/alt/source/rights'],
  [x=>step(x,'figure').source='nasa-moon-phases','step.figure.asset/alt/source/rights'],
  [x=>step(x,'chart').points[0].value=101,'step.chart.range/unit/origin'],
  [x=>step(x,'chart').unit='seconds','step.chart.range/unit/origin'],
  [x=>step(x,'table').rows[0].pop(),'step.table.shape'],
  [x=>delete step(x,'sequence').items[1].detail.ru,'step.sequence.shape'],
  [x=>lessons(x)[0].media.source='nasa-moon-phases','lesson.media/source/rights'],
  [x=>lessons(x)[1].media.id='unregistered-video','lesson.media/source/rights'],
  [x=>x.sources[2].rights='replacement-permission','source.title/credit/href/rights'],
  [x=>x.links=x.links.filter(e=>e.type!=='lesson-uses'),'link.missing:lesson-uses'],
 ]){
  const broken=structuredClone(sky);mutate(broken);
  assert(validateCourse(broken).some(message=>message.includes(failure)),failure);
 }
});
test('draft, in-review or withdrawn packages are excluded, never interpreted or substituted by order',()=>{
 for(const stage of ['draft','in-review','withdrawn']){
  const inactive={...sky,editorial:stage};
  assert.deepEqual(validateCourse(inactive),[]);
  const catalogue=attachCourses([],[inactive,programming]);
  assert.deepEqual(catalogue.courses.map(x=>x.id),['programming']);
  assert(catalogue.rejected[0].errors.includes('catalog.unreviewed'));
 }
 const local={value:null,getItem(){return this.value},setItem(k,value){this.value=value}};
 const active=attachCourses([],[sky,programming]).courses;
 const learner=createLearningStore(local,active);
 learner.attempt('moon-phases','origin','view');
 learner.rememberStep('moon-phases','step:phase-lit-curve');
 const previous=local.value;
 const inactive=attachCourses([],[{...sky,editorial:'withdrawn'},programming]).courses;
 assert.equal(createLearningStore(local,inactive).visit('moon-phases'),false);
 assert.equal(local.value,previous);
 const reopened=createLearningStore(local,active);
 assert.equal(reopened.summary('moon-phases').completed,true);
 assert.equal(reopened.snapshot().lessons['moon-phases'].position,'step:phase-lit-curve');
 const bad=structuredClone(programming);
 lessons(bad)[0].tasks.find(t=>t.kind==='rule').runtime='different-language';
 assert(validateCourse(bad).includes('task.rule.runtime'));
});
