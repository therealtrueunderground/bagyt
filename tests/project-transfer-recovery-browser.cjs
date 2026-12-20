// BAĞYT project exchange: ONLY fresh local browser profiles and synthetic project copies.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/project-transfer-recovery')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const evidence={before:before.href,after:after.href,checks:[],external:[],errors:[]}
async function shot(p,name){await p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})}
const savedHeads=page=>page.evaluate(()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('bagyt:guest')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{
  const db=req.result,tx=db.transaction('heads'),get=tx.objectStore('heads').getAll()
  tx.oncomplete=()=>{db.close();resolve(get.result)}
  tx.onabort=()=>{db.close();reject(tx.error)}
 }
}))
async function run(b,url,lang,size){
 const changed=url.href===after.href,label=(changed?'after':'before')+'-'+lang+'-'+size
 const ctx=await b.newContext({viewport:{width:1440,height:900},locale:lang,serviceWorkers:'block',acceptDownloads:true})
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===url.origin)return r.continue()
  evidence.external.push(u.origin);return r.abort()
 })
 const p=await ctx.newPage();p.setDefaultTimeout(9000)
 p.on('pageerror',e=>evidence.errors.push(String(e)))
 const q=s=>p.locator(s)
 await p.goto(new URL('?lang='+lang+'#studio',url).href)
 await q('[data-hub-action=geometry]').click()
 const bx=q('[data-geo-coordinate=bx]')
 await bx.fill('3');await bx.press('Enter')
 await q('[data-geo-save]').click()
 await q('[data-geo-save-state]').getByText(/Сохранено|Сақталды/).waitFor()
 const dialog=q('dialog[open].project-transfer'),field=dialog.locator('[data-transfer-json]')
 await q('[data-geo-workspace] header').first().getByRole('button',{name:'Экспорт',exact:true}).click()
 await dialog.waitFor()
 const original=await field.inputValue(),json=JSON.parse(original)
 assert.equal(json.v,2)
 assert.equal(json.extensions['bagyt-motion-study-v1'].b.x,3)
 const originalHeads=await savedHeads(p)
 assert(originalHeads.length>0)
 if(changed){
  // Single browser-backed download refusal. Real text/selection remains available.
  await p.evaluate(()=>{
   const create=URL.createObjectURL
   URL.createObjectURL=()=>{URL.createObjectURL=create;throw new DOMException('Local download unavailable','NotSupportedError')}
  })
  await dialog.getByRole('button',{name:/Скачать файл|Файлды жүктеу/}).press('Enter')
  await dialog.locator('[data-transfer-error=download]').waitFor()
  await dialog.getByRole('button',{name:/Выбрать весь текст|Барлық мәтінді белгілеу/}).press('Enter')
  assert.deepEqual(await field.evaluate(e=>[e.selectionStart,e.selectionEnd]),[0,original.length])
  assert.equal(await field.inputValue(),original)
 }
 await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
 await p.goto(new URL('?lang='+lang+'#projects',url).href)
 await q('.vp-import-tools summary').click();await q('[data-shelf-paste]').click()
 await dialog.waitFor()
 if(size===320){
  await p.setViewportSize({width:size,height:844})
  await p.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
  await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 }
 const file=dialog.locator('input[type=file]'),submit=dialog.locator('[data-transfer-submit]')
 if(changed){
  await field.fill(original)
  await file.setInputFiles({name:'incomplete.json',mimeType:'application/json',buffer:Buffer.from('{incomplete')})
  await dialog.locator('[data-transfer-error=invalid]').waitFor()
  assert.equal(await field.inputValue(),original)
  assert.equal(await file.getAttribute('aria-invalid'),'true')
  assert.equal(await field.getAttribute('aria-invalid'),'false')
 }else{
  assert.equal(await file.count(),0)
  await field.fill('{incomplete');await submit.press('Enter')
  await dialog.getByRole('alert').waitFor()
  assert.equal(await field.inputValue(),'{incomplete')
 }
 await shot(p,label+'-01-incomplete-file')
 if(changed){
  await file.setInputFiles({name:'future.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...json,v:99}))})
  await dialog.locator('[data-transfer-error=invalid]').waitFor()
  assert.equal(await field.inputValue(),original)
  await file.setInputFiles({name:'too-large.json',mimeType:'application/json',buffer:Buffer.alloc(1048577,32)})
  await dialog.locator('[data-transfer-error=limit]').waitFor()
  assert.equal(await field.inputValue(),original)
  await field.fill(' ');await submit.press('Enter')
  await dialog.locator('[data-transfer-error=empty]').waitFor()
  assert(await field.evaluate(e=>{
   const b=e.getBoundingClientRect()
   return document.activeElement===e&&document.elementFromPoint(b.left+b.width/2,b.y+Math.min(17,b.height/2))===e
  }))
  const geom=await dialog.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,
   actions:[...el.querySelectorAll('.transfer-actions button')].map(b=>b.getBoundingClientRect().height),
   forced:matchMedia('(forced-colors: active)').matches}))
  assert(geom.scroll<=geom.width+2,JSON.stringify(geom))
  assert(geom.actions.every(x=>x>=44),JSON.stringify(geom))
  if(size===320)assert(geom.forced)
  await file.setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(original)})
  await p.waitForFunction(raw=>document.querySelector('dialog[open] [data-transfer-json]')?.value===raw,original)
  await dialog.waitFor()
  assert.equal(await dialog.locator('[data-transfer-error]').count(),0)
  assert.deepEqual(await savedHeads(p),originalHeads)
  await submit.press('Enter');await dialog.waitFor({state:'hidden'})
  const review=q('dialog[open] [data-action=accept-import]')
  await review.waitFor()
  assert.deepEqual(await savedHeads(p),originalHeads)
  await review.press('Enter')
  await q('[data-geo-workspace]').waitFor()
  assert.equal(await q('[data-geo-coordinate=bx]').inputValue(),'3')
  const applied=await savedHeads(p)
  assert.equal(applied.length,originalHeads.length+1)
  assert(originalHeads.every(before=>applied.some(head=>JSON.stringify(head)===JSON.stringify(before))))
 }
 evidence.checks.push({label,preservedOnRefusal:changed,openedValidCopy:changed,originalBytes:Buffer.byteLength(original),
  ...(changed?{headsUnchangedUntilConfirmation:true,sourcePreservedAfterSeparateCopy:true}:{})})
 await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 evidence.browser=b.version()
 try{
  for(const lang of ['ru','kk'])for(const u of [before,after]){
   console.log(u.href,lang);await run(b,u,lang,lang==='ru'?1440:320)
  }
  assert.deepEqual(evidence.external,[]);assert.deepEqual(evidence.errors,[]);evidence.passed=true
 }catch(e){
  evidence.failure=String(e.stack)
  const p=b.contexts().at(-1)?.pages().at(-1);if(p)await shot(p,'failure').catch(()=>{})
  throw e
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(evidence,null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
