import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const {BAGYT_NATIVE_BINARY:binary,BAGYT_WD_PORT:port,BAGYT_EVIDENCE:out}=process.env
assert(binary&&Number(port)&&out)
async function wd(path,method='GET',body){
 const res=await fetch('http://127.0.0.1:'+port+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(16000)})
 const data=await res.json()
 if(!res.ok)throw new Error(path+' '+JSON.stringify(data))
 return data.value
}
let session
const req=(path,method,body)=>wd('/session/'+session+path,method,body)
const js=(script,...args)=>req('/execute/sync','POST',{script,args})
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms))
async function wait(fn,label){
 for(let i=0;i<100;i++){const value=await fn();if(value)return value;await sleep(120)}
 throw new Error('Timed out: '+label)
}
const id=(q,index=0)=>wait(async()=>((await req('/elements','POST',{using:'css selector',value:q}))[index]??{})['element-6066-11e4-a52e-4f735466cecf'],q)
async function click(q,i=0){
 await id(q,i);await js('document.querySelectorAll(arguments[0])[arguments[1]].scrollIntoView({block:"center"})',q,i)
 await req('/element/'+await id(q,i)+'/click','POST',{})
}
const prop=(k)=>'[data-sp-field='+k+']'
const values=(q,k)=>js('return [...document.querySelectorAll(arguments[0])].map(e=>e[arguments[1]])',q,k)
const press=(key,type)=>({type,value:key})
const key=(...actions)=>req('/actions','POST',{actions:[{type:'key',id:'qa-keyboard',actions}]})
async function field(k,value){
 const q=prop(k)
 await click(q)
 await key(press('\uE009','keyDown'),press('a','keyDown'),press('a','keyUp'),press('\uE009','keyUp'),press('\uE003','keyDown'),press('\uE003','keyUp'))
 await req('/element/'+await id(q)+'/value','POST',{text:String(value)})
 await req('/element/'+await id(q)+'/value','POST',{text:'\uE004'})
}
const selected=()=>js('return [...document.querySelectorAll("[data-sp-object][aria-pressed=true]")].map(e=>e.dataset.id)')
const groups='[data-sp-object=group]', boxes='[data-sp-object=box]'
const enter=async()=>{
 await click('[data-hub-action=engineering]')
 await id('[data-sp-studio]')
 await wait(()=>js('return document.querySelector("[data-sp-webgl]")?.dataset.spWebgl==="ready"'),'native editor WebGL')
}
async function launch(){
 const init=await wd('/session','POST',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary}}}})
 session=init.sessionId
 await wait(()=>js('return location.protocol==="tauri:" && document.readyState==="complete"'),'Tauri startup')
 return init.capabilities['webkit:processID']
}
const halt=async()=>{await req('','DELETE');session=null}
try{
 await wait(()=>wd('/status').catch(()=>null),'driver')
 const pid=await launch()
 await enter()
 assert.equal((await values(boxes,'textContent')).length,0)
 const library='[data-sp-panel=library]'
 if(!await js('return document.querySelector(arguments[0]).getAttribute("aria-expanded")==="true"',library))await click(library)
 for(let i=0;i<2;i++){
  await click('[data-sp-insert=box]')
  for(const axis of 'XYZ')await field('position'+axis,0)
 }
 if(await js('return document.querySelector(arguments[0]).getAttribute("aria-expanded")==="true"',library))await click(library)
 const center=await js('const r=document.querySelector(".sp-view canvas").getBoundingClientRect();return [Math.floor(r.x+r.width/2),Math.floor(r.y+r.height/2)]')
 const pointer=async(x,y)=>req('/actions','POST',{actions:[{type:'pointer',id:'qa-mouse',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',x,y,origin:'viewport',duration:0},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]})
 let overlap
 await key(press('\uE00A','keyDown'))
 try{
  outer:for(const dy of [0,12,24,36,48,-12,-24])for(const dx of [12,24,36,0,-12,-24,-36]){
   const [x,y]=[center[0]+dx,center[1]+dy]
   await pointer(x,y);const first=await selected()
   if(first.length!==1)continue
   await pointer(x,y);const second=await selected()
   if(second.length===1&&first[0]!==second[0]){overlap={x,y,ids:[first[0],second[0]]};break outer}
  }
 }finally{await key(press('\uE00A','keyUp'))}
 assert.ok(overlap,'native hit cycling at the same real pointer position')
 await click(boxes,0)
 await key(press('\uE008','keyDown'));await click(boxes,1);await key(press('\uE008','keyUp'))
 const pair=await selected()
 assert.equal(pair.length,2)
 assert.deepEqual(new Set(pair),new Set(overlap.ids))
 await field('batchX',2)
 assert.equal(await js('return document.querySelector("[data-sp-measure-value]")?.dataset.value'),'0')
 await click('[data-sp-group]')
 const group=await selected()
 assert.equal(group.length,1)
 await click('[data-sp-undo]');assert.deepEqual(await selected(),pair)
 await click('[data-sp-redo]');assert.deepEqual(await selected(),group)
 await click('[data-sp-dup]');assert.equal((await values(groups,'textContent')).length,2)
 const copied=await selected();assert.notDeepEqual(copied,group)
 await click('[data-sp-delete]');assert.deepEqual(await selected(),[])
 await click('[data-sp-undo]');assert.deepEqual(await selected(),copied)
 const title=await js('return document.querySelector("[data-sp-studio] h1").textContent')
 await click('[data-sp-save]')
 await wait(()=>js('return document.querySelector("[data-sp-save-status]").textContent==="Сохранено"'),'native save')
 await writeFile(join(out,'author-grouped.png'),Buffer.from(await req('/screenshot'),'base64'))
 await halt()
 const reopenedPid=await launch();assert.notEqual(reopenedPid,pid)
 if(!await js('return !!document.querySelector("[data-sp-studio]")')){
  await click('[data-hub-action=projects]')
  const saved=await wait(()=>js('const i=[...document.querySelectorAll("button")].findIndex(e=>e.getClientRects().length&&e.innerText.includes(arguments[0]));return i<0?null:[i]',title),'saved authored project')
  await click('button',saved[0])
 }
 await id('[data-sp-studio]')
 assert.equal((await values(boxes,'textContent')).length,4)
 await click(boxes,0);assert.equal((await values(prop('positionX'),'value'))[0],'0')
 await click('[data-sp-object][data-id="'+group[0]+'"]');assert.equal((await values(prop('positionX'),'value'))[0],'2')
 assert.equal((await values(groups,'textContent')).length,2)
 await writeFile(join(out,'author-reopened.png'),Buffer.from(await req('/screenshot'),'base64'))
 let nominal
 if(process.env.BAGYT_REQUIRE_NOMINAL_HISTORY==='1'){
  if(!await js('return document.querySelector(arguments[0]).getAttribute("aria-expanded")==="true"',library))await click(library)
  const sphere='[data-sp-object=sphere]',cylinder='[data-sp-object=cylinder]',history='[data-sp-command-history]'
  async function insertPrimitive(kind,x,y,z){
   await click('[data-sp-insert='+kind+']')
   for(const axis of 'XYZ')await field('position'+axis,0)
   await field('sizeX',x);await field('sizeY',y);await field('sizeZ',z);await field('rotationZ',45)
  }
  async function extent(expected){
   const actual=await js('return document.querySelector("[data-sp-extents-value]")?.dataset.value')
   assert.deepEqual(actual?.split(',').map(Number),expected)
   return expected
  }
  await insertPrimitive('sphere',2,4,2)
  const ellipsoid=await extent([3.162278,3.162278,2])
  await insertPrimitive('cylinder',2,4,6)
  const rotated=await extent([4.242641,4.242641,6]),selectedCylinder=await selected()
  await click(history+' summary')
  assert((await values(history+' [data-sp-revision=done]','textContent')).some(x=>x.includes('Геометрия')))
  await click('[data-sp-undo]')
  assert.deepEqual(await selected(),selectedCylinder)
  assert.equal((await values(history+' [data-sp-revision=redo]','textContent')).length,1)
  const unrotated=await extent([2,4,6])
  await click('[data-sp-redo]')
  assert.deepEqual(await selected(),selectedCylinder)
  assert.equal((await values(history+' [data-sp-revision=redo]','textContent')).length,0)
  await extent(rotated)
  await writeFile(join(out,'nominal-and-history.png'),Buffer.from(await req('/screenshot'),'base64'))
  await key(press('\uE008','keyDown'));await click(sphere);await click(boxes,0);await key(press('\uE008','keyUp'))
  assert.equal((await selected()).length,3)
  // The original box is already grouped at world X=2, and protrudes positively.
  const mixed=await extent([4.43132,4.242641,6])
  await click('[data-sp-insert=sensor]')
  await key(press('\uE008','keyDown'));await click(cylinder);await key(press('\uE008','keyUp'))
  assert.equal((await values('[data-sp-extents-value]','textContent')).length,0)
  assert((await values('[data-sp-extents]','textContent')).some(x=>x.includes('специальной детали')))
  nominal={ellipsoid,rotated,unrotated,mixed,visibleHistory:true,selectionPreserved:true,specialRefused:true}
 }
 await writeFile(join(out,'result.json'),JSON.stringify({pid,reopenedPid,overlap,pair,group,copied,nominal,worldBatch:true,groupUndoRedo:true,duplicate:true,deleteUndoSelection:true,coldReopen:true},null,2))
}finally{if(session)await halt()}
