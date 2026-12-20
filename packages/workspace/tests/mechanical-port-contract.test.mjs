import assert from 'node:assert/strict'
import {test} from 'node:test'
import {isAuthoredMount,isMechanicalMounts,isMechanicalPair,maximumAuthoredMounts,mountAxes} from '../src/mechanical-port-definition.ts'
import {studioComponents} from '../src/studio-components.ts'
const mount=(n=0)=>({id:'mount-00000000-0000-0000-0000-'+String(n).padStart(12,'0'),name:'Точка '+n,face:'+Y',role:'pin',profile:'support',u:-.5,v:.5})
const ports=(...p)=>({version:1,ports:p})
test('old unrelated items and valid authored mount boundaries are distinct',()=>{
 assert.equal(isMechanicalMounts(undefined),false)
 assert(isMechanicalMounts(ports()))
 assert(isMechanicalMounts(ports(mount())))
 const precise={...mount(),u:0.00000000000000345}
 assert(isAuthoredMount(precise));assert.equal(precise.u,0.00000000000000345)
 assert.deepEqual(mountAxes('-Z'),{axis:2,sign:-1,tangent:[0,1]})
 assert.deepEqual(mountAxes('+X'),{axis:0,sign:1,tangent:[1,2]})
})
test('scope, finite numbers, nested data shapes and unknown fields are rejected',()=>{
 for(const v of [null,{version:2,ports:[mount()]},{version:1,ports:new Array(1)},
  ...[NaN,Infinity,-.5000000000001,.501,'0.4',undefined].map(u=>ports({...mount(),u})),
  ...[{face:'yaw'},{profile:'virtual'},{role:'wire'},{id:'base'},{name:'\u202ePort'},{name:'  '},{script:'not schema'}].map(changes=>ports({...mount(),...changes})),
  ports(mount(),mount()),ports(mount(),{...mount(1),name:mount().name.toUpperCase()}),
  ports(...Array.from({length:maximumAuthoredMounts+1},(_,i)=>mount(i)))])assert.equal(isMechanicalMounts(v),false,JSON.stringify(v))
})
test('catalog owns all port values; defining a new revision cannot rewrite prior bytes',()=>{
 const catalog=studioComponents('test-mounts',isMechanicalMounts)
 const input=ports(mount()),first=catalog.define('test',1,'Independent',input)
 const before=catalog.exportFile(first);input.ports[0].u=.125;input.ports.push(mount(1))
 const second=catalog.define('test',2,'Independent',input)
 assert(Object.isFrozen(first.payload.ports[0]));assert.equal(first.payload.ports.length,1)
 assert.equal(second.payload.ports[0].u,.125);assert.equal(catalog.exportFile(first),before)
 assert.deepEqual(catalog.importFile(before),first)
 assert.throws(()=>catalog.importFile(before.replace('"version":1','"version":99')),TypeError)
})

test('explicit geometry pairs retain unavailable targets but reject undocumented versions/actions',()=>{
 const link={version:1,source:mount().id,target:'sample-1',destination:'base',label:'Учебная опора'}
 assert(isMechanicalPair(link));assert(isMechanicalPair({...link,target:null}))
 for(const patch of [{version:2},{target:'https://example.org/'},{source:'no-name'},{destination:'change'} ,{force:1}])
  assert.equal(isMechanicalPair({...link,...patch}),false,JSON.stringify(patch))
})
