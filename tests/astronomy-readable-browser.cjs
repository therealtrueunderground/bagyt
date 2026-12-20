// Neutral astronomy only. Compare identical Moon-phase measurements on two static Web builds.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const url of [before,after])assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/astronomy-readable')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,checks:[],external:[],errors:[]}
const focusedAndReachable=field=>field.evaluate(input=>{
 const box=input.getBoundingClientRect()
 return document.activeElement===input&&document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)===input
})
const at=(page,key)=>page.getByTestId('astronomy-'+key)
const numbers=series=>series.locator('tbody tr').evaluateAll(rows=>rows.map(row=>
 Array.from(row.cells).map(cell=>Number(cell.textContent.trim().replace(',','.')))))
async function exportedRecord(page){
 await page.locator('[data-studio-command-strip] [data-studio-palette-open]').press('Enter')
 await page.locator('[data-studio-command-pick=export]').press('Enter')
 const field=page.locator('dialog[open] [data-transfer-json]')
 const doc=JSON.parse(await field.inputValue()),record=doc.extensions['bagyt-astronomy-study-v1'].records[0]
 await page.keyboard.press('Escape')
 await field.waitFor({state:'hidden'})
 return record
}
async function snap(page,tag,target){
 await target.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}))
 await page.screenshot({path:path.join(out,tag+'.png'),animations:'disabled'})
}
async function style(page,viewport,large){
 await page.setViewportSize(viewport)
 await page.emulateMedia({forcedColors:large?'active':'none',reducedMotion:'reduce'})
 if(large)await page.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
}
async function draw(b,url,c,other){
 const changed=url.href===after.href,tag=(changed?'after':'before')+'-'+c.lang+'-'+c.width
 const context=await b.newContext({viewport:{width:1440,height:900},locale:c.lang,serviceWorkers:'block'})
 await context.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===url.origin)return r.continue()
  result.external.push(u.origin);return r.abort()
 })
 const p=await context.newPage()
 p.setDefaultTimeout(8500)
 p.on('pageerror',e=>result.errors.push(String(e)))
 await p.goto(new URL('?lang='+c.lang+'#studio/space/observations',url).href)
 await at(p,'workspace').waitFor()
 await p.locator('[data-studio-menu=edit]').click()
 await p.locator('[data-studio-command=preferences]').click()
 const prefs=p.locator('dialog.preferences-dialog')
 await prefs.locator('[name=web-depth][value=studio]').check()
 await prefs.getByRole('button',{name:/Готово|Дайын/}).click()
 await prefs.waitFor({state:'hidden'})
 await style(p,{width:c.width,height:c.height},c.width===320)
 await at(p,'latitude-a').waitFor()
 await at(p,'angle-a-0').click();await at(p,'angle-b-0').click()
 const series=at(p,'series'),err=at(p,'series-error'),fix=series.locator('[data-astro-fix-series]')
 if(changed)await series.locator('[data-studio-state=empty]').waitFor()
 await at(p,'series-step').press('Enter')
 await err.waitFor()
 await snap(p,tag+'-01-bad-angle',err)
 assert.equal(await at(p,'series-position').count(),0)
 if(changed){
  await fix.press('Enter')
  assert(await focusedAndReachable(at(p,'angle-b')))
  await at(p,'angle-b-180').click()
  await at(p,'latitude-b').press('ArrowRight')
  await at(p,'series-step').press('Enter')
  await err.waitFor()
  await fix.press('Enter')
  assert(await focusedAndReachable(at(p,'latitude-b')))
  await at(p,'latitude-b').press('ArrowLeft')
  await err.waitFor({state:'hidden'})
 }else await at(p,'angle-b-180').click()
 const scene=at(p,'chart')
 await scene.waitFor()
 await snap(p,tag+'-02-curve',scene)
 assert.equal(await at(p,'fraction-a').getAttribute('data-value'),'0.000000')
 assert.equal(await at(p,'fraction-b').getAttribute('data-value'),'1.000000')
 const viewport=await p.evaluate(()=>{
  const r=document.querySelector('.astro-curve'),el=document.documentElement
  return {width:innerWidth,doc:el.scrollWidth,section:r.clientWidth,scroll:r.scrollWidth,font:getComputedStyle(el).fontSize,
   forced:matchMedia('(forced-colors: active)').matches}
 })
 if(changed){
  assert.equal(await scene.locator('[data-astro-curve=b]').getAttribute('stroke-dasharray'),'5 4')
  assert.equal(await scene.locator('circle.astro-plot-marker').count(),1)
  assert.equal(await scene.locator('rect.astro-plot-marker').count(),1)
  const fig=p.locator('.astro-curve .astro-plot')
  assert.deepEqual(await fig.locator('.astro-plot-axes dd').allTextContents(),['0° … 360°','0% … 100%'])
  await fig.locator('[data-astro-coincident]').waitFor()
  assert(viewport.doc<=viewport.width+1&&viewport.scroll<=viewport.section+2,JSON.stringify(viewport))
  if(c.width===320)assert(viewport.forced&&viewport.font==='32px')
 }
 await at(p,'series-run').press('Enter')
 await p.waitForFunction(()=>document.querySelector('[data-testid=astronomy-series]')?.getAttribute('data-series-state')==='complete')
 const frame=await at(p,'series-position').evaluate(e=>[e.dataset.step,e.dataset.angle,e.dataset.fraction].map(Number))
 assert.deepEqual(frame,[12,180,1])
 await series.locator('details summary').press('Enter')
 const values=await numbers(series)
 assert.equal(values.length,13)
 assert.deepEqual([values[0],values[6],values[12]],[[0,0,0],[6,90,50],[12,180,100]])
 if(changed&&c.width===320){
  const heads=series.locator('thead .astro-table-short')
  assert.deepEqual(await heads.allTextContents(),['№','°','%'])
  for(const head of await heads.all())assert(await head.isVisible())
 }
 await snap(p,tag+'-03-steps-and-table',series.locator('details summary'))
 await at(p,'question').fill(c.lang==='ru'?'Как меняется освещённая доля?':'Жарық үлесі қалай өзгереді?')
 await at(p,'prediction').fill(c.lang==='ru'?'Доля вырастет от 0 до 100%.':'Үлес 0-ден 100%-ға дейін өседі.')
 await at(p,'conclusion').fill(c.lang==='ru'?'Угол вырос от 0° до 180°. Освещено 100%.':'Бұрыш 0°-тан 180°-қа өсті. Жарық үлесі 100%.')
 await at(p,'record').press('Enter')
 await at(p,'record-open').waitFor()
 await at(p,'save').click()
 await at(p,'status').getByText(/Проект сохранён|Жоба сақталды/).waitFor()
 const originalRecord=await exportedRecord(p)
 assert.equal(originalRecord.series.points.length,13)
 const saved=new URL(p.url());saved.searchParams.set('lang',other)
 await p.goto(saved.href);await at(p,'workspace').waitFor()
 await at(p,'snapshot').first().press('Enter')
 await at(p,'record-open').waitFor()
 await series.locator('details summary').press('Enter')
 assert.deepEqual(await numbers(series),values)
 assert.deepEqual(await exportedRecord(p),originalRecord)
 if(changed)await at(p,'steps-chart').waitFor()
 assert.equal(await at(p,'workspace').getAttribute('lang'),other)
 result.checks.push({tag,viewport,frame,values:values.length,returnedLanguage:other,reopenedExact:true,correctionFocus:changed})
 await context.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage']})
 result.browser=b.version()
 try{
  for(const c of [{lang:'ru',width:1440,height:900},{lang:'kk',width:320,height:844}]){
   for(const url of [before,after]){
    console.log(url.href,c.lang,c.width)
    await draw(b,url,c,c.lang==='ru'?'kk':'ru')
   }
  }
  assert.deepEqual(result.external,[]);assert.deepEqual(result.errors,[]);result.passed=true
 }catch(e){
  result.failure=String(e.stack)
  const p=b.contexts().at(-1)?.pages().at(-1)
  if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{})
  throw e
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
