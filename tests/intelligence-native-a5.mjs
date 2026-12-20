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

const title='[data-int-workspace]'
const dataTab='[data-int-tab=data]', chartTab='[data-int-tab=plot]', journal='[data-int-tab=journal]'
const csv='[data-int-csv]', datasets=[
 Array.from({length:14},(_,i)=>[i-7,Number(Math.abs(i-7)>3)]),
 Array.from({length:14},(_,i)=>[i-7,Number(i-7>2)])
]
const prediction=['Сравню ошибку на первой выборке.','Сравню ошибку на второй выборке.']
const conclusion=['Первый опыт: результат зависит от порога.','Второй опыт: ошибка отличается при том же ключе.']
const saved=async()=>wait(async()=>/Сохранено|Сақталды/.test(await text('[data-int-save-status]')),'committed SQLite project')
try{
 const oldPid=await start()
 await click('[data-hub-action=intelligence]')
 await get(title)
 await replace('[data-int-expression]','2*x^2+1')
 await replace('[data-int-field=point]','1')
 await wait(async()=>await text('[data-int-value]')==='3','native graph evaluation')
 await wait(async()=>await text('[data-int-derivative]')==='4','native derivative')
 await replace('[data-int-field=integral-from]','0')
 await replace('[data-int-field=integral-to]','1')
 await wait(async()=>Math.abs(Number((await text('[data-int-integral]')).replace(',','.'))-5/3)<.0001,'native bounded integral')
 await shot('function-native')
 await click(dataTab)
 const metrics=[]
 for(let i=0;i<datasets.length;i++){
  await click('[data-int-import]')
  await replace(csv,datasets[i].map(x=>x.join(',')).join('\n'),false)
  await click('[data-int-parse]')
  await wait(async()=>await count('.int-table tbody tr')===14,'14 synthetic rows')
  if(i===0) await click('[data-int-model] option[value=hidden3]')
  assert.equal(await val('[data-int-model]'),'hidden3')
  await replace('[data-int-prediction]',prediction[i],false)
  await click('[data-int-run]')
  await wait(()=>el('[data-int-snapshot]:enabled'),'native training finished')
  metrics.push(await text('[data-int-test]'))
  await replace('[data-int-conclusion]',conclusion[i],false)
  await click('[data-int-snapshot]')
  await shot('attempt-'+(i+1))
 }
 assert.notEqual(metrics[0],metrics[1]);assert(metrics.every(x=>x?.includes('%')))
 await click(journal)
 await wait(async()=>await count('[data-int-attempt]')===2,'two written training attempts')
 await click('[data-int-attempt] input',0);await click('[data-int-attempt] input',1)
 await wait(async()=>await count('.int-compare article')===2,'two inspected records')
 await click('[data-int-save]');await saved()
 await shot('before-cold-open')
 await close()
 const newPid=await start()
 assert.notEqual(oldPid,newPid)
 if(!await count(title)){
  await click('[data-hub-action=projects]')
  await wait(async()=>await count('[data-project-slot]')===1,'one saved document')
  await click('[data-project-slot]')
 }
 await get(title)
 await click(chartTab)
 assert.equal(await val('[data-int-expression]'),'2*x^2+1')
 await click(journal)
 assert.equal(await count('[data-int-attempt]'),2)
 await click('[data-int-attempt] input',0);await click('[data-int-attempt] input',1)
 const values=await text('.int-compare')
 for(const line of [...prediction,...conclusion])assert(values.includes(line),line)
 await shot('cold-reopen')
 note('Cold reopened real Tauri WebView',{oldPid,newPid,metrics})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,metrics,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(()=>{})}
