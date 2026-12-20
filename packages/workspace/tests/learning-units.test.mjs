import assert from 'node:assert/strict';
import {test} from 'node:test';
import {courses} from '../src/learning-catalog.mjs';
import {numericLessonContract,evaluateLessonQuantity,quantityUnitOmitted} from '../src/learning-units.mjs';

const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons));
const numeric=id=>lessons.find(l=>l.id===id).tasks.find(t=>t.kind==='numeric');

test('a bare number is read in the task base unit, and the UI can suggest writing the unit',()=>{
 const tasks=lessons.flatMap(l=>l.tasks.filter(t=>t.kind==='numeric'&&numericLessonContract(t)).map(t=>[l.id,t]));
 assert(tasks.length>=3);
 for(const [id,task] of tasks){
  const bare=String(task.expected).replace('.',',');
  assert.equal(evaluateLessonQuantity(task,bare),'correct',id);
  assert.equal(evaluateLessonQuantity(task,' '+bare+' '),'correct',id);
  assert.equal(quantityUnitOmitted(task,bare),true,id);
  assert.equal(evaluateLessonQuantity(task,String(task.expected*3+1)),'incorrect',id);
 }
 assert.equal(evaluateLessonQuantity(numeric('virtual-circuit'),'0.25'),'correct');
 assert.equal(evaluateLessonQuantity(numeric('virtual-circuit'),'250'),'incorrect');
 assert.equal(quantityUnitOmitted(numeric('virtual-circuit'),'0,25 А'),false);
 assert.equal(quantityUnitOmitted(numeric('virtual-circuit'),'abc'),false);
 for(const bad of ['','abc','1 2','0,25 А А','--1'])assert.equal(evaluateLessonQuantity(numeric('virtual-circuit'),bad),'format',bad);
});
