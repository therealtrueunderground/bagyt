import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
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
const key='bagyt-knowledge-notebook-v1'
const draftNote='[data-field=note]'
const snapshot='[data-practice-snapshot]'
const input=JSON.parse(await readFile(process.env.BAGYT_NOTEBOOK_WEB_JSON,'utf8'))
const payload=input.extensions?.[key]
assert.equal(payload?.version,1)
const id=payload.active,source=payload.pages[id]
assert(source.draft.note&&source.snapshots.length,'real exported authored fixture required')
const edited='Контроль Linux: уточнил вывод после холодного открытия.'
const book='[data-knowledge-workspace]'
const commandSelector=name=>'[data-knowledge-'+name+']'
async function action(name){
 const cmd=commandSelector(name)
 if(name!=='save'&&!await js('return document.querySelector("details[data-knowledge-actions]").open')){
  await click('details[data-knowledge-actions] summary')
  await wait(()=>js('return document.querySelector("details[data-knowledge-actions]").open'),'notebook file commands')
 }
 await click(cmd)
}
async function enterImport(){
 // Desktop starts at the Studio hub, not the Web App Home.
 await click('[data-hub-action=projects]')
 await click('.vp-import-tools summary')
 await click('[data-shelf-paste]')
 await get('[data-transfer-json]')
}
async function verify(expected){
 const tab='[data-knowledge-exercise="'+id+'"]'
 if(await attr(tab,'aria-pressed')!=='true')await click(tab)
 await wait(async()=>await val(draftNote)===expected,'author note '+expected)
 assert.equal(await count(snapshot),source.snapshots.length)
 for(let i=0;i<source.snapshots.length;i++){
  const content=await js('return document.querySelectorAll(arguments[0])[arguments[1]].innerText',snapshot,i)
  assert(content.includes(source.snapshots[i].title))
 }
}
try{
 const oldPid=await start()
 await enterImport()
 // A WebDriver text-input operation on the ordinary paste form, never IPC.
 await replace('[data-transfer-json]',JSON.stringify(input),false)
 await click('[data-transfer-submit]')
 await click('[data-action=accept-import]')
 await verify(source.draft.note)
 await shot('01-web-work-open-on-native')
 await close()
 const newPid=await start();assert.notEqual(newPid,oldPid)
 if(!await visible(book)){
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')>0,'saved projects from SQLite')
  const index=await js('return Array.from(document.querySelectorAll("[data-project-slot]")).findIndex(b=>b.innerText.includes(arguments[0]))',input.title)
  if(index<0)throw Error('Imported title missing on shelf: '+input.title)
  await click('[data-project-slot]',index);await get(book)
 }
 await verify(source.draft.note)
 await shot('02-cold-original-observation')
 await replace(draftNote,edited)
 await action('save')
 await wait(async()=>/Проект сохранён|Сохранено|Жоба сақталды/.test(await text('[data-knowledge-save-status]')),'committed native edit')
 await verify(edited)
 await action('export')
 const native=await val('[data-transfer-json]')
 const doc=JSON.parse(native)
 assert.equal(doc.extensions[key].pages[id].draft.note,edited)
 assert.deepEqual(doc.extensions[key].pages[id].snapshots,source.snapshots)
 await writeFile(join(out,'native-export.json'),native)
 await shot('03-native-export')
 note('Verified Web import to SQLite and native export',{oldPid,newPid,id,snapshots:source.snapshots.length})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
