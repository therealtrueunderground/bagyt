const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const fs=require('node:fs/promises'),path=require('node:path')
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46385/app/')
assert.equal(base.hostname,'127.0.0.1')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/final/architecture'
;(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox']})
 await fs.mkdir(out,{recursive:true})
 const c=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'})
 let p=await c.newPage()
 p.setDefaultTimeout(10000)
 const q=s=>p.locator(s),click=s=>q(s).click()
 const shot=x=>p.screenshot({path:path.join(out,x+'.png')})
 const f=key=>q('[data-geo-coordinate='+key+']')
 const set=async(key,value)=>{await f(key).fill(String(value));await f(key).press('Enter')}
 const note=async idea=>{
  await q('[data-geo-prediction]').fill('Меняю только координату X точки B.')
  await q('[data-geo-conclusion]').fill(idea);await click('[data-geo-record]')
 }
 let refused=0
 const intercept='**/assets/geometry-workspace-*.js'
 try{
  await p.goto(new URL('?lang=ru#studio/geometry',base).href)
  await q('[data-geo-workspace]').waitFor()
  await q('[data-studio-module=motion-lab][data-studio-phase=active]').waitFor({state:'attached'})
  await click('[data-geo-journal] summary:not([data-studio-plot-values])')
  await set('bx',0)
  assert.equal(await q('[data-geo-distance]').innerText(),'5')
  await note('Проекция +3 вдоль X.')
  await set('bx',-4)
  assert.equal(await q('[data-geo-projection]').innerText(),'-1')
  await note('Проекция −1, хотя расстояние остаётся положительным.')
  assert.equal(await q('[data-studio-notebook-item]').count(),2)
  await click('[data-geo-undo]')
  assert.equal(await q('[data-geo-projection]').innerText(),'3')
  assert.equal(await q('[data-studio-notebook-item]').count(),2)
  await click('[data-geo-repeat="2"]')
  assert.equal(await q('[data-geo-projection]').innerText(),'-1')
  assert.equal(await q('[data-studio-notebook-graph] polyline').count(),2)
  const dl=p.waitForEvent('download')
  await click('[data-studio-notebook-export]')
  await (await dl).saveAs(path.join(out,'geometry-observations.csv'))
  const csv=await fs.readFile(path.join(out,'geometry-observations.csv'),'utf8')
  assert.match(csv,/Проекция \+3/);assert.match(csv,/Проекция −1/)
  await shot('01-one-graph-two-immutable-observations')
  await click('[data-geo-save]')
  await q('[data-geo-save-state]').getByText('Сохранено',{exact:true}).waitFor()
  const href=p.url();await p.close()
  await c.route(intercept,r=>{refused++;return r.abort('failed')})
  p=await c.newPage();await p.goto(href)
  await q('[data-studio-module-error=motion-lab]').waitFor()
  assert(refused>0)
  await shot('02-failure-contained-last-copy-visible')
  const backup=p.waitForEvent('download')
  await click('[data-studio-last-copy]')
  await (await backup).saveAs(path.join(out,'geometry-protected-copy.json'))
  const restored=JSON.parse(await fs.readFile(path.join(out,'geometry-protected-copy.json'),'utf8')).extensions['bagyt-motion-study-v1']
  assert.equal(restored.b.x,-4);assert.equal(restored.journal.length,2)
  await c.unroute(intercept)
  await click('[data-studio-retry]')
  let retryWithoutReload=true
  if(!await q('[data-geo-workspace]').waitFor({timeout:3500}).then(()=>true,()=>false)){retryWithoutReload=false;await p.reload()}
  await q('[data-geo-workspace]').waitFor()
  assert.equal(await q('[data-geo-projection]').innerText(),'-1')
  await click('[data-geo-journal] summary:not([data-studio-plot-values])')
  assert.equal(await q('[data-studio-notebook-item]').count(),2)
  await shot('03-offline-chunk-then-reopened-unchanged')
  await p.goto(new URL('#studio/intelligence/data',base).href)
  await q('[data-geo-workspace]').waitFor({state:'detached'})
  await q('[data-start-work=int-research]').click()
  await q('[data-int-workspace]').waitFor()
  await q('[data-studio-module=int-research][data-studio-phase=active]').waitFor({state:'attached'})
  const result={browser:browser.version(),separateModules:true,twoExperiments:true,undoDoesNotEraseTrials:true,blockedChunkRequests:refused,
   committedFallbackCopy:true,coldReopen:true,retryWithoutReload}
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2))
  console.log(result)
 }catch(err){await shot('failure').catch(()=>{});throw err}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

