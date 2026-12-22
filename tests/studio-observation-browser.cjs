// PRJ-04.04: use a built Web tree, fresh guest profiles and only UI input.
// BAGYT_URL=http://127.0.0.1:<port>/app/ node tests/studio-observation-browser.cjs
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-observation')
assert.equal(base.hostname,'127.0.0.1');assert.equal(base.protocol,'http:')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={url:base.href,checks:[],external:[],errors:[]}
const emit=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2))
const geometry='bagyt-motion-study-v1'
const click=(p,s)=>p.locator(s).click()
const edit=async(f,v)=>{await f.fill(String(v));await f.press('Enter')}
const save=async(p,selector,status)=>{
 await click(p,selector)
 await p.locator(status).getByText(/Сохранено|Сақталды|Проект сохранён|Жоба сақталды/).waitFor()
}
const download=async(p,button,name)=>{
 const [d]=await Promise.all([p.waitForEvent('download'),button.click()])
 const file=path.join(out,name)
 assert.equal(path.extname(d.suggestedFilename()),path.extname(file))
 await d.saveAs(file)
 return fs.readFile(file,'utf8')
}
const shot=(p,name)=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'})
const openJournal=async p=>{
 const nb=p.locator('[data-studio-notebook]')
 await nb.waitFor({state:'attached'})
 if(!await nb.isVisible())await nb.locator('..').locator(':scope > summary').click()
 await nb.waitFor()
 return nb
}
async function report(p,name,model,count,graph){
 const nb=await openJournal(p)
 const sheets=nb.locator('[data-studio-sheet]')
 assert.equal(await sheets.count(),count)
 const toggle=nb.locator('[data-studio-sheet-toggle]').first()
 await toggle.press('Enter')
 assert.equal(await toggle.getAttribute('aria-expanded'),'true')
 assert((await sheets.first().innerText()).includes(model))
 const translated=await sheets.first().locator('[data-studio-table]').allInnerTexts()
 assert.equal(translated.length,2);assert(!/[a-z]{2,}/.test(translated.join(' ')),name+' localized fields')
 if(name==='photo')assert(translated[0].includes('Жарқырау қуаты')&&translated[0].includes('Иә'))
 assert(await nb.evaluate(e=>e.scrollWidth<=e.clientWidth+2),name+' notebook overflow')
 await sheets.first().locator('[data-studio-table=parameters]').scrollIntoViewIfNeeded()
 await shot(p,name)
 await toggle.press('Enter')
 const csv=await download(p,nb.locator('[data-studio-notebook-export]'),name+'.csv')
 assert(csv.includes(model));assert(csv.includes('"measurement-table-v1","parameters"'));assert(csv.includes('"results"'))
 await nb.locator('[data-studio-notebook-json]').press('Enter')
 const dialog=p.locator('dialog[open].project-transfer'),field=dialog.locator('[data-transfer-json]')
 const preview=await field.inputValue()
 const json=await download(p,dialog.getByRole('button',{name:/Скачать файл|Файлды жүктеу/}),name+'.json')
 assert.equal(json,preview)
 await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
 const bundle=JSON.parse(json)
 assert.equal(bundle.format,'bagyt-observations-v1');assert.equal(bundle.entries.length,count)
 for(const r of bundle.entries){
  assert.equal(r.evidence.record,r.id);assert.equal(r.evidence.at,r.at)
  assert.equal(r.evidence.model,model);assert.equal(r.evidence.attachment.format,'measurement-table-v1')
  assert(r.evidence.attachment.parameters.length&&r.evidence.attachment.results.length)
  assert(csv.includes(r.id)&&csv.includes(r.evidence.module))
  assert(!('details' in r))
 }
 const svgButtons=nb.locator('[data-studio-notebook-svg]')
 assert.equal(await svgButtons.count(),graph)
 for(let i=0;i<graph;i++){
  const source=await download(p,svgButtons.nth(i),name+'-'+(i+1)+'.svg')
  const parsed=await p.evaluate(xml=>{
   const d=new DOMParser().parseFromString(xml,'image/svg+xml')
   return {errors:d.querySelectorAll('parsererror,script,foreignObject,image,[href]').length,
    meta:JSON.parse(d.querySelector('metadata').textContent),lines:d.querySelectorAll('polyline').length}
  },source)
  assert.equal(parsed.errors,0);assert.equal(parsed.lines,parsed.meta.length)
  for(const line of parsed.meta){
   const row=bundle.entries.find(e=>e.id===line.id)
   assert.equal(row.model,line.model);assert.equal(row.at,line.at);assert.deepEqual(row.series,line.series)
  }
  assert(!/NaN|Infinity/.test(source))
 }
 result.checks.push({name,model,count,graph,format:bundle.format,language:bundle.language})
 await emit()
 return bundle.entries
}
async function start(b,lang,width,action){
 const context=await b.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:true,locale:lang,reducedMotion:'reduce'})
 await context.route('**/*',route=>{
  const origin=new URL(route.request().url()).origin
  if(origin===base.origin)return route.continue()
  result.external.push(origin);return route.abort()
 })
 const p=openHidden(await context.newPage())
 p.setDefaultTimeout(7800)
 p.on('pageerror',e=>result.errors.push(e.message))
 await p.goto(new URL('?lang='+lang+'#studio',base).href)
 await click(p,'[data-hub-action='+action+']')
 return p
}
async function geometryUI(b){
 const p=await start(b,'ru',1440,'geometry'),q=s=>p.locator(s)
 const journal=()=>click(p,'[data-geo-journal]>summary')
 const note=async conclusion=>{
  await q('[data-geo-prediction]').fill('=1+2')
  await q('[data-geo-conclusion]').fill(conclusion)
  await click(p,'[data-geo-record]')
 }
 const project=async()=>{
  await q('[data-geo-workspace] header').first().getByRole('button',{name:'Экспорт',exact:true}).click()
  const raw=await q('dialog[open] [data-transfer-json]').inputValue()
  await p.keyboard.press('Escape')
  return JSON.parse(raw)
 }
 await journal()
 assert(await q('[data-geo-record]').isDisabled());assert(await q('[data-studio-notebook-json]').isDisabled())
 await edit(q('[data-geo-coordinate=bx]'),0);await note('Три клетки по X.')
 await q('[data-geo-unit]').selectOption('cm')
 await edit(q('[data-geo-scale=scale]'),2.5);await note('Те же точки: 12,5 см.')
 await click(p,'[data-geo-undo]');await click(p,'[data-geo-redo]')
 const rows=await report(p,'geometry','cartesian-projection-v2',2,2)
 assert.deepEqual(rows.map(e=>e.evidence.attachment.results[0]),[['length',5,'grid'],['length',12.5,'cm']])
 assert((await fs.readFile(path.join(out,'geometry.csv'),'utf8')).includes('"\u0027=1+2"'))
 await click(p,'[data-studio-notebook-item="1"]')
 const one=await report(p,'geometry-single','cartesian-projection-v2',1,1)
 assert.deepEqual(one,[rows[1]])
 await click(p,'[data-studio-notebook-item="2"]')
 assert(await q('[data-studio-notebook-json]').isDisabled());assert(await q('[data-studio-notebook-export]').isDisabled())
 assert.equal(await q('[data-studio-notebook-svg]').count(),0)
 await save(p,'[data-geo-save]','[data-geo-save-state]')
 const original=await project()
 await p.reload();await journal()
 const reread=await report(p,'geometry-reopen','cartesian-projection-v2',2,2)
 assert.deepEqual(rows,reread)
 const transfer=async payload=>{
  await p.goto(new URL('?lang=ru#projects',base).href)
  await click(p,'.vp-import-tools summary');await click(p,'[data-shelf-paste]')
  await q('dialog[open] [data-transfer-json]').fill(JSON.stringify(payload))
  await click(p,'[data-transfer-submit]');await click(p,'[data-action=accept-import]')
 }
 const damaged=structuredClone(original)
 damaged.extensions[geometry].journal[1].evidence=damaged.extensions[geometry].journal[0].evidence
 await transfer(damaged)
 const readOnly=q('[data-view=preserved]')
 await readOnly.waitFor();assert.equal(await q('[data-geo-workspace]').count(),0)
 const safeCopy=await download(p,readOnly.getByRole('button',{name:/Экспорт|Скачать/}),'invalid-preserved.json')
 assert.deepEqual(JSON.parse(safeCopy).extensions,damaged.extensions)
 await p.reload();await readOnly.waitFor();await shot(p,'readonly-mismatch')
 const old=structuredClone(original);delete old.extensions[geometry].journal[0].evidence
 await transfer(old);await journal();await q('[data-studio-archive]').waitFor()
 assert.equal(await q('[data-studio-sheet]').count(),1)
 await save(p,'[data-geo-save]','[data-geo-save-state]')
 assert.deepEqual((await project()).extensions,old.extensions)
 await transfer(original);await journal()
 assert.deepEqual((await project()).extensions,original.extensions)
 result.checks.push({singleSelection:true,emptyDisabled:true,copyPreserved:true,mismatchReadOnly:true,legacyNoBackfill:true})
 await p.context().close()
}
async function astronomyUI(b){
 const p=await start(b,'kk',390,'space'),a=k=>p.getByTestId('astronomy-'+k)
 const photo=k=>p.getByTestId('photometry-'+k),station=k=>p.getByTestId('station-'+k),m=k=>p.getByTestId('mission-'+k)
 await a('photometry-tab').click()
 await photo('record').click();await photo('notice').waitFor()
 assert.equal(await p.locator('[data-studio-notebook-item]').count(),0)
 await click(p,'[data-studio-field=photo-subtract]')
 await photo('question').fill('А & Б <өлшем>');await photo('prediction').fill('Төрт есе.')
 await photo('conclusion').fill('Фонсыз ағындар қатынасы: 4.');await photo('record').click()
 await edit(p.locator('[data-studio-field=photo-b-luminosity]'),4)
 await photo('conclusion').fill('Ағындар тең.');await photo('record').click()
 const light=await report(p,'photo','relative-photometry-v1',2,1)
 assert.deepEqual(light.map(e=>e.evidence.attachment.results.at(-1)[1]),[4,1])
 await a('moon-tab').click()
 await a('question').fill('Ай қалай өзгереді?');await a('prediction').fill('Жарық бөлігі артады.')
 await a('conclusion').fill('B нүктесінде үлесі жоғары.');await a('record').click()
 await report(p,'moon','moon-fraction-v1',1,1)
 await a('station-tab').click()
 await station('example').click();await station('prediction').fill('Қалқан жарықты жабады.')
 await station('measure').click();await station('conclusion').fill('Көлеңкеде сигнал нөл.');await station('record').click()
 const shade=await report(p,'station','optical-station-v1',1,0)
 assert.deepEqual(shade[0].evidence.attachment.results[0],['signal',0,'/100'])
 await a('mission-tab').click()
 await m('example').click();await m('prediction').fill('Қызыл жолақ күштірек.')
 await m('target').selectOption('V-04');await m('exposure').fill('2')
 for(const color of ['blue','red']){await m('band').selectOption(color);await m('measure').click()}
 await m('assessment').selectOption('V-04');await m('classify').selectOption('red')
 await m('conclusion').fill('Қызыл жолақ күштірек.');await m('record').click()
 await report(p,'spectrum','classroom-spectrum-v1',1,0)
 await save(p,'[data-testid=astronomy-save]','[data-testid=astronomy-status]')
 await p.reload();await a('photometry-tab').click()
 assert.deepEqual(await report(p,'photo-reopen','relative-photometry-v1',2,1),light)
 for(const [tab,model] of [['moon','moon-fraction-v1'],['station','optical-station-v1'],['mission','classroom-spectrum-v1']]){
  await a(tab+'-tab').click();await openJournal(p);await p.locator('[data-studio-sheet="'+model+'"]').waitFor()
 }
 await p.context().close()
}
async function dataUI(b){
 const p=await start(b,'ru',1280,'intelligence')
 await click(p,'[data-int-tab=data]')
 await p.locator('[data-int-prediction]').fill('По мере обучения ошибка уменьшится.')
 await p.locator('[data-int-field=epochs]').fill('3');await p.locator('[data-int-field=epochs]').press('Tab')
 await click(p,'[data-int-run]');await p.locator('[data-int-snapshot]:enabled').waitFor()
 await p.locator('[data-int-conclusion]').fill('Сравню ошибку на проверочных данных.')
 await click(p,'[data-int-snapshot]');await click(p,'[data-int-tab=journal]')
 const rows=await report(p,'intelligence','linear-regression-v1',1,0)
 assert.deepEqual(rows[0].evidence.attachment.parameters.at(-1),['epochs',3,'epoch'])
 await save(p,'[data-int-save]','[data-int-save-status]');await p.reload();await click(p,'[data-int-tab=journal]')
 assert.deepEqual(await report(p,'intelligence-reopen','linear-regression-v1',1,0),rows)
 await p.context().close()
}
async function engineeringUI(b){
 const p=await start(b,'ru',1440,'engineering-empty')
 async function panel(name){
  const button=p.locator('[data-sp-panel='+name+']')
  if(await button.getAttribute('aria-expanded')!=='true')await button.click()
 }
 await panel('library');await click(p,'[data-sp-insert=plane]');await click(p,'[data-sp-insert=box]')
 await click(p,'[data-sp-step]');await panel('experiments')
 await p.locator('[data-sp-prediction]').fill('Положение зависит от номера шага.')
 await p.locator('[data-sp-conclusion]').fill('Снимок на первом такте.')
 await click(p,'[data-sp-keep-observation]')
 const model='cannon-es@0.20.0/bagyt-contact-v1'
 const rows=await report(p,'engineering',model,1,1)
 assert.equal(rows[0].series.origin,'recorded')
 assert.equal(rows[0].series.points.at(-1)[0],1/60)
 await click(p,'[data-sp-stop]');await save(p,'[data-sp-save]','[data-sp-save-status]')
 await p.reload();await panel('experiments')
 assert.deepEqual(await report(p,'engineering-reopen',model,1,1),rows)
 await p.context().close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 result.browser=b.version()
 try{
  for(const run of [geometryUI,astronomyUI,dataUI,engineeringUI]){
   console.log('Starting '+run.name);await run(b);console.log('OK '+run.name)
  }
  assert.deepEqual(result.external,[]);assert.deepEqual(result.errors,[])
  result.passed=true
 }catch(error){
  result.failure=String(error.stack)
  const p=b.contexts().at(-1)?.pages().at(-1)
  if(p){await shot(p,'failure').catch(()=>{});result.route=p.url()}
  throw error
 }finally{await emit();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
