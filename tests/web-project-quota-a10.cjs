const assert=require('node:assert/strict')
const {createHash,randomBytes}=require('node:crypto')
const fs=require('node:fs/promises'),path=require('node:path')
const {spawn}=require('node:child_process'),{once}=require('node:events')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46447/app/')
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/')
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/store/browser-quota')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const acceptedFixture=path.resolve(process.env.BAGYT_GEOMETRY_FILE||'.cache/qa-1612-a9/final/studio-geometry/authored-v2.json')
assert(acceptedFixture.startsWith(path.resolve('.cache')+path.sep))
const key='bagyt-motion-study-v1',extra='bagyt-future-qa'
const digest=s=>createHash('sha256').update(s).digest('hex')
const profile=process.env.BAGYT_TEST_FULL_BROWSER_PROFILE
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const summary={origin:url.origin,syntheticProfile:true,fault:profile?'kernel ENOSPC in isolated browser filesystem':'experimental Chromium quota override'}
 const options={viewport:{width:1280,height:900},serviceWorkers:'block'}
 if(profile)assert((await fs.realpath(profile))===profile&&profile.startsWith(path.resolve('.cache')+path.sep))
 const b=profile?null:await chromium.launch()
 const c=profile?await chromium.launchPersistentContext(profile,{...options,args:['--disk-cache-size=1048576']}):await b.newContext(options)
 const p=c.pages()[0]??await c.newPage();p.setDefaultTimeout(10000)
 let filling
 const cdp=await c.newCDPSession(p)
 await c.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
 // Observe native errors without changing requests, their lifetime or their results.
 await c.addInitScript(()=>{
  const add=IDBObjectStore.prototype.add
  const errors=[]
  window.bagytQaStorageErrors=errors
  IDBObjectStore.prototype.add=function(...args){
   const request=add.apply(this,args)
   if(this.name==='snapshots'){
    request.addEventListener('error',()=>errors.push(request.error?.name))
    request.transaction.addEventListener('abort',()=>errors.push(request.transaction.error?.name))
   }
   return request
  }
 })
 const q=s=>p.locator(s),state=q('[data-geo-save-state]'),geo=q('[data-geo-workspace]')
 const field=q('[data-geo-coordinate=bx]')
 const shot=n=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'})
 const raw=async()=>{
  await geo.locator('header').getByRole('button',{name:'Экспорт',exact:true}).click()
  const s=await q('dialog[open] [data-transfer-json]').inputValue()
  await q('dialog[open]').getByRole('button',{name:'Закрыть',exact:true}).click()
  return s
 }
 const quota=()=>cdp.send('Storage.getUsageAndQuota',{origin:url.origin})
 const unl=()=>cdp.send('Storage.overrideQuotaForOrigin',{origin:url.origin})
 const record=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify(summary,null,2))
 try{
  const doc=JSON.parse(await fs.readFile(acceptedFixture,'utf8'))
  assert.equal(doc.extensions[key].version,2)
  doc.title='Контроль квоты: чужой модуль без потери данных'
  const inert=randomBytes(496*1024).toString('base64url')
  doc.extensions[extra]={version:99,sample:inert}
  const text=JSON.stringify(doc)
  assert(Buffer.byteLength(text,'utf8')<1048576)
  await p.goto(new URL('?lang=ru#projects',url).href)
  await q('.vp-import-tools summary').click();await q('[data-shelf-paste]').click()
  await q('dialog[open] [data-transfer-json]').fill(text)
  await q('dialog[open] [data-transfer-submit]').click();await q('dialog[open] [data-action=accept-import]').click()
  await geo.waitFor()
  const before=await raw(),oldX=(await field.inputValue())
  assert.equal(JSON.parse(before).extensions[extra].sample,inert)
  summary.beforeDefault=await quota()
  if(!profile){
   await cdp.send('Storage.overrideQuotaForOrigin',{origin:url.origin,quotaSize:1})
   const limit=await quota()
   assert.equal(limit.quota,1);assert.equal(limit.overrideActive,true)
   summary.quota=limit
  }
  await field.fill('2.625');await field.press('Enter')
  assert.notEqual(await field.inputValue(),oldX)
  if(profile){
   // Ensure the working copy is written independently before denying disk writes.
   await p.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('bagyt:guest:draft:v1:')&&localStorage.getItem(k).includes('2.625')),{},{timeout:2200})
   filling=await fillActualTmpfs(profile);summary.kernel=filling.proof
  }
  await q('[data-geo-save]').click()
  await p.waitForFunction(()=>/Не удалось сохранить|^Сохранено$/u.test(document.querySelector('[data-geo-save-state]')?.textContent?.trim()??''))
  const errors=await p.evaluate(()=>window.bagytQaStorageErrors)
  summary.browser=b?.version()??await p.evaluate(()=>navigator.userAgent);summary.errors=errors
  if((await state.textContent()).trim()==='Сохранено'||(!profile&&!errors.includes('QuotaExceededError'))){
   summary.status='NOT_REPRODUCED';await shot('01-quota was not proven'.replaceAll(' ','-'));await record();process.exitCode=3
   return
  }
  await shot('01-real-quota-refusal')
  if(filling){await filling.release();filling=null}
  else{await unl();assert.equal((await quota()).overrideActive,false)}
  p.once('dialog',d=>d.accept())
  await p.reload();await geo.waitFor()
  await q('[data-studio-recover-edit=restore]').waitFor()
  assert.equal(await field.inputValue(),oldX)
  const after=await raw();assert.equal(after,before)
  await shot('02-original-confirmed-before-retry')
  await q('[data-studio-recover-edit=restore]').click();assert.equal(await field.inputValue(),'2.625')
  await q('[data-geo-save]').click();await state.getByText(/^Сохранено$/).waitFor()
  const final=await raw(),saved=JSON.parse(final)
  assert.equal(saved.extensions[key].b.x,2.625)
  assert.equal(saved.extensions[extra].sample,inert)
  assert.deepEqual(saved.extensions[key].journal,doc.extensions[key].journal)
  await p.reload();await geo.waitFor()
  assert.equal(await raw(),final)
  Object.assign(summary,{status:'PASS',bytes:Buffer.byteLength(text),oldX,newX:2.625,
   oldSha:digest(before),unchangedAfterRefusalSha:digest(after),recoveredSha:digest(final),
   acceptedProjectUnchangedDuringRefusal:true,restoredDraft:true,unregisteredDataDigest:digest(inert),reopenedAfterRetry:true})
  await shot('03-saved-after-quota-removed')
  await record()
 }catch(e){
  summary.error=e.message;await shot('failure').catch(()=>{});await record();throw e
 }finally{await filling?.release().catch(()=>{});if(!profile)await unl().catch(()=>{});await c.close();await b?.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
