const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const from=new URL(process.env.BAGYT_ORIGIN_FROM||'http://127.0.0.1:46421/app/')
const to=new URL(process.env.BAGYT_ORIGIN_TARGET||'http://127.0.0.1:4181/app/')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a9/origin'
for(const root of [from,to])assert(root.protocol==='http:'&&root.hostname==='127.0.0.1'&&root.pathname==='/app/')
assert.notEqual(from.origin,to.origin)
const q=(p,s)=>p.locator(s),link=(b,r)=>new URL('?lang=ru#'+r,b).href
const work=(p,v='')=>q(p,'[data-geo-workspace]'+(v?'[data-geo-version="'+v+'"]':''))
const edit=async(p,s,n)=>{const f=q(p,s);await f.fill(String(n));await f.press('Enter')}
const screenshot=(p,file)=>p.screenshot({path:path.join(out,file+'.png'),animations:'disabled'})
const journal='bagyt-motion-study-v1'
const digest=s=>createHash('sha256').update(s).digest('hex')
const drafts=p=>p.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('bagyt:guest:draft:v1:')).sort())
async function save(p){
 await q(p,'[data-geo-save]').click()
 await p.waitForFunction(()=>document.querySelector('[data-geo-save-state]')?.textContent?.replace(/[.•●]/g,'').trim()==='Сохранено')
}
async function exported(p){
 await work(p).locator('header').getByRole('button',{name:'Экспорт',exact:true}).click()
 const result=await q(p,'dialog [data-transfer-json]').inputValue()
 await q(p,'dialog').getByRole('button',{name:'Закрыть',exact:true}).click()
 return result
}
async function shelf(p,base){
 await p.goto(link(base,'projects'))
 await q(p,'.vp-import-tools summary').waitFor()
}
async function paste(p,raw){
 await q(p,'.vp-import-tools summary').click()
 await q(p,'[data-shelf-paste]').click()
 await q(p,'dialog [data-transfer-json]').fill(raw)
 await q(p,'[data-transfer-submit]').click()
}
const openByTitle=async(p,title)=>q(p,'[data-project-slot]').filter({hasText:title}).click()
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const owned=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-a9-origin-test-'));let c,p
 const records={from:from.href,to:to.href,testProfile:true}
 let attemptedOutside=[]
 const start=async()=>{const session=await chromium.launchPersistentContext(owned,{viewport:{width:1280,height:900},serviceWorkers:'allow'});await session.route('**/*',r=>{
   const u=new URL(r.request().url())
   if([from.origin,to.origin].includes(u.origin))return r.continue()
   attemptedOutside.push(u.origin);return r.abort()
  });return session}
 try{
  c=await start();p=c.pages()[0];p.setDefaultTimeout(8500)
  records.browser=c.browser()?.version()
  await p.goto(link(from,'studio/geometry'))
  const launch=q(p,'[data-start-work=motion-lab]')
  if(await Promise.race([work(p).waitFor().then(()=>false),launch.waitFor().then(()=>true)]))await launch.click()
  await work(p).waitFor()
  await edit(p,'[data-geo-coordinate=bx]',0)
  assert.equal(await q(p,'[data-geo-distance]').innerText(),'5')
  await q(p,'[data-geo-journal] summary').click()
  await q(p,'[data-geo-prediction]').fill('Ожидаю пять шагов сетки.')
  await q(p,'[data-geo-conclusion]').fill('На старом адресе: пять шагов между метками.')
  await q(p,'[data-geo-record]').click()
  await save(p)
  const originalText=await exported(p),original=JSON.parse(originalText)
  assert.equal(original.extensions[journal].version,2)
  assert.equal(original.extensions[journal].journal.length,1)
  records.oldDocumentHashBefore=digest(originalText)
  await screenshot(p,'01-old-origin-saved')
  await edit(p,'[data-geo-coordinate=bx]',2)
  const laterDistance=await q(p,'[data-geo-distance]').innerText()
  assert.notEqual(laterDistance,'5')
  const oldDraft=await drafts(p);assert.equal(oldDraft.length,1)
  records.oldDraftHashBefore=digest(JSON.stringify(oldDraft))
  await c.close();c=null
  c=await start();p=c.pages()[0];p.setDefaultTimeout(8500)
  await shelf(p,to)
  assert.equal(await q(p,'[data-project-slot]').count(),0)
  assert.deepEqual(await drafts(p),[])
  records.otherOriginBeginsWithEmptyShelfAndNoDraft=true
  await paste(p,originalText)
  await q(p,'[data-action=accept-import]').click()
  await work(p,2).waitFor()
  assert.equal(await q(p,'[data-geo-distance]').innerText(),'5')
  assert.deepEqual(JSON.parse(await exported(p)).extensions,original.extensions)
  await save(p);await work(p,2).waitFor()
  await q(p,'[data-geo-unit]').selectOption('cm')
  await edit(p,'[data-geo-scale=scale]',2.5)
  assert.equal(Number((await q(p,'[data-geo-distance]').innerText()).replace(',','.')),12.5)
  await save(p);const currentText=await exported(p)
  const current=JSON.parse(currentText)
  assert.deepEqual(current.extensions[journal].journal,original.extensions[journal].journal)
  assert.equal(current.extensions[journal].calibration.unit,'cm')
  records.migratedDocumentHash=digest(currentText)
  await shelf(p,to)
  await q(p,'[data-project-slot]').filter({hasText:current.title}).waitFor()
  await paste(p,'{"v":1,')
  assert.equal(await q(p,'dialog[open] [data-action=accept-import]').count(),0)
  await q(p,'dialog[open]').getByText(/Не удалось прочитать проект/).waitFor()
  await screenshot(p,'02-new-origin-broken-import')
  await q(p,'dialog').getByRole('button',{name:'Закрыть',exact:true}).click()
  assert.equal(await q(p,'[data-project-slot]').count(),1)
  await c.close();c=null
  c=await start();p=c.pages()[0];p.setDefaultTimeout(8500)
  await shelf(p,to)
  await openByTitle(p,current.title)
  await work(p,2).waitFor()
  assert.equal(Number((await q(p,'[data-geo-distance]').innerText()).replace(',','.')),12.5)
  assert.equal(digest(await exported(p)),records.migratedDocumentHash)
  await screenshot(p,'03-new-origin-cold-reopen')
  await shelf(p,from)
  await openByTitle(p,original.title)
  await work(p).waitFor()
  await q(p,'[data-studio-recover-edit=restore]').waitFor()
  assert.equal(await q(p,'[data-geo-distance]').innerText(),'5')
  assert.deepEqual(await drafts(p),oldDraft)
  records.oldDocumentHashAfter=digest(await exported(p))
  records.oldDraftHashAfter=digest(JSON.stringify(await drafts(p)))
  assert.equal(records.oldDocumentHashAfter,records.oldDocumentHashBefore)
  assert.equal(records.oldDraftHashAfter,records.oldDraftHashBefore)
  await q(p,'[data-studio-recover-edit=restore]').click()
  assert.equal(await q(p,'[data-geo-distance]').innerText(),laterDistance)
  await screenshot(p,'04-old-origin-recovered-draft')
  assert.deepEqual(attemptedOutside,[])
  Object.assign(records,{userProfileOpened:false,coldRestarts:2,badImportRetainedValidProject:true,explicitV1V2Save:true,
   oldUncommittedDraftRecoveredWithoutSaving:true,oldJournalUnchanged:true,calibratedDistanceCm:12.5,externalRequests:0})
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(records,null,2))
 }catch(e){
  await screenshot(p,'failed').catch(()=>{})
  await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({records,at:p?.url(),error:e.message},null,2))
  throw e
 }finally{
  await c?.close()
  await fs.rm(owned,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})
