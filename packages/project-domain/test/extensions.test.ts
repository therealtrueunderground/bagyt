import {test} from 'node:test'
import assert from 'node:assert/strict'
import {apply,decodeProject,encodeProject,newProject,newToolProject,setProjectExtension} from '../src/index.ts'

const input=(ext:string)=>encodeProject(newProject('Выставка','bytes')).slice(0,-1)+',"extensions":'+ext+'}'

test('tool documents need no room, cannot take plan commands, and preserve unfamiliar bytes',()=>{
 const fresh=newToolProject('Сценарий',{'bagyt-work-kind-v1':'guide','audio-guide-v1':{v:1}},'guide')
 assert.deepEqual(Object.keys(fresh).sort(),['extensions','id','title','v'])
 assert.equal(fresh.v,2)
 const extra='"next": { "x":9007199254740999,"ratio":0.1234567890123456789 }'
 const original=encodeProject(fresh).slice(0,-2)+','+extra+'}}'
 const imported=decodeProject(original)
 const changed=setProjectExtension(apply(imported,{type:'title',title:'Әңгіме'}),'audio-guide-v1',{v:1,stops:[]})
 assert.ok(encodeProject(changed).includes(extra))
 assert.equal(encodeProject(imported),original)
 assert.equal('room' in changed || 'items' in changed,false)
 assert.throws(()=>apply(imported,{type:'room',width:10,depth:10}))
 assert.throws(()=>apply(imported,{type:'remove',id:'a'}))
 for(const patch of [{v:1},{v:3},{items:[]},{room:null},{extensions:undefined},{extensions:[]}]){
  assert.throws(()=>decodeProject(JSON.stringify({...fresh,...patch})))
 }
 const legacy=decodeProject(input('{"bagyt-work-kind-v1":"guide",'+extra+'}'))
 const edited=setProjectExtension(legacy,'audio-guide-v1',{v:1})
 assert.equal(edited.v,1)
 assert.equal('items' in edited&&edited.items.length,2)
 assert.ok(encodeProject(edited).includes(extra))
})

test('adding a supported block preserves unsupported exact bytes and does not mutate the original',()=>{
 const old=decodeProject(input('{ "opaque": {"u64":9007199254740993,"tiny":1.00000000000000003,"escaped":"a,[}]" } }'))
 const next=setProjectExtension(old,'exhibit-evidence-v1',{v:1,text:'Дневник',sources:['diary']})
 const result=encodeProject(next)
 assert.match(result,/"opaque": \{"u64":9007199254740993,"tiny":1\.00000000000000003,"escaped":"a,\[\}\]" \}/)
 assert.match(result,/"exhibit-evidence-v1":\{"v":1,"text":"Дневник"/)
 assert.equal(Object.hasOwn(old.extensions!, 'exhibit-evidence-v1'), false)
})

test('replacing an owned block does not replace sibling bytes or produce a duplicate key',()=>{
 const old=decodeProject(input('{"opaque":[{"a":"} , \\""}], "exhibit-evidence-v1":{"v":1}, "tail":9007199254740997}'))
 const next=setProjectExtension(old,'exhibit-evidence-v1',{v:2,confirmed:false})
 const result=encodeProject(next)
 assert.match(result,/"tail":9007199254740997/)
 assert.equal((result.match(/"exhibit-evidence-v1"/g)||[]).length,1)
 assert.deepEqual(next.extensions?.['exhibit-evidence-v1'],{v:2,confirmed:false})
 assert.throws(()=>setProjectExtension(old,'constructor',{}))
})
