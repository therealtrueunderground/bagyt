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


const title='[data-int-workspace]', triangle='[data-int-circle]'
const dataTab='[data-int-tab=data]', circleTab='[data-int-tab=circle]', journal='[data-int-tab=journal]'
const textEq=(q,v)=>wait(async()=>await text(q)===v,q+' '+v)
const saved=async()=>wait(async()=>/Сохранено|Сақталды/.test(await text('[data-int-save-status]')),'committed project')
async function num(q){return Number((await text(q)).replace(',','.'))}
async function pair(second){
 for(let i=0;i<3;i++){
  const is=await js('return document.querySelectorAll("[data-int-attempt] input")[arguments[0]]?.checked',i)
  if(is!==(i===0||i===second))await click('[data-int-attempt] input',i)
 }
}
try{
 const oldPid=await start()
 await click('[data-hub-action=intelligence]');await get(title)
 await replace('[data-int-expression]','3*cos(x)-1')
 await click(circleTab);await get(triangle)
 await click('[data-int-circle-at="90"]')
 await get('[data-int-circle-undefined]')
 await textEq('[data-int-circle-cos]','0')
 await textEq('[data-int-circle-sin]','1')
 await click('[data-int-circle-unit] option[value=rad]')
 assert(Math.abs(Number(await val('[data-int-circle-angle]'))-Math.PI/2)<1e-8)
 await shot('01-tan-undefined')
 await click('[data-int-circle-at="45"]');await shot('02-45-radians')
 await click(dataTab)
 const openEnv=await js('return [...document.querySelectorAll(".int-panel details")].findIndex(e=>e.querySelector("[data-int-generate-band]"))')
 assert(openEnv>=0);await click('.int-panel details > summary',openEnv)
 await click('[data-int-generate-band]')
 await click('[data-int-model] option[value=hidden3]')
 const training=async(epochs)=>{await replace('[data-int-field=epochs]',epochs);await click('[data-int-run]');await wait(()=>el('[data-int-snapshot]:enabled'),'training '+epochs);await click('[data-int-snapshot]')}
 await replace('[data-int-field=seed]',13);await training(12);await training(80)
 await replace('[data-int-field=seed]',9);await training(12)
 await click(journal);await pair(1)
 await get('[data-int-overfit]');assert.equal(await count('[data-int-controlled] canvas'),1)
 const deltaTrain=await num('[data-int-delta-train]'),deltaValidation=await num('[data-int-delta-validation]')
 assert(deltaTrain<0&&deltaValidation>0);await shot('03-compared-overfit')
 await pair(2);await get('[data-int-controlled=rejected]');assert.equal(await count('[data-int-controlled] canvas'),0)
 await shot('04-rejected-seed')
 await click('[data-int-save]');await saved();await close()
 const newPid=await start();assert.notEqual(oldPid,newPid)
 if(!await count(title)){
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')===1,'saved Intelligence')
  await click('[data-project-slot]')
 }
 await get(title);assert.equal(await val('[data-int-expression]'),'3*cos(x)-1')
 await click(circleTab);assert.equal(await val('[data-int-circle-unit]'),'rad')
 assert(Math.abs(Number(await val('[data-int-circle-angle]'))-Math.PI/4)<1e-8)
 await click(journal);await pair(1)
 await get('[data-int-overfit]');assert.equal(await count('[data-int-controlled] canvas'),1)
 await shot('05-cold-reopened')
 note('Verified Tauri cold reopen', {oldPid,newPid,deltaTrain,deltaValidation})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,deltaTrain,deltaValidation,events},null,2)+'\n')
}catch(e){
 console.error(e);if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(()=>{})}
