const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46443/app/')
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a9/next-prj02/cross-recovery'
const key='bagyt-motion-study-v1'
const proj=p=>p.locator('[data-geo-workspace]')
const q=(p,s)=>p.locator(s)
const state=p=>q(p,'[data-geo-save-state]')
const show=p=>p.goto(new URL('?lang=ru#projects',base).href)
const shot=(p,n)=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'})
const set=async(p,x)=>{const f=q(p,'[data-geo-coordinate=bx]');await f.fill(String(x));await f.press('Enter')}
const save=async(p)=>{await q(p,'[data-geo-save]').click();await state(p).filter({hasText:/^Сохранено$/}).waitFor()}
async function importFile(p,raw){
 await show(p)
 await q(p,'.vp-import-tools summary').click()
 await q(p,'[data-shelf-paste]').click()
 await q(p,'dialog[open] [data-transfer-json]').fill(raw)
 await q(p,'dialog[open] [data-transfer-submit]').click()
 await q(p,'dialog[open] [data-action=accept-import]').click()
 await proj(p).waitFor()
}
async function openSaved(p,title){
 await show(p)
 await q(p,'[data-project-slot]').filter({hasText:title}).click()
 await proj(p).waitFor()
}
async function exportText(p){
 await proj(p).locator('header').getByRole('button',{name:'Экспорт',exact:true}).click()
 const raw=await q(p,'dialog[open] [data-transfer-json]').inputValue()
 await q(p,'dialog[open]').getByRole('button',{name:'Закрыть',exact:true}).click()
 return raw
}
;(async()=>{
 const nativeRaw=await fs.readFile(process.env.BAGYT_ACCEPTED_NATIVE_EXPORT||path.join(__dirname,'fixtures/desktop-geometry-project.json'),'utf8')
 const input=JSON.parse(nativeRaw)
 assert.equal(input.extensions[key].calibration.scale,3.5)
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch()
 const make=async()=>{
  const c=await b.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'})
  await c.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort())
  return c
 }
 const newPage=async c=>{const p=await c.newPage();p.setDefaultTimeout(8500);return p}
 let c1,c2,c3,a,d
 try{
  c1=await make()
  a=await newPage(c1)
  await importFile(a,nativeRaw)
  const imported=JSON.parse(await exportText(a))
  assert.deepEqual(imported.extensions,input.extensions)
  assert.equal(Number((await q(a,'[data-geo-distance]').innerText()).replace(',','.')),17.5)
  await shot(a,'01-final-native-imported-into-web')
  d=await newPage(c1);await openSaved(d,imported.title)
  await set(d,2);await set(a,1)
  await save(a);const accepted=JSON.parse(await exportText(a))
  assert.equal(accepted.extensions[key].b.x,1)
  await q(d,'[data-geo-save]').click()
  await state(d).filter({hasText:/Другая вкладка|изменил.*друг.*(вклад|окн)/i}).waitFor()
  assert.equal(await q(d,'[data-geo-coordinate=bx]').inputValue(),'2')
  await shot(d,'02-stale-tab-is-not-accepted')
  const conflictingRaw=await exportText(d),conflicting=JSON.parse(conflictingRaw)
  assert.equal(conflicting.extensions[key].b.x,2)
  await a.reload();await proj(a).waitFor()
  assert.deepEqual(JSON.parse(await exportText(a)).extensions,accepted.extensions)
  assert.equal(JSON.parse(await exportText(a)).extensions[key].calibration.scale,3.5)
  c2=await make()
  const separate=await newPage(c2)
  await importFile(separate,conflictingRaw)
  assert.deepEqual(JSON.parse(await exportText(separate)).extensions,conflicting.extensions)
  assert.equal(await q(separate,'[data-geo-coordinate=bx]').inputValue(),'2')
  assert.deepEqual(conflicting.extensions[key].journal,input.extensions[key].journal)
  await shot(separate,'03-conflict-work-recovered-as-separate-guest-project')
  // This block belongs to an unregistered neutral module. The known tool can
  // still run; its save must leave the opaque payload (including exact digits).
  const opaque='"future-geometry-qa": { "version": 99, "sample": 9007199254740993, "label": "qa-only" }'
  const future=nativeRaw.replace(/("extensions"\s*:\s*\{)/,'$1'+opaque+',')
  assert.notEqual(future,nativeRaw)
  c3=await make();const unknown=await newPage(c3)
  await importFile(unknown,future)
  assert((await exportText(unknown)).includes(opaque))
  await set(unknown,3);await save(unknown)
  const futureSaved=await exportText(unknown)
  assert(futureSaved.includes(opaque))
  assert.equal(JSON.parse(futureSaved).extensions[key].b.x,3)
  await unknown.reload();await proj(unknown).waitFor()
  assert.equal(await exportText(unknown),futureSaved)
  assert.deepEqual(JSON.parse(futureSaved).extensions[key].journal,input.extensions[key].journal)
  await shot(unknown,'04-compatible-edit-preserves-unregistered-module')

  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:base.href,
   nativeExport:true,exactExtensions:true,realConcurrentWebTabs:true,acceptedValue:1,conflictingValue:2,
   coldOpenPreservesAccepted:true,separateRecoveryCopy:true,olderJournalUnmodified:true,unknownExtensionExactSourceAfterKnownEdit:true},null,2))
 }catch(e){
  await shot(d??a,'failure').catch(()=>{})
  await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({error:e.message,location:a?.url()},null,2))
  throw e
 }finally{await c3?.close();await c2?.close();await c1?.close();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
