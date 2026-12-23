const openHidden=require('./lesson-steps.cjs')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46453/app/')
assert(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.pathname==='/app/')
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/qa-1712-a10/store/contexts')
assert(out.startsWith(path.resolve('.cache')+path.sep))
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch()
 const c=await b.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'})
 const p=openHidden(await c.newPage());p.setDefaultTimeout(8500)
 await c.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
 const q=s=>p.locator(s),geo=q('[data-geo-workspace]'),field=q('[data-geo-coordinate=bx]')
 const shot=n=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'})
 const allowedDialogs=[]
 p.on('dialog',async d=>{
  allowedDialogs.push(d.message())
  if(/несохран[ёе]нн|сақталмаған/iu.test(d.message()))await d.accept();else await d.dismiss()
 })
 const raw=async()=>{
  await geo.locator('header').getByRole('button',{name:/Экспорт/u}).click()
  const body=await q('dialog[open] [data-transfer-json]').inputValue()
  await p.keyboard.press('Escape')
  return body
 }
 const enter=async v=>{await field.fill(v);await field.press('Enter')}
 try{
  await p.goto(new URL('?lang=ru#studio/geometry',url).href)
  const make=q('[data-start-work=motion-lab]')
  if(await Promise.race([geo.waitFor().then(()=>false),make.waitFor().then(()=>true)]))await make.click()
  await geo.waitFor()
  await enter('1.125')
  await q('[data-geo-save]').click();await q('[data-geo-save-state]').getByText(/^Сохранено$/).waitFor()
  const earlier=JSON.parse(await raw())
  await enter('2.375')
  await q('[data-geo-save-state]').getByText(/несохран[ёе]нн/iu).waitFor()
  await geo.getByRole('button',{name:'Режим и язык',exact:true}).click()
  const settings=q('dialog.preferences-dialog[open]')
  await settings.locator('.preference-language select').selectOption('kk')
  await settings.locator('input[name=web-depth][value=studio]').check()
  await settings.locator('footer button').click()
  await q('html[lang=kk]').waitFor()
  assert.equal(await field.inputValue(),'2.375')
  assert.equal(await q('[data-geo-distance]').isVisible(),true)
  await p.setViewportSize({width:390,height:844})
  assert.equal(await field.inputValue(),'2.375')
  await shot('01-unsaved-project-after-locale-mode-resize')
  await p.getByTestId('guide-toggle').click();await p.getByTestId('guide-tab-hints').click();await p.getByTestId('guide-start').click()
  const lesson=p.getByTestId('guide-learning-link')
  await lesson.waitFor()
  assert.equal(await lesson.getAttribute('href'),'#learn/station-scale')
  await lesson.click()
  await q('[data-lesson=station-scale]').waitFor()
  await shot('02-linked-lesson')
  await p.goto(new URL('?lang=kk#projects',url).href)
  await q('[data-project-slot]').filter({hasText:earlier.title}).click()
  await geo.waitFor()
  const toast=q('[data-studio-recover-edit=restore]')
  if(await toast.isVisible()){
   assert.equal(await field.inputValue(),'1.125')
   assert.deepEqual(JSON.parse(await raw()).extensions,earlier.extensions)
   await toast.click()
  }
  await p.waitForFunction(()=>document.querySelector('[data-geo-coordinate=bx]')?.value==='2.375')
  const after=JSON.parse(await raw())
  assert.equal(after.extensions['bagyt-motion-study-v1'].b.x,2.375)
  await q('[data-geo-save]').click();await q('[data-geo-save-state]').getByText(/^Сақталды$/).waitFor()
  await p.reload();await geo.waitFor()
  assert.equal(await field.inputValue(),'2.375')
  await shot('03-draft-is-saved-after-return')
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:url.href,locale:'kk',
   mode:'studio',width:390,lesson:'station-scale',savedBefore:1.125,unsavedAfterContextSwitch:2.375,
   storedOnReturn:true,coldReopen:2.375,allowedDialogs},null,2))
 }catch(e){
  await shot('failure').catch(()=>{});await fs.writeFile(path.join(out,'failure.json'),JSON.stringify({error:e.message,actual:p.url(),allowedDialogs}));throw e
 }finally{await c.close();await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
