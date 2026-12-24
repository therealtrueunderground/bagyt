const assert=require('node:assert/strict')
const fs=require('node:fs'),io=require('node:fs/promises'),http=require('node:http'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const root=path.resolve('.cache')
const old=path.resolve(process.env.BAGYT_OLD_WEB_APP||'.cache/launch/unified-46445/app')
const next=path.resolve(process.env.BAGYT_NEW_WEB_APP||'.cache/launch/unified-46447/app')
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/web-offline-upgrade')
assert([old,next,out].every(p=>p.startsWith(root+path.sep)))
function inventory(dir){
 const assets=fs.readdirSync(path.join(dir,'assets'),{withFileTypes:true})
 assert(assets.length>10&&assets.every(f=>f.isFile()&&/^[a-z0-9_.-]+$/i.test(f.name)))
 const map=new Map([['/app/',path.join(dir,'index.html')],['/app/sw.js',path.join(dir,'sw.js')],
  ['/app/index.html',path.join(dir,'index.html')],...assets.map(f=>['/app/assets/'+f.name,path.join(dir,'assets',f.name)])])
 for(const file of map.values())assert.equal(fs.realpathSync(file),file)
 return map
}
const first=inventory(old),second=inventory(next)
const upcoming=[...second.keys()].find(s=>s.includes('reading-corpus-5-'))
assert(upcoming)
function release(map){
 const sw=fs.readFileSync(map.get('/app/sw.js'),'utf8')
 return JSON.parse(sw.match(/^const RELEASE = ("[^"]+");$/m)[1])
}
const oldName=release(first),newName=release(second)
const newEntry=fs.readFileSync(second.get('/app/index.html'),'utf8').match(/src="([^"]+\.js)"/)[1]
assert.notEqual(oldName,newName)
const type={'.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.html':'text/html; charset=utf-8'}
let files=first,block=false,failedRequests=0,successRequests=0
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://127.0.0.1').pathname
 const file=files.get(name)
 if(!file){res.statusCode=404;return res.end()}
 res.setHeader('Content-Type',type[path.extname(file)]||'application/octet-stream')
 res.setHeader('Cache-Control','no-store')
 if(name===upcoming){
  if(block){failedRequests++;res.statusCode=503;return res.end('qa resource unavailable')}
  successRequests++
 }
 fs.createReadStream(file).pipe(res)
})
const q=(p,s)=>p.locator(s)
const geo=p=>q(p,'[data-geo-workspace]')
const x=p=>q(p,'[data-geo-coordinate=bx]')
async function change(p,value){await x(p).fill(String(value));await x(p).press('Enter')}
async function commit(p){await q(p,'[data-geo-save]').click();await q(p,'[data-geo-save-state]').getByText(/^Сохранено$/).waitFor()}
async function exportProject(p){
 await geo(p).locator('header').getByRole('button',{name:'Экспорт',exact:true}).click()
 const raw=await q(p,'dialog[open] [data-transfer-json]').inputValue()
 await q(p,'dialog[open]').getByRole('button',{name:'Закрыть',exact:true}).click()
 return raw
}
const ready=(p,value)=>q(p,'[data-offline-readiness="'+value+'"]').waitFor()
const shot=(p,label)=>p.screenshot({path:path.join(out,label+'.png'),animations:'disabled'})
const started=async ctx=>{const p=ctx.pages()[0]??await ctx.newPage();p.setDefaultTimeout(10000);return p}
// The browser predicate returns a Promise. Poll its resolved value so an
// unresolved predicate is never mistaken for a fully installed worker.
async function settled(p,predicate,arg,description){
 const end=Date.now()+10000
 while(Date.now()<end){
  if(await p.evaluate(predicate,arg))return
  await new Promise(r=>setTimeout(r,100))
 }
 throw Error('Timed out: '+description)
}
async function stopServer(){
 if(!server.listening)return
 const done=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await done
}
const proof={oldName,newName,syntheticProfile:true}
;(async()=>{
 await io.mkdir(out,{recursive:true})
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
 const base='http://127.0.0.1:'+server.address().port+'/app/'
 const go=(p,route)=>p.goto(base+'?lang=ru#'+route)
 const profile=await io.mkdtemp(path.join(out,'profile-'))
 const launch=()=>chromium.launchPersistentContext(profile,{viewport:{width:1280,height:900}})
 let c,p
 async function settings(){await go(p,'settings');await q(p,'#web-offline-title').waitFor()}
 async function openProject(title){
  await go(p,'projects')
  await q(p,'[data-project-slot]').filter({hasText:title}).click()
  await geo(p).waitFor()
 }
 try{
  c=await launch();p=await started(c)
  await settings();await ready(p,'ready')
  assert(await p.evaluate(id=>caches.has(id),oldName))
  await go(p,'studio/geometry')
  const start=q(p,'[data-start-work=motion-lab]')
  if(await Promise.race([geo(p).waitFor().then(()=>false),start.waitFor().then(()=>true)]))await start.click()
  await geo(p).waitFor()
  await change(p,1.25);await commit(p)
  const accepted=await exportProject(p),title=JSON.parse(accepted).title
  await change(p,2.625)
  await q(p,'[data-geo-save-state]').getByText(/несохран[ёе]нн/iu).waitFor()
  files=second
  // Do not use skipWaiting or reload a user's editor. Keep the existing client
  // open while an actual service worker installs the new scripted resources.
  await p.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update()})
  await settled(p,async()=> (await navigator.serviceWorker.getRegistration())?.waiting?.state==='installed',undefined,'new worker fully installed, waiting')
  await settled(p,async([a,b])=>(await caches.has(a))&&(await caches.has(b)),[oldName,newName],'both release caches coexist before activation')
  assert.equal(await x(p).inputValue(),'2.625')
  await shot(p,'01-old-editor-continues-while-update-waits')
  proof.oldClientIntactWhileUpdateWaited=true
  await c.close();c=null;p=null
  c=await launch();p=await started(c)
  await settings();await ready(p,'ready')
  await settled(p,async([a,b])=>!(await caches.has(a))&&(await caches.has(b)),[oldName,newName],'old release cleaned after the last client closed')
  // The first document may be older even when the new worker has subsequently
  // taken control. Reopen it normally; never force a reload of an unsaved tab.
  await p.reload();await ready(p,'ready')
  assert.equal(await p.locator('script[type=module][src]').getAttribute('src'),newEntry)
  await openProject(title)
  assert.equal(await x(p).inputValue(),'1.25')
  assert.equal(await exportProject(p),accepted)
  await q(p,'[data-studio-recover-edit=restore]').click()
  assert.equal(await x(p).inputValue(),'2.625')
  await commit(p)
  const saved=await exportProject(p)
  proof.updatePreservedCommittedBytesAndUnsavedDraft=true
  await shot(p,'02-new-release-and-recovered-geometry')
  // Select one non-project public file in this fake release and remove it
  // only from the test profile after the new worker has fully activated.
  await settings();await ready(p,'ready')
  assert.equal(await p.locator('script[type=module][src]').getAttribute('src'),newEntry)
  let owner
  const end=Date.now()+7000
  while(!owner&&Date.now()<end){
   for(const worker of c.serviceWorkers().filter(w=>w.url()===new URL('sw.js',base).href)){
    if(await worker.evaluate(()=>typeof RELEASE==='string'?RELEASE:null).catch(()=>null)===newName){owner=worker;break}
   }
   if(!owner)await new Promise(r=>setTimeout(r,150))
  }
  assert(owner,'No exact new worker target')
  const removed=await owner.evaluate(async([name,resource])=>{
   const cache=await caches.open(name), requests=await cache.keys()
   const exact=requests.find(r=>new URL(r.url).pathname===resource)
   return {expected:resource,actual:exact?.url,workerRelease:typeof RELEASE==='string'?RELEASE:null,
    workerKeys:await caches.keys(),savedPaths:requests.slice(0,3).map(r=>r.url),count:requests.length,
    removed:exact&&await cache.delete(exact,{ignoreVary:true})}
  },[newName,upcoming])
  assert.equal(removed.workerRelease,newName,JSON.stringify(removed))
  assert.equal(removed.removed,true,JSON.stringify(removed))
  block=true
  await p.reload();await ready(p,'not-ready')
  await shot(p,'03-installed-cache-incomplete')
  await q(p,'[data-offline-repair]').press('Enter');await ready(p,'repair-failed')
  assert(failedRequests>0)
  await shot(p,'04-repair-explains-real-503')
  block=false
  const initialSuccess=successRequests
  await q(p,'[data-offline-repair]').click();await ready(p,'ready')
  assert(successRequests>initialSuccess)
  assert(await owner.evaluate(async([name,resource])=>(await (await caches.open(name)).keys()).some(r=>new URL(r.url).pathname===resource),[newName,upcoming]))
  await shot(p,'05-repair-verifies-all-pack-files')
  proof.activeCacheRepair={onePublicFileRemoved:true,real503WhenBroken:failedRequests,successfulReload:true}
  await stopServer()
  await assert.rejects(fetch(new URL('sw.js?unhandled',base),{signal:AbortSignal.timeout(1500)}))
  const response=await p.reload();assert(response.fromServiceWorker())
  await openProject(title);assert.equal(await exportProject(p),saved)
  await go(p,'learn/reading')
  const chapter=p.getByTestId('reading-chapter'),text=p.getByTestId('reading-text')
  await text.waitFor()
  const firstText=await text.innerText()
  await chapter.selectOption('359')
  await p.waitForFunction(first=>{const body=document.querySelector('[data-testid=reading-text]');return body&&body.innerText.length>300&&body.innerText!==first},firstText)
  assert.equal(await chapter.inputValue(),'359')
  await shot(p,'06-repaired-file-really-renders-cold-offline')
  proof.repairedReaderChunkLoadedWithServerStopped=true
  proof.projectUnchangedByRepair=true
  await io.writeFile(path.join(out,'result.json'),JSON.stringify(proof,null,2))
 }catch(e){
  proof.error=e.message;proof.address=p?.url()
  if(p)await shot(p,'failure').catch(()=>{})
  await io.writeFile(path.join(out,'failure.json'),JSON.stringify(proof,null,2));throw e
 }finally{await c?.close();await stopServer()}
})().catch(e=>{console.error(e);process.exitCode=1})
