import {test} from 'node:test';
import assert from 'node:assert/strict';
import history from '../packages/workspace/src/learning-history.json' with {type:'json'};
import { attachCourses,createCourseIndex,parseCourse,validateCourse } from '../packages/workspace/src/learning-course-schema.mjs';
import { createLearningStore,evaluate } from '../packages/workspace/src/learning-model.mjs';
const clone=()=>structuredClone(history);
const checkBad=(change,error)=>{const v=clone();change(v);assert(validateCourse(v).some(m=>m.includes(error)),error)};
test('editorial package contract rejects corrupt inputs without modifying or running them',()=>{
 assert.deepEqual(validateCourse(history),[]);
 checkBad(x=>x.schemaVersion=2,'schemaVersion');
 checkBad(x=>delete x.course.title.kk,'course.id/title/subject');
 checkBad(x=>x.sources[0].href='javascript:alert(1)','source.title/credit/href/rights');
 checkBad(x=>delete x.sources[0].rights,'source.title/credit/href/rights');
 checkBad(x=>x.links[0].to='missing-lesson','link.type/endpoints');
 checkBad(x=>x.links.splice(0,1),'link.missing');
 checkBad(x=>x.links[0].type={toString:null},'link.type/endpoints');
 checkBad(x=>x.course.modules[0].lessons[0].sourceIds={includes:1},'lesson.sourceIds');
 checkBad(x=>x.course.modules[0].lessons[0].id=x.course.id,'duplicate');
 assert.equal(parseCourse('[]').ok,false);
 assert.equal(parseCourse('é'.repeat(150000)).errors[0],'package.size');
 assert.equal(parseCourse(JSON.stringify(history)).ok,true);
});
test('a bad or missing package does not remove other courses; drafts are unavailable',()=>{
 const bad=clone();bad.schemaVersion=3;
 const draft=clone();draft.editorial='draft';
 const legacy=[{id:'x',modules:[{lessons:[{id:'x-lesson'}]}]}];
 assert.deepEqual(attachCourses(legacy,[]).courses,legacy);
 const {courses,rejected}=attachCourses(legacy,[bad,history,draft,history]);
 assert.equal(courses.length,2);
 assert.equal(rejected.length,3);
 assert.equal(courses[1].modules[0].lessons[0].steps[0].items[0].href,history.sources[0].href);
 assert.equal(rejected[0].errors[0],'schemaVersion');
 assert(attachCourses(legacy,[draft]).rejected[0].errors.includes('catalog.unreviewed'));
});
test('same search indexes bilingual metadata, result pages remain bounded',()=>{
 const {courses}=attachCourses([],[history]);
 const query=createCourseIndex(courses);
 assert.equal(query('РуКоПиС').total,1);
 assert.equal(query('МҰРАҒАТ').total,2);
 const a=query('',0,1),b=query('',1,1);
 assert.equal(a.total,2);assert.notEqual(a.items[0].lesson.id,b.items[0].lesson.id);
});
test('multiple choice order, match feedback and persistence across old store shape',()=>{
 const {courses}=attachCourses([],[history]);
 const [first,second]=courses[0].modules[0].lessons;
 assert.equal(evaluate(first.tasks[0],'["earliest-known","two-copies"]'),'correct');
 assert.equal(evaluate(first.tasks[0],'["two-copies","two-copies"]'),'format');
 assert.equal(evaluate(first.tasks[0],'["exact-words"]'),'incorrect');
 assert.equal(evaluate(second.tasks[0],'["manuscript","overview"]'),'incorrect');
 assert.equal(evaluate(second.tasks[0],'["overview",""]'),'incomplete');
 assert.equal(evaluate(second.tasks[0],'["overview","manuscript"]'),'correct');
 const map=new Map();
 const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const s=createLearningStore(storage,courses);
 s.attempt(second.id,'source-match','["overview","manuscript"]');
 assert.equal(createLearningStore(storage,courses).summary(second.id).done,1);
});

test('an unavailable package does not erase its old attempts or a future schema',()=>{
 const {courses}=attachCourses([],[history]);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const s=createLearningStore(storage,courses);
 s.attempt('history-draft','evidence-set','["two-copies","earliest-known"]');
 const legacy=[{id:'local',modules:[{lessons:[{id:'legacy-lesson',tasks:[]}]}]}];
 createLearningStore(storage,legacy).visit('legacy-lesson');
 assert.equal(createLearningStore(storage,courses).summary('history-draft').done,1);
 const key=[...map.keys()][0], future=JSON.stringify({version:9,lessons:{later:{tag:'preserve'}}});
 map.set(key,future);
 const readOnly=createLearningStore(storage,courses);readOnly.visit('history-draft');
 assert.equal(readOnly.persistenceFailed(),true);assert.equal(map.get(key),future);
});

test('statistics package adds one complete lesson and validates its reusable sample and host link',async()=>{
 const {default:stats}=await import('../packages/workspace/src/learning-statistics.json',{with:{type:'json'}});
 assert.deepEqual(validateCourse(stats),[]);
 const broken=structuredClone(stats), l=broken.course.modules[0].lessons[0];
 l.steps[0].values=Array(8).fill(1);
 l.studio.context='wrong-course-id';
 const result=validateCourse(broken);
 assert(result.includes('step.values')&&result.includes('lesson.studio'));
 const {courses}=attachCourses([],[stats]);
 assert.match(courses[0].modules[0].lessons[0].steps[0].href,/nist\.gov/);
});

test('photometry course is data only and its two lessons target one registered instrument',async()=>{
 const {default:data}=await import('../packages/workspace/src/learning-photometry.json',{with:{type:'json'}});
 assert.deepEqual(validateCourse(data),[]);
 const {courses}=attachCourses([],[data]);
 const lessons=courses[0].modules[0].lessons;
 assert.equal(lessons.length,2);
 assert(lessons.every(l=>l.studio.lab==='space'&&l.studio.tool==='photometry'));
 assert.equal(createCourseIndex(courses)('фотометрия').total,2);
 assert.equal(evaluate(lessons[0].tasks[0],'half'),'incorrect');
 assert.equal(evaluate(lessons[0].tasks[0],'quarter'),'correct');
 const foreign=structuredClone(data);foreign.course.modules[0].lessons[0].studio.tool='unsupported';
 assert(validateCourse(foreign).includes('lesson.studio'));
});
