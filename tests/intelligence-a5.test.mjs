import test from 'node:test';
import assert from 'node:assert/strict';
import {compileExpression,createTraining,decodeIntelligenceProject,evaluatePlot,newIntelligenceProject,snapshotAttempt,parseSyntheticCSV} from '../packages/workspace/src/intelligence-domain.ts';
import {sampleStudy,insertionTrace,lowerBound,newStudy} from '../packages/workspace/src/intelligence-experiments.ts';
const run=d=>{const t=createTraining(d);const first=t.evaluation();while(!t.done)t.step();return {t,first,report:t.evaluation()};};
test('editable parameter, point, domain and independent integral; no line through undefined range',()=>{
 const base={formula:'a*x^2+b',a:2,b:1,from:-2,to:2,point:1,integralFrom:0,integralTo:1};
 const r=evaluatePlot(base);
 assert.equal(r.value,3);assert(Math.abs(r.derivative-4)<1e-7);assert(Math.abs(r.integral-5/3)<1e-7);
 assert.equal(evaluatePlot({...base,point:3}).value,null);
 const pole=evaluatePlot({...base,formula:'1/x',integralFrom:-1,integralTo:1});
 assert(pole.gaps);assert.equal(pole.integral,null);assert(pole.samples.some(s=>s.breakBefore));
 const elsewhere=evaluatePlot({...base,formula:'1/x',integralFrom:1,integralTo:2});
 assert(Math.abs(elsewhere.integral-Math.LN2)<1e-7);
 assert.equal(evaluatePlot({...base,integralTo:3}).integralValid,false);
 assert.throws(()=>compileExpression('fetch(1)'));
});
test('probability and bootstrap are reproducible, bounded and driven by changed own values',()=>{
 const set=[1,2,4,5,6,10,18,22],s={...newStudy(),size:4};
 const a=sampleStudy(set,s),b=sampleStudy(set,{...s,seed:s.seed+1}),c=sampleStudy(set.map(v=>v+100),s);
 assert.deepEqual(a,sampleStudy(set,s));assert.notDeepEqual(a.sample,b.sample);assert.equal(c.point-a.point,100);
 assert.equal(a.bins.reduce((s,x)=>s+x.all,0),8);assert.equal(a.bins.reduce((s,x)=>s+x.sample,0),4);
 const rate=sampleStudy(set,{...s,kind:'rate',threshold:6,hypothesis:.5});
 assert.equal(rate.full,.5);assert(rate.lo>=0&&rate.hi<=1);
 assert.equal(sampleStudy([1],s),null);
 const p=newIntelligenceProject();p.study=s;p.studySnapshots=[{settings:s,values:set}];
 assert.deepEqual(decodeIntelligenceProject(JSON.parse(JSON.stringify(p))).studySnapshots,p.studySnapshots);
 assert.throws(()=>decodeIntelligenceProject({...p,study:{...s,size:181}}));
});
test('histogram handles constant, adjacent and subnormal finite values with no skipped rows',()=>{
 const s={...newStudy(),size:2};
 const constant=sampleStudy([1e6,1e6],s);
 assert.deepEqual(constant.bins,[{begin:1e6,end:1e6,all:2,sample:2}]);
 const smallest=sampleStudy([0,Number.MIN_VALUE,2*Number.MIN_VALUE],s);
 assert.deepEqual(smallest.bins.map(({begin,end,all})=>[begin,end,all]),
  [[0,Number.MIN_VALUE,1],[Number.MIN_VALUE,2*Number.MIN_VALUE,2]]);
 const next=sampleStudy([999999.9999999999,1e6,1e6],s);
 assert.deepEqual(next.bins.map(({begin,end,all})=>[begin,end,all]),[[999999.9999999999,1e6,3]]);
 const regular=sampleStudy([1,2,3,4,5,6,7,8,9],s);
 assert.deepEqual(regular.bins.map(({all})=>all),[1,1,1,1,1,1,1,2]);
 for(const r of [constant,smallest,next,regular])assert.equal(r.bins.reduce((n,b)=>n+b.sample,0),r.sample.length);
});
test('trace actually sorts and binary search finds the first duplicate without editing input',()=>{
 const values=[9,-2,9,4,0],trace=insertionTrace(values);
 assert.deepEqual(trace.at(-1).values,[-2,0,4,9,9]);assert.deepEqual(values,[9,-2,9,4,0]);
 assert.equal(lowerBound(trace.at(-1).values,9).index,3);
 assert.equal(lowerBound(trace.at(-1).values,3).index,-1);
 assert.throws(()=>insertionTrace(Array(25).fill(0)));
});
test('network uses actual weights and held-out split on two own synthetic datasets',()=>{
 const rows=Array.from({length:45},(_,i)=>{const x=(i-22)/4;return {x,y:Number(Math.abs(x)>2)};});
 const second=parseSyntheticCSV(rows.map(r=>[r.x,Number(r.x>1)].join(',')).join('\n'));
 const make=rows=>({kind:'classification',architecture:'hidden3',rows,seed:82,epochs:220,rate:.2});
 for(const d of [make(rows),make(second)]){
  const a=run(d),b=run(d);
  assert(a.report.train.loss<a.first.train.loss);assert.deepEqual(a.t.network,b.t.network);
  assert.equal(new Set(a.t.sets.flat()).size,d.rows.length);
  assert(a.report.validation.n>0&&a.report.test.n>0);
  const p={...newIntelligenceProject(),data:d};const attempt=snapshotAttempt(p,a.t,'a','2026-12-16T00:00:00Z');
  assert.equal(attempt.network.length,10);
  assert.throws(()=>decodeIntelligenceProject({...p,attempts:[{...attempt,network:[1]}]}));
 }
 assert.notDeepEqual(run(make(rows)).t.network,run(make(second)).t.network);
});
