import assert from 'node:assert/strict';
import {test} from 'node:test';
import fixture from './learning-catalog-expectations.cjs';
import {courses} from '../packages/workspace/src/learning-catalog.mjs';
import {createLearningStore,knownLearningPoint} from '../packages/workspace/src/learning-model.mjs';
import {createLearningMap,lessonSteps,taskState} from '../packages/workspace/src/learning-navigation.mjs';

const map=createLearningMap(courses);
const memory=()=>({value:null,getItem(){return this.value;},setItem(_,text){this.value=text;}});
const byId=id=>map.rows.find(r=>r.lesson.id===id);

test('EDU-01.03: every published subject and module has a unique place, a real project destination and reversible neighbors',()=>{
 fixture.expectCatalog(map.rows.map(r=>r.lesson.id));
 assert.deepEqual(map.sections.map(d=>[d.id,d.courses.length]),[['nature',5],['technology',3],['expression',3],['society',2]]);
 assert.deepEqual(map.sections.flatMap(d=>d.courses.map(c=>c.id)).sort(),courses.map(c=>c.id).sort());
 const targets={space:'observation-data',engineering:'line-project',programming:'logic-condition',
  russian:'reading-evidence',design:'cover-contrast','history-evidence':'history-label',
  'sampling-data':'sample-variation','stellar-photometry':'stellar-background',
  ...Object.fromEntries(Object.entries(fixture.subjects).map(([k,v])=>[k,v.at(-1)]))};
 for(const row of map.rows){
  const {course,module,lesson,project,previous,next,direction}=row;
  assert(direction.courses.includes(course));
  assert.equal(course.modules[row.moduleNumber-1],module);
  assert(module.lessons.includes(lesson));
  assert.equal(row.lessons[row.number-1],lesson);
  assert.equal(project.id,targets[course.id]);
  assert(project.studio||project.projectLink||project.practice?.route==='cover:design');
  assert.equal(byId(project.id).course,course);
  if(previous)assert.equal(byId(previous.id).next,lesson);else assert.equal(row.number,1);
  if(next)assert.equal(byId(next.id).previous,lesson);else assert.equal(row.number,row.lessons.length);
  const steps=lessonSteps(lesson,{lessons:{}},{canLaunch:true});
  assert.equal(new Set(steps.map(s=>s.point)).size,steps.length);
  assert(steps.every(s=>knownLearningPoint(lesson,s.point)));
  assert.deepEqual(steps.filter(s=>s.point.startsWith('task:')).map(s=>s.kind),lesson.tasks.map(t=>t.kind));
  assert.equal(steps.some(s=>s.kind==='project'),!!(lesson.studio||lesson.projectLink));
  if(lesson.studio)assert(!lessonSteps(lesson,{lessons:{}}).some(s=>s.kind==='project'));
 }
 assert.equal(byId('reading-evidence').lesson.practice.route,'learning:reading');
 assert.equal(byId('reading-evidence').project.projectLink.activity,'poster-lab');
 assert.equal(byId('history-draft').project.projectLink.activity,'source-trace');
});

test('search combines direction, subject and module across both languages without changing course records',()=>{
 const before=JSON.stringify(courses);
 const a=map.search('Природа және',0,8);
 assert(a.total>8);assert.equal(a.items.length,8);
 const seen=new Set(a.items);
 for(let from=8;from<a.total;from+=20)for(const row of map.search('Природа және',from,20).items){assert(!seen.has(row));seen.add(row);}
 assert.equal(seen.size,a.total);
 assert.deepEqual(map.search('Қоғам История').items.map(r=>r.lesson.id),['history-draft','history-label','source-kind','source-silence','year-zero','out-of-time']);
 assert.equal(map.search('Технологиялар хирургия').total,0);
 assert.equal(JSON.stringify(courses),before);
});

test('unlisted courses stay independent and missing work does not silently point to another subject',()=>{
 const independent=structuredClone(courses.find(c=>c.id==='russian'));
 independent.id='independent-work';independent.modules=independent.modules.slice(0,1);
 const item=independent.modules[0].lessons[0];item.id='other-text';delete item.projectLink;
 const table=createLearningMap([independent,courses[0]]);
 assert.equal(table.rows[0].direction.id,'independent');
 assert.equal(table.rows[0].project,undefined);
 assert.equal(table.rows[0].next,undefined);
 assert.equal(table.search('Отдельные материалы').items[0].lesson,item);
 assert.deepEqual(createLearningMap([]).sections,[]);
});

test('a visit is not a check: repair, pending review, edit and explicit reflection remain distinct on reopening',()=>{
 const storage=memory(),s=createLearningStore(storage,courses);
 const lesson=byId('history-label').lesson;
 const status=(key,store=s)=>lessonSteps(lesson,store.snapshot()).find(r=>r.point===key).state;
 const mark=(task,v)=>s.attempt(lesson.id,task,v);
 s.visit(lesson.id);s.rememberStep(lesson.id,'project');
 assert.equal(status('project'),'activity');
 assert.equal(status('task:source-match'),'empty');
 assert.equal(mark('source-match','["manuscript","overview"]'),'incorrect');
 assert.equal(status('task:source-match'),'revise');
 assert.equal(mark('source-match','["overview","manuscript"]'),'correct');
 assert.equal(status('task:source-match'),'correct');
 const id='museum-caption',point='task:'+id;
 assert.equal(mark(id,'Данных недостаточно для этого вывода.'),'review');
 assert.equal(status(point),'review');
 s.draft(lesson.id,id,'Это другой вариант');
 assert.equal(status(point),'draft');
 assert.equal(s.reflect(lesson.id,id),false);
 mark(id,'Рукопись не заменяет запись речи.');
 assert.equal(s.reflect(lesson.id,id),true);
 const resumed=createLearningStore(storage,courses);
 assert.equal(status(point,resumed),'reflected');
 assert.equal(resumed.summary(lesson.id).completed,true);
 assert.equal(taskState({draft:'новое',attempts:[{value:'прежнее',status:'correct'}]}),'draft');
});

test('a saved model comparison and a source bookmark are distinct from solving an exercise',()=>{
 const storage=memory(),s=createLearningStore(storage,courses);
 const lesson=byId('route-length').lesson,unit=lesson.steps[0],id=lesson.id;
 const status=()=>lessonSteps(lesson,s.snapshot(),{comparison:s.savedInquiry(id)}).find(r=>r.point==='step:'+unit.id).state;
 assert.equal(status(),'material');
 assert.equal(s.pinReference(id,'step:'+unit.id),'pinned');
 assert.equal(status(),'pinned');
 const pair={schema:1,edition:lesson.editorialVersion,kind:'scale',step:unit.id,a:1000,b:2000};
 assert.equal(s.saveInquiry(id,pair,null),'saved');
 assert.equal(status(),'compared');
 assert.equal(s.summary(id).done,0);
});
