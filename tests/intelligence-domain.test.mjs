import test from 'node:test';
import assert from 'node:assert/strict';
import {compileExpression,evaluatePlot,newIntelligenceProject,parseSyntheticCSV,createTraining,snapshotAttempt,decodeIntelligenceProject,isIntelligence,syntheticRows} from '../packages/workspace/src/intelligence-domain.ts';
const approx=(a,b,e=1e-4)=>assert(Math.abs(a-b)<e,a+' ≠ '+b);
function settings(kind,rows=syntheticRows(kind)){return {...newIntelligenceProject().data,kind,rows,epochs:250};}
function finished(data){const t=createTraining(data);while(!t.done)t.step();return t;}
test('parser respects precedence, rejects names/properties/groups and bounds evaluation',()=>{
 const s=compileExpression('a*sin(pi/2)+2^3^2-x*4+b');
 assert.equal(s(3,2,1),503);assert.equal(compileExpression('-x^2')(3,0,0),-9);assert.equal(compileExpression('x^-2')(2,0,0),.25);
 for(const rejected of ['window.location','constructor(x)','alert(1)','1;2','x(y)','x[1]','1e309','()', '('.repeat(30)+'2'+')'.repeat(30)])assert.throws(()=>compileExpression(rejected));
 assert(Number.isNaN(compileExpression('1/0')(0,0,0)));
});
test('plot estimates area and derivative; domain, cusp and range handling',()=>{
 const p={...newIntelligenceProject().plot,formula:'x^2',from:0,to:2,point:1};
 const r=evaluatePlot(p);approx(r.integral,8/3);approx(r.derivative,2);
 assert.equal(evaluatePlot({...p,formula:'abs(x-1)'}).derivative,null);
 assert.equal(evaluatePlot({...p,formula:'1/(x-1)'}).integral,null);
 assert.equal(evaluatePlot({...p,formula:'sqrt(x)',from:-1}).integral,null);
 assert.equal(evaluatePlot({...p,point:3}).value,null);
 assert.equal(evaluatePlot({...p,from:3}).error,'RANGE');
});
test('CSV numeric-only rows and explicit diagnostics',()=>{
 assert.deepEqual(parseSyntheticCSV('x,y\n.5,1\n-1,2e2'),[{x:.5,y:1},{x:-1,y:200}]);
 for(const nonNumeric of ['name,score\nAda,2','3,=1+1','3,4,5','Infinity,0','x,y\n','1,NaN'])assert.throws(()=>parseSyntheticCSV(nonNumeric));
 assert.throws(()=>parseSyntheticCSV('0,1\n'.repeat(181)),/LIMIT/);
});
test('model uses user data, deterministic disjoint split, original-unit regression prediction',()=>{
 const rows=Array.from({length:24},(_,i)=>({x:i-10,y:3*(i-10)+2}));
 const t=finished(settings('regression',rows));
 assert.deepEqual(t.sets,finished(settings('regression',rows)).sets);
 assert.equal(new Set(t.sets.flat()).size,rows.length);
 approx(t.predict(4),14,.001); assert(t.evaluation().test.loss<.001);
 const other=finished(settings('regression',rows.map(r=>({...r,y:-2*r.x+3}))));
 approx(other.predict(4),-5,.001);
});
test('classification learns both sides; invalid and constant datasets rejected',()=>{
 const t=finished(settings('classification'));
 assert(t.predict(-3)<.25);assert(t.predict(3)>.75);assert(t.evaluation().test.accuracy>=.7);
 assert.throws(()=>createTraining(settings('classification',Array.from({length:8},(_,i)=>({x:i,y:2})))),/LABELS/);
 assert.throws(()=>createTraining(settings('regression',Array.from({length:8},(_,i)=>({x:3,y:i})))),/CONSTANT/);
 assert.throws(()=>createTraining(settings('regression',[])),/MIN_ROWS/);
});
test('snapshots strict JSON and preserve previous work when current project changes',()=>{
 const p=newIntelligenceProject(), t=finished(p.data);
 const snap=snapshotAttempt(p,t,'original','2026-12-16T00:00:00.000Z');
 const first=snap.data.rows[0].x; p.data.rows[0].x=999;
 assert.equal(snap.data.rows[0].x,first);
 const loaded=decodeIntelligenceProject(JSON.parse(JSON.stringify({...p,attempts:[snap]})));
 assert.equal(loaded.attempts[0].data.rows[0].x,first);
 assert.equal(isIntelligence({...p,version:9}),false);
 assert.equal(isIntelligence({...p,attempts:[snap,snap]}),false);
});

