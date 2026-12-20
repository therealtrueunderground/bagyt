const assert=require('node:assert/strict')
const fs=require('node:fs'), fsp=require('node:fs/promises'), http=require('node:http'), path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const build=path.resolve(process.env.BAGYT_PROD_APP||'.cache/launch/unified-46445/app')
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1612-offline-step/web')
assert(build.startsWith(path.resolve('.cache')+path.sep))
assert(out.startsWith(path.resolve('.cache')+path.sep))
const getAssets=path.join(build,'assets')
const assets=fs.readdirSync(getAssets,{withFileTypes:true})
assert(assets.length>10&&assets.every(f=>f.isFile()&&/^[a-z0-9_.-]+$/i.test(f.name)))
const routes=new Map([['/app/',path.join(build,'index.html')],['/app/index.html',path.join(build,'index.html')],
 ['/app/sw.js',path.join(build,'sw.js')],...assets.map(f=>['/app/assets/'+f.name,path.join(getAssets,f.name)])])
for(const file of routes.values())assert.equal(fs.realpathSync(file),file)
const veryLate=[...routes.keys()].find(p=>p.includes('reading-corpus-5-'))
assert(veryLate)
let port=0,server,assetUnavailable=true,failures=0
const proof={onlySyntheticProfiles:true},report=n=>fs.writeFileSync(path.join(out,n+'.json'),JSON.stringify(proof,null,2))
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'}
async function listen(){
 server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1')
  if(u.pathname==='/app/network-check'){res.setHeader('Cache-Control','no-store');return res.end('local-over-http')}
  const f=routes.get(u.pathname)
  if(!f){res.statusCode=404;return res.end()}
  if(assetUnavailable&&u.pathname===veryLate){++failures;res.statusCode=503;res.setHeader('Cache-Control','no-store');return res.end('resource unavailable in test')}
  res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)
 })
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)})
 port=server.address().port
}
async function disconnect(){
 if(!server?.listening)return
 const stopped=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await stopped
}
const href=(lang,hash,base='http://127.0.0.1:'+port+'/app/')=>base+'?lang='+lang+'#'+hash
const q=(p,s)=>p.locator(s), ids=(p,k)=>p.getByTestId(k)
const shot=(p,n)=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'})
const ready=(p,s)=>q(p,'[data-offline-readiness="'+s+'"]').waitFor()
const geoStart=p=>q(p,'[data-start-work=motion-lab]')
async function geometry(p,lang,title){
 await p.goto(title?href(lang,'projects'):href(lang,'studio/geometry'))
 const geo=q(p,'[data-geo-workspace]')
 if(title)await q(p,'[data-project-slot]').filter({hasText:title}).click()
 else if(await Promise.race([geo.waitFor().then(()=>false),geoStart(p).waitFor().then(()=>true)]))await geoStart(p).click()
 await geo.waitFor()
}
async function exportGeometry(p){
 await q(p,'[data-geo-workspace] header').getByRole('button',{name:'Экспорт',exact:true}).click()
 const raw=await q(p,'dialog[open] [data-transfer-json]').inputValue()
 await q(p,'dialog[open]').getByRole('button',{name:'Закрыть',exact:true}).click()
 return JSON.parse(raw)
}
const record=(p,k)=>ids(p,'reading-'+k)
async function writeNote(p,text){
 await record(p,'more').click();await record(p,'notes').click()
 await record(p,'note').fill(text);await record(p,'save-note').click()
 await p.getByRole('status').filter({hasText:'Заметка сохранена'}).waitFor()
 await p.keyboard.press('Escape')
}
async function profile(pattern){
 const data=await fsp.mkdtemp(path.join(out,pattern))
 return chromium.launchPersistentContext(data,{viewport:{width:1440,height:900},args:['--disable-webgl']})
}
const pageOf=ctx=>{const p=ctx.pages()[0];p.setDefaultTimeout(10000);return p}
;(async()=>{
 await fsp.mkdir(out,{recursive:true})
 const data=await fsp.mkdtemp(path.join(out,'cold-volatile-'))
 let ctx,p
 try{
  await listen()
  ctx=await chromium.launchPersistentContext(data,{viewport:{width:1440,height:900},args:['--disable-webgl']})
  p=pageOf(ctx)
  await p.goto(href('ru','settings','http://127.0.0.1:46443/app/'))
  await q(p,'main .web-settings h1').waitFor()
  assert.equal(await q(p,'[data-offline-readiness]').count(),0)
  await shot(p,'01-before-a9-no-readiness')
  await p.goto(href('ru','settings'))
  await ready(p,'not-ready')
  await p.waitForFunction(async()=>!(await navigator.serviceWorker.getRegistration())?.active)
  const interval=Date.now()+5000
  while(!failures&&Date.now()<interval)await new Promise(r=>setTimeout(r,40))
  assert(failures>0)
  await p.waitForFunction(async()=>{const reg=await navigator.serviceWorker.getRegistration();return !reg?.installing&&!reg?.active})
  proof.failedAssetRequests=failures
  assert.equal(await p.evaluate(()=>Boolean(navigator.serviceWorker.controller)),false)
  await shot(p,'02-unavailable-resource-not-ready')
  assetUnavailable=false
  await p.reload();await ready(p,'ready')
  await shot(p,'03-prepared-ru')
  proof.assetInstallFailureNotReady=true
  proof.recoveredReadinessAfterResourceReturned=true
  await p.setViewportSize({width:390,height:844});await p.goto(href('kk','settings'));await ready(p,'ready')
  assert.match(await q(p,'[data-offline-readiness]').innerText(),/осы браузерде сақталды/)
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await shot(p,'04-prepared-kk-390')
  await p.setViewportSize({width:1440,height:900})
  await geometry(p,'ru')
  await q(p,'[data-geo-save]').click()
  await q(p,'[data-geo-save-state]').filter({hasText:/^Сохранено$/}).waitFor()
  const prior=await exportGeometry(p)
  await p.goto(href('ru','learn/reading'));await record(p,'text').waitFor()
  await record(p,'chapter').selectOption('359')
  const note='Работа без сети: отдельная заметка о финальной главе.'
  await writeNote(p,note)
  await ctx.close();ctx=null;p=null
  await disconnect()
  await assert.rejects(fetch('http://127.0.0.1:'+port+'/app/network-check',{signal:AbortSignal.timeout(2500)}))
  ctx=await profile('never-prepared-');p=pageOf(ctx)
  await assert.rejects(p.goto(href('ru','settings'),{timeout:3000}),/ERR_CONNECTION_REFUSED/)
  proof.coldFirstVisitWithoutCacheCannotStart=true
  await ctx.close();ctx=null;p=null
  ctx=await chromium.launchPersistentContext(data,{viewport:{width:1440,height:900},args:['--disable-webgl']})
  p=pageOf(ctx)
  const cold=await p.goto(href('ru','settings'));assert.equal(cold.fromServiceWorker(),true)
  await ready(p,'ready')
  await q(p,'.web-offline').getByRole('link',{name:'Открыть проекты'}).press('Enter')
  await q(p,'[data-project-slot]').filter({hasText:prior.title}).click()
  await q(p,'[data-geo-workspace]').waitFor()
  assert.deepEqual((await exportGeometry(p)).extensions,prior.extensions)
  const x=q(p,'[data-geo-coordinate=bx]');await x.fill('2');await x.press('Enter')
  await q(p,'[data-geo-save]').click()
  await q(p,'[data-geo-save-state]').filter({hasText:/^Сохранено$/}).waitFor()
  const saved=await exportGeometry(p)
  assert.equal(saved.extensions['bagyt-motion-study-v1'].b.x,2)
  await ids(p,'guide-toggle').click();await ids(p,'guide-start').press('Enter')
  await ids(p,'guide-reply').waitFor();assert.match(await ids(p,'guide-reply').innerText(),/вектор/i)
  await shot(p,'05-cold-offline-edit-and-local-guide')
  await p.keyboard.press('Escape')
  await p.goto(href('ru','learn/reading'));await record(p,'text').waitFor()
  assert.equal(await record(p,'chapter').inputValue(),'359')
  await record(p,'more').click();await record(p,'notes').click()
  assert.equal(await record(p,'note').inputValue(),note)
  await p.keyboard.press('Escape')
  await shot(p,'06-cold-offline-book')
  async function another(hash,kind,view){
   await p.goto(href('ru',hash))
   const button=q(p,'[data-start-work='+kind+']')
   if(await Promise.race([view.waitFor().then(()=>false),button.waitFor().then(()=>true)]))await button.click()
   await view.waitFor()
  }
  await another('studio/intelligence/data','int-research',q(p,'[data-int-workspace]'))
  await q(p,'[data-int-expression]').fill('a*x^2+b')
  await q(p,'[data-int-field=a]').fill('4')
  await q(p,'[data-int-field=point]').fill('1')
  assert.equal(await q(p,'[data-int-derivative]').textContent(),'8')
  await q(p,'[data-int-save]').click()
  await q(p,'[data-int-save-status]').getByText(/^Сохранено$/).waitFor()
  await shot(p,'06b-cold-offline-function')
  await another('studio/space/observations','astro-research',ids(p,'astronomy-workspace'))
  await ids(p,'astronomy-angle-a-90').click()
  await ids(p,'astronomy-angle-b-270').click()
  await p.waitForFunction(()=>['a','b'].every(axis=>document.querySelector('[data-testid=astronomy-fraction-'+axis+']')?.getAttribute('data-value')==='0.500000'))
  await ids(p,'astronomy-save').click()
  await ids(p,'astronomy-status').getByText('Проект сохранён.',{exact:true}).waitFor()
  await shot(p,'06c-cold-offline-moon-fractions')
  await p.goto(href('ru','studio/engineering/scene'))
  const eng=q(p,'[data-sp-studio]'),start=q(p,'[data-start-work=spatial]')
  if(await Promise.race([eng.waitFor().then(()=>false),start.waitFor().then(()=>true)]))await start.click()
  await eng.waitFor()
  await p.getByRole('status').filter({hasText:'WebGL недоступен'}).waitFor()
  await q(p,'[data-sp-add]').click();await q(p,'[data-sp-insert=box]').click()
  const f=q(p,'[data-sp-field=positionX]');await f.fill('3');await f.press('Enter')
  assert.equal(await f.inputValue(),'3')
  await q(p,'[data-sp-save]').click()
  await q(p,'[data-sp-save-status]').filter({hasText:/^Сохранено$/}).waitFor()
  await shot(p,'07-cold-offline-no-webgl-with-exact-editor')
  proof.coldWarmPath={serviceWorker:true,sameProjectThenSaveOffline:true,localGuideAnswer:true,readerPositionAndNote:true,
   intelligenceDerivative:8,spaceFractions:[0.5,0.5],noWebGLAuthoring:true}
  await listen()
  assert.equal(await (await fetch('http://127.0.0.1:'+port+'/app/network-check')).text(),'local-over-http')
  await geometry(p,'ru',saved.title)
  assert.deepEqual((await exportGeometry(p)).extensions,saved.extensions)
  const network=await p.evaluate(()=>fetch('/app/network-check',{cache:'no-store'}).then(r=>r.text()))
  assert.equal(network,'local-over-http')
  proof.afterReconnectSameSavedProject=true
  proof.testedBuild=build.replace(path.resolve('.')+path.sep,'')
  report('result')
 }catch(e){
  proof.error=e.message
  proof.address=p?.url()
  if(p)await shot(p,'failure').catch(()=>{})
  report('failure');throw e
 }finally{await ctx?.close();await disconnect()}
})().catch(e=>{console.error(e);process.exitCode=1})
