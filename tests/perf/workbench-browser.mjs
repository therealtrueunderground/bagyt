import {createRequire,registerHooks} from 'node:module'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFile,execFileSync} from 'node:child_process'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const hook=registerHooks({resolve(s,c,n){return /^\.\/spatial-[a-z-]+$/.test(s)&&c.parentURL?.includes('/workspace/src/spatial-')?n(s+'.ts',c):n(s,c)}})
const {newSpatialNode,emptySpatial}=await import('../../packages/workspace/src/spatial-envelope.ts')
hook.deregister()
const overlay=process.env.BAGYT_OVERLAYS==='1'
const trace=process.env.BAGYT_COMPOSITOR==='1'
const reopen=Number(process.env.BAGYT_REOPEN||0)
const logic=process.env.BAGYT_LOGIC==='1'
assert.ok(Number.isInteger(reopen)&&reopen>=0&&reopen<=8)
const profiles=(process.env.BAGYT_PROFILES||(logic?'60,80,100,500,2000':'50,100,120,200,1000')).split(',').map(Number)
assert.ok(profiles.length&&profiles.every(n=>(logic?[60,80,100,500,2000]:[50,100,120,200,1000]).includes(n)))
const dest=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a5/perf'
mkdirSync(dest,{recursive:true})
const root=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46351/app/')
assert.equal(root.hostname,'127.0.0.1')
function guard(){
 assert.match(readFileSync('/proc/pressure/memory','utf8'),/^full avg10=0\.00 /m)
 assert.ok(+readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/)[1]>=(trace||reopen?4194304:3145728))
}
guard()
function fixture(n){
 const v=emptySpatial()
 if(logic)v.program={language:'GATES',text:'',edges:[],nodes:Array.from({length:n},(_,i)=>({kind:'TRUE',id:'n'+i,x:(i%10)*150,y:Math.floor(i/10)*100}))}
 v.nodes=Array.from({length:logic?2:n},(_,i)=>({...newSpatialNode(i%2?'plane':'box','ru'),position:[(i%10-5)*1.5,i%2?.15:2,(Math.floor(i/10)-3)*1.5]}))
 return JSON.stringify({v:2,id:crypto.randomUUID(),title:'Synthetic '+n,extensions:{'bagyt-work-kind-v1':'spatial','bagyt-spatial-scene-v1':v}})
}
const args=['--enable-unsafe-swiftshader','--use-angle='+ (process.env.BAGYT_ANGLE||'swiftshader')]
const b=await chromium.launch({args})
const rows=[]
const browserCDP=trace||reopen?await b.newBrowserCDPSession():null
async function processes(){
 const {processInfo}=await browserCDP.send('SystemInfo.getProcessInfo')
 return processInfo.filter(p=>['browser','renderer','GPU'].includes(p.type)).map(p=>{
  try{const status=readFileSync('/proc/'+p.id+'/smaps_rollup','utf8');p.pssKiB=+(status.match(/^Pss:\s+(\d+)/m)?.[1]||0)}catch{p.pssKiB=null}
  return p
 })
}
async function stopTrace(cdp,n){
 const result=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve))
 await cdp.send('Tracing.end')
 const {stream,dataLossOccurred}=await result
 assert.ok(stream);assert.ok(!dataLossOccurred)
 let raw=''
 for(;;){
  const {data,eof,base64Encoded}=await cdp.send('IO.read',{handle:stream})
  raw+=base64Encoded?Buffer.from(data,'base64').toString():data
  if(eof)break
 }
 await cdp.send('IO.close',{handle:stream})
 writeFileSync(dest+'/compositor-'+n+'.json',raw)
}
try{
 for(const n of profiles){
 guard()
 const context=await b.newContext({viewport:{width:1280,height:800},acceptDownloads:true})
 try{
 const p=await context.newPage();p.setDefaultTimeout(12000)
 const q=s=>p.locator(s)
 await p.goto(new URL('?lang=ru#projects',root).href)
 await q('.vp-import-tools summary').click();await q('[data-shelf-paste]').click()
 const raw=fixture(n)
 await q('dialog [data-transfer-json]').fill(raw)
 let start=performance.now()
 await q('[data-transfer-submit]').click();await q('[data-action=accept-import]').click()
 if(n>(logic?80:120)){
  await q('[data-view=preserved]').waitFor()
  assert.equal(await q('.sp-graphics canvas').count(),0)
  rows.push({n,logic,bytes:Buffer.byteLength(raw),readOnly:true,importMs:performance.now()-start});continue
 }
 if(logic){
  await q('[data-sp-panel=program]').click()
  await q('[data-logic-node]').nth(n-1).waitFor({state:'attached'})
  rows.push({n,logic,readOnly:false,editorNodes:await q('[data-logic-node]').count(),importToEditorMs:performance.now()-start});continue
 }
 await q('[data-sp-object]').nth(n-1).waitFor({state:'attached'})
 await q('.sp-graphics canvas').waitFor()
 const importMs=performance.now()-start
 await q('[data-sp-object]').first().click()
 if(await q('.sp-inspector').isHidden())await q('.sp-toolbar button[aria-controls]').first().click()
 await q('[data-sp-field=positionX]').fill('0.8');await q('[data-sp-field=positionX]').press('Enter')
 start=performance.now();await q('[data-sp-save]').click()
 await p.waitForFunction(()=>document.querySelector('[data-sp-save-status]')?.textContent==='Сохранено')
 const saveMs=performance.now()-start
 const gl=await p.locator('.sp-graphics canvas').evaluate(c=>{const g=c.getContext('webgl2')||c.getContext('webgl');const e=g.getExtension('WEBGL_debug_renderer_info');return {renderer:e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):null,width:c.width,height:c.height}})
 if(overlay){
  const panel=q('[data-sp-panel=console]'),control=q('[data-sp-colliders]')
  const previouslyOpen=await panel.getAttribute('aria-expanded')==='true'
  if(!previouslyOpen)await panel.click()
  await control.check();assert.ok(await control.isChecked())
  if(!previouslyOpen)await panel.click()
 }
 const cdp=await context.newCDPSession(p);await cdp.send('Performance.enable')
 async function times(){
  const {metrics}=await cdp.send('Performance.getMetrics')
  return Object.fromEntries(metrics.filter(({name})=>['TaskDuration','ScriptDuration'].includes(name)).map(({name,value})=>[name,value]))
 }
 const processBefore=browserCDP?await processes():null
 if(trace)await browserCDP.send('Tracing.start',{transferMode:'ReturnAsStream',traceConfig:{includedCategories:['benchmark','cc','viz','blink.user_timing']}})
 await q('[data-sp-play]').click()
 const pmonSample=trace?new Promise(resolve=>execFile('nvidia-smi',['pmon','-s','um','-c','2'],{encoding:'utf8',timeout:4000},(error,stdout)=>resolve({stdout,error:error?.message??null}))):null
 const before=await times()
 const metrics=await p.evaluate(()=>new Promise(resolve=>{
  const samples=[],lag=[];let first,last;const tick=()=>+document.querySelector('[data-sp-tick]').dataset.spTick
  performance.mark('bagyt-measure-start')
  const initial=tick();let expected=performance.now()+100
  const timer=setInterval(()=>{const now=performance.now();lag.push(Math.max(0,now-expected));expected=now+100},100)
  function frame(t){if(first===undefined)first=t;else samples.push(t-last);last=t
   if(t-first<2300){requestAnimationFrame(frame);return}
   clearInterval(timer);performance.mark('bagyt-measure-end')
   const p95=a=>a.toSorted((a,b)=>a-b)[Math.ceil(a.length*.95)-1]
   resolve({rafHz:samples.length*1000/(t-first),rafP95Ms:p95(samples),timerLagP95Ms:p95(lag),frames:samples.length,simTicks:tick()-initial,windowMs:t-first,heapUsed:performance.memory?.usedJSHeapSize})
  }
  requestAnimationFrame(frame)
 }))
 const after=await times()
 const processAfter=browserCDP?await processes():null
 if(trace)await stopTrace(browserCDP,n)
 const rendererMainThreadTaskMs=(after.TaskDuration-before.TaskDuration)*1000
 const rendererMainThreadScriptMs=(after.ScriptDuration-before.ScriptDuration)*1000
 let gpuBoard=null
 try{gpuBoard=execFileSync('nvidia-smi',['--query-gpu=name,driver_version,utilization.gpu,memory.used','--format=csv,noheader,nounits'],{encoding:'utf8',timeout:1500}).trim()}catch{}
 await q('[data-sp-pause]').evaluate(button=>{
  button.addEventListener('pointerdown',e=>{
   const start=e.timeStamp
   requestAnimationFrame(()=>requestAnimationFrame(end=>{window.__benchInputMs=end-start}))
  },{once:true})
 })
 await q('[data-sp-pause]').click()
 await p.waitForFunction(()=>typeof window.__benchInputMs==='number')
 const reopenStates=[]
 if(reopen){
  const saved=new URL(p.url()).hash
  assert.ok(saved&&saved!=='#projects')
  for(let i=0;i<reopen;i++){
   guard()
   await p.evaluate(()=>{location.hash='projects'})
   await q('.sp-graphics canvas').waitFor({state:'detached'})
   const closed=await processes()
   const t=performance.now()
   await p.evaluate(hash=>{location.hash=hash},saved)
   await q('.sp-graphics canvas').waitFor()
   await q('[data-sp-object]').nth(n-1).waitFor({state:'attached'})
   reopenStates.push({closed,open:await processes(),ms:performance.now()-t})
  }
 }
 const pmon=await pmonSample
 rows.push({n,bytes:Buffer.byteLength(raw),importMs,saveMs,gl,overlay,...metrics,rendererMainThreadTaskMs,rendererMainThreadScriptMs,processBefore,processAfter,reopenStates,pmon,pointerToSecondRafMs:await p.evaluate(()=>window.__benchInputMs),gpuBoard})
 }finally{await context.close();writeFileSync(dest+'/browser-'+args[1].split('=')[1]+'.json',JSON.stringify({version:b.version(),root:root.href,rows},null,2))}
 }
}finally{await b.close()}
