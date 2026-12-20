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
const m=id=>testId('mission-'+id),a=id=>testId('astronomy-'+id)
const s=id=>testId('station-'+id)
const conclusion='Я сместил экран; явное обновление снимка разрешило измерение.'
const waitState=(state)=>wait(async()=>await attr(m('station'),'data-state')===state,'linked station '+state)
const countReadings=n=>wait(async()=>await count(m('reading'))===n,'measurements '+n)
const edit=async (id,value)=>{await replace(s(id),value);await wait(async()=>Number(await val(s(id)))===Number(value),'station '+id)}
const measureStation=async expected=>{
 await click(s('measure'))
 await wait(async()=>await attr(s('result'),'data-result')===expected,'working station '+expected)
}
const remaining=async left=>wait(async()=>Number(await attr(m('remaining'),'data-value'))===left,'remaining '+left)
const paced=async name=>{await shot(name);await sleep(1050)}
async function confirmClick(q){
 const id=await get(q)
 await js('document.querySelector(arguments[0])?.scrollIntoView({block:"center"})',q)
 await request('/element/'+id+'/click','POST',{}).catch(e=>{if(!/unexpected alert/i.test(String(e)))throw e})
 await request('/alert/accept','POST',{})
}
try{
 const oldPid=await start()
 await click('[data-hub-action=space]');await get(a('fraction-a'))
 await click(a('station-tab'));await click(s('example'))
 await measureStation('shade')
 await click(a('mission-tab'));await click(m('example'))
 await replace(m('prediction'),'При тени измерение не начнётся и бюджет останется прежним.',false)
 await click(m('bind-station'));await waitState('shade')
 await click(m('measure'));await remaining(12);assert.equal(await count(m('reading')),0)
 assert.match(await text(m('status')),/тени/)
 await paced('01-shadow-refused')
 await click(a('station-tab'));await click(s('select-screen'));await edit('z',2.25);await measureStation('clear')
 await paced('02-screen-moved')
 await click(a('mission-tab'));await waitState('shade')
 await click(m('measure'));await remaining(12);assert.equal(await count(m('reading')),0)
 await click(m('bind-station'));await waitState('clear')
 await click(m('measure'));await remaining(9);await countReadings(1)
 const first=Number(await attr(m('reading')+' output','data-value'));assert.equal(first,83.7)
 await click(m('band')+' option[value=red]')
 await wait(async()=>await val(m('band'))==='red','red filter')
 await click(m('measure'));await countReadings(2);await remaining(6)
 await replace(m('conclusion'),conclusion,false);await click(m('record'));await get(m('opened'))
 await paced('03-explicit-rebind-and-record')
 await click(a('station-tab'));await click(s('select-screen'));await edit('z',0);await measureStation('shade')
 await click(a('mission-tab'));await waitState('clear')
 assert.equal(await count(m('history')),1)
 await click(a('save'))
 await wait(async()=>/Проект сохранён|Сохранено/.test(await text(a('status'))),'confirmed durable commit')
 await paced('04-live-station-differs')
 await close()
 const newPid=await start()
 assert.notEqual(oldPid,newPid)
 let slot
 if(!await count(a('workspace'))){
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')===1,'saved slot')
  slot=await attr('[data-project-slot]','data-project-slot')
  assert.match(slot??'',/^project:[a-z0-9-]+$/)
  await click('[data-project-slot]')
 }
 await click(a('mission-tab'));await waitState('clear')
 await click(m('history'));await get(m('opened'))
 assert.ok((await text(m('opened'))).includes(conclusion))
 await paced('05-frozen-snapshot-reopened')
 await confirmClick(m('repeat'));await remaining(12);assert.equal(await count(m('reading')),0)
 await click(m('measure'));await countReadings(1);await remaining(9)
 const repeated=Number(await attr(m('reading')+' output','data-value'));assert.equal(repeated,first)
 assert.equal(await count(m('history')),1)
 await paced('06-cold-repeat-same-signal')
 await click(a('station-tab'));await measureStation('shade')
 await click(a('moon-tab'));await get(a('fraction-a'))
 await paced('07-station-and-moon-still-open')
 note('Native linked mission: reason, no resource loss, explicit rebinding, divergent live/snapshot geometry and cold repeat',{oldPid,newPid,slot,first,repeated})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
