// Run against TWO built Web trees with fresh Chromium profiles, never personal storage.
// BAGYT_BEFORE=http://127.0.0.1:46697/app/ BAGYT_URL=http://127.0.0.1:46699/app/
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const url of [before,after]){assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/app/')}
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-clarity')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,external:[],pageErrors:[],geometry:[],intelligence:[]}
const focusedAndReachable=field=>field.evaluate(input=>{
 const box=input.getBoundingClientRect()
 return document.activeElement===input&&document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)===input
})
const cases=[
 {name:'ru1440',lang:'ru',w:1440,h:900,large:false,forced:false},
 {name:'kk390',lang:'kk',w:390,h:844,large:false,forced:false},
 {name:'kk320-forced-200',lang:'kk',w:320,h:844,large:true,forced:true}
]
const note={ru:['Длина меняется при сдвиге конца.','В первом опыте длина 5 делений.','Сместил конец: длина выросла.'],kk:['Ұшты жылжытқанда ұзындық өзгереді.','Бірінші тәжірибедегі ұзындық 5 бөлік.','Ұшты жылжыттым: ұзындық артты.']}
const record=async(p,sel,text)=>{
 await p.locator('[data-geo-prediction]').fill(note[text.lang][0])
 await p.locator('[data-geo-conclusion]').fill(note[text.lang][sel])
 await p.locator('[data-geo-record]').click()
}
const center=async box=>box.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}))
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})
const snapshot=async(p,box,name)=>{await center(box);await shot(p,name)}
const savedGeometry=async p=>{
 p.on('dialog',d=>d.dismiss())
 await p.locator('[data-studio-notebook-json]').press('Enter')
 const modal=p.locator('dialog[open].project-transfer')
 await modal.waitFor()
 const payload=JSON.parse(await modal.locator('[data-transfer-json]').inputValue())
 await p.keyboard.press('Escape')
 await modal.waitFor({state:'hidden'})
 return payload
}
const reflow=async (p,scope)=>p.evaluate(selector=>{
 const box=document.querySelector(selector),html=document.documentElement
 return {width:innerWidth,doc:html.scrollWidth,scroll:box.scrollWidth,client:box.clientWidth,rootFont:getComputedStyle(html).fontSize,
  forced:matchMedia('(forced-colors: active)').matches}
},scope)
async function open(b,url,c,hash){
 const context=await b.newContext({viewport:{width:c.w,height:c.h},locale:c.lang,deviceScaleFactor:1,
  serviceWorkers:'block',acceptDownloads:true,reducedMotion:'reduce',forcedColors:c.forced?'active':'none'})
 await context.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===url.origin)return r.continue()
  result.external.push(u.origin);return r.abort()
 })
 if(c.large)await context.addInitScript(()=>{
  const enlarge=()=>document.documentElement?.style.setProperty('font-size','200%','important')
  if(document.documentElement)enlarge()
  else document.addEventListener('DOMContentLoaded',enlarge,{once:true})
 })
 const p=await context.newPage();p.setDefaultTimeout(7000)
 p.on('pageerror',e=>result.pageErrors.push(String(e)))
 await p.goto(new URL('?lang='+c.lang+hash,url).href)
 return p
}
async function geometry(b,url,c,label){
 const changed=label==='after',tag=label+'-'+c.name,p=await open(b,url,c,'#studio'),q=s=>p.locator(s)
 await q('[data-hub-action=geometry]').click()
 await q('[data-geo-journal]>summary').click()
 const empty=q('[data-studio-notebook] [data-studio-state=empty]'),chart=q('[data-studio-notebook-graph]').first()
 assert(await q('[data-studio-notebook-json]').isDisabled())
 if(changed){await empty.waitFor();await snapshot(p,empty,tag+'-00-empty')}
 const coordinate=q('[data-geo-coordinate=bx]')
 await coordinate.fill('0');await coordinate.press('Enter');await record(p,1,c)
 await coordinate.fill('3');await coordinate.press('Enter');await record(p,2,c)
 const expected=await savedGeometry(p)
 assert.equal(expected.entries.length,2)
 assert.deepEqual(expected.entries.map(e=>e.evidence.attachment.results[0].slice(0,1)),[['length'],['length']])
 assert.equal(expected.entries[0].evidence.attachment.results[0][1],5)
 assert(expected.entries[1].evidence.attachment.results[0][1]>5)
 await chart.waitFor();await snapshot(p,chart,tag+'-01-geometry-comparison')
 const entryPoints=expected.entries.map(e=>e.series.points)
 const metrics={tag,points:entryPoints,reflow:await reflow(p,'[data-studio-notebook]')}
 if(changed){
  const plot=q('.studio-observation-plot')
  assert.equal(await plot.count(),1)
  assert.equal(await plot.locator('g[data-studio-plot-series="1"] circle').count(),1)
  assert.equal(await plot.locator('g[data-studio-plot-series="2"] rect').count(),1)
  assert.equal(await plot.locator('g[data-studio-plot-series="2"] polyline').getAttribute('stroke-dasharray'),'5 4')
  const scope=plot.locator('[data-studio-plot-values]')
  const geom=await scope.boundingBox()
  assert(geom&&geom.height>=44)
  await scope.press('Enter')
  await plot.locator('tbody tr').first().waitFor()
  const points=await plot.locator('tbody').evaluateAll(e=>e.map(body=>Array.from(body.rows).map(row=>
   Array.from(row.cells).map(cell=>Number(cell.textContent.trim().replace(',','.'))))))
  assert.deepEqual(points,entryPoints)
  if(c.large){
   const header=plot.locator('thead').first()
   const short=header.locator('.studio-axis-short')
   assert.deepEqual(await short.allTextContents(),['X','Y'])
   assert(await short.nth(0).isVisible()&&await short.nth(1).isVisible())
   assert(!await header.locator('.studio-axis-long').first().isVisible())
   await plot.locator('.studio-table-axis-key').waitFor()
   const full=await plot.locator('thead').first().locator('th').evaluateAll(es=>es.map(el=>el.getAttribute('aria-label')))
   assert(full.every(label=>label.length>6),JSON.stringify(full))
  }
  await snapshot(p,plot.locator('tbody').first(),tag+'-02-exact-values')
  metrics.focusAndNumbers=true
  if(c.w===1440){
   // Simulate a rejected browser download, not an unverified persistence exploit.
   // Fail precisely one CSV export and immediately restore the real browser API.
   await p.evaluate(()=>{
    const original=URL.createObjectURL
    URL.createObjectURL=function(...args){URL.createObjectURL=original;throw new DOMException('Synthetic download unavailable','NotSupportedError')}
   })
   await q('[data-studio-notebook-export]').click()
   const err=q('[data-studio-notebook] [data-studio-state=error]')
   await err.waitFor();await snapshot(p,err,tag+'-03-download-failure')
   await err.locator('[data-studio-export-recover]').press('Enter')
   const same=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue())
   assert.deepEqual(same,expected)
   await p.keyboard.press('Escape')
   await q('dialog[open]').waitFor({state:'hidden'})
   metrics.failedExportRecovery=true
  }
  await q('[data-studio-notebook-item="1"]').click()
  await q('[data-studio-notebook-item="2"]').click()
  await q('[data-studio-state=empty-selection]').waitFor()
  assert(await q('[data-studio-notebook-json]').isDisabled())
  assert.equal(await chart.count(),0)
  await q('[data-studio-notebook-item="1"]').press('Enter')
  await q('[data-studio-notebook-item="2"]').press('Enter')
  assert.deepEqual((await savedGeometry(p)).entries,expected.entries)
  await q('[data-geo-save]').click()
  await q('[data-geo-save-state]').getByText(/Сохранено|Сақталды/).waitFor()
  await p.reload();await q('[data-geo-journal]>summary').click()
  assert.deepEqual((await savedGeometry(p)).entries,expected.entries)
  metrics.writeAndReloadExact=true
  assert(metrics.reflow.doc<=c.w+1 && metrics.reflow.scroll<=metrics.reflow.client+2,JSON.stringify(metrics.reflow))
  if(c.large){assert.equal(metrics.reflow.rootFont,'32px');assert(metrics.reflow.forced)}
 }
 result.geometry.push(metrics)
 await p.context().close()
}
async function engineeringContrast(b){
 const c={name:'ru1440-forced-dark',lang:'ru',w:1440,h:900,large:false,forced:true}
 const p=await open(b,after,c,'#studio'),q=s=>p.locator(s)
 await p.emulateMedia({forcedColors:'active',colorScheme:'dark',reducedMotion:'reduce'})
 const panel=async name=>{
  const button=q('[data-sp-panel='+name+']')
  if(await button.getAttribute('aria-expanded')!=='true')await button.click()
 }
 await q('[data-hub-action=engineering-empty]').click()
 await panel('library')
 await q('[data-sp-insert=plane]').click();await q('[data-sp-insert=box]').click()
 await q('[data-sp-step]').click();await panel('experiments')
 await q('[data-sp-prediction]').fill('Коробка сменит высоту на первом такте.')
 await q('[data-sp-conclusion]').fill('Записал положение коробки при остановке.')
 await q('[data-sp-keep-observation]').click()
 const chart=q('[data-studio-notebook-graph]'),marker=chart.locator('g[data-studio-plot-series="1"] circle')
 await chart.waitFor()
 await snapshot(p,marker,'after-ru1440-forced-dark-08-engineering')
 // One recorded time sample has a legitimate zero-length SVG polyline.
 // Its actual visible representation is the round marker, not that line.
 const observed=await chart.evaluate(svg=>{
  const check=document.createElement('span');check.style.cssText='color:CanvasText;background-color:Canvas'
  svg.parentNode.append(check)
  const expected={ink:getComputedStyle(check).color,paper:getComputedStyle(check).backgroundColor}
  check.remove()
  const point=svg.querySelector('circle'),rect=point.getBoundingClientRect()
  const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)
  return {expected,paper:getComputedStyle(svg).backgroundColor,stroke:getComputedStyle(svg.querySelector('polyline')).stroke,
   point:getComputedStyle(point).fill,pointActuallyVisible:hit===point,
   forced:matchMedia('(forced-colors: active)').matches,dark:matchMedia('(prefers-color-scheme: dark)').matches}
 })
 assert(await marker.isVisible())
 assert(observed.pointActuallyVisible,JSON.stringify(observed))
 assert(observed.forced&&observed.dark)
 assert.equal(observed.paper,observed.expected.paper)
 assert.equal(observed.stroke,observed.expected.ink)
 assert.equal(observed.point,observed.expected.ink)
 assert.notEqual(observed.paper,observed.stroke)
 result.engineeringContrast=observed
 await p.context().close()
}
async function photometry(b,c){
 const p=await open(b,after,c,'#studio'),q=s=>p.locator(s),test=k=>p.getByTestId(k)
 await q('[data-hub-action=space]').click()
 await test('astronomy-photometry-tab').click()
 await q('[data-studio-field=photo-subtract]').click()
 await test('photometry-question').fill('Қашықтық ағынға қалай әсер етеді?')
 await test('photometry-prediction').fill('Қашықтық екі есе болса, ағын төрт есе өзгереді.')
 await test('photometry-conclusion').fill('Көрсеткіш: төрт есе.')
 await test('photometry-record').click()
 const expected=await savedGeometry(p),plot=q('.studio-observation-plot')
 const [entry]=expected.entries
 assert.equal(entry.series.origin,'derived')
 assert.equal(entry.series.points.length,20)
 const rows=()=>plot.locator('tbody tr').evaluateAll(rs=>rs.map(row=>Array.from(row.cells).map(cell=>Number(cell.textContent.trim().replace(',','.')))))
 await plot.locator('[data-studio-plot-values]').press('Enter')
 await plot.locator('tbody tr').first().waitFor()
 assert.deepEqual(await rows(),entry.series.points.slice(0,12))
 assert(await plot.locator('[data-studio-plot-page=prev]').isDisabled())
 await plot.locator('[data-studio-plot-page=next]').press('Enter')
 assert.deepEqual(await rows(),entry.series.points.slice(12))
 assert(await plot.locator('[data-studio-plot-page=next]').isDisabled())
 await snapshot(p,plot.locator('.studio-point-pages'),'after-'+c.name+'-07-photometry-exact-page')
 await plot.locator('[data-studio-plot-page=prev]').press('Enter')
 assert.deepEqual(await rows(),entry.series.points.slice(0,12))
 result.photometry={rows:20,pages:[12,8],exact:true,style:'KK390'}
 await p.context().close()
}
async function math(b,url,c,label){
 const changed=label==='after',tag=label+'-'+c.name,p=await open(b,url,c,'#studio/intelligence/data'),q=s=>p.locator(s)
 await q('[data-int-workspace]').waitFor()
 const canvas=q('.int-stage .int-chart'),exp=q('[data-int-expression]')
 await exp.fill('a*x^2+b')
 for(const [key,value] of [['a','4'],['b','-2'],['point','1']]){
  await q('[data-int-field='+key+']').fill(value);await q('[data-int-field='+key+']').press('Tab')
 }
 assert.equal((await q('[data-int-derivative]').textContent()).trim(),'8')
 assert.equal((await q('[data-int-value]').textContent()).trim(),'2')
 await snapshot(p,canvas,tag+'-04-function')
 const state={tag,derivative:8,value:2,reflow:await reflow(p,'[data-int-workspace]')}
 if(changed){
  const range=q('.int-stage .int-plot-range')
  assert.equal(await range.locator('dd').count(),2)
  const ranges=await range.locator('dd').allTextContents()
  assert(ranges.every(text=>/\d\s*…/.test(text)),JSON.stringify(ranges))
  assert(state.reflow.doc<=c.w+1&&state.reflow.scroll<=state.reflow.client+2,JSON.stringify(state.reflow))
  const pixels=await canvas.evaluate(el=>{
   const cs=getComputedStyle(el),p=el.getContext('2d').getImageData(0,0,el.width,el.height).data
   let nonPaper=0
   for(let i=0;i<p.length;i+=4)if(p[i]!==p[0]||p[i+1]!==p[1]||p[i+2]!==p[2])nonPaper++
   return {style:{ink:cs.color,paper:cs.backgroundColor},first:[...p.slice(0,4)],nonPaper,total:p.length/4}
  })
  assert(pixels.nonPaper>200 && pixels.nonPaper<pixels.total)
  if(c.forced){
   const rgb=pixels.style.paper.match(/\d+/g).map(Number)
   assert.deepEqual(pixels.first,[...rgb,255])
   assert.notEqual(pixels.style.ink,pixels.style.paper)
  }
  state.pixels=pixels;state.ranges=ranges
 }
 await exp.fill('1/')
 if(changed){
  const err=q('[data-int-expression-error]'),fix=q('[data-int-fix-plot]')
  await err.waitFor()
  assert.equal(await canvas.count(),0)
  assert((await err.innerText()).match(/\d/))
  await snapshot(p,err,tag+'-05-bad-expression')
  await fix.press('Enter')
  assert(await focusedAndReachable(exp))
  await exp.fill('a*x^2+b')
  const from=q('[data-int-field=from]'),to=q('[data-int-field=to]')
  await from.fill('1');await from.press('Tab');await to.fill('0');await to.press('Tab')
  await err.waitFor();await fix.press('Enter');assert(await focusedAndReachable(to))
  await to.fill('3');await to.press('Tab')
  await canvas.waitFor();assert.equal(await q('[data-int-derivative]').textContent(),'8')
  const matrix=q('.int-panel details.int-extra')
  await matrix.locator('summary').click()
  await q('[data-int-field=matrix-0]').fill('2');await q('[data-int-field=matrix-0]').press('Tab')
  const key=matrix.locator('.int-plot-key svg path')
  assert.equal(await key.count(),2)
  assert.equal(await key.nth(1).getAttribute('stroke-dasharray'),'8 4')
  assert((await matrix.locator('[data-int-matrix-result]').textContent()).includes('(4; 1)'))
  await snapshot(p,matrix.locator('.int-plot-key'),tag+'-06-matrix-key')
  await q('[data-int-tab=data]').click()
  await q('[data-int-field=epochs]').fill('3');await q('[data-int-field=epochs]').press('Tab')
  await q('[data-int-run]').click()
  await q('[data-int-snapshot]:enabled').waitFor()
  const labels=await q('.int-stage .int-legend').first().textContent()
  for(const marker of ['●','■','▲','━'])assert(labels.includes(marker),labels)
  state.matrix=true;state.recoveredExpressionAndBounds=true;state.splitLegend=labels
 }else{
  const err=q('.int-stage>.int-error').first()
  await err.waitFor()
  await snapshot(p,err,tag+'-05-bad-expression')
 }
 result.intelligence.push(state)
 await p.context().close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 result.browser=b.version()
 try{
  for(const c of cases)for(const [label,url] of [['before',before],['after',after]]){
   console.log(label,c.name,'Geometry');await geometry(b,url,c,label)
   console.log(label,c.name,'Intelligence');await math(b,url,c,label)
  }
  console.log('after kk390 Photometry');await photometry(b,cases[1])
  console.log('after ru1440 forced dark Engineering');await engineeringContrast(b)
  assert.deepEqual(result.external,[]);assert.deepEqual(result.pageErrors,[])
  result.passed=true
 }catch(e){
  result.failure=String(e.stack)
  const p=b.contexts().at(-1)?.pages().at(-1)
  if(p){await shot(p,'failure').catch(()=>{});result.route=p.url()}
  throw e
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
