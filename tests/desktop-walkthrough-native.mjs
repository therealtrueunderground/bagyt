// Every screen of the native application, the winter look, five working shifts, then one complete Studio project: build, place without a grid,
// measure, turn the view, group, keep as a component, program, run, reset, export, import, switch
// language and mode, restart the process and find everything where it was. See the .sh file.
import assert from 'node:assert/strict'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const {BAGYT_NATIVE_BINARY:binary,BAGYT_WD_PORT:port,BAGYT_EVIDENCE:out,HOME:home}=process.env
assert(binary&&Number(port)&&out)
const only=process.env.BAGYT_WALK?.split(',')
const K={control:'\uE009',shift:'\uE008',enter:'\uE007',escape:'\uE00C',tab:'\uE004',f2:'\uE032'}
const element='element-6066-11e4-a52e-4f735466cecf',sleep=ms=>new Promise(r=>setTimeout(r,ms))
let session,shots=0,stage='start'
const passed=[]
async function wd(path,method='GET',body){
 const res=await fetch('http://127.0.0.1:'+port+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
 const data=await res.json()
 if(!res.ok)throw new Error(path+' '+JSON.stringify(data).slice(0,600))
 return data.value
}
const req=(path,method,body)=>wd('/session/'+session+path,method,body)
const js=(script,...args)=>req('/execute/sync','POST',{script,args})
async function wait(fn,label,tries=90){
 for(let i=0;i<tries;i++){const value=await fn();if(value)return value;await sleep(120)}
 throw new Error('Timed out: '+label)
}
// Only what a person can see: narrow layouts keep hidden copies of the same button.
const find=(q,i=0)=>js(`const all=[...document.querySelectorAll(arguments[0])].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');return all[arguments[1]<0?all.length+arguments[1]:arguments[1]]??null`,q,i)
const see=(q,i=0)=>wait(()=>find(q,i),q)
const count=q=>js('return [...document.querySelectorAll(arguments[0])].filter(e=>e.getClientRects().length).length',q)
const text=async(q,i=0)=>js('return arguments[0].innerText??arguments[0].textContent',await see(q,i))
const attr=async(q,name,i=0)=>js('return arguments[0].getAttribute(arguments[1])',await see(q,i),name)
const value=async(q,i=0)=>js('return arguments[0].value',await see(q,i))
async function click(q,i=0){
 const node=await see(q,i)
 await js('arguments[0].scrollIntoView({block:"nearest",inline:"nearest"})',node)
 await req('/element/'+node[element]+'/click','POST',{})
}
const key=(...keys)=>req('/actions','POST',{actions:[{type:'key',id:'keyboard',actions:[...keys.map(v=>({type:'keyDown',value:v})),...keys.toReversed().map(v=>({type:'keyUp',value:v}))]}]})
async function type(q,words,i=0){
 const node=await see(q,i)
 await js('arguments[0].scrollIntoView({block:"center"});arguments[0].focus();arguments[0].select?.()',node)
 await req('/element/'+node[element]+'/value','POST',{text:words})
}
async function put(k,v){await type('[data-sp-field='+k+']',String(v)+K.tab)}
async function drag(x,y,dx,dy,steps=10){
 const move=(a,b,duration)=>({type:'pointerMove',x:Math.round(a),y:Math.round(b),origin:'viewport',duration})
 await req('/actions','POST',{actions:[{type:'pointer',id:'mouse',parameters:{pointerType:'mouse'},actions:[move(x,y,0),{type:'pointerDown',button:0},
  ...Array.from({length:steps},(_,i)=>move(x+dx*(i+1)/steps,y+dy*(i+1)/steps,20)),{type:'pointerUp',button:0}]}]})
}
async function choose(q,v){
 await js(`const e=arguments[0],set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;e.focus();set.call(e,arguments[1]);e.dispatchEvent(new Event('change',{bubbles:true}))`,await see(q),v)
 assert.equal(await value(q),v)
}
const box=async q=>js('const r=arguments[0].getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}',await see(q))
async function shot(name){await sleep(180);await writeFile(join(out,String(++shots).padStart(2,'0')+'-'+name+'.png'),Buffer.from(await req('/screenshot'),'base64'))}
async function fits(){
 const wide=await js('return document.documentElement.scrollWidth-innerWidth');assert(wide<=0,'horizontal overflow '+wide)
 assert.equal(await js('return document.querySelectorAll("vite-error-overlay").length'),0)
 assert.doesNotMatch(await js('return document.body.innerText'),/undefined|NaN|\[object Object\]/)
}
// WebKit and Chromium size shrink-to-fit boxes differently: a caption must stay inside its button.
const whole=q=>js(`for(const e of document.querySelectorAll(arguments[0]))if(e.scrollWidth>e.clientWidth+1)throw Error('cut: '+e.innerText+' '+e.scrollWidth+' > '+e.clientWidth)`,q)
// The wire hangs under the header: no title may start behind its lamps.
const clear=()=>js(`const wire=document.querySelector('.wn-garland'),title=[...document.querySelectorAll('.v1-main h1')].find(e=>e.getClientRects().length)
 if(!wire?.getClientRects().length||!title||scrollY)return
 const low=wire.getBoundingClientRect().bottom,top=title.getBoundingClientRect().top
 if(top<low-4)throw Error('the garland covers the title: '+title.innerText+' '+top+' < '+low)`)
async function launch(){
 const init=await wd('/session','POST',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary}}}})
 session=init.sessionId
 await wait(()=>js('return location.protocol==="tauri:"&&document.readyState==="complete"&&!!document.querySelector("[data-section],[data-hub-action]")'),'the window')
 await js('window.__walkErrors=[];addEventListener("error",e=>window.__walkErrors.push(e.message));addEventListener("unhandledrejection",e=>window.__walkErrors.push(String(e.reason)))')
 return init.capabilities['webkit:processID']
}
const halt=async()=>{const s=session;session=null;if(s)await wd('/session/'+s,'DELETE')}
const healthy=async()=>assert.deepEqual(await js('return window.__walkErrors'),[])
async function step(name,run){
 if(only&&!only.includes(name.split(' ')[0]))return
 stage=name;const from=Date.now();await run();await healthy()
 passed.push(name);console.log('✔ '+name+' ('+((Date.now()-from)/1000).toFixed(1)+' с)')
}
const go=hash=>js('location.hash=arguments[0]',hash)
const library=async open=>{if((await attr('[data-sp-panel=library]','aria-expanded')==='true')!==open)await click('[data-sp-panel=library]')}
const panel=async(name,open=true)=>{if((await attr('[data-sp-panel='+name+']','aria-expanded')==='true')!==open)await click('[data-sp-panel='+name+']')}
const menu=async(name,command)=>{await click('[data-studio-menu='+name+']');await click('[data-studio-command='+command+']')}
const object=(kind,i=0)=>click('[data-sp-object='+kind+']',i)
async function exported(){
 await menu('file','export')
 const raw=await value('dialog[open] [data-transfer-json]');await key(K.escape);await wait(async()=>!await find('dialog[open]'),'export closed')
 return JSON.parse(raw)
}
const sceneOf=project=>Object.values(project.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&v.program)
const place=async()=>sceneOf(await exported()).nodes.map(n=>[n.kind,n.name,n.position,n.rotation,n.scale,n.parent===null])
const downloads=async(ending)=>wait(async()=>{
 for(const name of await readdir(join(home,'Downloads')))if(name.endsWith(ending)){const data=await readFile(join(home,'Downloads',name));if(data.length)return data}
 return null
},'a '+ending+' file in Downloads',40)

let before,layout,conveyor
try{
 await wait(()=>wd('/status').catch(()=>null),'driver')
 const first=await launch()
 await step('screens of the application',async()=>{
  await shot('start');await fits()
  for(const [hash,ready] of [['#home','.v1-main'],['#learn','.v1-main h1'],['#learn/today','.v1-main'],['#learn/moon-phases','[data-lesson=moon-phases]'],
   ['#learn/line-sensor','.v1-main'],['#knowledge','[data-knowledge-node],[data-study-section]'],['#knowledge/source-trace','[data-knowledge-jump]'],['#atlas/earth','.v1-main canvas,.v1-main svg'],
   ['#reading','.v1-main'],['#projects','.v1-main'],['#path','#v1-path-note'],['#studio','[data-hub-action=engineering-empty]']]){
   await go(hash);await see(ready);await sleep(350);await fits();await clear();await whole('.bg-floating-guide__trigger')
   await shot('screen-'+hash.slice(1).replace('/','-'))
  }
 })
 await step('winter look',async()=>{
  const winter=()=>js('return document.documentElement.hasAttribute("data-winter")')
  await go('#settings');await see('[data-winter-switch]');const was=await winter()
  for(const on of [!was,was]){await click('[data-winter-switch]');await wait(async()=>await winter()===on,'the winter look changed');await fits();await shot('winter-'+(on?'on':'off'))}
 })
 await step('five shifts',async()=>{
  const start=async id=>{await go('#shift/'+id);await click('[data-shift-page='+id+'] [data-shift-start]');await see('[data-shift-page='+id+'][data-stage=work]')}
  const done=async id=>{
   await wait(()=>find('[data-shift-after]'),'the end of the shift '+id,600);await fits();await shot('shift-'+id+'-after')
   assert.equal(await attr('[data-shift-after]','data-shift-after'),'intime',id);await click('[data-feel=more]')
  }
  const idle=()=>wait(()=>js('const e=document.querySelector("[data-line-shift]");return !!e&&!("busy" in e.dataset)'),'the line has stopped',600)
  await go('#shift');await see('[data-shift-board] [data-shift]');assert.equal(await count('[data-shift]'),5);await fits();await shot('shift-board')
  await start('line');await idle();await shot('shift-line');const fault=await attr('[data-line-shift]','data-line-shift')
  await click('.sl-chain [data-part='+fault+']');await click('[data-measure]');await click('[data-repair]');await done('line')
  await start('moon');await js('const e=arguments[0];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,"920");e.dispatchEvent(new Event("input",{bubbles:true}))',await see('#sm-height'))
  await shot('shift-moon');await click('[data-moon-land]');await done('moon')
  await start('apples');for(const id of ['p3','p6','p7']){await click('[data-photo='+id+']');await click('[data-apple-check]')}
  await click('[data-apple-train]');await wait(async()=>await attr('[data-apples-shift]','data-apples-shift')==='9','the camera has learned')
  await shot('shift-apples');await click('[data-crate-add=yellow]');await click('[data-apple-train]');await done('apples')
  await start('news');for(const id of ['decree','unesco','photo','depth'])await click('[data-paper='+id+']')
  await click('[data-claim=park] [data-set=keep]');for(const id of ['heritage','summer','deeper'])await click('[data-claim='+id+'] [data-set=fix]')
  await shot('shift-news');await click('[data-news-publish]');await done('news')
  await start('robot');await click('[data-axis=x] [data-way="1"]');await click('[data-axis=y] [data-way="2"]');await shot('shift-robot');await click('[data-robot-run]');await done('robot')
 })
 await step('build and place freely',async()=>{
  await go('#studio');await click('[data-hub-action=engineering-empty]');await see('.sp-graphics canvas')
  assert.equal(await attr('.sp-graphics','data-sp-webgl'),'ready');assert.equal(await count('[data-sp-object]'),0);await shot('empty-project')
  await library(true)
  await click('[data-sp-insert=conveyor]');for(const [k,v] of [['positionX',0],['positionY',.5],['positionZ',0]])await put(k,v)
  await click('[data-sp-insert=box]');for(const [k,v] of [['positionX',-1],['positionY',1.2],['positionZ',0]])await put(k,v)
  await click('[data-sp-insert=switch]');for(const [k,v] of [['positionX',2.4],['positionZ',1]])await put(k,v)
  await library(false)
  if(await attr('[data-sp-snap]','aria-pressed')==='true')await click('[data-sp-snap]')
  assert.equal(await attr('[data-sp-snap]','aria-pressed'),'false');assert.match(await text('[data-sp-step-state]'),/Без привязки/)
  // The caption of X is dragged; the object lands off any grid.
  await object('box');const r=await box('.sp-number:has([data-sp-field=positionX]) > span')
  await drag(r.x+6,r.y+r.h/2,17,0);const dragged=Number(await value('[data-sp-field=positionX]'))
  assert(dragged>-1&&dragged<-.4,'dragged to '+dragged)
  await type('[data-sp-field=positionX]','-0.4*2'+K.enter);assert.equal(Number(await value('[data-sp-field=positionX]')),-.8,'formula')
 })
 await step('gizmo, cube, ruler and scale',async()=>{
  await object('box');await click('[data-sp-tool=translate]');await click('[data-sp-face=front]');assert.equal(await value('[data-sp-view]'),'front')
  await js('document.querySelector(".sp-graphics canvas").focus()');await key('f')
  const c=await box('.sp-graphics canvas'),from=Number(await value('[data-sp-field=positionX]'))
  let moved=from
  for(const reach of [70,90,110,50,130]){await drag(c.x+c.w/2+reach,c.y+c.h/2,60,0);await object('box');moved=Number(await value('[data-sp-field=positionX]'));if(moved!==from)break}
  assert.notEqual(moved,from,'the arrow of the gizmo');assert.equal(Number(await value('[data-sp-field=positionY]')),1.2,'only along X')
  await click('[data-sp-undo]');await object('box');assert.equal(Number(await value('[data-sp-field=positionX]')),from,'one Undo for the drag')
  await click('[data-sp-isometric]');assert.equal(await value('[data-sp-view]'),'ortho')
  const bar=[Number(await attr('[data-sp-scale]','data-sp-scale')),Number(await attr('[data-sp-scale]','data-sp-scale-pixels'))];assert(bar[0]>0&&bar[1]>40&&bar[1]<=110)
  if(await attr('[data-sp-multi]','aria-pressed')!=='true')await click('[data-sp-multi]')
  await object('conveyor');await click('[data-sp-multi]')
  const measured=Number(await attr('[data-sp-measure-value]','data-value'));assert(Math.abs(measured-Math.hypot(from,.7))<1e-6,'distance '+measured)
  await see('[data-sp-dimension]');await js('document.querySelector(".sp-graphics canvas").focus()');await key('f');await shot('measured')
 })
 await step('looks of the surface and the Add menu',async()=>{
  const canvas=async()=>{await sleep(300);return js('const c=document.querySelector(".sp-graphics canvas");return [c.width,c.height]')}
  await canvas()
  for(const mode of ['solid','wire','material']){await choose('[data-sp-shading]',mode);await shot('surface-'+mode)}
  const objects=await count('[data-sp-object]')
  await menu('add','addSensor');assert.equal(await count('[data-sp-object]'),objects+1)
  await js('document.querySelector(".sp-graphics canvas").focus()');await key(K.control,'x');assert.equal(await count('[data-sp-object]'),objects)
  await key(K.shift,'A');await wait(()=>js('return document.activeElement?.matches("[data-sp-component-query]")'),'Shift+A leads to the search')
  await library(false)
  await object('box');await click('[data-sp-multi]');await object('conveyor');await click('[data-sp-multi]')
 })
 await step('group and own component',async()=>{
  await click('[data-sp-group]');assert.equal(await count('[data-sp-object=group]'),1)
  await library(true);await click('[data-sp-prefab]');await type('dialog[open] input','Лента с коробкой');await click('dialog[open] button[type=submit]')
  await see('[data-sp-component]');assert.match(await text('[data-sp-component]'),/Лента с коробкой/);await shot('component')
  await library(false)
 })
 await step('program, run and reset',async()=>{
  await object('switch');await put('input','START');await object('conveyor');await put('output','MOTOR')
  await panel('program');await type('[data-logic-text]','MOTOR := START;');await shot('program')
  before=await place()
  await panel('console');await object('box')
  await choose('[data-sp-rate]','2');await click('[data-sp-play]');await sleep(900)
  await click('[data-sp-manual]');await sleep(1600)
  assert.match(await text('.sp-live-badge'),/t = 00:0\d\.\d\d с · 2×/);await click('[data-sp-pause]')
  const tick=Number(await attr('[data-sp-tick]','data-sp-tick'));assert(tick>60,'ticks '+tick)
  assert.equal(await attr('[data-sp-signal=MOTOR]','data-sp-value'),'1');await shot('running')
  const live=(await text('[data-sp-live-position]')).split('/').map(parseFloat);assert(live[0]>-.75,'the belt carried the box to '+live[0])
  await panel('experiments');await type('[data-sp-prediction]','Коробка поедет вправо');await type('[data-sp-conclusion]','Лента включилась от переключателя');await click('[data-sp-keep-observation]')
  await see('.studio-notebook figure svg,.studio-notebook svg');await shot('journal')
  await click('[data-sp-reset]');assert.equal(await attr('[data-sp-tick]','data-sp-tick'),'0')
  await click('[data-sp-stop]');await panel('experiments',false);assert.deepEqual(await place(),before,'the scene is exactly as before the run')
 })
 await step('files on disk',async()=>{
  await menu('file','exportImage');assert.equal((await downloads('.png')).subarray(1,4).toString(),'PNG')
  await see('[data-saved-file=saved]');assert.match(await text('[data-saved-file]'),/Downloads \/ .+\.png/);await shot('file-saved')
  await menu('file','exportModel');assert.equal((await downloads('.glb')).subarray(0,4).toString(),'glTF')
  // The message follows the language even while it is on the screen.
  await click('[data-sp-studio] .sp-status button',4);await choose('dialog[open] select','kk')
  await wait(async()=>/Файл сақталды/.test(await text('[data-saved-file]')),'the message in Kazakh')
  await choose('dialog[open] select','ru');await wait(async()=>/Файл сохранён/.test(await text('[data-saved-file]')),'and back');await key(K.escape)
 })
 await step('export and import',async()=>{
  await click('[data-sp-save]');await wait(async()=>/^Сохранено$/.test(await text('[data-sp-save-status]')),'saved')
  const project=await exported();project.title='Импортированная линия'
  await menu('file','import');await js('const f=document.querySelector("dialog[open] [data-transfer-json]");f.value=arguments[0]',JSON.stringify(project))
  await click('dialog[open] [data-transfer-submit]');await shot('import-check');await click('[data-action=accept-import]')
  await wait(async()=>/Импортированная линия/.test(await text('[data-sp-studio] h1')),'the imported project');assert.deepEqual(await place(),before,'the copy is the same scene')
 })
 await step('mode and language',async()=>{
  await click('[data-sp-studio] .sp-status button',4);await see('dialog[open].preferences-dialog');await shot('settings')
  await click('dialog[open] input[name=web-depth][value=studio]');await choose('dialog[open] select','kk');await key(K.escape)
  await wait(async()=>await attr('[data-sp-studio]','lang')==='kk','Kazakh');assert.equal(await attr('[data-sp-studio]','data-sp-mode'),'advanced')
  assert.deepEqual(await place(),before,'nothing moved');await fits();await shot('kazakh-advanced')
  await click('[data-sp-studio] .sp-status button',4);await click('dialog[open] input[name=web-depth][value=guided]');await choose('dialog[open] select','ru');await key(K.escape)
  await wait(async()=>await attr('[data-sp-studio]','lang')==='ru','Russian')
 })
 await step('dark theme and the library',async()=>{
  await menu('window','theme');await see('[data-sp-theme=dark]');assert.deepEqual(await place(),before,'a look, not an edit')
  await library(true);const drawn=await js('return [...document.querySelectorAll(".sp-stock-row [data-sp-picture]")].map(e=>e.dataset.spPicture)')
  assert(drawn.length>=16&&drawn.every(v=>v==='geometry'),drawn.join());await object('box');await sleep(300);await fits()
  for(const s of ['[data-sp-play]','[data-sp-save]','[data-sp-tool=translate]'])assert(await js('const e=document.querySelector(arguments[0]),r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))',s),s+' is covered')
  await shot('dark-library')
  await library(false);await object('box');assert.match(await attr('[data-sp-where]','data-sp-where'),/^-0\.8 /)
 })
 await step('restart of the process',async()=>{
  await click('[data-sp-save]');await wait(async()=>/^Сохранено$/.test(await text('[data-sp-save-status]')),'saved')
  await js('document.querySelector("[data-testid=lab-resize-side]").focus()');await key('\uE012');await key('\uE012');await sleep(200)
  layout=(await box('.sp-inspector')).w
  await object('box');await put('positionZ',.37);const unsaved=await place();assert.notDeepEqual(unsaved,before)
  await sleep(400);await halt()
  const second=await launch();assert.notEqual(second,first)
  if(!await find('[data-sp-studio]')){await go('#projects');await wait(()=>js('const b=[...document.querySelectorAll("button")].find(e=>e.getClientRects().length&&e.innerText.includes("Импортированная линия"));b?.click();return !!b'),'the saved project')}
  await see('[data-sp-studio]');await see('[data-sp-restore-draft]');await shot('draft-found')
  await click('[data-sp-restore-draft]');assert.deepEqual(await place(),unsaved,'the unsaved edit survived the restart')
  assert(Math.abs((await box('.sp-inspector')).w-layout)<=2,'panel width kept')
  await library(true);assert.match(await text('[data-sp-component]'),/Лента с коробкой/);await library(false)
  // Leaving with an unsaved edit asks first; the saved project is left without a question.
  await go('#studio');await wait(()=>req('/alert/text').catch(()=>null),'the question about unsaved work');await req('/alert/dismiss','POST',{})
  await see('[data-sp-studio]');await click('[data-sp-save]');await wait(async()=>/^Сохранено$/.test(await text('[data-sp-save-status]')),'saved')
 })
 await step('diary after the restart',async()=>{
  await go('#shift/diary');await see('[data-shift-diary] li');assert.equal(await count('[data-shift-diary] li'),5);await fits();await shot('shift-diary')
 })
 await step('other laboratories',async()=>{
  for(const id of ['space','intelligence']){
   await go('#studio');await see('[data-hub-action='+id+'],[data-studio-workspace='+id+']');await click('[data-studio-workspace='+id+']').catch(()=>click('[data-hub-action='+id+']'))
   await sleep(1500);await fits();await shot('laboratory-'+id)
  }
 })
 await writeFile(join(out,'result.json'),JSON.stringify({passed,shots},null,2))
 console.log('Пройдено шагов: '+passed.length+'. Снимков: '+shots)
}catch(error){
 console.error('✖ '+stage+'\n'+(error.stack??error))
 try{await shot('failure')}catch{ /* The window is gone. */ }
 process.exitCode=1
}finally{await halt().catch(()=>{})}
