// Two exact local builds; ordinary synthetic data, keyboard recovery and reopen.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/intelligence-distribution')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,checks:[],outside:[],errors:[]}
const initial=[0,0,1,2,2,4,6,8]
const indicator=q=>q.evaluate(el=>{
 const language=el.closest('[lang]').lang==='kk'?'kk-KZ':'ru-RU'
 const parts=new Intl.NumberFormat(language).formatToParts(12345.6)
 const group=parts.find(p=>p.type==='group')?.value,decimal=parts.find(p=>p.type==='decimal')?.value
 let s=el.textContent.trim()
 if(group)s=s.split(group).join('')
 if(decimal)s=s.replace(decimal,'.')
 return Number(s)
})
const centerHit=locator=>locator.evaluate(el=>{
 const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
 return document.activeElement===el&&(hit===el||el.contains(hit))
})
async function run(browser,u,lang,width){
 const candidate=u.href===after.href,narrow=width===320,tag=(candidate?'after':'before')+'-'+lang+'-'+width;
 const ctx=await browser.newContext({viewport:{width,height:900},locale:lang,serviceWorkers:'block',
  forcedColors:narrow?'active':'none',colorScheme:narrow?'dark':'light',reducedMotion:'reduce'})
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin===u.origin)return r.continue()
  result.outside.push(url.origin);return r.abort()
 })
 let p;const open=async href=>{
  p=await ctx.newPage();p.setDefaultTimeout(9500);p.on('pageerror',e=>result.errors.push(String(e)))
  await p.goto(href)
  if(narrow)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 }
 const q=s=>p.locator(s),tab=id=>q('[data-int-tab='+id+']').click(),field=id=>q('[data-int-study-field='+id+']')
 const chart=()=>q(candidate?'[data-int-distribution]':'.int-hist')
 const pick=async entries=>{
  if(await q('[data-int-tab=data]').getAttribute('aria-pressed')!=='true')await tab('data')
  const toggle=q('[data-int-import]')
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click()
  await q('[data-int-csv]').fill('x,y\n'+entries.map((x,i)=>[x,i%2].join(',')).join('\n'))
  await q('[data-int-parse]').click();await q('[data-int-import][aria-expanded=false]').waitFor()
  await tab('study')
 }
 const shot=async(tagPart,loc)=>{
  await loc.evaluate(e=>e.scrollIntoView({block:'center'}))
  assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=width+1)
  await p.screenshot({path:path.join(out,tag+'-'+tagPart+'.png'),animations:'disabled'})
 }
 const state=async()=>[await indicator(q('[data-int-study-point]')),await indicator(q('[data-int-study-full]'))]
 const archive=()=>q('[data-int-study-saved]').allInnerTexts()
 const numbers=x=>x.split(' · ').at(-1).replaceAll(',','.').replace(/\s/g,'')
 const save=async()=>{
  await q('[data-int-save]').click()
  await q('[data-int-save-status]').getByText(/Сохранено|Сақталды/).waitFor()
 }
 await open(new URL('?lang='+lang+'#studio/intelligence/data',u).href)
 await pick(initial)
 await field('size').fill('4');await field('hypothesis').fill('2')
 assert.deepEqual(await state(),[2.5,2.875])
 const first=()=>chart().locator(candidate?'[data-int-bin]':'tbody tr').first()
 await shot('01-distribution',first())
 const check={tag,mean:await state()}
 if(candidate){
  assert.equal(await chart().locator('[data-int-bin]').count(),8)
  const portions=await chart().locator('[data-int-bin-group]').evaluateAll(cells=>cells.map(el=>{
   const track=el.querySelector('.int-bin-track'),bar=track.firstElementChild
   const t=getComputedStyle(track),b=getComputedStyle(bar)
   return {kind:el.dataset.intBinGroup,hits:Number(el.dataset.hits),total:Number(el.dataset.total),
    percent:parseFloat(bar.style.inlineSize),background:t.backgroundColor,fill:b.backgroundColor,dash:b.borderTopStyle,
    empty:b.visibility==='hidden',visibleText:el.innerText,inside:el.scrollWidth<=el.clientWidth+1}
  }))
  assert.equal(portions.length,16)
  assert(portions.every(r=>r.inside&&Math.abs(r.percent-100*r.hits/r.total)<1e-9&&r.empty===(r.hits===0)))
  assert.deepEqual(portions.slice(0,2).map(r=>[r.hits,r.total,r.percent]),[[2,8,25],[1,4,25]])
  assert.deepEqual(portions.slice(4,6).map(r=>[r.hits,r.total,r.percent]),[[2,8,25],[2,4,50]])
  assert(portions[0].background!==portions[0].fill&&portions[1].dash==='dashed')
  if(narrow)assert.equal(portions[1].background,portions[1].fill)
  assert(portions[0].visibleText.includes('2/8')&&portions[1].visibleText.includes('1/4'))
  check.countAndPortion=portions.slice(0,6)
 }
 const record=q('[data-int-study-snapshot]')
 await record.click();assert.equal((await archive()).length,1)
 const original=await archive()
 await field('size').fill('181');await field('size').press('Tab')
 if(candidate){
  const message=q('[data-int-study-invalid=size]'),revert=message.getByRole('button')
  assert.equal(await field('size').inputValue(),'181')
  assert.equal(await field('size').getAttribute('aria-invalid'),'true')
  assert(await message.getByRole('status').isVisible())
  assert(await record.isDisabled())
  assert.deepEqual(await state(),[2.5,2.875]);assert.deepEqual(await archive(),original)
  await shot('02-invalid-size',message)
  assert((await revert.boundingBox()).height>=44)
  await revert.press('Enter');assert(await centerHit(field('size')))
  assert.equal(await field('size').inputValue(),'4');assert.equal(await message.count(),0)
  assert(await record.isEnabled())
  check.invalidUnchangedAndRecovered=true
 }else{assert.equal(await field('size').inputValue(),'4');assert(await record.isEnabled())}
 await field('seed').fill('48');await field('seed').press('Tab')
 assert.deepEqual(await state(),[1.5,2.875]);await record.click()
 const history=await archive();assert.equal(history.length,2);assert.equal(history[0],original[0])
 if(candidate){
  const tail=history.map(numbers)
  await pick([1])
  const noRows=q('[data-int-study-empty]')
  await noRows.getByRole('button').press('Enter')
  await q('[data-int-tab=data][aria-pressed=true]:focus').waitFor()
  assert(await centerHit(q('[data-int-tab=data]')))
  check.recoveredToData=true
  await pick([1e6,1e6])
  assert.equal(await q('[data-int-distribution-equal]').count(),1)
  assert.equal(await chart().locator('[data-int-bin]').count(),1)
  assert.deepEqual(await state(),[1e6,1e6])
  await pick([0,'5e-324','1e-323'])
  assert.deepEqual(await state(),[Number.MIN_VALUE,Number.MIN_VALUE])
  const boundaries=await q('[data-int-bin-range]').allTextContents()
  assert.deepEqual(boundaries,['[0; 5E-324)','[5E-324; 1E-323]'])
  assert.deepEqual(await q('[data-int-bin-group=all]').evaluateAll(es=>es.map(e=>+e.dataset.hits)),[1,2])
  await shot('03-numerical-boundaries',first())
  if(process.env.BAGYT_CHECK_SHORT_EDGES==='1'){
   const segments=await q('.int-bin-edge').evaluateAll(es=>es.map(e=>{
    const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size
   }))
   assert.deepEqual(segments,[1,1,1,1])
  }
  check.extremeBoundary=boundaries
  assert.deepEqual(await archive(),history)
  await pick(initial)
  await save()
  const again=new URL(p.url());const other=lang==='kk'?'ru':'kk';again.searchParams.set('lang',other)
  await p.close();await open(again.href);await tab('study')
  assert.equal(await q('[data-int-workspace]').getAttribute('lang'),other)
  assert.deepEqual(await state(),[1.5,2.875])
  assert.equal(await field('size').inputValue(),'4')
  assert.equal(await field('seed').inputValue(),'48')
  assert.deepEqual((await archive()).map(numbers),tail)
  check.reopenedAndHistorySame=true
 }
 result.checks.push(check)
 await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage']});result.browser=b.version()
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
