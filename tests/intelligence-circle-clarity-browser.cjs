// A real existing BAĞYT tool at two exact Web builds, with isolated synthetic saves.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/circle-clarity')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,checks:[],outside:[],errors:[]}
async function snapshot(p,tag,selector){
 await p.locator(selector).evaluate(e=>e.scrollIntoView({block:'center'}))
 await p.screenshot({path:path.join(out,tag+'.png'),animations:'disabled'})
}
async function run(b,u,lang,width){
 const changed=u.href===after.href,tag=(changed?'after':'before')+'-'+lang+'-'+width,large=width===320
 const ctx=await b.newContext({viewport:{width,height:900},locale:lang,serviceWorkers:'block',
  reducedMotion:'reduce',forcedColors:large?'active':'none',colorScheme:large?'dark':'light'})
 await ctx.route('**/*',r=>{
  const target=new URL(r.request().url())
  if(target.origin===u.origin)return r.continue()
  result.outside.push(target.origin);return r.abort()
 })
 const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>result.errors.push(String(e)))
 const q=s=>p.locator(s)
 await p.goto(new URL('?lang='+lang+'#studio/intelligence/data',u).href)
 if(large)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 await q('[data-int-tab=circle]').click()
 const angle=q('[data-int-circle-angle]'),slider=q('[data-int-circle-slider]')
 const sine=q('[data-int-circle-sin]'),cosine=q('[data-int-circle-cos]')
 const setAngle=async value=>{await angle.fill(String(value));await angle.press('Tab')}
 const photo=async label=>snapshot(p,tag+label,'[data-int-circle-slider]')
 await setAngle(450)
 assert.equal(await angle.inputValue(),'450')
 assert.equal(await sine.textContent(),'1')
 assert.equal(await cosine.textContent(),'0')
 assert.equal(await slider.inputValue(),changed?'90':'360')
 await photo('-01-turn')
 const checks={tag,entered:450,direction:Number(await slider.inputValue()),sine:1}
 if(changed){
  const note=q('[data-int-circle-equivalent]')
  assert((await note.innerText()).includes('90°'))
  const graph=q('[data-int-circle-graph]')
  const swatches=await graph.evaluate(el=>{
   const ray=el.querySelector('path[stroke-width="3"]'),dashes=el.querySelector('path[stroke-dasharray]')
   return {bg:getComputedStyle(el).backgroundColor,ray:getComputedStyle(ray).stroke,projection:getComputedStyle(dashes).stroke,
     dashes:dashes.getAttribute('stroke-dasharray'),forced:matchMedia('(forced-colors: active)').matches,
     width:document.documentElement.scrollWidth,viewport:innerWidth}
  })
  if(large){
   assert(swatches.forced)
   assert.equal(swatches.ray,swatches.projection)
   assert.notEqual(swatches.bg,swatches.ray)
   assert(swatches.width<=swatches.viewport+1)
  }
  assert.equal(swatches.dashes,'5 4')
  await angle.fill('9999');await angle.press('Tab')
  await q('[data-int-circle-input-error]').waitFor()
  assert.equal(await angle.getAttribute('aria-invalid'),'true')
  assert.equal(await sine.textContent(),'1')
  assert.equal(await slider.inputValue(),'90')
  await snapshot(p,tag+'-02-recover','[data-int-circle-input-error]')
  const button=q('[data-int-circle-recover]'),alert=q('[data-int-circle-input-error]')
  const geom=await button.evaluate(el=>{
   const r=el.getBoundingClientRect(),a=el.closest('[data-int-circle-input-error]'),b=a.getBoundingClientRect()
   return {height:r.height,inside:r.right<=Math.min(innerWidth,b.right)+1,scroll:a.scrollWidth,client:a.clientWidth}
  })
  assert(geom.height>=44&&geom.inside&&geom.scroll<=geom.client+2,JSON.stringify(geom))
  assert(await alert.isVisible())
  await button.press('Enter')
  assert(await angle.evaluate(e=>{
   const b=e.getBoundingClientRect()
   return document.activeElement===e&&document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===e
  }))
  assert.equal(await angle.inputValue(),'450')
  assert.equal(await q('[data-int-circle-input-error]').count(),0)
  await setAngle(-450)
  assert.equal(await slider.inputValue(),'-90')
  assert.equal(await sine.textContent(),'-1')
  await setAngle(450)
  await q('[data-int-circle-unit]').selectOption('rad')
  assert(Math.abs(+await angle.inputValue()-Math.PI*2.5)<1e-8)
  assert.equal(await slider.inputValue(),'90')
  await q('[data-int-save]').click()
  await q('[data-int-save-status]').getByText(/Сохранено|Сақталды/).waitFor()
  const saved=new URL(p.url());const other=lang==='kk'?'ru':'kk'
  saved.searchParams.set('lang',other)
  await p.goto(saved.href)
  if(large)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
  await q('[data-int-tab=circle]').click()
  assert.equal(await q('[data-int-workspace]').getAttribute('lang'),other)
  assert.equal(await q('[data-int-circle-unit]').inputValue(),'rad')
  assert(Math.abs(+await angle.inputValue()-Math.PI*2.5)<1e-8)
  assert.equal(await slider.inputValue(),'90')
  assert.equal(await sine.textContent(),'1')
  checks.savedRoundTrip=true;checks.negativeCorrect=true;checks.recoveryFocus=true;checks.swatches=swatches
 }
 result.checks.push(checks);await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage']})
 result.browser=b.version()
 try{
  for(const u of [before,after])for(const [lang,width] of [['ru',1440],['kk',320]]){
   console.log(u.href,lang,width);await run(b,u,lang,width)
  }
  assert.deepEqual(result.outside,[]);assert.deepEqual(result.errors,[]);result.passed=true
 }catch(e){
  result.failure=String(e.stack)
  const p=b.contexts().at(-1)?.pages().at(-1)
  if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{})
  throw e
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
