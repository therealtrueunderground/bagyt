const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const old=new URL(process.env.BAGYT_GEOMETRY_BEFORE||'http://127.0.0.1:46421/app/')
const root=new URL(process.env.BAGYT_URL)
for(const url of [old,root])assert.equal(url.hostname,'127.0.0.1')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a8/geometry'
const field='[data-geo-coordinate=bx]',payload='bagyt-motion-study-v1',chunk='**/assets/geometry-workspace-*.js'
const route=(base,place)=>new URL('?lang=ru#'+place,base).href
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png')})
const q=(p,s)=>p.locator(s)
const version=(p,v)=>q(p,'[data-geo-workspace][data-geo-version="'+v+'"]').waitFor()
async function edit(p,s,val){const e=q(p,s);await e.fill(String(val));await e.press('Enter')}
async function save(p){
 await q(p,'[data-geo-save]').click()
 await p.waitForFunction(()=>document.querySelector('[data-geo-save-state]')?.textContent?.replace(/[.•●]/g,'').trim()==='Сохранено')
}
async function startGeometry(p,base){
 await p.goto(route(base,'studio/geometry'))
 const start=q(p,'[data-start-work=motion-lab]'),screen=q(p,'[data-geo-workspace]')
 if(await Promise.race([screen.waitFor().then(()=>false),start.waitFor().then(()=>true)]))await start.click()
 await screen.waitFor()
}
async function transfer(p,base,project){
 await p.goto(route(base,'projects'))
 await q(p,'.vp-import-tools summary').click();await q(p,'[data-shelf-paste]').click()
 await q(p,'dialog [data-transfer-json]').fill(JSON.stringify(project))
 await q(p,'[data-transfer-submit]').click();await q(p,'[data-action=accept-import]').click()
}
async function download(p,trigger,name){
 const event=p.waitForEvent('download')
 await trigger.click()
 const file=path.join(out,name)
 await (await event).saveAs(file)
 return fs.readFile(file,'utf8')
}
async function liveExport(p){
 await q(p,'[data-geo-workspace] header').getByRole('button',{name:'Экспорт',exact:true}).click()
 const result=await q(p,'dialog [data-transfer-json]').inputValue()
 await q(p,'dialog').getByRole('button',{name:'Закрыть',exact:true}).click()
 return JSON.parse(result)
}
async function observe(p,description){
 if(!await q(p,'[data-geo-journal]').evaluate(e=>e.open))await q(p,'[data-geo-journal] summary').click()
 await q(p,'[data-geo-prediction]').fill('Сравню выбранный масштаб с первой записью.')
 await q(p,'[data-geo-conclusion]').fill(description)
 await q(p,'[data-geo-record]').click()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch(),aggregate={browser:b.version(),baseline:old.href,build:root.href}
 const options={viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'}
 let p
 try{
  const before=await b.newContext(options)
  p=openHidden(await before.newPage());p.setDefaultTimeout(9000)
  await startGeometry(p,old)
  await edit(p,field,0)
  assert.equal(await q(p,'[data-geo-distance]').innerText(),'5')
  await observe(p,'Авторская V1: расстояние пять единиц.')
  await save(p)
  const original=await liveExport(p)
  assert.equal(original.extensions[payload].version,1)
  assert.equal(original.extensions[payload].journal.length,1)
  await shot(p,'01-a7-authored-v1')
  await fs.writeFile(path.join(out,'authored-v1.json'),JSON.stringify(original))
  await before.close()

  const next=await b.newContext(options);p=openHidden(await next.newPage());p.setDefaultTimeout(9000)
  let refused=0
  await next.route(chunk,r=>{refused++;return r.abort('failed')})
  await transfer(p,root,original)
  await q(p,'[data-studio-module-error=motion-lab]').waitFor()
  assert(refused>0)
  const preserved=JSON.parse(await download(p,q(p,'[data-studio-last-copy]'),'02-lazy-error-original-copy.json'))
  assert.deepEqual(preserved.extensions,original.extensions)
  assert.equal(preserved.extensions[payload].version,1)
  await shot(p,'02-isolated-lazy-failure')
  await next.unroute(chunk)
  await q(p,'[data-studio-retry]').click()
  await version(p,1)
  assert.equal(await q(p,'[data-geo-distance]').innerText(),'5')
  assert.deepEqual(await liveExport(p),preserved)
  await save(p)
  await version(p,2)
  const migrated=await liveExport(p)
  assert.equal(migrated.id,preserved.id)
  assert.deepEqual(migrated.extensions[payload].journal,original.extensions[payload].journal)
  assert.equal(migrated.extensions[payload].calibration.unit,'grid')
  await q(p,'[data-geo-unit]').selectOption('cm')
  await edit(p,'[data-geo-scale=scale]',2.5)
  assert.equal(Number((await q(p,'[data-geo-distance]').innerText()).replace(',','.')),12.5)
  await observe(p,'Авторская V2: расстояние двенадцать с половиной сантиметров.')
  await q(p,'[data-geo-repeat="1"]').click()
  assert.equal(await q(p,'[data-geo-unit]').inputValue(),'grid')
  assert.equal(await q(p,'[data-geo-distance]').innerText(),'5')
  await q(p,'[data-geo-repeat="2"]').click()
  assert.equal(await q(p,'[data-geo-scale=scale]').inputValue(),'2.5')
  assert.equal(Number((await q(p,'[data-geo-distance]').innerText()).replace(',','.')),12.5)
  await save(p)
  await p.reload()
  await version(p,2)
  assert.equal(await q(p,'[data-geo-scale=scale]').inputValue(),'2.5')
  const authored=await liveExport(p)
  assert.equal(authored.extensions[payload].journal.length,2)
  assert.deepEqual(authored.extensions[payload].journal[0],original.extensions[payload].journal[0])
  await fs.writeFile(path.join(out,'authored-v2.json'),JSON.stringify(authored))
  await shot(p,'03-calibrated-v2-cold-open')
  await next.close()

  const clean=await b.newContext(options);p=openHidden(await clean.newPage());p.setDefaultTimeout(9000)
  await transfer(p,root,authored)
  await version(p,2)
  assert.equal(Number((await q(p,'[data-geo-distance]').innerText()).replace(',','.')),12.5)
  assert.deepEqual((await liveExport(p)).extensions,authored.extensions)
  aggregate.compatibleTransferredV2=true
  const failures=[
   ['missing-dependency',g=>{g.calibration.provider='unavailable-local-scale'}],
   ['incompatible-dependency',g=>{g.calibration.version=2}],
   ['unsupported-version',g=>{g.version=3}],
  ]
  for(const [status,modify] of failures){
   const draft=structuredClone(authored)
   draft.title='A8 preserved '+status
   modify(draft.extensions[payload])
   await transfer(p,root,draft)
   await q(p,'[data-view=preserved]').waitFor()
   await q(p,'[data-studio-document-issue='+status+']').waitFor()
   assert.equal(await q(p,'[data-geo-workspace]').count(),0)
   const backup=JSON.parse(await download(p,q(p,'[data-view=preserved]').getByRole('button',{name:/Экспорт|Скачать/i}),status+'.json'))
   assert.deepEqual(backup.extensions,draft.extensions)
   await p.reload();await q(p,'[data-studio-document-issue='+status+']').waitFor()
   aggregate[status]='diagnosed read-only, exact extension export, cold reopen unchanged'
  }
  await clean.close()
  Object.assign(aggregate,{v1AuthoredInRealBaseline:true,migratedByExplicitSave:true,immutableV1Journal:true,lazyDenied:refused,retryWithoutReload:true,restoreOriginalCopy:true,calibratedDistanceCm:12.5})
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(aggregate,null,2))
 }catch(e){
  await shot(p,'failed').catch(()=>{})
  await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({aggregate,error:e.message,url:p?.url()},null,2))
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
