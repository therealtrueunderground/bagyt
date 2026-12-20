import {test} from 'node:test'
import assert from 'node:assert/strict'
import history from '../src/learning-history.json' with {type:'json'}
import {createLearningStore,learningPosition,learningKey} from '../src/learning-model.mjs'

const course=history.course;
const lesson=course.modules.flatMap(m=>m.lessons).find(l=>l.id==='history-label');
const catalogue=(tasks=lesson.tasks,steps=lesson.steps)=>[{modules:[{lessons:[{...lesson,tasks,steps}]}]}];
function storage(raw=null){
 return {bytes:raw,getItem(k){assert.equal(k,learningKey);return this.bytes;},setItem(k,v){assert.equal(k,learningKey);this.bytes=v;}};
}
test('learning bookmarks use stable owned IDs, not the order of tasks or editorial steps',()=>{
 const local=storage(),before=createLearningStore(local,catalogue());
 before.visit(lesson.id);assert.equal(learningPosition(lesson,before.snapshot()),null);
 before.draft(lesson.id,'museum-caption','Синтетический вывод о сравнении дат.');
 assert.deepEqual(learningPosition(lesson,before.snapshot()),{point:'task:museum-caption',available:true});
 const flipped=catalogue([...lesson.tasks].reverse());
 const after=createLearningStore(local,flipped);
 assert.equal(flipped[0].modules[0].lessons[0].tasks[0].id,'museum-caption');
 assert.deepEqual(learningPosition(flipped[0].modules[0].lessons[0],after.snapshot()),{point:'task:museum-caption',available:true});
 assert.equal(after.snapshot().lessons[lesson.id].tasks['museum-caption'].draft,'Синтетический вывод о сравнении дат.');
 assert(after.rememberStep(lesson.id,'step:compare-claims'));
 const extra={...lesson.steps[0],id:'another-comparison'};
 const moved=catalogue(lesson.tasks,[extra,...lesson.steps]),latest=moved[0].modules[0].lessons[0];
 const reload=createLearningStore(local,moved);
 assert.deepEqual(learningPosition(latest,reload.snapshot()),{point:'step:compare-claims',available:true});
 assert.equal(latest.steps.findIndex(s=>s.id==='compare-claims'),1);
});
test('unavailable and invalid positions never jump to another numbered step or lose old answers',()=>{
 const original=JSON.stringify({version:1,lastLesson:'history-label',lessons:{
  'history-label':{position:'step:compare-claims',tasks:{'museum-caption':{draft:'Подтверждённые две отметки',attempts:[]}}},
  'absent-course':{position:'task:a',tasks:{a:{draft:'Неизвестный смежный курс',attempts:[]}}}
 }});
 const local=storage(original),moved=catalogue(lesson.tasks,[{...lesson.steps[0], id:'other-source'}]);
 const current=moved[0].modules[0].lessons[0],s=createLearningStore(local,moved);
 assert.equal(s.visit('history-label'),true);
 assert.deepEqual(learningPosition(current,s.snapshot()),{point:'step:compare-claims',available:false});
 assert.equal(s.rememberStep('history-label','step:compare-claims'),false);
 assert.equal(s.rememberStep('history-label','step:0'),false);
 assert.equal(local.bytes,original);
 assert(s.rememberStep('history-label','step:other-source'));
 assert.equal(JSON.parse(local.bytes).lessons['history-label'].tasks['museum-caption'].draft,'Подтверждённые две отметки');
 assert.equal(JSON.parse(local.bytes).lessons['absent-course'].position,'task:a');
});
