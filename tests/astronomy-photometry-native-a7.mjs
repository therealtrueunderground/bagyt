import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const address='http://127.0.0.1:'+process.env.BAGYT_WD_PORT
const binary=process.env.BAGYT_NATIVE_BINARY
const out=process.env.BAGYT_EVIDENCE
const sha=process.env.BAGYT_EXPECTED_SHA256
assert.match(sha??'',/^[0-9a-f]{64}$/)
assert(binary&&out&&/^\d+$/.test(process.env.BAGYT_WD_PORT??''))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function command(path,method='GET',data) {
 const r=await fetch(address+path,{method,body:data===undefined?undefined:JSON.stringify(data),headers:{'content-type':'application/json'},signal:AbortSignal.timeout(16000)})
 const json=await r.json()
 if(!r.ok) throw Error(path+': '+JSON.stringify(json))
 return json.value
}
let session
async function request(path,method,data) {return command('/session/'+session+path,method,data)}
const js=(script,...args)=>request('/execute/sync','POST',{script,args})
const el=async(selector,index=0)=>{const found=await request('/elements','POST',{using:'css selector',value:selector});return found[index]?.['element-6066-11e4-a52e-4f735466cecf']}
async function wait(fn,desc){const end=Date.now()+12500;while(Date.now()<end){const result=await fn();if(result)return result;await sleep(170)}throw Error('Timed out: '+desc)}
const get=(q,i=0)=>wait(()=>el(q,i),q)
async function click(q,i=0){const id=await get(q,i);await js('document.querySelectorAll(arguments[0])[arguments[1]]?.scrollIntoView({block:"center",inline:"nearest"})',q,i);await request('/element/'+id+'/click','POST',{});await sleep(100)}
async function shot(name){await writeFile(join(out,name+'.png'),Buffer.from(await request('/screenshot'),'base64'))}
const events=[]
const note=(name,data={})=>{events.push({name,...data});console.log(name,data)}
const attr=(q,n)=>js('return document.querySelector(arguments[0])?.getAttribute(arguments[1])',q,n)
const val=q=>js('return document.querySelector(arguments[0])?.value',q)
const text=q=>js('return document.querySelector(arguments[0])?.innerText',q)
const count=q=>js('return document.querySelectorAll(arguments[0]).length',q)
const visible=q=>js('return !!document.querySelector(arguments[0])?.getClientRects().length',q)
async function replace(q,value,commit=true) {
  await click(q)
  if(await val(q)!=='') await request('/actions','POST',{actions:[{type:'key',id:'keyboard',actions:[{type:'keyDown',value:'\uE009'},{type:'keyDown',value:'a'},{type:'keyUp',value:'a'},{type:'keyUp',value:'\uE009'},{type:'keyDown',value:'\uE003'},{type:'keyUp',value:'\uE003'}]}]})
  const id=await get(q)
  if(String(value)) await request('/element/'+id+'/value','POST',{text:String(value).replaceAll('\n','\uE007')})
  if(commit) await request('/element/'+id+'/value','POST',{text:'\uE004'})
}
async function start(){
 const r=await command('/session','POST',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary}}}})
 session=r.sessionId
 const pid=r.capabilities['webkit:processID']
 assert(Number(pid)>1)
 await wait(()=>js('return location.protocol==="tauri:" && document.readyState==="complete" && document.body.innerText.length>30'),'native Tauri render')
 note('Native WebKit session',r.capabilities)
 return pid
}
async function close(){if(session){await request('','DELETE');session=undefined}}
await wait(()=>command('/status').catch(()=>false),'driver ready')
const testId=id=>'[data-testid="'+id+'"]'
const a=id=>testId('astronomy-'+id),p=id=>testId('photometry-'+id)
const field=id=>'[data-studio-field="photo-'+id+'"]'
const search='[data-studio-palette-search]'
const pick='[data-studio-command-pick=photometry]'
const entry='[data-studio-notebook-item]'
const restore='[data-studio-recover-edit=restore]'
const result=async expected=>wait(async()=>Number(await attr(p('ratio'),'data-value'))===expected,'A/B '+expected)
const enabled=selector=>wait(()=>js('const b=document.querySelector(arguments[0]); return !!b && !b.disabled && !!b.getClientRects().length',selector),selector+' ready')
const openTool=async()=>{if(!await visible(p('workspace'))){await click(a('photometry-tab'));await get(p('workspace'))}}
const goSearch=async()=>{
 await click('[data-studio-palette-open]')
 await replace(search,'фотоме',false)
 await enabled(pick)
 assert.match(await text(pick),/Фотометрия звёзд/)
 await click(pick)
 await get(p('workspace'))
}
const notes=[
 ['question','How does distance and luminosity change flux?'],
 ['prediction','At twice the distance the flux is four times weaker.'],
 ['conclusion','Flux ratio is four without background.'],
]
try{
 const oldPid=await start()
 await enabled('[data-hub-action=space]')
 await click('[data-hub-action=space]')
 await get(a('workspace'))
 await goSearch()
 await click(field('subtract'));await result(4)
 for(const [key,value] of notes)await replace(p(key),value)
 await click(p('record'))
 await wait(async()=>await count(entry)===1,'first experiment')
 await shot('01-no-background-ratio-four')
 await replace(field('b-luminosity'),4);await result(1)
 await replace(p('conclusion'),'Different stars gave the same flux.')
 await click(p('record'))
 await wait(async()=>await count(entry)===2,'two immutable experiments')
 await click(a('save'))
 await wait(async()=>/Проект сохранён|Сохранено/.test(await text(a('status'))),'saved SQLite revision')
 await shot('02-equal-flux-saved')
 // The native recovery check is separated from the committed SQLite verification below.
 await replace(field('b-distance'),8);await result(4)
 await sleep(900)
 await close()
 const newPid=await start()
 assert.notEqual(oldPid,newPid)
 if(!await count(a('workspace'))){
  await enabled('[data-hub-action=projects]')
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')===1,'one synthetic saved project')
  await click('[data-project-slot]')
 }
 await openTool()
 await result(1)
 await enabled(restore)
 assert.equal(await count(entry),2)
 await shot('03-cold-saved-revision-and-recovery-choice')
 const report='[data-studio-notebook] .studio-notebook-reports'
 assert.match(await text(report),/Flux ratio is four without background\./)
 assert.match(await text(report),/Different stars gave the same flux\./)
 await click(restore);await result(4)
 assert.equal(await count(entry),2)
 assert.equal(Number(await val(field('b-distance'))),8)
 await shot('04-recovered-without-saving')
 await click(p('repeat-1'));await result(4)
 assert.equal(Number(await val(field('b-distance'))),4)
 assert.equal(Number(await val(field('b-luminosity'))),1)
 await click(p('repeat-2'));await result(1)
 assert.equal(Number(await val(field('b-luminosity'))),4)
 assert.equal(await count(entry),2)
 await shot('05-restored-recorded-conditions')
 note('Native two immutable trials, cold reopen, unsaved recovery, and replay',{oldPid,newPid,ratios:[4,1],restoredDistance:8,trialDistances:[4,4]})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
