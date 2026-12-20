import assert from 'node:assert/strict';
import {writeFile,readFile,readdir,readlink} from 'node:fs/promises';
import {join} from 'node:path';

const {BAGYT_WD_PORT:port,BAGYT_NATIVE_BINARY:binary,BAGYT_EVIDENCE:out}=process.env;
assert(port&&binary&&out);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function cmd(path,method='GET',body){
 const r=await fetch('http://127.0.0.1:'+port+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 const j=await r.json();
 if(!r.ok)throw Error(JSON.stringify(j));
 return j.value;
}
async function wait(f){for(let i=0;i<80;i++){const value=await f();if(value)return value;await sleep(150)}throw Error('wait timed out');}
await wait(()=>cmd('/status').catch(()=>false));
const {sessionId,capabilities}=await cmd('/session','POST',{capabilities:{alwaysMatch:{'webkitgtk:browserOptions':{binary}}}});
const req=(path,method,body)=>cmd('/session/'+sessionId+path,method,body);
const js=(script,...args)=>req('/execute/sync','POST',{script,args});
const key=value=>req('/actions','POST',{actions:[{type:'key',id:'kbd',actions:[{type:'keyDown',value},{type:'keyUp',value}]}]});
const focus=async selector=>assert.equal(await js(
 'const e=Array.from(document.querySelectorAll(arguments[0])).find(e=>e.getClientRects().length>0); if(!e)return false; e.focus(); return e===document.activeElement',selector),
 true,'focus visible '+selector);
const sel='.desktop-offline-availability';
const results=[];
try {
 assert.equal(capabilities.platformName,'linux');
 await wait(()=>js('return location.protocol==="tauri:" && !!document.querySelector("[data-hub-action=engineering]")'));
 await focus('[data-hub-action=engineering]');await key('\uE007');
 await wait(()=>js('return !!document.querySelector("[data-studio-menu=edit]")'));
 await focus('[data-studio-menu=edit]');await key('\uE013');
 await wait(()=>js('return !!document.querySelector("[data-studio-command=preferences]")'));
 assert.equal(await js('return document.activeElement?.getAttribute("data-studio-command")'),'preferences');
 await key('\uE007');
 await wait(()=>js('return !!document.querySelector("dialog[open] "+arguments[0])',sel));
 const prefs='dialog[open] select';
 for(const [lang,arrow,local,network] of [['ru','\uE013','Доступно без сети','Требуется интернет'],['kk','\uE015','Интернетсіз қолжетімді','Интернет қажет']]){
  if(await js('return document.querySelector(arguments[0]).value',prefs)!==lang){
   await focus(prefs);
   // Select value with keyboard, accepting variations in GTK's native popup.
   await key(arrow);
   if(await js('return document.querySelector(arguments[0]).value',prefs)!==lang)await key('\uE007');
  }
  await wait(()=>js('return document.querySelector("dialog[open] "+arguments[0])?.lang===arguments[1]',sel,lang));
  const card=await js('const e=document.querySelector("dialog[open] "+arguments[0]); e.scrollIntoView({block:"center"}); return {head:e.querySelector("h3").textContent, sections:[...e.querySelectorAll("dt")].map(n=>n.textContent),text:e.innerText,visible:!!e.getClientRects().length}',sel);
  assert.deepEqual(card.sections,[local,network]);assert.ok(card.visible);
  assert.match(card.text,/WebGL/);assert.match(card.text,/Guide/);assert.match(card.text,/экспорт/i);
  await writeFile(join(out,'settings-'+lang+'.png'),Buffer.from(await req('/screenshot'),'base64'));
  results.push({lang,...card});
 }
 await key('\uE00C');
 await wait(()=>js('return !document.querySelector("dialog[open]")'));
 assert.equal(await js('return !!document.querySelector("[data-sp-studio]")'),true);
 let nativeIsolation=null;
 if(process.env.BAGYT_NO_HARDWARE==='1'){
  const network=await readFile(join(out,'namespace.txt'),'utf8');
  assert.match(network,/^NO_GPU_DEVICE_NODES\nlo\s/m);
  assert.equal(network.trim().split('\n').length,2);
  const render=await js('const canvas=document.createElement("canvas");const gl=canvas.getContext("webgl2")||canvas.getContext("webgl");const t=gl?.getExtension("WEBGL_debug_renderer_info");return {webgl:!!gl,renderer:gl?.getParameter(t?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??null,scene:!!document.querySelector("[data-sp-studio]")}');
  assert(render.scene);
  await js('document.querySelector("[data-sp-add]").click()');
  await wait(()=>js('return !!document.querySelector("[data-sp-insert=box]")'));
  await js('document.querySelector("[data-sp-insert=box]").click()');
  await wait(()=>js('return !!document.querySelector("[data-sp-object=box]") && !!document.querySelector("[data-sp-field=positionX]")'));
  const locator=await req('/element','POST',{using:'css selector',value:'[data-sp-field=positionX]'});
  const id=locator['element-6066-11e4-a52e-4f735466cecf'];
  assert(id);
  await req('/element/'+id+'/clear','POST',{});
  await req('/element/'+id+'/value','POST',{text:'2.5'});
  await key('\uE007');
  const position=await js('return document.querySelector("[data-sp-field=positionX]").valueAsNumber');
  assert.equal(position,2.5);
  await js('document.querySelector("[data-sp-save]").click()');
  await wait(()=>js('return /Сақталды|Сохранено/.test(document.querySelector("[data-sp-save-status]")?.textContent||"")'));
  const proc=await readdir('/proc');
  const fdPaths=await Promise.all(proc.filter(n=>/^\d+$/.test(n)).map(async n=>{
   const dir='/proc/'+n+'/fd';
   try{return await Promise.all((await readdir(dir)).map(f=>readlink(join(dir,f)).catch(()=>'')));}catch{return [];}
  }));
  const hardwareFds=fdPaths.flat().filter(s=>s.startsWith('/dev/dri/')||s.startsWith('/dev/nvidia'));
  assert.deepEqual(hardwareFds,[]);
  nativeIsolation={network,render,hardwareFds,position,savedBox:true};
 }
 await js('location.hash="#settings"');
 await wait(()=>js('return !!document.querySelector("main "+arguments[0])',sel));
 assert.equal(await js('return document.querySelector("main "+arguments[0]).lang',sel),'kk');
 await writeFile(join(out,'settings-standalone-kk.png'),Buffer.from(await req('/screenshot'),'base64'));
 await writeFile(join(out,'result.json'),JSON.stringify({passed:true,capabilities,results,standalone:true,nativeIsolation,keyboard:{opened:true,switched:true,escapeRestoredStudio:true}},null,2));
}catch(error){
 const diagnostic=await js('return {route:location.hash, active:document.activeElement?.outerHTML?.slice(0,300),dialog:!!document.querySelector("dialog[open]"),panels:[...document.querySelectorAll("[data-studio-menu]")].map(e=>[e.dataset.studioMenu,e.getAttribute("aria-expanded")]),offlineCard:!!document.querySelector(arguments[0])}',sel).catch(()=>null);
 await writeFile(join(out,'failure.json'),JSON.stringify({error:String(error),diagnostic},null,2));
 await writeFile(join(out,'failure.png'),Buffer.from(await req('/screenshot'),'base64')).catch(()=>{});
 throw error;
}finally{await req('','DELETE');}
