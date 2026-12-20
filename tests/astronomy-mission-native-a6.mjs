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
const marker={
 original:'Различить M-21 и T-08 по синей полосе.',
 prediction:'Первые показания будут различаться, но больше полос сделают сравнение сильнее.',
 conclusion:'По одной полосе классификацию оставляю открытой.',
 example:'Сравнить красную и синюю полосы V-04.',
 secondPrediction:'Красная полоса будет заметно ярче синей.',
 secondConclusion:'Обе полосы согласуются с красным образцом.',
}
const keypress=async(q,key)=>request('/element/'+await get(q)+'/value','POST',{text:key})
const home=async q=>{await click(q);await keypress(q,'\uE011')}
const end=async q=>{await click(q);await keypress(q,'\uE010')}
const choose=async(q,v)=>{
 const index=await js('return [...document.querySelector(arguments[0]).options].findIndex(o=>o.value===arguments[1])',q,v)
 assert(index>=0,v)
 if(await val(q)!==v){
  await click(q)
  const actions=[{type:'keyDown',value:'\uE011'},{type:'keyUp',value:'\uE011'}]
  for(let i=0;i<index;i++)actions.push({type:'keyDown',value:'\uE015'},{type:'keyUp',value:'\uE015'})
  actions.push({type:'keyDown',value:'\uE007'},{type:'keyUp',value:'\uE007'})
  await request('/actions','POST',{actions:[{type:'key',id:'keyboard',actions}]})
  if(await val(q)!==v)await click(q+' option',index)
 }
 await wait(async()=>await val(q)===v,q+' = '+v)
}
const remaining=async n=>wait(async()=>Number(await attr(m('remaining'),'data-value'))===n,'remaining '+n)
async function trial(target,band,exposure,left){
 await choose(m('target'),target)
 await choose(m('band'),band)
 if(exposure===1)await home(m('exposure'));else await end(m('exposure'))
 assert.equal(Number(await val(m('exposure'))),exposure)
 await click(m('measure'));await remaining(left)
 return js('return [...document.querySelectorAll(arguments[0])].map(e=>[Number(e.dataset.value),Number(e.dataset.error)])',m('reading')+' output')
}
async function confirmClick(q){
 const id=await get(q)
 await js('document.querySelector(arguments[0])?.scrollIntoView({block:"center"})',q)
 await request('/element/'+id+'/click','POST',{}).catch(e=>{if(!/unexpected alert/i.test(String(e)))throw e})
 await request('/alert/accept','POST',{})
}
const paced=async n=>{await shot(n);await sleep(950)}
try{
 const oldPid=await start()
 await click('[data-hub-action=space]');await get(a('fraction-a'))
 await click(a('mission-tab'))
 assert.equal(await count(m('history')),0);assert.equal(await js('return document.querySelector(arguments[0]).checked',m('source-M-21')),false)
 await click(m('source-M-21'));await click(m('source-T-08'))
 await replace(m('goal'),marker.original,false)
 await replace(m('prediction'),marker.prediction,false)
 await home(m('budget'));await remaining(6)
 await paced('01-authored-plan')
 const first=await trial('M-21','blue',1,5)
 const second=await trial('T-08','blue',5,0)
 assert.deepEqual([first[0],second[1]],[[80.9,18],[27.3,8]])
 await click(m('measure'));assert.match(await text(m('status')),/Ресурса/)
 assert.equal(await count(m('reading')),2)
 await paced('02-budget-and-uncertainty')
 await replace(m('conclusion'),marker.conclusion,false);await click(m('record'))
 await wait(async()=>await count(m('history'))===1,'first decision')
 await confirmClick(m('example'))
 await wait(async()=>await js('return document.querySelector(arguments[0]).checked',m('source-V-04')),'editable example')
 await replace(m('goal'),marker.example,false)
 await replace(m('prediction'),marker.secondPrediction,false)
 await home(m('budget'));await remaining(6)
 await trial('V-04','blue',1,5)
 const other=await trial('V-04','red',5,0)
 assert.deepEqual(other,[[18.2,18],[90.9,8]])
 await choose(m('assessment'),'V-04')
 await choose(m('classify'),'red')
 await replace(m('conclusion'),marker.secondConclusion,false);await click(m('record'))
 await wait(async()=>await count(m('opened'))===2,'both independent decisions')
 await paced('03-two-decisions')
 await click('[data-studio-menu=edit]')
 const prefIndex=await js('return [...document.querySelectorAll("[role=menuitem]")].findIndex(e=>e.innerText?.includes("Настройки"))')
 assert(prefIndex>=0);await click('[role=menuitem]',prefIndex)
 const prefs='dialog.preferences-dialog'
 await click(prefs+' [name=web-depth][value=studio]')
 await click(prefs+' select option[value=kk]')
 await click(prefs+' footer button')
 await wait(async()=>await attr(a('workspace'),'lang')==='kk','KK on current work')
 assert.equal(await count(m('history')),2)
 await click(a('save'))
 await wait(async()=>/Жоба сақталды|Сақталды/.test(await text(a('status'))),'native commit')
 await paced('04-kk-before-reopen')
 await close()
 const newPid=await start()
 assert.notEqual(newPid,oldPid)
 let slot
 if(!await count(a('workspace'))){
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')===1,'single saved slot')
  slot=await attr('[data-project-slot]','data-project-slot')
  assert.match(slot??'',/^project:[a-z0-9-]+$/)
  await click('[data-project-slot]')
 }
 await get(a('fraction-a'));assert.equal(await attr(a('workspace'),'lang'),'kk');assert.equal(await count(a('chart')),1)
 await click(a('mission-tab'));await wait(async()=>await count(m('history'))===2,'both decisions recovered')
 await click(m('history'),0);await click(m('history'),1)
 await wait(async()=>await count(m('opened'))===2,'both immutable decisions are visible')
 const journal=await text('.astro-mission .mission-grid:last-of-type')
 for(const line of [marker.conclusion,marker.secondConclusion])assert(journal.includes(line))
 await paced('05-cold-reopen')
 await confirmClick(m('repeat'))
 await remaining(6)
 assert.equal(await count(m('reading')),0);assert.equal(await count(m('history')),2)
 await paced('06-repeat')
 await click(a('station-tab'));await get(testId('station-workspace'))
 await click(a('moon-tab'));await get(a('fraction-a'))
 await paced('07-existing-space-tools')
 note('Station and phases preserved; two different budgeted research decisions restored in a cold native process',{oldPid,newPid,slot,first,second,other})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
