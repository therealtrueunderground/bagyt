// Actual local Studio component previews. Fictional stationary optical models only.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const base=new URL(process.env.BAGYT_URL)
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/')
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/observation-previews')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={base:base.href,checks:[],outside:[],errors:[]}
async function run(b,u,lang,width){
 const narrow=width===320,tag=lang+'-'+width
 const ctx=await b.newContext({locale:lang,viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',
  forcedColors:narrow?'active':'none',colorScheme:narrow?'dark':'light'})
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin===u.origin)return r.continue()
  result.outside.push(url.origin);return r.abort()
 })
 const p=await ctx.newPage();p.setDefaultTimeout(9500);p.on('pageerror',e=>result.errors.push(String(e)))
 const q=s=>p.locator(s), astro=id=>p.getByTestId('astronomy-'+id),mission=id=>p.getByTestId('mission-'+id)
 const shelf=q('[data-component-shelf=observations]'),row=id=>shelf.locator('[data-component-catalog-ref="stock:'+id+'@1"]')
 const photo='photometry-background',spec='spectrum-colour-bands'
 const reveal=async name=>{
  const button=row(name).locator(':scope > button')
  if(await button.getAttribute('aria-expanded')!=='true')await button.press('Enter')
 }
 const picture=async (name,loc)=>{
  await loc.evaluate(e=>e.scrollIntoView({block:'center'}))
  const g=await loc.evaluate(e=>({w:innerWidth,doc:document.documentElement.scrollWidth,
   wFigure:e.clientWidth,content:e.scrollWidth}))
  assert(g.doc<=width+1&&g.content<=g.wFigure+1,JSON.stringify(g))
  await p.screenshot({path:path.join(out,tag+'-'+name+'.png'),animations:'disabled'})
 }
 await p.goto(new URL('?lang='+lang+'#studio/space/observations',u).href)
 if(narrow)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 await astro('mission-tab').press('Enter')
 await shelf.locator('[data-component-shelf-open]').press('Enter')
 await shelf.locator('[data-component-source]').selectOption('stock')
 const beforeResource=await mission('remaining').getAttribute('data-value')
 assert.equal(await mission('reading').count(),0)
 const check={tag,startingResource:Number(beforeResource)}
 await reveal(spec)
 const bands=row(spec).locator('[data-astro-preview=spectrum]')
 await picture('01-spectrum',bands.locator('[data-preview-source]').first())
 {
  assert.deepEqual(await bands.locator('[data-preview-source]').evaluateAll(es=>es.map(e=>e.dataset.previewSource)),['L-17','V-04'])
  const panels=await bands.locator('[data-preview-source]').evaluateAll(es=>es.map(group=>({
   source:group.dataset.previewSource,
   readings:[...group.querySelectorAll('[data-preview-signal]')].map(e=>[+e.dataset.previewSignal,+e.dataset.previewError]),
   dashed:[...group.querySelectorAll('.mission-bar i')].map(e=>getComputedStyle(e).borderTopStyle),
  })))
  assert(panels.every(s=>s.readings.length===2&&s.readings.every(r=>r[1]===18)))
  assert(panels[0].readings[0][0]>panels[0].readings[1][0]&&panels[1].readings[0][0]<panels[1].readings[1][0])
  if(narrow)assert.deepEqual(panels.map(s=>s.dashed),[['dashed','dashed'],['dashed','dashed']])
  check.spectrum=panels
 }
 await reveal(photo)
 const light=row(photo).locator('[data-astro-preview=photometry]')
 await picture('02-photometry',light)
 {
  assert.deepEqual(await light.locator('[data-preview-flux]').evaluateAll(es=>es.map(e=>+e.dataset.previewFlux)),[.25,.0625])
  assert.equal(await light.locator('[data-preview-light-ratio]').getAttribute('data-preview-light-ratio'),'4')
  assert.match(await light.innerText(),lang==='ru'?/Фоновый свет/:/Фондық жарық/)
  const lengths=await light.locator('.astro-flux-track>span').evaluateAll(es=>es.map(e=>parseFloat(e.style.inlineSize)))
  assert.deepEqual(lengths,[100,25]);check.light={values:[.25,.0625],ratio:4,lengths}
 }
 assert.equal(await mission('remaining').getAttribute('data-value'),beforeResource)
 assert.equal(await mission('reading').count(),0);assert.equal(await mission('history').count(),0)
 await reveal(spec)
 await row(spec).locator('[data-component-insert]').press('Enter')
 assert.equal(await mission('remaining').getAttribute('data-value'),'12')
 assert.equal(await mission('reading').count(),0)
 await mission('goal').fill('Сравнить две полосы вымышленного источника.')
 await mission('prediction').fill('В синей полосе показание выше.')
 await mission('target').selectOption('L-17');await mission('band').selectOption('blue');await mission('exposure').fill('1')
 await mission('measure').press('Enter')
 assert.equal(await mission('remaining').getAttribute('data-value'),'11')
 const live=Number(await mission('reading').locator('output').getAttribute('data-value'))
 assert.equal(live,check.spectrum[0].readings[0][0])
 assert(await row(spec).locator('[data-component-insert]').isDisabled())
 check.previewMadeNoWrite=true;check.realMeasurement=live
 result.checks.push(check);await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch({args:['--disable-dev-shm-usage']})
 result.browser=b.version()
 try{
  for(const u of [base])for(const [lang,width] of [['ru',1440],['kk',320]]){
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
