import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const address='http://127.0.0.1:'+process.env.BAGYT_WD_PORT
const binary=process.env.BAGYT_NATIVE_BINARY
const out=process.env.BAGYT_EVIDENCE
const phase=process.env.BAGYT_QA_PHASE||'a4'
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
const s=id=>testId('station-'+id), astro=id=>testId('astronomy-'+id)
const prediction='Если экран сдвинуть, свет достигнет образца.'
const shadeNote='Экран закрыл свет: сигнал равен нулю.'
const clearNote='После сдвига экрана получен различимый сигнал.'
const record=async note=>{
 await replace(s('conclusion'),note,false)
 await click(s('record'))
}
const measurement=async expected=>{
 await click(s('measure'))
 await wait(async()=>await attr(s('result'),'data-result')===expected,expected)
 const report=await text(s('result'))
 const actual=report.match(/(\d+(?:[.,]\d+)?)\/100/g)
 return {status:expected,signal:Number(actual?.[0]?.split('/')[0].replace(',','.'))}
}

try{
 const oldPid=await start()
 await click('[data-hub-action=space]')
 await get(astro('fraction-a'))
 await shot('01-moon-before')
 await click(astro('station-tab'))
 assert.equal(await count(s('select-optics')),0)
 await click(s('add-optics'));await click(s('add-sample'))
 const unpowered=await measurement('unpowered')
 assert.equal(unpowered.signal,0)
 note('Empty scene authored; failure without power panel',unpowered)
 await shot('02-unpowered')
 await click(s('add-panel'));await click(s('add-screen'))
 await replace(s('prediction'),prediction,false)
 const shadow=await measurement('shade')
 assert.equal(shadow.signal,0)
 await record(shadeNote)
 await wait(async()=>await count(s('snapshot'))===1,'first recorded failure')
 await shot('03-shadow-recorded')
 await click(s('select-screen'))
 const canvasBefore=await js('return document.querySelector(arguments[0])?.toDataURL()',s('canvas'))
 for(const [field,n] of Object.entries({z:2.25,y:1.2,x:1.17,angle:23.5,tilt:11,roll:17})){
  await replace(s(field),n)
  await wait(async()=>Number(await val(s(field)))===n,field)
 }
 await wait(async()=>await js('return document.querySelector(arguments[0])?.toDataURL()',s('canvas'))!==canvasBefore,'native canvas changed')
 await click(s('undo'));await wait(async()=>Number(await val(s('roll')))===0,'undo restores roll')
 await click(s('redo'));await wait(async()=>Number(await val(s('roll')))===17,'redo restores roll')
 const clear=await measurement('clear')
 assert(clear.signal>40)
 await record(clearNote)
 await wait(async()=>await count(s('opened'))===2&&await count(s('snapshot-preview'))===2,'compare two original snapshots')
 await shot('04-clear-two-snapshots')
 await click(s('filter')+' option[value=blue]')
 const weak=await measurement('weak')
 assert(weak.signal>0&&weak.signal<clear.signal)
 note('Scene edit removed shade and changed both the Canvas and the measured score; blue filter reduces it',{shadow,clear,weak})
 await shot('05-blue-filter')
 await click('[data-studio-menu=edit]')
 const prefIndex=await js('return [...document.querySelectorAll("[role=menuitem]")].findIndex(e=>e.innerText?.includes("Настройки"))')
 assert(prefIndex>=0)
 await click('[role=menuitem]',prefIndex)
 const prefs='dialog.preferences-dialog'
 await click(prefs+' [name=web-depth][value=studio]')
 await click(prefs+' select option[value=kk]')
 await click(prefs+' footer button')
 await wait(async()=>await attr(astro('workspace'),'lang')==='kk','KK on same document')
 assert.equal(await count(s('snapshot')),2)
 await click(astro('save'))
 await wait(async()=>/Жоба сақталды|Сақталды/.test(await text(astro('status'))),'committed to native project')
 await shot('06-kk-before-reopen')
 await close()
 const newPid=await start()
 assert.notEqual(newPid,oldPid)
 let slot
 if(!await count(astro('workspace'))){
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')===1,'exactly one saved project')
  slot=await attr('[data-project-slot]','data-project-slot')
  assert.match(slot??'',/^project:[a-z0-9-]+$/)
  await click('[data-project-slot]')
 }
 await get(astro('fraction-a'))
 assert.equal(await attr(astro('workspace'),'lang'),'kk')
 assert.equal(await count(astro('chart')),1)
 await click(astro('station-tab'))
 await wait(async()=>await count(s('snapshot'))===2,'cold-opened station records')
 assert.equal(await val(s('filter')),'blue')
 await click(s('snapshot'),0);await click(s('snapshot'),1)
 await wait(async()=>await count(s('opened'))===2,'both records reopened')
 const journal=await text('.station-journal')
 for(const line of [prediction,shadeNote,clearNote])assert(journal.includes(line),line)
 await shot('07-cold-reopen-two-snapshots')
 // Select individual first/latest snapshot for repeat. The stored record is not mutated.
 await click(s('snapshot'),1)
 await click(s('repeat'),0)
 const repeated=await measurement('clear')
 assert.equal(repeated.signal,clear.signal)
 assert.equal(await count(s('snapshot')),2)
 await click(astro('moon-tab'))
 await get(astro('fraction-a'))
 await shot('08-moon-after')
 note('Cold restart in separate process restored language, advanced mode, project, both observations; repeated same score',{oldPid,newPid,slot,repeated})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
