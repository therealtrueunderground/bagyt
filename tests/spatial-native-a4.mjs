import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const address='http://127.0.0.1:'+process.env.BAGYT_WD_PORT
const binary=process.env.BAGYT_NATIVE_BINARY
const out=process.env.BAGYT_EVIDENCE
const phase=process.env.BAGYT_QA_PHASE||'a4'
const checkingFinal=Boolean(process.env.BAGYT_EXPECTED_SHA256)
const legacy=process.env.BAGYT_LEGACY_NATIVE_QA==='1'
assert(!(checkingFinal&&legacy),'A final run must verify the Observation panel')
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
const hold=async (value,down)=>request('/actions','POST',{actions:[{type:'key',id:'keyboard',actions:[{type:down?'keyDown':'keyUp',value}]}]})
const panel=async id=>{const q='[data-sp-panel="'+id+'"]';if(await attr(q,'aria-expanded')!=='true')await click(q)}
const choose=(kind,i=0)=>click('[data-sp-object="'+kind+'"]',i)
async function replace(q,value,commit=true) {
  await click(q)
  if(await val(q)!=='') await request('/actions','POST',{actions:[{type:'key',id:'keyboard',actions:[{type:'keyDown',value:'\uE009'},{type:'keyDown',value:'a'},{type:'keyUp',value:'a'},{type:'keyUp',value:'\uE009'},{type:'keyDown',value:'\uE003'},{type:'keyUp',value:'\uE003'}]}]})
  const id=await get(q)
  if(String(value)) await request('/element/'+id+'/value','POST',{text:String(value).replaceAll('\n','\uE007')})
  if(commit) await request('/element/'+id+'/value','POST',{text:'\uE004'})
}
const prop=key=>'[data-sp-field="'+key+'"]'
async function field(key,value){
 const q=prop(key); await replace(q,value)
 const current=await val(q)
 assert.equal(typeof value==='number'?Number(current):current,value,key)
}
async function ensureInspector(){if(!await visible('.sp-inspector'))await click('.sp-toolbar button[aria-controls]')}
const add=async (kind,fields)=>{await panel('library');await click('[data-sp-insert="'+kind+'"]');await ensureInspector();for(const [k,v] of Object.entries(fields))await field(k,v)}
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
const studio='[data-sp-studio]', code='[data-logic-text]'
const notebookItems=phase==='a5'?'[data-studio-notebook-item]':'[data-sp-trial]'
const notebookItemAttr=phase==='a5'?'data-studio-notebook-item':'data-sp-trial'
const notebookReports=phase==='a5'?'.studio-notebook-reports article':'.sp-trial-card'
const firstPrediction='Быстрая лента увезёт груз дальше.'
const secondPrediction='При меньшей скорости груз останется ближе.'
const firstNotes='Быстрый опыт: груз прошёл через датчик.'
const secondNotes='Медленный опыт: груз прошёл меньше.'
async function observation(number,prediction,notes){
 if(legacy)return
 await panel('experiments')
 await replace('[data-sp-prediction]',prediction,false)
 await replace('[data-sp-conclusion]',notes,false)
 await click('[data-sp-keep-observation]')
 assert.equal(await count(notebookItems),number)
 assert((await text('.sp-trials')).includes(notes))
 await shot('observation-'+number); await sleep(2300)
}
async function checkNativeLogic(){
 const logic=[]
 await start()
 await click('[data-hub-action=engineering]')
 await get(studio)
 await wait(async()=>await attr('[data-sp-webgl]','data-sp-webgl')==='ready','native 3D runtime')
 await add('conveyor',{positionX:0,positionY:.85,positionZ:0,output:'MOTOR',speed:1.22})
 await add('switch',{positionX:2,positionY:.5,positionZ:1,input:'START'})
 const enabled=prop('enabled')
 if(await js('return document.querySelector(arguments[0])?.checked',enabled))await click(enabled)
 assert.equal(await js('return document.querySelector(arguments[0])?.checked',enabled),false)
 await add('box',{positionX:0,positionY:2.12,positionZ:0})
 await add('box',{positionX:0,positionY:2.95,positionZ:0})
 await panel('program')
 await replace(code,'MOTOR := START;',false)
 await panel('console')
 await choose('box')
 await click('[data-sp-play]')
 await wait(async()=>Number(await attr('[data-sp-tick]','data-sp-tick'))>=90,'boxes dropped')
 await click('[data-sp-pause]')
 let contactFrames=0
 const poses=[]
 for(let i=0;i<5;i++){
    if(Number(await text('[data-sp-contacts]'))>0)contactFrames++
    poses.push((await text('[data-sp-live-position]')).split(' / ').map(parseFloat))
    await click('[data-sp-step]')
 }
 assert(contactFrames>=4,JSON.stringify({contactFrames,poses}))
 assert(poses.every(pos=>pos[1]<1.5&&pos[1]>.6),JSON.stringify(poses))
 assert(Math.max(...poses.map(p=>p[1]))-Math.min(...poses.map(p=>p[1]))<.03,JSON.stringify(poses))
 await shot('contact-stable')
 note('Stationary track, two dropped boxes: persistent contacts and settled lower-box height',{contactFrames,poses})
 await click('[data-sp-stop]')
 for(const language of ['ST','IL','LD','FBD','SFC','GATES']){
   const select='[data-logic-language]'
   await panel('program')
   if(language!=='ST'){
      await click(select+' option[value="'+language+'"]')
      await click('[data-logic-replace]')
   }
   if(language==='ST')await replace(code,'MOTOR := START;',false)
   else if(language==='IL')await replace(code,'LD START\nST MOTOR',false)
   else{
      await click('[data-logic-node="b"] .sl-node-title')
      await replace('[data-logic-signal]','START')
   }
   assert.equal(await val(select),language)
   assert.equal(await count('[data-logic-diagnostics] li'),0,language)
   await shot(language+'-program');await sleep(500)
   await panel('console')
   await choose('conveyor')
   await click('[data-sp-step]')
   const sw='[data-sp-signal="START"]', motor='[data-sp-signal="MOTOR"]'
   await wait(async()=>await attr(motor,'data-sp-value')==='0','motor off '+language)
   assert.equal(await attr(sw,'data-sp-value'),'0')
   assert.equal(Number(await text('[data-sp-live-speed]')),0)
   await shot(language+'-motor-off');await sleep(400)
   await click('[data-sp-manual]')
   for(let i=0;i<8;i++)await click('[data-sp-step]')
   assert.equal(await attr(sw,'data-sp-value'),'1')
   assert.equal(await attr(motor,'data-sp-value'),'1')
   const speed=Number((await text('[data-sp-live-speed]')).trim().replace(',','.'))
   assert(speed>0,language)
   assert.equal(await text('[data-sp-live-active]'),'1',language)
   await shot(language+'-motor-on');await sleep(600)
   logic.push({language,motorOff:0,motorOn:1,speed,active:1})
   note('Virtual START changes drive state and speed',logic.at(-1))
   await click('[data-sp-stop]')
 }
 return logic
}
async function checkNativeTransfer(path){
 const key='bagyt-spatial-scene-v1', raw=(await readFile(path,'utf8')).trim(), imported=JSON.parse(raw), scene=imported.extensions?.[key]
 assert(scene?.nodes?.length>1)
 await start()
 await click('[data-hub-action=engineering]')
 await get(studio)
 await add('box',{positionX:2.76})
 await click('[data-sp-save]')
 await wait(async()=>/Сохранено/.test(await text('[data-sp-save-status]')),'reference local project saved')
 await click('[data-sp-projects]')
 await wait(async()=>await count('[data-project-slot]')===1,'baseline shelf')
 const first=await attr('[data-project-slot]','data-project-slot')
 await click('[data-project-slot]')
 await ensureInspector()
 await panel('library')
 await click('.sp-library-bar button:nth-child(3)')
 const q='[data-transfer-json]'
 await replace(q,'{"v":',false)
 await click('[data-transfer-submit]')
 assert.equal(await attr(q,'aria-invalid'),'true')
 assert.equal(await count('dialog.modal[open] [data-action=accept-import]'),0)
 await shot('transfer-invalid-refused')
 const field=await get(q)
 await replace(q,'',false)
 for(let at=0;at<raw.length;at+=450)await request('/element/'+field+'/value','POST',{text:raw.slice(at,at+450).replaceAll('\n','\uE007')})
 assert.equal(await val(q),raw,'JSON typed through native transfer textbox')
 await click('[data-transfer-submit]')
 await click('dialog.modal[open] [data-action=accept-import]')
 await wait(async()=>await count('[data-sp-object]')===scene.nodes.length,'original scene restored in native UI')
 const candidates=scene.nodes.filter(o=>o.kind==='conveyor')
 if(candidates.length){
   await choose('conveyor')
   await ensureInspector()
   for(const [i,suffix] of ['X','Y','Z'].entries()){
     const expected=candidates[0].position?.[i]
     if(typeof expected==='number') assert.equal(Number(await val(prop('position'+suffix))),expected)
   }
 }
 await shot('transfer-native-loaded')
 await click('[data-sp-projects]')
 await wait(async()=>await count('[data-project-slot]')===2,'separate slot created')
 const slots=await js('return [...document.querySelectorAll("[data-project-slot]")].map(e=>e.dataset.projectSlot)')
 assert(slots.includes(first));assert.equal(new Set(slots).size,2)
 await click('[data-project-slot="'+slots.find(s=>s!==first)+'"]')
 await get(studio)
 await click('.sp-document button:nth-child(4)')
 await wait(async()=>Boolean(await val(q)),'UI export text')
 const returned=JSON.parse(await val(q))
 assert.deepEqual(returned.extensions[key],scene,'complete source scene and program preserved')
 await shot('transfer-native-export')
 await writeFile(join(out,'native-export.json'),await val(q))
 const result={inputId:imported.id,returnedId:returned.id,slots,nodes:scene.nodes.length,exactSceneAndProgram:true,rejectedMalformedJSON:true}
 note('Web export imported in an independent native slot and exported through UI',result)
 return result
}
try{
 if(process.env.BAGYT_NATIVE_TRANSFER_FILE){
  assert(checkingFinal,'Pin an exact final binary for transfer acceptance')
  const transfer=await checkNativeTransfer(process.env.BAGYT_NATIVE_TRANSFER_FILE)
  await writeFile(join(out,'result.json'),JSON.stringify({passed:true,phase,checkingFinal,transfer,events},null,2)+'\n')
 }else if(process.env.BAGYT_NATIVE_LOGIC_QA==='1'){
  assert(checkingFinal,'Pin an exact final binary for native logic acceptance')
  const languages=await checkNativeLogic()
  await writeFile(join(out,'result.json'),JSON.stringify({passed:true,phase,checkingFinal,languages,events},null,2)+'\n')
 }else{
 const oldPid=await start()
 await click('[data-hub-action=engineering]')
 await get(studio)
 await wait(async()=>await attr('[data-sp-webgl]','data-sp-webgl')==='ready','native WebGL')
 assert.equal(await count('[data-sp-object]'),0)
 await shot('01-empty'); await sleep(1600)
 note('Empty native studio and native WebGL ready')
 if(await attr('[data-sp-snap]','aria-pressed')==='true')await click('[data-sp-snap]')
 assert.equal(await attr('[data-sp-snap]','aria-pressed'),'false')
 await add('conveyor',{positionX:-1.49,positionY:.94,rotationY:-2.5,output:'MOTOR',speed:1.48})
 await add('conveyor',{positionX:1.51,positionY:.935,positionZ:-.07,rotationY:4.3,output:'MOTOR',speed:1.48})
 await add('support',{positionX:-5.2,positionY:.35,positionZ:2,sizeX:.35,sizeY:.68})
 await add('plane',{positionX:-5.2,positionY:.72,positionZ:2,sizeX:1.05,sizeY:.08,sizeZ:.76})
 await hold('\uE008',true)
 try{await choose('support')}finally{await hold('\uE008',false)}
 assert.equal(await count('.sp-tree-row [aria-pressed=true]'),2)
 await click('[data-sp-group]')
 assert.equal(await count('[data-sp-object=group]'),1)
 await panel('library')
 await click('[data-sp-prefab]')
 await replace('dialog.sp-dialog input','QA · Support',false)
 await click('dialog.sp-dialog button[type=submit]')
 await click(phase==='a5'?'[data-sp-insert-component]':'.sp-prefabs button')
 assert.equal(await count('[data-sp-object=group]'),2)
 await ensureInspector()
 await field('positionZ',3.6)
 await shot('01b-component-reused'); await sleep(1700)
 note('Authored, grouped, saved and instantiated a new component')
 await add('box',{positionX:-1.64,positionY:2.30,positionZ:.02,mass:1.8})
 await add('sensor',{positionX:-.7,positionY:1.49,positionZ:0,input:'SENSOR'})
 await add('indicator',{positionX:.71,positionY:1.52,positionZ:.85,output:'LAMP'})
 await panel('program')
 await replace(code,'MOTOR := ;',false)
 await click('[data-sp-play]')
 assert.equal(await attr(studio,'data-sp-run'),'stopped')
 assert.match(await text('[data-logic-diagnostics]'),/1/)
 await shot('02-syntax-error'); await sleep(1900)
 const draft='MOTOR := TRUE;\nLAMP := SENSOR;'
 await replace(code,draft,false)
 assert.equal(await val(code),draft)
 await click('[data-logic-check]')
 if(phase==='a5'){
   await click('[data-logic-expand]')
   assert.equal(await attr('[data-spatial-logic]','data-logic-expanded'),'true')
   await click(code)
   const id=await get(code)
   await request('/element/'+id+'/value','POST',{text:' '})
   const amended=await val(code)
   assert.notEqual(amended,draft)
   await click('[data-logic-undo]')
   assert.equal(await val(code),draft)
   await click('[data-logic-redo]')
   assert.equal(await val(code),amended)
   await click('[data-logic-undo]')
   assert.equal(await val(code),draft)
   await shot('02b-logic-expanded')
   await click('[data-logic-expand]')
   assert.equal(await attr('[data-spatial-logic]','data-logic-expanded'),'false')
   note('Expanded logical workspace and checked history and return to dock')
 }
 note('Accepted 2 belts, box, sensor, and indicator; rejected then corrected ST')
 await panel('console')
 await choose('box')
 await click('[data-sp-play]')
 await wait(async()=>Number(await attr('[data-sp-tick]','data-sp-tick'))>=24,'ticking')
 await click('[data-sp-pause]')
 const tick=Number(await attr('[data-sp-tick]','data-sp-tick'));await sleep(500)
 assert.equal(Number(await attr('[data-sp-tick]','data-sp-tick')),tick)
 const pos=(await text('[data-sp-live-position]')).split(' / ').map(parseFloat)
 assert(pos[1]<2.2,JSON.stringify(pos))
 await click('[data-sp-step]')
 assert.equal(Number(await attr('[data-sp-tick]','data-sp-tick')),tick+1)
 await click('[data-sp-play]')
 await wait(async()=>Number(await attr('[data-sp-tick]','data-sp-tick'))>=245,'belt motion and sensor crossing')
 await click('[data-sp-pause]')
 const displaced=(await text('[data-sp-live-position]')).split(' / ').map(parseFloat)
 assert(displaced[0]>-.9,JSON.stringify(displaced))
 assert.match(await text('.sp-events'),/Датчик присутствия/)
 await shot('03-paused'); await sleep(1700)
 note('Observed falling crate, paused and advanced one tick, then belt movement and sensor event',{tick,pos,displaced,contacts:await text('[data-sp-contacts]')})
 await observation(1,firstPrediction,firstNotes)
 await click('[data-sp-stop]')
 await choose('conveyor',0);await field('speed',.43)
 await choose('conveyor',1);await field('speed',.43)
 await choose('box')
 await click('[data-sp-play]')
 await wait(async()=>Number(await attr('[data-sp-tick]','data-sp-tick'))>=245,'slower rerun')
 await click('[data-sp-pause]')
 const slow=(await text('[data-sp-live-position]')).split(' / ').map(parseFloat)
 assert(displaced[0]>slow[0]+.5,JSON.stringify({displaced,slow}))
 await shot('03b-slower'); await sleep(1700)
 await observation(2,secondPrediction,secondNotes)
 note('Lower conveyor speed changes travel at comparable simulated time',{displaced,slow})
 await click('[data-sp-stop]')
 await choose('conveyor',1)
 await field('positionZ',-.321)
 await click('[data-sp-undo]')
 assert.equal(Number(await val(prop('positionZ'))),-.07)
 await click('[data-sp-redo]')
 assert.equal(Number(await val(prop('positionZ'))),-.321)
 const title=await text('.sp-name h1')
 await click('.sp-status button:not([data-sp-panel])')
 const prefs='dialog.preferences-dialog'
 await click(prefs+' [name=web-depth][value=studio]')
 await click(prefs+' select option[value=kk]')
 await click(prefs+' footer button')
 assert.equal(await attr(studio,'lang'),'kk')
 assert.equal(await attr(studio,'data-sp-mode'),'advanced')
 assert.equal(Number(await val(prop('positionZ'))),-.321)
 await click('[data-sp-save]')
 await wait(async()=>/Сохранено|Сақталды/.test(await text('[data-sp-save-status]')),'committed project')
 await shot('04-before-reopen'); await sleep(1700)
 await close()
 const newPid=await start()
 assert.notEqual(newPid,oldPid)
 let originalSlot
 if(!await count(studio)){
   await click('[data-hub-action=projects]')
   await wait(()=>js('return [...document.querySelectorAll("button")].some(e=>e.getClientRects().length&&e.innerText.includes(arguments[0]))',title),'saved project listed')
   originalSlot=await js('return [...document.querySelectorAll("[data-project-slot]")].find(e=>e.getClientRects().length&&e.innerText.includes(arguments[0]))?.getAttribute("data-project-slot")',title)
   const locate=await js('return [...document.querySelectorAll("button")].filter(e=>e.getClientRects().length&&e.innerText.includes(arguments[0])).at(-1)?.outerHTML',title)
   if(locate) console.log('saved project control',locate.slice(0,650))
   const selector='button'
   const i=await js('return [...document.querySelectorAll("button")].findIndex(e=>e.getClientRects().length&&e.innerText.includes(arguments[0]))',title)
   await click(selector,i)
 }
 await get(studio)
 assert.equal(await count('[data-sp-object=conveyor]'),2)
 assert.equal(await count('[data-sp-object=group]'),2)
 assert.equal(await attr(studio,'lang'),'kk')
 assert.equal(await attr(studio,'data-sp-mode'),'advanced')
 await choose('conveyor',1)
 await ensureInspector()
 assert.equal(Number(await val(prop('positionZ'))),-.321)
 assert.equal(Number(await val(prop('speed'))),.43)
 await panel('program')
 assert.equal(await val(code),draft)
 if(!legacy){
   await panel('experiments')
   assert.equal(await count(notebookItems),2)
   for(const i of [1,2]){
     const trial='['+notebookItemAttr+'="'+i+'"]'
     if(await attr(trial,'aria-pressed')!=='true')await click(trial)
   }
   assert.equal(await count(notebookReports),2)
   if(phase==='a5'){
     assert(await count('[data-studio-notebook-graph]')>=1)
     const paths=await js('return [...document.querySelectorAll("[data-studio-notebook-graph] polyline")].map(e=>e.getAttribute("points"))')
     assert.equal(paths.length,2)
     assert(paths.every(x=>x?.includes(',')))
     assert.notEqual(paths[0],paths[1])
   }
   const comparison=await text('.sp-trials')
   for(const string of [firstPrediction,secondPrediction,firstNotes,secondNotes])assert(comparison.includes(string),string)
   await shot('06-comparison-reopened')
   note('Recovered both authored predictions, conclusions and comparison graphs')
   await sleep(2200)
 }
 await shot('05-cold-reopen'); await sleep(1700)
 note('Confirmed separate native process and reopened committed project',{oldPid,newPid,title})
 if(!legacy){
   assert.match(originalSlot??'',/^project:[a-z0-9-]+$/)
   await click('[data-sp-new]')
   await wait(async()=>await count(studio)===1&&await count('[data-sp-object]')===0,'second empty design')
   await add('plane',{positionX:1.58,positionY:.34,positionZ:-.64,rotationZ:12,sizeX:3,sizeY:.15,sizeZ:1.23})
   await add('box',{positionX:1.3,positionY:1.85,positionZ:-.64,mass:.72})
   assert.equal(await count('[data-sp-object=conveyor]'),0)
   await click('[data-sp-save]')
   await wait(async()=>/Сақталды/.test(await text('[data-sp-save-status]')),'second saved topology')
   await shot('07-independent-project');await sleep(1700)
   await click('[data-sp-projects]')
   await wait(async()=>await count('[data-project-slot]')>=2,'two distinct slots on shelf')
   await click('[data-project-slot="'+originalSlot+'"]')
   await get(studio)
   assert.equal(await count('[data-sp-object=conveyor]'),2)
   await panel('experiments')
   assert.equal(await count(notebookItems),2)
   note('Separate ramp scene saved in a distinct project; original observations preserved')
 }
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,phase,checkingFinal,legacy,events},null,2)+'\n')
}
}catch(error){
 console.error(error)
 if(session)await shot('failure').catch(()=>{})
 await writeFile(join(out,'result.json'),JSON.stringify({passed:false,phase,error:String(error.stack),events},null,2)+'\n')
 process.exitCode=1
}finally{await close().catch(console.error)}
