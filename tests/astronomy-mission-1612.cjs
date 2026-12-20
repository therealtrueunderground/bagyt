const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46371/')
assert.equal(url.hostname,'127.0.0.1')
url.hash='studio/space/observations'
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/space'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
const browser=await chromium.launch({args:['--no-sandbox']}),results=[]
try{
 for(const profile of [{lang:'ru',mode:'guided',width:1440,height:900,example:false},{lang:'kk',mode:'studio',width:390,height:844,example:true}]){
  const ctx=await browser.newContext({viewport:{width:profile.width,height:profile.height},hasTouch:profile.width<600})
  await ctx.addInitScript(({lang,mode})=>{
   if(!localStorage.getItem('bagyt-language'))localStorage.setItem('bagyt-language',lang)
   if(!localStorage.getItem('bagyt-help-mode'))localStorage.setItem('bagyt-help-mode',mode)
  },profile)
  const page=await ctx.newPage(),errs=[]
  page.on('pageerror',e=>errs.push(String(e)));page.on('dialog',d=>d.accept())
  const q=id=>page.getByTestId('mission-'+id),a=id=>page.getByTestId('astronomy-'+id)
  const source=profile.example?'V-04':'M-21',pattern=profile.example?'red':'undecided'
  const shot=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(out,profile.lang+'-'+name+'.png'),animations:'disabled'})}
  await page.goto(url.href);await a('mission-tab').click()
  assert.equal(await a('workspace').getAttribute('lang'),profile.lang)
  assert.equal(await q('source-'+source).isChecked(),false)
  if(profile.example){await q('example').click();assert.ok(await q('source-'+source).isChecked())}
  else{await q('source-'+source).check();await q('source-T-08').check()}
  const goal=profile.example?'V-04 спектрін салыстыру':'Различить два новых условных источника'
  const conclusion=profile.example?'Екі жолақ қызыл үлгіге сай.':'Данных недостаточно, нужен дополнительный фильтр.'
  await q('goal').fill(goal);await q('prediction').fill(profile.example?'Қызыл жолақ күштірек болады.':'Возможно, некоторые цвета совпадут.')
  await q('budget').fill('6')
  await shot('01-plan')
  await q('target').selectOption(source)
  await q('exposure').fill('1')
  await q('band').selectOption('blue');await q('measure').click()
  const first=await q('reading').first().locator('output').evaluate(e=>[Number(e.dataset.value),Number(e.dataset.error)])
  assert.equal(await q('remaining').getAttribute('data-value'),'5')
  await q('exposure').fill('5')
  if(profile.example)await q('band').selectOption('red')
  else await q('target').selectOption('T-08')
  await q('measure').click()
  const second=await q('reading').last().locator('output').evaluate(e=>[Number(e.dataset.value),Number(e.dataset.error)])
  assert.notEqual(first[0],second[0]);assert.ok(first[1]>second[1])
  assert.equal(await q('remaining').getAttribute('data-value'),'0')
  await q('measure').click();assert.equal(await q('reading').count(),2)
  assert.match(await q('status').innerText(),/Ресурса|Ресурс/)
  await shot('02-limited-budget')
  await q('assessment').selectOption(source);await q('classify').selectOption(pattern);await q('conclusion').fill(conclusion)
  await q('record').click();await q('opened').waitFor()
  assert.ok((await q('opened').innerText()).includes(conclusion))
  await a('save').click()
  await a('status').getByText(profile.lang==='ru'?'Проект сохранён.':'Жоба сақталды.',{exact:true}).waitFor()
  await page.reload();await a('mission-tab').click();await q('history').waitFor()
  await q('history').click()
  assert.ok((await q('opened').innerText()).includes(conclusion))
  await shot('03-cold-decision')
  await q('workspace').locator('details summary').filter({hasText:'CSV'}).click()
  const [download]=await Promise.all([page.waitForEvent('download'),q('workspace').locator('[data-studio-notebook-export]').click()])
  assert.equal(download.suggestedFilename(),'bagyt-spectrum.csv')
  const csv=fs.readFileSync(await download.path(),'utf8')
  assert.ok(csv.includes(source)&&csv.includes(conclusion))
  fs.writeFileSync(path.join(out,profile.lang+'-spectrum.csv'),csv)
  await q('repeat').click();assert.equal(await q('remaining').getAttribute('data-value'),'6')
  assert.equal(await q('reading').count(),0);assert.equal(await q('history').count(),1)
  assert.ok((await q('opened').innerText()).includes(conclusion))
  await a('station-tab').click();await page.getByTestId('station-workspace').waitFor()
  await a('moon-tab').click();await a('fraction-a').waitFor()
  assert.deepEqual(errs,[])
  results.push({...profile,source,secondSource:profile.example?source:'T-08',first,second,spent:6,restored:true,csv:true})
  await ctx.close()
 }
 fs.writeFileSync(path.join(out,'mission-web.json'),JSON.stringify(results,null,2)+'\n')
 console.log(results)
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
