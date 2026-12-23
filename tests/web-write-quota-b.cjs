const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {createHash}=require('node:crypto')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46443/app/')
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a9/next-prj02/quota-web'
// Chromium does not always enforce its quota override, so a real aborted transaction is the default.
const mode=process.env.BAGYT_FAILURE_MODE||'abort'
assert(['quota','abort'].includes(mode))
const sum=s=>createHash('sha256').update(s).digest('hex')
;(async()=>{
 const b=await chromium.launch(),ctx=await b.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'})
 const p=await ctx.newPage(),q=s=>p.locator(s),cdp=await ctx.newCDPSession(p)
 p.setDefaultTimeout(8500)
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
 await fs.mkdir(out,{recursive:true})
 const proof={browser:b.version(),build:url.href,syntheticContext:true,failureMode:mode}
 const field=q('[data-geo-coordinate=bx]'),status=q('[data-geo-save-state]'),distance=q('[data-geo-distance]')
 const saved=()=>status.filter({hasText:/^Сохранено$/}).waitFor()
 const setX=async x=>{await field.fill(String(x));await field.press('Enter')}
 const exportText=async()=>{
  await q('[data-geo-workspace] header').getByRole('button',{name:'Экспорт',exact:true}).click()
  const s=await q('dialog[open] [data-transfer-json]').inputValue()
  await q('dialog[open]').getByRole('button',{name:'Закрыть',exact:true}).click()
  return s
 }
 const shot=n=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'})
 try{
  await p.goto(new URL('?lang=ru#studio/geometry',url).href)
  const screen=q('[data-geo-workspace]'),launch=q('[data-start-work=motion-lab]')
  if(await Promise.race([screen.waitFor().then(()=>false),launch.waitFor().then(()=>true)]))await launch.click()
  await screen.waitFor()
  await setX(0)
  await q('[data-geo-save]').click();await saved()
  const original=await exportText();proof.before=sum(original)
  assert.equal(await distance.innerText(),'5')
  if(mode==='quota'){
   const normal=await cdp.send('Storage.getUsageAndQuota',{origin:url.origin})
   assert(normal.quota>0)
   await cdp.send('Storage.overrideQuotaForOrigin',{origin:url.origin,quotaSize:1})
   const capped=await cdp.send('Storage.getUsageAndQuota',{origin:url.origin})
   proof.reportedQuota=capped
   assert.equal(capped.overrideActive,true);assert.equal(capped.quota,1);proof.limitBytes=capped.quota
  }else{
   // Failure injection in the ephemeral origin only. Execute the genuine
   // native IndexedDB add and abort the actual transaction before it commits.
   await p.evaluate(()=>{
    const native=IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add=function(...args){
     const request=native.apply(this,args)
     if(this.name==='snapshots'){
      IDBObjectStore.prototype.add=native
      request.addEventListener('success',()=>request.transaction.abort(),{once:true})
     }
     return request
    }
   })
  }
  await setX(2);const pending=await distance.innerText();assert.notEqual(pending,'5')
  await q('[data-geo-save]').click()
  if(mode==='quota'){
   await p.waitForFunction(()=>/Не удалось сохранить|^Сохранено$/.test(document.querySelector('[data-geo-save-state]')?.textContent?.trim()??''))
   if(await status.innerText()==='Сохранено'){
    proof.limitReportedWriteStillCommitted=true
    await shot('01-quota-report-did-not-reject')
    await fs.writeFile(path.join(out,'not-reproduced.json'),JSON.stringify(proof,null,2))
    process.exitCode=3
    return
   }
  }
  await status.filter({hasText:/Не удалось сохранить/}).waitFor()
  assert.equal(await field.inputValue(),'2')
  await shot('01-real-indexeddb-write-error')
  p.once('dialog',d=>d.accept())
  await p.reload()
  await screen.waitFor()
  await q('[data-studio-recover-edit=restore]').waitFor()
  assert.equal(await distance.innerText(),'5')
  proof.afterFailure=sum(await exportText());assert.equal(proof.afterFailure,proof.before)
  await shot('02-previous-commit-intact')
  await q('[data-studio-recover-edit=restore]').click()
  assert.equal(await distance.innerText(),pending)
  if(mode==='quota'){
   await cdp.send('Storage.overrideQuotaForOrigin',{origin:url.origin})
   assert.equal((await cdp.send('Storage.getUsageAndQuota',{origin:url.origin})).overrideActive,false)
  }
  await q('[data-geo-save]').click();await saved()
  proof.finalRecorded=sum(await exportText())
  assert.notEqual(proof.finalRecorded,proof.before)
  await p.reload();await screen.waitFor()
  assert.equal(await distance.innerText(),pending)
  assert.equal(sum(await exportText()),proof.finalRecorded)
  Object.assign(proof,{errorVisible:true,priorCommittedBytesIntact:true,draftRecovered:true,savedAfterFaultRemoved:true,pending})
  await shot('03-recovered-and-saved')
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(proof,null,2))
 }catch(e){
  await shot('failure').catch(()=>{})
  await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({proof,error:e.message},null,2))
  throw e
 }finally{await cdp.send('Storage.overrideQuotaForOrigin',{origin:url.origin}).catch(()=>{});await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
