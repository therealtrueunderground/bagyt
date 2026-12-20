import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCircle,readCircle} from '../packages/workspace/src/intelligence-experiments.ts';
import {calibrationRows,compareAttempts,createTraining,decodeIntelligenceProject,newIntelligenceProject,snapshotAttempt} from '../packages/workspace/src/intelligence-domain.ts';

const training=(d,id='test')=>{
 const t=createTraining(d);while(!t.done)t.step();
 return snapshotAttempt({...newIntelligenceProject(),data:d},t,id,'2026-12-16T00:00:00Z');
};
const data=(epochs=15,seed=13,rows=calibrationRows(0,3))=>({kind:'classification',architecture:'hidden3',seed,rate:.08,epochs,rows});

test('angle units retain physical angle; negative quadrants and undefined tangent are explicit',()=>{
 const state={angle:90,radius:3,unit:'deg'};
 assert.deepEqual(evaluateCircle(state),{sin:1,cos:0,tan:null,x:0,y:3});
 assert.deepEqual(evaluateCircle({...state,unit:'rad'}),evaluateCircle(state));
 const q=evaluateCircle({...state,angle:-150});
 assert(q.x<0&&q.y<0&&q.tan>0);
 assert.equal(evaluateCircle({...state,angle:450}).tan,null);
 assert.throws(()=>readCircle({...state,unit:'turn'}));
 assert.throws(()=>decodeIntelligenceProject({...newIntelligenceProject(),circle:{...state,radius:0}}));
 assert.deepEqual(decodeIntelligenceProject({...newIntelligenceProject(),circle:state}).circle,state);
});
test('true overfit signal on fixed user dataset, split and architecture, changing only epochs',()=>{
 const a=training(data(12),'a'),b=training(data(80),'b'),result=compareAttempts(a,b);
 assert(result.ok&&result.differentConfig&&result.overfitSignal);assert(result.deltaTrain<-.025&&result.deltaValidation>.01);
 assert.deepEqual(a.data.rows,b.data.rows);
 assert.equal(a.data.seed,b.data.seed);
 assert.equal(a.curve.length,12);assert.equal(b.curve.length,80);
 assert.equal(b.curve.at(-1).validation,b.score.validation.loss);
 assert(compareAttempts(b,a).overfitSignal);
 assert.equal(compareAttempts(a,training(data(12),'same')).differentConfig,false);
 assert.throws(()=>decodeIntelligenceProject({...newIntelligenceProject(),attempts:[{...a,curve:[...a.curve].reverse()}]}));
});
test('same seed must not masquerade as same split when row order changes',()=>{
 const a=training(data(12),'a'),b=training(data(80,13,calibrationRows(0,3).reverse()),'b');
 assert.deepEqual(compareAttempts(a,b),{ok:false,reason:'ROWS'});
 assert.deepEqual(compareAttempts(a,training(data(12,9),'changed-seed')),{ok:false,reason:'SEED'});
});
test('feature repeats crossing the split are reported rather than interpreted as independence',()=>{
 const rows=[...calibrationRows(0,3),...calibrationRows(0,3)];
 const a=training(data(5,13,rows),'a'),b=training(data(12,13,rows),'b');
 const r=compareAttempts(a,b);
 assert(r.ok&&r.shared>0);
 assert.throws(()=>calibrationRows(0,7));
});
