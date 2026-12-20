import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePractice,decodePracticeShelf,newPractice,recordPractice,exportPractice} from '../packages/workspace/src/knowledge-activity.ts';
const meta={id:'first',title:'Опыт',date:'2026-12-16T18:00:00Z'};
const shelf=(records,id)=>decodePracticeShelf(JSON.stringify(records),id);
test('old snapshots retain exact conditions and are not retrospectively measured',()=>{
 const d=newPractice('fair-route'),v={schema:1,...meta,draft:d};
 assert.deepEqual(shelf([v],'fair-route'),[v]);
 assert.equal(shelf([v],'fair-route')[0].measurement,undefined);
 assert.deepEqual(JSON.parse(exportPractice(v)).record,v);
});
test('route delay, predicted answer and checked outcome remain immutable across changes',()=>{
 const draft={...newPractice('fair-route'),choice:'b',prediction:'Библиотека быстрее',note:'Это касается одной схемы'};
 const a=recordPractice(meta,draft,true);
 draft.delay=8;draft.budget=17;draft.choice='none';draft.prediction='Ни один путь не подходит';
 const b=recordPractice({...meta,id:'later'},draft,true);
 assert.deepEqual(a.measurement.rows.map(r=>r.total),[12,16,18]);
 assert.deepEqual(b.measurement.rows.map(r=>r.total),[12,24,18]);
 assert.deepEqual(a.measurement.choices,['b']);
 assert.deepEqual(b.measurement.choices,['none']);
 assert.equal(a.measurement.model,'route-eligibility-v1');
 assert.equal(a.draft.prediction,'Библиотека быстрее');
 assert.deepEqual(shelf([a,b],'fair-route'),[a,b]);
 assert.throws(()=>{a.measurement.rows[1].total=0},TypeError);
 const fake=JSON.parse(JSON.stringify(a));fake.measurement.rows[1].total=2;
 assert.throws(()=>shelf([fake],'fair-route'),/FORMAT/);
});
test('source and contrast records give exact models without claiming an unopened review',()=>{
 const s=recordPractice(meta,{...newPractice('source-trace'),date:1976,source:'D3'},false);
 assert.deepEqual(s.measurement,{model:'evidence-check-v1',state:'evidence',reviewed:false});
 const p=recordPractice(meta,{...newPractice('poster-lab'),foreground:'#000000'},true);
 assert.deepEqual(p.measurement,{model:'contrast-srgb-v1',ratio:21,passes:true,reviewed:true});
 assert.deepEqual(shelf([p],'poster-lab'),[p]);
 assert.throws(()=>shelf([{...p,measurement:{...p.measurement,model:'future'}}],'poster-lab'),/FORMAT/);
 assert.throws(()=>decodePractice({...newPractice('poster-lab'),prediction:1}),/FORMAT/);
 assert.throws(()=>decodePractice({...newPractice('poster-lab'),prediction:'a'.repeat(241)}),/FORMAT/);
});
