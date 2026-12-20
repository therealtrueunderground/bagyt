import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundaryBudget,checkBoundaryRule,readBoundaryResult } from '../packages/workspace/src/learning-code.mjs';
import { createLearningStore } from '../packages/workspace/src/learning-model.mjs';
import { courses } from '../packages/workspace/src/learning-catalog.mjs';
test('restricted expression returns independent results and exposes the boundary error',()=>{
 assert.equal(checkBoundaryRule('x >= 5').status,'correct');
 assert.deepEqual(checkBoundaryRule('x > 5').cases.map(x=>x.actual),[false,false,true]);
 assert.equal(checkBoundaryRule('x > 5').status,'incorrect');
 assert.equal(checkBoundaryRule('x > 4').status,'correct');
 assert.equal(checkBoundaryRule('x != 4').status,'incorrect');
 assert(checkBoundaryRule('x != 4').cases.some(c=>c.actual!==c.expected));
 assert.equal(checkBoundaryRule('x <= -2').status,'incorrect');
 for(const value of ['x >= 5; print(x)','return x >= 5','X >= 5','x>=1e2','x > 1234567']) assert.equal(checkBoundaryRule(value).status,'format');
 assert.equal(checkBoundaryRule('').status,'incomplete');
});
test('rule draft and attempts survive a fresh version-1 learning store without losing another lesson',()=>{
 const m=new Map(),s={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 const initial=createLearningStore(s,courses);
 initial.draft('station-scale','area','0.48 м²');
 initial.attempt('logic-condition','threshold-code','x > 5');
 initial.attempt('logic-condition','threshold-code','x >= 5');
 const fresh=createLearningStore(s,courses);
 assert.deepEqual(fresh.snapshot().lessons['logic-condition'].tasks['threshold-code'].attempts.map(x=>x.status),['incorrect','correct']);
 assert.equal(fresh.snapshot().lessons['station-scale'].tasks.area.draft,'0.48 м²');
 assert.deepEqual(fresh.summary('logic-condition'),{done:1,total:2,completed:false});
});


test('all delivered learning languages obey the finite syntax, instruction and data budgets',()=>{
 const lessons=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons));
 assert.deepEqual(lessons.flatMap(l=>l.tasks.filter(t=>t.kind==='rule').map(t=>[l.id,t.id])),
  [['logic-condition','threshold-code']]); // Virtual automation intentionally has a separate runtime.
 const exact='x'+' '.repeat(boundaryBudget.sourceChars-4)+'>=5';
 assert.equal(exact.length,120);
 assert.equal(checkBoundaryRule(exact).steps,8);
 assert.deepEqual(checkBoundaryRule(exact+' '),{status:'limit',cases:[],steps:0});
 for(const n of [-999999,-1,0,4,5,6,999999])for(const op of ['>=','<=','>','<','==','!=']){
  const result=checkBoundaryRule('x '+op+' '+n);
  assert.equal(result.status,op==='>='&&n===5||op==='>'&&n===4?'correct':'incorrect');
  assert(result.steps<=boundaryBudget.steps&&result.cases.length<=boundaryBudget.outputRows);
  assert.deepEqual(readBoundaryResult(result),result);
 }
 const result=checkBoundaryRule('x >= 5'),copy=readBoundaryResult(result);
 result.cases[0].actual=true;assert.equal(copy.cases[0].actual,false);
 assert.equal(readBoundaryResult(result),null);
 assert.equal(readBoundaryResult({...copy,steps:9}),null);
 assert.equal(readBoundaryResult({...copy,cases:Array(30).fill(copy.cases[0])}),null);
});
