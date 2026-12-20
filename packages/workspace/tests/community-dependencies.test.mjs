import {test} from 'node:test';
import assert from 'node:assert/strict';
import {communityDependencies} from '../src/community-dependencies.ts';
import {changeInstalled,LEGACY_KITS,OFFICIAL_KITS,validatePackage} from '../src/community-schema.ts';
const first=LEGACY_KITS.find(r=>r.id==='bagyt.conveyor'),last=OFFICIAL_KITS.find(r=>r.id===first.id);
const ref=(manifest,component=manifest.components[0],id=1)=>({id,kind:component.primitive,kit:{
 packageId:manifest.id,version:manifest.version,componentId:component.componentId,
}});
test('built-in recovery selects the exact older version and never displaces a different installed version',()=>{
 const parts=[ref(first),ref(first,first.components[1],2),ref(last,last.components[0],3)];
 const current=[{manifest:last,enabled:true}];
 let [needed,existing]=communityDependencies(parts,current);
 assert.equal(needed.mode,'built-in');assert.equal(needed.key,'bagyt.conveyor@1.0.0');
 assert.deepEqual(needed.otherVersions,['2.0.0']);assert.deepEqual(needed.nodes.map(x=>x.id),[1,2]);
 assert.equal(existing.mode,'available');assert.equal(existing.manifest,undefined);
 const copy=JSON.stringify(parts);
 const settled=changeInstalled(current,{type:'install',manifest:needed.manifest});
 assert.equal(JSON.stringify(parts),copy);
 assert.equal(settled.length,2);assert.deepEqual(settled[0],current[0]);assert.deepEqual(settled[1],{manifest:first,enabled:true});
 assert(communityDependencies(parts,settled).every(x=>x.mode==='available'));
});
test('an authored kit can be enabled exactly, but a missing file or changed primitive is not interchangeable',()=>{
 const local=validatePackage({...first,id:'local.classroom-reference',title:{ru:'Учебная сборка',kk:'Оқу жинағы'}});
 const next=validatePackage({...local,version:'1.0.1'});
 const nodes=[ref(local)],present=[{manifest:next,enabled:true},{manifest:local,enabled:false}];
 let need=communityDependencies(nodes,present)[0];
 assert.equal(need.mode,'disabled');assert.equal(need.manifest.version,'1.0.0');
 assert.deepEqual(changeInstalled(present,{type:'install',manifest:need.manifest}),[{manifest:next,enabled:true},{manifest:local,enabled:true}]);
 need=communityDependencies(nodes,present.slice(0,1))[0];
 assert.equal(need.mode,'wrong-version');assert.equal(need.manifest,undefined);assert.deepEqual(need.otherVersions,['1.0.1']);
 assert.equal(communityDependencies(nodes,[])[0].mode,'file-needed');
 assert.equal(communityDependencies([{...nodes[0],kind:'conveyor'}],present)[0].mode,'component-missing');
 assert.equal(communityDependencies([{...nodes[0],kit:{...nodes[0].kit,componentId:'deleted-label'}}],present)[0].manifest,undefined);
});
