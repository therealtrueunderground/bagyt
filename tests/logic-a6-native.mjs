import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const address='http://127.0.0.1:'+process.env.BAGYT_WD_PORT, binary=process.env.BAGYT_NATIVE_BINARY, out=process.env.BAGYT_EVIDENCE
assert(binary&&out)
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
let session
async function command(path,method='GET',data){
 const r=await fetch(address+path,{method,body:data===undefined?undefined:JSON.stringify(data),headers:{'content-type':'application/json'},signal:AbortSignal.timeout(16000)})
 const d=await r.json();if(!r.ok)throw Error(path+': '+JSON.stringify(d));return d.value
}
const api=(p,m,d)=>command('/session/'+session+p,m,d)
const js=(script,...args)=>api('/execute/sync','POST',{script,args})
async function wait(fn,desc){
 const end=Date.now()+12500;while(Date.now()<end){const v=await fn();if(v)return v;await sleep(90)}
 throw Error('Timed out: '+desc)
}
const el=async q=>(await api('/elements','POST',{using:'css selector',value:q}))[0]?.['element-6066-11e4-a52e-4f735466cecf']
const get=q=>wait(()=>el(q),q)
const attr=(q,n)=>js('return document.querySelector(arguments[0])?.getAttribute(arguments[1])',q,n)
const text=q=>js('return document.querySelector(arguments[0])?.innerText',q)
const val=q=>js('return document.querySelector(arguments[0])?.value',q)
const count=q=>js('return document.querySelectorAll(arguments[0]).length',q)
async function click(q){
 const id=await get(q);await js('document.querySelector(arguments[0]).scrollIntoView({block:"center",inline:"nearest"})',q)
 await api('/element/'+id+'/click','POST',{});await sleep(100)
}
const action=(sequence)=>api('/actions','POST',{actions:[{type:'key',id:'keyboard',actions:sequence.flatMap(k=>[{type:'keyDown',value:k},{type:'keyUp',value:k}])}]})
async function key(q,k){await get(q);await js('document.querySelector(arguments[0]).focus()',q);await action([k]);}
async function replace(q,value,commit=false){
 await click(q)
 if(await val(q)!=='')await api('/actions','POST',{actions:[{type:'key',id:'keyboard',actions:[{type:'keyDown',value:'\uE009'},{type:'keyDown',value:'a'},{type:'keyUp',value:'a'},{type:'keyUp',value:'\uE009'},{type:'keyDown',value:'\uE003'},{type:'keyUp',value:'\uE003'}]}]})
 const id=await get(q)
 if(value)await api('/element/'+id+'/value','POST',{text:value.replaceAll('\n','\uE007')})
 if(commit)await action(['\uE007'])
 assert.equal(await val(q),value,q)
}
async function chooseOption(q,value,pending){
 const options=await js('return [...document.querySelector(arguments[0]).options].map(o=>o.value)',q)
 const wanted=options.indexOf(value);assert(wanted>=0,q+' '+value)
 // This controlled language picker resets the select until the user confirms
 // the draft transition. GTK sends change at each key, so confirm each adjacent
 // language (empty draft) instead of holding ArrowDown across uncommitted values.
 for(let remaining=options.length;remaining>0;remaining--){
  const from=options.indexOf(await val(q));assert(from>=0,q+' current option')
  if(from===wanted)return
  const direction=wanted>from?1:-1, expected=options[from+direction]
  await key(q,direction>0?'\uE015':'\uE013')
  if(pending){await get(pending);await click(pending);}
  await wait(async()=>await val(q)===expected,q+' = '+expected)
 }
 throw Error('Did not reach '+value+' through native keyboard')
}
const pane=async n=>{const q='[data-sp-panel="'+n+'"]';if(await attr(q,'aria-expanded')!=='true')await click(q)}
const shot=async name=>writeFile(join(out,name+'.png'),Buffer.from(await api('/screenshot'),'base64'))
async function start(){
 const r=await command('/session','POST',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary}}}})
 session=r.sessionId
 await wait(()=>js('return location.protocol==="tauri:" && document.readyState==="complete" && document.body.innerText.length>30'),'native Tauri render')
 return r.capabilities
}
async function close(){if(session){await api('','DELETE');session=undefined}}
async function object(kind,field,value){
 await pane('library');await click('[data-sp-insert="'+kind+'"]')
 const q='[data-sp-object="'+kind+'"]'
 await click(q);await replace('[data-sp-field="'+field+'"]',value,true)
 return attr(q,'data-id')
}
async function block(kind,label,signal){
 await chooseOption('[data-logic-add-kind]',kind);await click('[data-logic-add]')
 await replace('[data-logic-label]',label);if(signal)await replace('[data-logic-signal]',signal)
}
const logicState=(id,on)=>get('[data-logic-sfc-state="'+id+'"][data-active="'+Number(on)+'"]')
const logicTransition=id=>get('[data-logic-sfc-transition="'+id+'"][data-fired="1"]')
const toggle=id=>click('[data-sp-manual="'+id+'"]')
const step=()=>click('[data-sp-step]')
const bit=v=>get('[data-sp-signal="GLOW"][data-sp-value="'+Number(v)+'"]')
await wait(()=>command('/status').catch(()=>false),'driver ready')
try{
 const profile=await start();console.log('Exact native WebKit:',profile.browserName,profile.browserVersion,profile['webkit:processID'])
 await get('[data-hub-action=new]:enabled');await get('[data-hub-action=engineering]:enabled')
 console.log('Native project shelf ready; opening Engineering Lab')
 await click('[data-hub-action=engineering]');await get('[data-sp-studio]')
 const arm=await object('switch','input','ARM'),stop=await object('button','input','CLEAR');await object('indicator','output','GLOW')
 assert.equal(await count('[data-sp-object=conveyor]'),0)
 await pane('program');await click('[data-logic-expand]')
 await chooseOption('[data-logic-language]','SFC','[data-logic-blank]');assert.equal(await val('[data-logic-language]'),'SFC')
 await block('INITIAL','Ожидание');await block('TRANSITION','Разрешение','FLOATING');await block('STEP','Свет включён','GLOW');await block('TRANSITION','Сброс','CLEAR')
 await click('[data-logic-fit]')
 assert.match(await text('[data-logic-bindings]'),/FLOATING.*читается как 0/s)
 await shot('01-unbound')
 await click('[data-logic-warning=FLOATING]');await replace('[data-logic-signal]','ARM')
 for(const [a,b] of [[1,2],[2,3],[3,4],[4,1]]){await key('[data-logic-wire=n'+a+']','\uE007');await key('[data-logic-port="n'+b+':0"]','\uE007')}
 assert.equal(await count('[data-logic-edge]'),4)
 const title='[data-logic-node=n2] .sl-node-title',before=await attr('[data-logic-node=n2]','data-logic-position')
 await key(title,'\uE007');await key(title,'\uE014')
 assert.notEqual(await attr('[data-logic-node=n2]','data-logic-position'),before)
 await click('[data-logic-undo]');assert.equal(await attr('[data-logic-node=n2]','data-logic-position'),before)
 await shot('02-keyboard-scene');await click('[data-logic-expand]')
 await pane('console');await step();await bit(0)
 await toggle(arm);await step();await bit(1)
 await click('[data-sp-object=indicator]');await wait(async()=>await text('[data-sp-live-active]')==='1','virtual indicator active')
 await pane('program');await click('[data-logic-expand]');await logicState('n3',true);await logicTransition('n2')
 const contrast=await js('const a=getComputedStyle(document.querySelector("[data-logic-node=n3] .sl-node-title"));return [a.opacity,a.color,getComputedStyle(document.querySelector(".sl-wire")).backgroundColor]')
 assert.deepEqual(contrast,['1','rgb(34, 56, 69)','rgba(0, 0, 0, 0)'])
 await shot('03-named-state-on')
 const dial='[data-logic-expanded=false]';await action(['\uE00C']);await get(dial)
 await pane('console');await toggle(arm);await toggle(stop);await step();await bit(0)
 await pane('program');await click('[data-logic-expand]');await logicState('n1',true);await logicTransition('n4');await shot('04-reset')
 await click('[data-logic-expand]');await click('[data-sp-stop]');await click('[data-sp-save]')
 await wait(async()=>/Сохранено/.test(await text('[data-sp-save-status]')),'SQLite committed')
 await close();const reopened=await start()
 assert.notEqual(reopened['webkit:processID'],profile['webkit:processID'])
 // Navigate through project shelf, not reconstructing source through script.
 if(!await count('[data-sp-studio]')){
  await click('[data-hub-action=projects]');await click('[data-project-slot]');
 }
 await get('[data-sp-studio]');await get('[data-sp-object=indicator]');assert.equal(await count('[data-sp-object]'),3);
 await pane('program');assert.equal(await count('[data-logic-edge]'),4);assert.match(await text('[data-logic-sfc]'),/Разрешение/)
 await shot('05-reopened')
 const result={passed:true,scene:['switch','button','indicator'],conveyors:0,keyboardEdges:4,warning:'FLOATING',observedIndicator:[0,1,0],sqliteReopen:true,firstPid:profile['webkit:processID'],reopenPid:reopened['webkit:processID']}
 console.log(result);await writeFile(join(out,'result.json'),JSON.stringify(result,null,2)+'\n')
}catch(e){if(session){console.error('At failure:',await js('return {url:location.href,view:document.querySelector("[data-view]")?.getAttribute("data-view"),text:document.body.innerText.slice(0,950)}').catch(()=>null));await shot('failure').catch(()=>{});}throw e}
finally{await close().catch(()=>{})}
