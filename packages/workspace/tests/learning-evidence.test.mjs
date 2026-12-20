import {test} from 'node:test'
import assert from 'node:assert/strict'
import photometry from '../src/learning-photometry.json' with {type:'json'}
import {createLearningStore,learningKey} from '../src/learning-model.mjs'
import {readLearningEvidence,photometryOutcome} from '../src/learning-evidence.mjs'

const lesson='stellar-distance',task='saved-distance-study';
const example=()=>({version:1,kind:'photometry-v1',project:'local-synthetic',revision:2,
 record:'first-synthetic',recordVersion:1,at:'2026-12-17T00:00:00.000Z',
 distanceA:3,distanceB:6,luminosityA:2,luminosityB:2,background:.02,subtract:true,signalA:2/9,signalB:2/36});
function memory(bytes=null){return {bytes,block:false,getItem(k){assert.equal(k,learningKey);return this.bytes},
 setItem(k,v){assert.equal(k,learningKey);if(this.block)throw new DOMException('Full synthetic store','QuotaExceededError');this.bytes=v;}}}
const row=(s)=>s.snapshot().lessons[lesson].tasks[task]?.attempts??[];
test('explicit validated numeric evidence is versioned, immutable and optional',()=>{
 const local=memory(),s=createLearningStore(local,[photometry.course]);
 s.visit(lesson);s.attempt(lesson,'twice-distance','quarter');
 const ready=s.summary(lesson);
 assert.deepEqual(ready,{done:1,total:1,completed:true});
 const input=example();assert.equal(photometryOutcome(input),'controlled');
 assert.equal(s.attempt(lesson,task,'pretend',{target:'saved-photometry',result:'controlled-distance'}),'incomplete');
 assert.equal(row(s).length,0);
 assert.equal(s.submitSavedExperiment(lesson,task,input),'correct');
 input.distanceB=19;input.signalA=999;
 const proof=row(s)[0].evidence;
 assert.equal(proof.distanceB,6);assert.equal(proof.signalA,2/9);assert.equal(proof.revision,2);
 const other={...example(),revision:3,distanceB:9,signalB:2/81,record:'different-setup'};
 assert.equal(s.submitSavedExperiment(lesson,task,other),'incorrect');
 const reopened=createLearningStore(local,[photometry.course]);
 assert.deepEqual(row(reopened).map(a=>a.status),['correct','incorrect']);
 assert.deepEqual(row(reopened)[0].evidence,proof);
 assert.deepEqual(reopened.summary(lesson),ready);
});
test('bad schema, mismatched computation and unavailable storage cannot create a checked attempt',()=>{
 const input=example(),local=memory(),s=createLearningStore(local,[photometry.course]);
 s.visit(lesson);const initial=local.bytes;
 for(const bad of [null,{...input,version:2},{...input,revision:0},{...input,currentDraft:true},{...input,signalA:.5}]){
  assert.equal(readLearningEvidence(bad),null);assert.equal(s.submitSavedExperiment(lesson,task,bad),null);
  assert.equal(local.bytes,initial);
 }
 local.block=true;assert.equal(s.submitSavedExperiment(lesson,task,input),null);assert.equal(local.bytes,initial);
 assert.equal(row(s).length,0);assert(s.persistenceFailed());
 local.block=false;assert.equal(s.submitSavedExperiment(lesson,task,input),'correct');assert.equal(row(s).length,1);
});
