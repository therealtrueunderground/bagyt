import assert from 'node:assert/strict';
import {test} from 'node:test';
import fixture from './learning-catalog-expectations.cjs';
import scenarios from './learning-breadth-cases.cjs';
import {subjectPackages} from '../packages/workspace/src/learning-breadth.mjs';
import {courses, rejectedCourses, searchCourses, subjectLessonHints} from '../packages/workspace/src/learning-catalog.mjs';
import {parseCourse, attachCourses, validateCourse} from '../packages/workspace/src/learning-course-schema.mjs';
import {inquiryValues, inquiryResult, readInquiryPair} from '../packages/workspace/src/learning-inquiry.mjs';
import {createLearningStore, learningKey} from '../packages/workspace/src/learning-model.mjs';

const all=c=>c.modules.flatMap(m=>m.lessons);
const lesson=id=>courses.flatMap(all).find(l=>l.id===id);
const step=l=>l.steps.find(s=>s.inquiry);
function comparison(id,a,b) {
 const l=lesson(id),s=step(l);
 return {schema:1,edition:l.editorialVersion,step:s.id,kind:s.inquiry.kind,a,b};
}
function memory(value=null) {
 return {value,blocked:false,
  getItem(key){assert.equal(key,learningKey);return this.value;},
  setItem(key,text){assert.equal(key,learningKey);if(this.blocked)throw Error('quota');this.value=text;},
 };
}

test('EDU-05.03: each registered path has two modules, local sources, an occupation, a study and a separate project link',()=>{
 fixture.expectCatalog(courses.flatMap(all).map(l=>l.id));
 assert.deepEqual(rejectedCourses,[]);
 assert.deepEqual(subjectPackages.map(p=>p.course.id),Object.keys(fixture.subjects));
 assert.deepEqual(Object.keys(subjectLessonHints).sort(),[...Object.values(fixture.subjects).flat(),...fixture.engineering,...Object.values(fixture.continued).flat()].sort());
 for(const pkg of subjectPackages) {
  assert.equal(parseCourse(JSON.stringify(pkg)).ok,true);
  const draft=structuredClone(pkg);draft.editorial='in-review';
  assert.deepEqual(attachCourses([], [draft]).rejected[0].errors,['catalog.unreviewed']);
  // The first modules come from the reviewed package; lessons written in code only follow them.
  const c=courses.find(v=>v.id===pkg.course.id),more=fixture.continued[c.id]??[],ls=all(c).slice(0,fixture.subjects[c.id].length),path=scenarios.find(s=>s.subject===c.id);
  assert.deepEqual(ls.map(l=>l.id),fixture.subjects[c.id]);
  assert.deepEqual(all(c).slice(ls.length).map(l=>l.id),more);
  assert.equal(c.modules.length,more.length?3:2);
  assert.deepEqual(ls.filter(step).map(l=>l.id),[path.compare.lesson]);
  assert.deepEqual(ls.filter(l=>l.projectLink).map(l=>l.projectLink.activity),[path.notebook]);
  assert.equal(ls.at(-1).tasks.at(-1).kind,'open');
  for(const locale of ['ru','kk']){
   const results=searchCourses(c.subject[locale]);
   assert.deepEqual(results.items.filter(r=>r.course===c).map(r=>r.lesson.id),[...fixture.subjects[c.id],...more]);
   for(const l of ls){
    assert(l.sources.length>0);
    assert(l.sources.every(s=>s.rights==='link-only'));
    assert(l.theory.length>=3&&l.steps.length>=1);
    assert.deepEqual(l.related.map(e=>e.kind).sort(),['Concept','Profession','Skill']);
    assert.deepEqual(subjectLessonHints[l.id][locale],[l.question[locale],l.tasks[0].hint[locale],l.check[locale]]);
    assert(l.check[locale].endsWith('?')||l.check[locale].endsWith('.'));
   }
  }
 }
});

for(const item of scenarios){
 test(item.subject+': empty, wrong, repaired, self-review and cold restore of every task',()=>{
  const ids=fixture.subjects[item.subject],storage=memory();
  const store=createLearningStore(storage,courses);
  for(const [i,id] of ids.entries()){
   assert.deepEqual(lesson(id).tasks.map(t=>t.id),[...item.tasks[i].map(t=>t[0]),...(i===2?[item.writing]:[])]);
   for(const [name,bad,ok,status='incorrect'] of item.tasks[i]){
    const answer=v=>store.attempt(id,name,Array.isArray(v)?JSON.stringify(v):v);
    assert.equal(answer(''),'incomplete');
    assert.equal(answer(bad),status);
    assert.equal(store.summary(id).completed,false);
    assert.equal(answer(ok),'correct');
   }
   if(i===2){
    const t=item.writing;
    assert.equal(store.attempt(id,t,'не знаю'),'expand');
    assert.equal(store.reflect(id,t),false);
    assert.equal(store.attempt(id,t,item.text[0]),'review');
    store.draft(id,t,item.text[1]+' ...');
    assert.equal(store.reflect(id,t),false,'an edited draft is not the submitted version');
    assert.equal(store.summary(id).completed,false);
    assert.equal(store.attempt(id,t,item.text[1]),'review');
    assert.equal(store.reflect(id,t),true);
    assert.equal(store.reflect(id,t),false);
   }
   assert.equal(store.summary(id).completed,true);
  }
  assert.equal(store.rememberStep(ids[2],'project'),true);
  assert.equal(store.rememberStep(ids[0],'project'),false);
  const reopened=createLearningStore(storage,courses);
  assert(ids.every(id=>reopened.summary(id).completed));
  const written=reopened.snapshot().lessons[ids.at(-1)].tasks[item.writing];
  assert.equal(written.draft,item.text[1]);
  assert.deepEqual(written.attempts.map(a=>a.status),['expand','review','review','reflected']);
 });

 test(item.subject+': model boundaries, invalid editions and cross-tab overwrites',()=>{
  const {lesson:id,a,b,kind,row,values}=item.compare;
  const l=lesson(id),m=step(l).inquiry,allowed=inquiryValues(m);
  assert.equal(m.kind,kind);
  for(const locale of ['ru','kk']){
   const result=v=>inquiryResult(m,v,locale);
   assert.deepEqual([result(a)[row][1],result(b)[row][1]],values);
   for(const v of [undefined,NaN,-1,1.5,String(a),allowed.at(-1)+1])assert.equal(result(v),null);
  }
  assert.equal(inquiryResult(m,a,'en'),null);
  const pair=comparison(id,a,b),storage=memory();
  const store=createLearningStore(storage,courses),other=createLearningStore(storage,courses);
  for(const fields of [{schema:2},{edition:2},{a:b},{a:String(a)},{kind:'other'},{step:'absent'},{result:999}]){
   const bad={...pair,...fields};
   assert.equal(readInquiryPair(l,bad),null);
   assert.equal(store.saveInquiry(id,bad,null),'unavailable');
   assert.equal(storage.value,null);
  }
  const key=l.tasks[0].id;
  store.draft(id,key,'черновик');
  assert.equal(store.pinReference(id,'step:'+pair.step),'pinned');
  const references=store.savedReferences(id);
  assert.equal(store.saveInquiry(id,pair,null),'saved');
  assert.equal(store.summary(id).done,0,'recording the comparison does not grade a task');
  const swapped={...pair,a:b,b:a},before=storage.value;
  assert.equal(other.saveInquiry(id,swapped,null),'changed');
  assert.equal(storage.value,before);
  store.draft(id,key,'өзгерген нұсқа');
  assert.equal(other.saveInquiry(id,swapped,pair),'saved');
  assert.equal(store.saveInquiry(id,pair,pair),'changed');
  const fresh=createLearningStore(storage,courses);
  assert.deepEqual(fresh.savedInquiry(id),swapped);
  assert.deepEqual(fresh.savedReferences(id),references);
  assert.equal(fresh.snapshot().lessons[id].tasks[key].draft,'өзгерген нұсқа');
 });
}

test('every permitted input recomputes the appropriate closed system, overlap, bilingual text, scale or time budget',()=>{
 const signature=(id,row)=>{const m=step(lesson(id)).inquiry;return inquiryValues(m).map(v=>inquiryResult(m,v,'kk')[row][1]);};
 assert.deepEqual(signature('water-ledger',2),Array(21).fill('100 г'));
 assert.deepEqual(signature('water-ledger',1),Array.from({length:21},(_,i)=>(100-i)+' г'));
 assert.deepEqual(signature('season-overlap',2),'001233210000'.split(''));
 assert.deepEqual(signature('clear-actor',1),['Ол залды ашады.','Залды Айша ашады.','Залды Дана ашады.']);
 assert.deepEqual(signature('route-length',1),['30 см','15 см','6 см']);
 assert.deepEqual(signature('route-length',2),Array(3).fill('300 м'));
 assert.deepEqual(signature('last-half-hour',1),['6','4','2','0']);
 assert.deepEqual(signature('last-half-hour',2),['0','6','9','10']);
});

test('reject ambiguous, inconsistent or unknown models and project links without disturbing existing courses',()=>{
 const edits={
  mass:m=>{m.salt=21;},overlap:m=>{m.end=m.start-1;},notice:m=>{m.versions[0].notice.kk=m.versions[1].notice.kk;},
  scale:m=>{m.segments[0]=0;},allocation:m=>{m.outputs=[0,3,2];},
 };
 for(const pkg of subjectPackages){
  const malformed=structuredClone(pkg),ls=all(malformed.course),l=ls.find(step),unit=step(l);
  edits[unit.inquiry.kind](unit.inquiry);
  assert.deepEqual(inquiryValues(unit.inquiry),[]);
  assert(validateCourse(malformed).includes('step.inquiry'));
  unit.inquiry.kind='future';
  assert(validateCourse(malformed).includes('step.inquiry'));
  l.steps.push({...unit,id:'other'});
  ls.at(-1).projectLink.activity='unknown';
  assert(validateCourse(malformed).includes('lesson.duplicate-inquiry'));
  assert(validateCourse(malformed).includes('lesson.projectLink'));
  assert.deepEqual(attachCourses(courses,[malformed]).courses.map(c=>c.id),courses.map(c=>c.id));
 }
});

test('quota failure, corrupt storage, unknown revisions, hidden courses and later edits never replace the saved comparison',()=>{
 const id='water-ledger',pair=comparison(id,1,20);
 const storage=memory();
 const store=createLearningStore(storage,courses);
 store.draft(id,'exhibit','оставить текст');
 const before=storage.value;
 storage.blocked=true;
 assert.equal(store.saveInquiry(id,pair,null),'storage');
 assert.equal(store.persistenceFailed(),true);
 assert.equal(store.savedInquiry(id),null);
 assert.equal(storage.value,before);
 assert.equal(store.snapshot().lessons[id].position,'task:exhibit');
 storage.blocked=false;
 assert.equal(store.saveInquiry(id,pair,null),'saved');
 const hidden=createLearningStore(storage,courses.filter(c=>c.id!=='water-changes'));
 hidden.draft('plan-scale','ground','300 м');
 assert.deepEqual(createLearningStore(storage,courses).savedInquiry(id),pair);
 const object=JSON.parse(storage.value);
 object.lessons[id].comparison.edition++;
 storage.value=JSON.stringify(object);
 const future=createLearningStore(storage,courses),original=storage.value;
 assert.equal(future.savedInquiry(id),'unsupported');
 assert.equal(future.saveInquiry(id,pair,null),'unsupported');
 assert.equal(storage.value,original);
 future.draft(id,'exhibit','новая подпись');
 assert.deepEqual(JSON.parse(storage.value).lessons[id].comparison,object.lessons[id].comparison);
 storage.value='invalid';
 assert.equal(future.saveInquiry(id,pair,null),'storage');
 assert.equal(storage.value,'invalid');
});
