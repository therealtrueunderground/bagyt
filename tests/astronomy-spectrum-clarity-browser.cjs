// A real, fictional optical-source exercise, no external network, clean Web profiles.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/spectrum-clarity')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,checks:[],outside:[],errors:[]}
const mission=(p,k)=>p.getByTestId('mission-'+k)
const reachable=locator=>locator.evaluate(el=>{
 const r=el.getBoundingClientRect()
 return document.activeElement===el&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el
})
async function run(b,url,lang,width){
 const changed=url.href===after.href,large=width===320
 const id=(changed?'after':'before')+'-'+lang+'-'+width
 const ctx=await b.newContext({viewport:{width,height:900},locale:lang,serviceWorkers:'block',
  reducedMotion:'reduce',forcedColors:large?'active':'none',colorScheme:large?'dark':'light'})
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===url.origin)return r.continue()
  result.outside.push(u.origin);return r.abort()
 })
 const p=await ctx.newPage();p.setDefaultTimeout(8500);p.on('pageerror',e=>result.errors.push(String(e)))
 const goto=()=>new URL('?lang='+lang+'#studio',url).href
 const q=s=>p.locator(s),m=k=>mission(p,k)
 const shot=async(label,loc)=>{
  await loc.evaluate(e=>e.scrollIntoView({block:'center'}))
  await p.screenshot({path:path.join(out,id+'-'+label+'.png'),animations:'disabled'})
 }
 await p.goto(goto())
 if(large)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 await q('[data-hub-action=space]').click()
 await p.getByTestId('astronomy-mission-tab').click()
 const remaining=async()=>Number(await m('remaining').getAttribute('data-value'))
 const measurements=async()=>m('reading').locator('output').evaluateAll(rows=>rows.map(e=>[+e.dataset.value,+e.dataset.error]))
 const startingEmpty=await remaining()
 await m('measure').press('Enter')
 await m('status').waitFor()
 await shot('01-missing-source',m('status'))
 assert.equal(await remaining(),startingEmpty)
 assert.deepEqual(await measurements(),[])
 if(changed){
  const fix=q('[data-mission-fix=source]')
  await fix.press('Enter')
  assert(await reachable(q('.mission-source-list input').first()))
  assert.equal(await m('status').getAttribute('data-mission-status'),'measure')
 }
 await m('example').click()
 await m('budget').fill(lang==='ru'?'11':'14')
 await m('prediction').fill(lang==='ru'?'Красная полоса ярче синей.':'Қызыл жолақ көктен жарығырақ.')
 await m('target').selectOption('V-04')
 await m('exposure').fill('2')
 const ready=await remaining()
 await m('band').selectOption('blue');await m('measure').press('Enter')
 await m('band').selectOption('red');await m('measure').press('Enter')
 assert.equal(await remaining(),ready-4)
 assert.equal((await measurements()).length,2)
 const original=await measurements()
 await shot('02-readings',q('.mission-spectrum'))
 const design={id,readings:original,firstCost:4}
 if(changed){
  assert.deepEqual(await q('.mission-scale span').allTextContents(),['0','50','100'])
  assert.deepEqual(await q('[data-mission-template=red] dd').allTextContents(),['29','51','82'])
  const swatches=await q('.mission-row').first().evaluate(row=>{
   const bar=row.querySelector('.mission-bar'),interval=bar.querySelector('i'),point=bar.querySelector('.mission-signal-point')
   const box=bar.getBoundingClientRect(),r=interval.getBoundingClientRect()
   return {inside:r.left>=box.left-1&&r.right<=box.right+1,width:r.width,dashed:getComputedStyle(interval).borderTopStyle,
    barBackground:getComputedStyle(bar).backgroundColor,pointBackground:getComputedStyle(point).backgroundColor,
    forced:matchMedia('(forced-colors: active)').matches,document:document.documentElement.scrollWidth,viewport:innerWidth}
  })
  assert(swatches.inside&&swatches.width>2&&swatches.document<=swatches.viewport+1,JSON.stringify(swatches))
  if(large)assert(swatches.forced&&swatches.dashed==='dashed'&&swatches.barBackground!==swatches.pointBackground)
  design.swatches=swatches
 }
 await m('exposure').fill('5')
 let left=await remaining()
 while(left>=5){await m('measure').press('Enter');const actual=await remaining();assert.equal(actual,left-5);left=actual;}
 const prior=await measurements()
 await m('measure').press('Enter');await m('status').waitFor()
 assert.equal(await remaining(),left)
 assert.deepEqual(await measurements(),prior)
 await shot('03-insufficient-budget',m('status'))
 if(changed){
  const fix=q('[data-mission-fix='+(left?'exposure':'series')+']')
  assert((await fix.boundingBox()).height>=44)
  await fix.press('Enter')
  assert(await reachable(m(left?'exposure':'new')))
  design.fundedRunUnchanged=true
 }
 await m('assessment').selectOption('V-04')
 await m('classify').selectOption('red')
 await m('conclusion').fill(lang==='ru'?'Сравнил две полосы в пределах ресурса.':'Ресурс шегінде екі жолақты салыстырдым.')
 await m('record').press('Enter')
 await m('opened').waitFor()
 await p.getByTestId('astronomy-save').click()
 await p.getByTestId('astronomy-status').getByText(/Проект сохранён|Жоба сақталды/).waitFor()
 await p.reload()
 if(large)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 await p.getByTestId('astronomy-mission-tab').click();await m('history').first().press('Enter')
 await m('opened').waitFor()
 assert.deepEqual(await measurements(),prior)
 assert.equal(await remaining(),left)
 design.reopened=true
 result.checks.push(design)
 await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage']})
 result.browser=b.version()
 try{
  for(const url of [before,after])for(const [lang,width] of [['ru',1440],['kk',320]]){
   console.log(url.href,lang,width);await run(b,url,lang,width)
  }
  assert.deepEqual(result.outside,[]);assert.deepEqual(result.errors,[]);result.passed=true
 }catch(e){
  result.failure=String(e.stack)
  const p=b.contexts().at(-1)?.pages().at(-1)
  if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{})
  throw e
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
