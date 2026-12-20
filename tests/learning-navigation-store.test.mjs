import assert from 'node:assert/strict';
import {test} from 'node:test';
import {courses} from '../packages/workspace/src/learning-catalog.mjs';
import {createLearningStore} from '../packages/workspace/src/learning-model.mjs';

const memory=()=>({value:null,getItem(){return this.value;},setItem(_,v){if(this.full)throw Error('full');this.value=v;}});
const id='route-length',pair={schema:1,edition:1,step:'route-length-model',kind:'scale',a:1000,b:5000};
const changed={...pair,b:2000};

test('comparison is immediately readable but an unsuccessful replacement is never acknowledged',()=>{
 const db=memory(),s=createLearningStore(db,courses);
 assert.equal(s.saveInquiry(id,pair,null),'saved');
 assert.deepEqual(s.savedInquiry(id),pair);
 const original=db.value;
 db.full=true;
 assert.equal(s.saveInquiry(id,changed,pair),'storage');
 assert.equal(s.persistenceFailed(),true);
 assert.equal(db.value,original);
 assert.deepEqual(s.savedInquiry(id),pair);
 db.full=false;
 assert.equal(s.saveInquiry(id,changed,pair),'saved');
 assert.deepEqual(s.savedInquiry(id),changed);
 assert.deepEqual(createLearningStore(db,courses).savedInquiry(id),changed);
});

test('a stale tab cannot overwrite a newer comparison or drop a different lesson draft',()=>{
 const db=memory(),a=createLearningStore(db,courses),b=createLearningStore(db,courses);
 assert.equal(a.saveInquiry(id,pair,null),'saved');
 const saved=a.savedInquiry(id);
 b.draft('history-label','museum-caption','мой текст');
 assert.deepEqual(b.savedInquiry(id),pair);
 assert.equal(b.saveInquiry(id,changed,pair),'saved');
 const before=db.value;
 assert.equal(a.saveInquiry(id,{...pair,a:2000},saved),'changed');
 assert.equal(db.value,before);
 assert.deepEqual(a.savedInquiry(id),changed);
 assert.equal(a.snapshot().lessons['history-label'].tasks['museum-caption'].draft,'мой текст');
 const copy=a.savedInquiry(id);copy.a=5000;
 assert.deepEqual(a.savedInquiry(id),changed);
});
