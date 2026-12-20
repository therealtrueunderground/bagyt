import assert from 'node:assert/strict'
import {readFile,writeFile,realpath} from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import {join} from 'node:path'
const address='http://127.0.0.1:'+process.env.BAGYT_WD_PORT
const binary=process.env.BAGYT_NATIVE_BINARY
const previousBinary=process.env.BAGYT_PREVIOUS_NATIVE_BINARY
const out=process.env.BAGYT_EVIDENCE
const sha=process.env.BAGYT_EXPECTED_SHA256
const fault=process.env.BAGYT_STORAGE_FAULT??(process.env.BAGYT_CHECK_SQLITE_LOCK==='1'?'lock':'none')
assert(['none','lock','full','read-only'].includes(fault))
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
async function start(executable=binary){
 const r=await command('/session','POST',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary:executable}}}})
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
const key='bagyt-motion-study-v1'
const source=JSON.parse(await readFile(process.env.BAGYT_GEOMETRY_V1,'utf8'))
const original=source.extensions?.[key]
assert.equal(original?.version,1);assert(original.journal.length)
const unit='[data-geo-unit]',scale='[data-geo-scale=scale]',workspace='[data-geo-workspace]'
const version=n=>get(workspace+'[data-geo-version="'+n+'"]')
const distance=async n=>wait(async()=>Number((await text('[data-geo-distance]'))?.replace(',','.'))===n,'distance '+n)
async function shelf(){
 await wait(()=>js('const e=document.querySelector("[data-hub-action=projects]"); return !!e && !e.disabled'),'Hub Projects enabled')
 await click('[data-hub-action=projects]')
}
async function save(){
 await click('[data-geo-save]')
 await wait(async()=>/^(Сохранено|Сақталды)$/.test((await text('[data-geo-save-state]'))?.replace(/[.•●]/g,'').trim()),'committed project')
}
async function exportGeo(){
 const buttons=workspace+' header button'
 const ix=await js('return Array.from(document.querySelectorAll(arguments[0])).findIndex(e=>e.innerText.trim()==="Экспорт")',buttons)
 assert(ix>=0);await click(buttons,ix)
 await get('[data-transfer-json]')
 const doc=JSON.parse(await val('[data-transfer-json]'))
 await wait(()=>js('const d=document.querySelector("dialog[open]");return !!d'),'transfer dialog')
 await request('/element/'+await get('[data-transfer-json]')+'/value','POST',{text:'\uE00C'})
 await wait(async()=>!await visible('[data-transfer-json]'),'dialog closed')
 return doc
}
try{
 const oldPid=await start(previousBinary??binary)
 await shelf()
 if(process.env.BAGYT_CHECK_SCHEMA_BACKUP==='1'){
  const title='Частный тест старой SQLite'
  const row=await wait(async()=>{
   const i=await js('return Array.from(document.querySelectorAll("[data-project-slot]")).findIndex(b=>b.innerText.includes(arguments[0]))',title)
   return i>=0?{i}:false
  },'legacy user title listed after migration')
  await shot('00-before-opening-legacy')
  await click('[data-project-slot]',row.i)
  await wait(()=>js('return document.body.innerText.includes(arguments[0])||Array.from(document.querySelectorAll("input")).some(i=>i.value===arguments[0])',title),'old title opened in real native product')
  await shot('00b-legacy-authored-project-opened')
  await js('location.hash="#projects"')
  await get('.vp-import-tools summary')
  note('Pre-upgrade archive: older authored SQLite project opened from the real shelf')
 }
 await click('.vp-import-tools summary');await click('[data-shelf-paste]')
 await replace('[data-transfer-json]',JSON.stringify(source),false)
 await click('[data-transfer-submit]');await click('[data-action=accept-import]')
 await version(1);await distance(5);assert.equal(await val(unit),'grid')
 await shot('01-v1-preserved-on-open')
 const imported=await exportGeo()
 assert.deepEqual(imported.extensions[key],original)
 await save();await version(2)
 const migrated=await exportGeo()
 assert.equal(migrated.id,imported.id)
 assert.deepEqual(migrated.extensions[key].journal,original.journal)
 assert.equal(migrated.extensions[key].calibration.unit,'grid')
 await shot('02-explicit-save-v2')
 await click(unit)
 await request('/element/'+await get(unit)+'/value','POST',{text:'\uE010\uE007'})
 await wait(async()=>await val(unit)==='cm','centimeters selected by keyboard')
 await replace(scale,'2.5',false)
 await request('/element/'+await get(scale)+'/value','POST',{text:'\uE007'})
 await distance(12.5);await save()
 let preUpgrade
 if(previousBinary){
  preUpgrade=await exportGeo()
  await replace(scale,'3.75',false)
  await request('/element/'+await get(scale)+'/value','POST',{text:'\uE007'})
  await distance(18.75)
  await shot('02b-before-actual-executable-upgrade')
 }
 await close()
 const newPid=await start();assert.notEqual(oldPid,newPid)
 if(!await visible(workspace)){
  await shelf()
  const ix=await wait(async()=>{
   const i=await js('return Array.from(document.querySelectorAll("[data-project-slot]")).findIndex(b=>b.innerText.includes(arguments[0]))',source.title)
   return i>=0?{i}:false
  },'migration on shelf')
  await click('[data-project-slot]',ix.i)
 }
 await version(2);await distance(12.5);assert.equal(await val(unit),'cm')
 assert.equal(Number(await val(scale)),2.5)
 const final=await exportGeo()
 assert.equal(final.id,imported.id)
 assert.deepEqual(final.extensions[key].journal,original.journal)
 await shot('03-cold-v2-calibrated')
 await writeFile(join(out,'native-v2-export.json'),JSON.stringify(final,null,2)+'\n')
 note('Cold migration V1 → V2, unchanged journal, grid 5 → 12.5 cm',{oldPid,newPid,journal:original.journal.length})
 if(previousBinary){
  assert.deepEqual(final,preUpgrade)
  await wait(()=>visible('[data-studio-recover-edit=restore]'),'working copy from different native executable')
  await click('[data-studio-recover-edit=restore]')
  await distance(18.75);await save()
  const newExport=await exportGeo()
  assert.deepEqual(newExport.extensions[key].journal,original.journal)
  assert.equal(newExport.extensions[key].calibration.scale,3.75)
  await writeFile(join(out,'native-v2-export.json'),JSON.stringify(newExport,null,2)+'\n')
  await shot('03b-native-upgrade-recovered-draft')
  await writeFile(join(out,'native-upgrade-result.json'),JSON.stringify({passed:true,oldPid,newPid,
   oldSha:process.env.BAGYT_PREVIOUS_NATIVE_SHA256,newSha:sha,committedCopyUnchanged:true,uncommittedWorkRecovered:true,
   committedCmBefore:12.5,committedCmAfter:18.75,originalJournalUnchanged:true},null,2)+'\n')
 }
 if(fault!=='none'){
  const owned=await realpath(out)
  const db=await realpath(join(process.env.XDG_DATA_HOME,'kz.bagyt.desktop/guest/guest.sqlite'))
  assert(db.startsWith(owned+'/data/'),'Test must not access any live database')
  const args=fault==='lock'?['-c',
   'import pathlib, sqlite3, sys; db=sqlite3.connect(pathlib.Path(sys.argv[1]).as_uri()+"?mode=rw", uri=True); db.execute("BEGIN IMMEDIATE"); print("LOCKED", flush=True); sys.stdin.readline(); db.rollback(); db.close()',db]:
   ['tests/sqlite-guest-fault.py',owned,db,fault]
  const holder=spawn('python3',args,{stdio:['pipe','pipe','pipe']})
  const released=once(holder,'exit')
  let stdout='',problem='',kernel
  holder.stdout.on('data',value=>{stdout+=String(value)})
  holder.stderr.on('data',value=>{problem+=String(value)})
  try{
   await wait(()=>{if(problem)throw Error(problem);return stdout.includes('\n')},'real SQLite storage fault')
   if(fault!=='lock'){
    kernel=JSON.parse(stdout.trim())
    assert.equal(kernel.fault,fault)
    assert.equal(kernel.kernelErrno,fault==='full'?28:13)
   }
   await replace(scale,'3.5',false)
   await request('/element/'+await get(scale)+'/value','POST',{text:'\uE007'})
   await distance(17.5)
   await click('[data-geo-save]')
   await wait(async()=>/Не удалось сохранить/.test(await text('[data-geo-save-state]')??''),'native actual write refusal')
   await shot('04-native-sqlite-refusal')
  }finally{
   holder.stdin.end('release\n')
   const [code]=await released
   assert.equal(code,0)
  }
  await close();const recoveryPid=await start();assert.notEqual(recoveryPid,newPid)
  if(!await visible(workspace)){
   await shelf()
   const row=await wait(async()=>{
    const i=await js('return Array.from(document.querySelectorAll("[data-project-slot]")).findIndex(b=>b.innerText.includes(arguments[0]))',source.title)
    return i>=0?{i}:false
   },'saved work after SQLite refusal')
   await click('[data-project-slot]',row.i)
  }
  await version(2);await distance(12.5)
  await wait(()=>visible('[data-studio-recover-edit=restore]'),'native unsaved recovery')
  const old=await exportGeo()
  assert.deepEqual(old.extensions,final.extensions)
  await shot('05-native-confirmed-copy')
  await click('[data-studio-recover-edit=restore]');await distance(17.5)
  await save()
  const next=await exportGeo()
  assert.equal(next.extensions[key].calibration.scale,3.5)
  assert.deepEqual(next.extensions[key].journal,original.journal)
  await writeFile(join(out,'native-v2-export.json'),JSON.stringify(next,null,2)+'\n')
  await shot('06-native-commit-after-recovery')
  const fields={passed:true,sha,forcedSQLiteLock:fault==='lock',fault,kernel,
   preservedConfirmedExtension:true,restoredWorkingCopy:true,retriedAfterUnlock:true,oldDistanceCm:12.5,newDistanceCm:17.5,recoveryPid}
  await writeFile(join(out,fault==='lock'?'native-lock-result.json':'native-storage-result.json'),JSON.stringify(fields,null,2)+'\n')
 }
 if(process.env.BAGYT_CHECK_READER==='1'){
  const reader=(name)=>testId('reading-'+name)
  const openReader=async()=>{
   await js('location.hash="#learn/reading"')
   await wait(()=>visible(reader('text')),'full local book')
  }
  const key=async(q,text)=>request('/element/'+await get(q)+'/value','POST',{text})
  await openReader()
  assert.equal(await count(reader('chapter')+' option'),360)
  await click(reader('chapter'))
  await key(reader('chapter'),'\uE010\uE007')
  const position=await wait(async()=>{
   const chapter=Number(await val(reader('chapter')))
   return chapter===359?chapter:false
  },'native reader last of 360 chapters')
  assert((await text(reader('text'))).length>300)
  await click(reader('bookmark'));assert.equal(await attr(reader('bookmark'),'aria-pressed'),'true')
  const label='Контроль Arch: заметка в настоящей главе.'
  await click(reader('more'));await click(reader('notes'))
  await replace(reader('note'),label,false)
  await click(reader('save-note'))
  await wait(()=>js('return Array.from(document.querySelectorAll("[role=status]")).some(e=>/Заметка сохранена|Жазба сақталды/.test(e.innerText))'),'native note committed')
  await shot('04-native-reader-saved')
  await close()
  const readerPid=await start();assert.notEqual(readerPid,newPid)
  await openReader()
  await wait(async()=>Number(await val(reader('chapter')))===position,'native reader restored chapter')
  assert.equal(await attr(reader('bookmark'),'aria-pressed'),'true')
  await click(reader('more'));await click(reader('notes'))
  assert.equal(await val(reader('note')),label)
  await shot('05-native-reader-cold')
  await writeFile(join(out,'native-reader-result.json'),JSON.stringify({passed:true,sha,chapters:360,pidBefore:newPid,pidAfter:readerPid,position,bookmarkRestored:true,noteRestored:true},null,2)+'\n')
  note('Native reading, bookmark and author note cold restored',{oldPid:newPid,newPid:readerPid})
 }
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,sha,events},null,2)+'\n')
}catch(e){
 console.error(e)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,sha,error:String(e.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
