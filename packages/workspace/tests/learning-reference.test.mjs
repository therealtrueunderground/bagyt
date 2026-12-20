import assert from 'node:assert/strict';
import {test} from 'node:test';
import history from '../src/learning-history.json' with {type:'json'};
import sky from '../src/learning-sky.json' with {type:'json'};
import {attachCourses} from '../src/learning-course-schema.mjs';
import {createLearningStore,learningKey} from '../src/learning-model.mjs';
import {learningPointReference,learningReferenceState,readLearningReference} from '../src/learning-reference.mjs';

const id='history-label',at='step:compare-claims';
const edition=(n,source='')=>{
 const copy=structuredClone(history);copy.version=n;
 if(source)copy.sources.find(s=>s.id==='loc-hay').href=source;
 const {courses,rejected}=attachCourses([],[copy,sky]);assert.equal(rejected.length,0);return courses;
};
const lesson=(courses,id)=>courses.flatMap(c=>c.modules.flatMap(m=>m.lessons)).find(l=>l.id===id);
const mem=()=>({raw:null,denied:false,getItem(k){assert.equal(k,learningKey);return this.raw},
 setItem(k,v){assert.equal(k,learningKey);if(this.denied)throw new DOMException('Unit fixture only','QuotaExceededError');this.raw=v}});
test('one reviewed reference is immutable; a new edition appends, and an unavailable package does not erase it',()=>{
 const old=edition(1),next=edition(2,'https://www.loc.gov/exhibits/gettysburg-address/exhibition-items.html#obj4');
 const local=mem(),first=createLearningStore(local,old);
 first.attempt(id,'source-match','["overview","manuscript"]');assert.equal(first.pinReference(id,at),'pinned');
 const raw=local.raw,[v1]=first.savedReferences(id);
 assert.equal(v1.edition,1);assert.equal(v1.links.length,2);
 assert.match(v1.links.find(r=>r.id==='loc-hay').href,/resource\/mal.4356600/);
 const current=createLearningStore(local,next);
 assert.equal(learningReferenceState(lesson(next,id),v1).status,'previous');
 assert.equal(local.raw,raw);assert.equal(current.pinReference(id,at),'pinned');
 const [again,v2]=current.savedReferences(id);
 assert.deepEqual(v1,again);assert.equal(v2.edition,2);assert.equal(v2.links.find(r=>r.id==='loc-hay').href.endsWith('#obj4'),true);
 assert.equal(learningReferenceState(lesson(next,id),v2).status,'current');
 const pinned=local.raw;assert.equal(current.pinReference(id,at),'pinned');assert.equal(local.raw,pinned);
 const reopened=createLearningStore(local,old.filter(c=>c.id!=='history-evidence'));
 assert.deepEqual(reopened.savedReferences(id),[v1,v2]);
 assert.equal(learningReferenceState(null,v1).status,'unavailable');
 assert.equal(local.raw,pinned);
 assert.equal(learningPointReference(lesson(old,'moon-phases'),'step:lroc-surface').kind,'figure');
});
test('unrecognized, unavailable and failed records never replace sound history',()=>{
 const old=edition(1),newer=edition(2),local=mem();
 createLearningStore(local,old).pinReference(id,at);
 const prior=local.raw,changed=createLearningStore(local,newer);
 local.denied=true;
 assert.equal(changed.pinReference(id,at),'storage');
 assert.equal(local.raw,prior);assert.equal(changed.savedReferences(id).length,1);
 const known=changed.savedReferences(id)[0];
 assert.equal(readLearningReference({...known,links:known.links.map(r=>({...r,href:'https://missing-reference.invalid/resource'}))}),null);
 local.denied=false;const future=JSON.parse(prior);
 future.lessons[id].references=[{schema:41,opaque:'keep'}];local.raw=JSON.stringify(future);
 const unreadable=createLearningStore(local,newer),invalid=local.raw;
 assert.equal(unreadable.savedReferences(id),'unsupported');
 assert.equal(unreadable.pinReference(id,at),'unsupported');assert.equal(local.raw,invalid);
 const after=JSON.parse(invalid);
 unreadable.attempt('moon-phases','origin','view');
 assert.deepEqual(JSON.parse(local.raw).lessons[id].references,after.lessons[id].references);
});

test('capacity never evicts an older receipt',()=>{
 const local=mem();
 for(let n=1;n<=12;n++)assert.equal(createLearningStore(local,edition(n)).pinReference(id,at),'pinned');
 const raw=local.raw;assert.equal(createLearningStore(local,edition(13)).pinReference(id,at),'full');
 assert.equal(local.raw,raw);
 assert.deepEqual(createLearningStore(local,edition(13)).savedReferences(id).map(r=>r.edition),Array.from({length:12},(_,i)=>i+1));
});
