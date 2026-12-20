import assert from 'node:assert/strict';
import test from 'node:test';
import {courses} from '../packages/workspace/src/learning-catalog.mjs';
import {createLearningStore,learningKey} from '../packages/workspace/src/learning-model.mjs';
import {labTracks,readLabTrackReport,trackStatus} from '../packages/workspace/src/learning-lab-tracks.mjs';
import {createServer} from 'vite';
const input=(track='engineering',revision=2)=>({version:1,track,project:'demo-document',slot:'project:demo-owner',
 revision,records:track==='space'?['comparison']:['first','second'],values:[.25,.5,20],conclusion:'My own classroom conclusion'});
function memory(before=null){
 let value=before,blocked=false;
 return {getItem(k){assert.equal(k,learningKey);return value;},setItem(k,next){assert.equal(k,learningKey);
  if(blocked)throw Error('Storage full');value=next;},block(next){blocked=next;}};
}
test('each track requires the actual registered steps and cannot turn a skipped or withdrawn step into success',()=>{
 const values={engineering:['signal','6 м'],space:['view','quarter'],intelligence:['5','rows']};
 for(const [id,spec] of Object.entries(labTracks)){
  const db=memory(),store=createLearningStore(db,courses),[first,final]=spec.steps;
  for(const step of spec.steps)assert.equal(trackStatus(id,courses,store.snapshot()).steps.find(s=>s.lesson===step.lesson).available,true);
  assert.equal(store.saveLabReport(id,input(id)),'prerequisites');
  assert.equal(store.attempt(final.lesson,final.id,values[id][1]),'correct');
  assert.equal(store.saveLabReport(id,input(id)),'prerequisites');
  assert.equal(store.attempt(first.lesson,first.id,values[id][0]),'correct');
  const copy=courses.map(c=>({...c,modules:c.modules.map(m=>({...m,lessons:m.lessons.filter(l=>l.id!==first.lesson)}))}));
  assert.equal(trackStatus(id,copy,store.snapshot()).available,false);
  assert.equal(createLearningStore(db,copy).saveLabReport(id,input(id)),'prerequisites');
  assert.equal(store.saveLabReport(id,input(id)),'saved');
  const prior=db.getItem(learningKey);
  assert.equal(store.saveLabReport(id,{...input(id),conclusion:'This should not replace the first conclusion'}),'already');
  assert.equal(db.getItem(learningKey),prior);
 }
});
test('an attached report owns its data, preserves future keys and refuses overwriting after a storage error',()=>{
 const db=memory(JSON.stringify({version:1,lastLesson:null,lessons:{},labReports:{future:[{version:7,opaque:'keep'}]}}));
 const store=createLearningStore(db,courses);
 store.attempt('sorter-observation','trace','signal');store.attempt('conveyor-motion','belt-distance','6 м');
 const row=input();
 assert.equal(store.saveLabReport('engineering',row),'saved');const initial=db.getItem(learningKey);
 row.values[0]=4;row.records[0]='not-the-selected-record';
 assert.equal(store.labReports('engineering')[0].values[0],.25);
 assert.equal(store.labReports('engineering')[0].records[0],'first');
 db.block(true);assert.equal(store.saveLabReport('engineering',input('engineering',3)),'storage');
 assert.equal(db.getItem(learningKey),initial);assert.equal(store.labReports('engineering').length,1);
 db.block(false);
 assert.equal(store.saveLabReport('engineering',input('engineering',3)),'saved');
 const after=JSON.parse(db.getItem(learningKey));
 assert.deepEqual(after.labReports.future,[{version:7,opaque:'keep'}]);
 assert.equal(after.labReports.engineering.length,2);
 const unavailable=memory(JSON.stringify({...after,labReports:{engineering:[{version:27,extra:{keep:true}}]}}));
 const future=createLearningStore(unavailable,courses),base=unavailable.getItem(learningKey);
 assert.equal(future.labReports('engineering'),'unsupported');
 assert.equal(future.saveLabReport('engineering',input()),'unsupported');
 assert.equal(unavailable.getItem(learningKey),base);
 assert.equal(readLabTrackReport({...input(),values:[NaN,4,2]},'engineering'),null);
 assert.equal(readLabTrackReport({...input(),records:['a','a']},'engineering'),null);
 assert.equal(readLabTrackReport({...input(),revision:1.5},'engineering'),null);
});
test('different data, a full-population sample and uncorrected background are not comparable evidence',async()=>{
 const s=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false},cacheDir:'.cache/learning-lab-tracks-test-vite'});
 try{
  const {labTrackMeasurements,readCommittedLabReport}=await s.ssrLoadModule('/packages/workspace/src/learning-lab-report.ts');
  const {emptyIntelligence}=await s.ssrLoadModule('/packages/workspace/src/intelligence-domain.ts');
  const {emptyAstronomy}=await s.ssrLoadModule('/packages/workspace/src/astronomy-domain.ts');
  const {emptyPhotometry,recordLight}=await s.ssrLoadModule('/packages/workspace/src/astronomy-photometry-domain.ts');
  const newSample=(values,seed,size)=>({values,settings:{column:'x',kind:'mean',seed,size,threshold:0,hypothesis:3}});
  const values=[2,3,5,7],a=newSample(values,3,2),b=newSample(values,8,2);
  const project=emptyIntelligence();
  const read=(x,y)=>labTrackMeasurements('intelligence',{...project,studySnapshots:[x,y]});
  assert.equal(read(a,newSample([3,2,5,7],8,2)),null);
  assert.equal(read(a,newSample(values,3,2)),null);
  assert.equal(read(newSample(values,3,4),newSample(values,8,4)),null);
  assert.equal(read(a,b).values[2],4.25);
  const photo={...emptyPhotometry(),question:'Question',prediction:'Prediction',conclusion:'Conclusion'};
  const record=x=>recordLight(x,'test-observation','2026-12-17T01:00:00.000Z');
  const astro=emptyAstronomy();
  assert.equal(labTrackMeasurements('space',{...astro,photometry:record(photo)}),null);
  const ready=record({...photo,setup:{...photo.setup,subtract:true}});
  assert.deepEqual(labTrackMeasurements('space',{...astro,photometry:ready}).values,[.25,.0625,4]);
  let stillOpen=true;const forged={slot:'demo',document:'expected',kind:'astro-research',documentKey:'module-v1',isCurrent:()=>stillOpen,
   open:()=>({revision:3,load:async()=>({id:'other',extensions:{'module-v1':{...astro,photometry:ready}}})})};
  assert.equal(await readCommittedLabReport(forged,'space','test result'),null);
  const stale={...forged,open:()=>({revision:3,load:async()=>{stillOpen=false;return {id:'expected',extensions:{'module-v1':{...astro,photometry:ready}}};}})};
  assert.equal(await readCommittedLabReport(stale,'space','test result'),null);
 }finally{await s.close();}
});
