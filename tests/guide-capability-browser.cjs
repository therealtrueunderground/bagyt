// GUIDE-02.03/.04. Serve a local production Web tree; only fresh synthetic guest profiles.
// BAGYT_URL=http://127.0.0.1:<port>/app/ node tests/guide-capability-browser.cjs
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/guide-capabilities/ui')
assert.equal(base.origin,'http://127.0.0.1:'+base.port);assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={url:base.href,checks:[],errors:[],external:[]}
const emit=()=>fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2))
const groups=[
 ['astro-research','[data-testid=astronomy-workspace]','studio/space/observations',['photometry','moon','station','mission']],
 ['int-research','[data-int-workspace]','studio/intelligence/data',['data','plot','circle','study','algorithms','journal']],
 ['knowledge-notebook','[data-knowledge-workspace]','studio/knowledge/notebook',['source-trace','fair-route','poster-lab']],
 ['motion-lab','[data-geo-workspace]','studio/geometry',['vector']],
 ['spatial','[data-sp-studio]','studio/engineering/scene',['spatial','library','program','experiments','console','sensor']],
]
async function run(browser,lang,width,[id,screen,route,tools]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'})
 const p=openHidden(await ctx.newPage()),q=s=>p.locator(s),by=k=>p.getByTestId(k),click=s=>q(s).click()
 const enter=async l=>{await l.focus();await p.keyboard.press('Enter')}
 const shot=name=>p.screenshot({path:path.join(out,lang+'-'+name+'.png'),animations:'disabled'})
 const reply=by('guide-reply'),link=by('guide-learning-link'),open=by('guide-feature-link')
 const check={lang,width,id,lookups:[],context:[]},ru=lang==='ru'
 const hide=async()=>{await p.keyboard.press('Escape');await by('guide-panel').waitFor({state:'hidden'})}
 const show=async()=>{
  await enter(by('guide-toggle'));await by('guide-local-only').waitFor()
  assert.equal(await by('contest-guide').getAttribute('data-guide-registry'),'2')
  assert.equal(await by('contest-guide').getAttribute('data-guide-client'),'web')
  assert.equal(await by('contest-guide').getAttribute('lang'),lang)
 }
 const ask=async prompt=>{await by('guide-input').fill(prompt);await enter(by('guide-send'));await reply.waitFor()}
 const guide=async(tool,href,expected,problem=false,stay=false)=>{
  await show();await q('[data-guide-tool="'+tool+'"]').waitFor()
  await ctx.setOffline(true)
  await enter(by(problem?'guide-problem':'guide-start'));await reply.waitFor()
  const text=await reply.innerText()
  assert.doesNotMatch(text,/SECRET|PRIVATE|undefined/)
  if(expected)assert.match(text,expected)
  assert.equal(await link.getAttribute('href'),href)
  assert(await by('contest-guide').evaluate(e=>e.scrollWidth<=e.clientWidth+2))
  check.context.push({tool,problem,href,text})
  if(problem||tool==='photometry'||tool==='vector')await shot(tool)
  if(!stay){
   await enter(by('guide-next'));assert.notEqual(await reply.innerText(),text)
   await hide()
  }
  await ctx.setOffline(false)
 }
 p.setDefaultTimeout(6000)
 p.on('pageerror',e=>result.errors.push({id,lang,error:e.message}))
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(/^https?:$/.test(url.protocol)&&url.origin!==base.origin){result.external.push(url.origin);return r.abort()}
  return r.continue()
 })
 try{
  await p.goto(new URL('?lang='+lang+'#studio',base).href)
  await show()
  await ctx.setOffline(true)
  assert.equal(await q('[data-guide-entry]').count(),20)
  for(const key of [...tools].reverse()){
   await click('[data-testid=guide-tools] summary')
   const item=q('[data-guide-entry="'+key+'"]'),label=await item.innerText()
   await enter(item);await open.waitFor()
   assert.equal(await open.getAttribute('href'),'#'+route)
   assert((await reply.innerText()).includes(label))
   assert.equal(await by('guide-next').count(),0)
   check.lookups.push({key,label,href:await link.getAttribute('href')})
  }
  if(id==='astro-research'){
   await ask(ru?'Есть ли фотометрия с голограммами?':'Фотометрия мен голограмма бар ма?')
   assert.equal(await reply.getAttribute('data-guide-unverified'),'true')
   assert.equal(await open.count()+await link.count()+await by('guide-next').count(),0)
   await shot('unknown')
   await ask(ru?'Есть ли в BAĞYT фотометрия?':'BAĞYT ішінде фотометрия бар ма?')
   assert.equal(await open.getAttribute('href'),'#'+route)
   assert.equal(await link.getAttribute('href'),'#learn/stellar-distance')
   await shot('lookup')
  }
  await ctx.setOffline(false);await enter(open)
  const create=q('[data-start-work="'+id+'"]')
  await q(screen).or(create).first().waitFor()
  if(await create.isVisible())await create.click()
  await q(screen).waitFor();assert.equal(new URL(p.url()).hash,'#'+route)
  check.opened=true
  if(id==='astro-research'){
   const tab=key=>by('astronomy-'+key+'-tab').click()
   await guide('moon','#learn/moon-phases',ru?/положения A и B/:/A мен B күйлерін/)
   await tab('station');await by('station-example').click();await by('station-prediction').fill('SECRET')
   await by('station-measure').click();await by('station-conclusion').fill('PRIVATE');await by('station-record').click()
   await guide('station','#learn/station-scale',/0\/100/)
   await tab('mission');await guide('mission','#learn/stellar-background',ru?/нет записей/:/жазба жоқ/)
   await tab('photometry');await click('[data-studio-field=photo-subtract]')
   for(const field of ['question','prediction','conclusion'])await by('photometry-'+field).fill('PRIVATE '+field)
   await by('photometry-record').click()
   await guide('photometry','#learn/stellar-distance',/4×/)
   await by('astronomy-save').click()
   await by('astronomy-status').getByText(/Сохранено|Сақталды|Проект сохранён|Жоба сақталды/).waitFor()
   await p.reload();await tab('photometry')
   await guide('photometry','#learn/stellar-distance',/4×/,false,true)
   await enter(link);await q('[data-lesson=stellar-distance]').waitFor()
   check.followed='stellar-distance';check.reopened=true
  }
  if(id==='int-research'){
   const tab=key=>click('[data-int-tab='+key+']')
   await guide('plot','#learn/observation-data',ru?/вопрос о данных/:/Деректер туралы/)
   for(const [key,lesson] of [['circle','station-scale'],['algorithms','logic-condition'],['study','sample-variation'],['journal','observation-data']]){
    await tab(key);await guide(key,'#learn/'+lesson)
   }
   await tab('data');await click('[data-int-import]')
   const csv=q('[data-int-csv]')
   await csv.fill('x,y\n0,0\n1,SECRET\n2,2');await click('[data-int-parse]');await q('[data-int-error]').waitFor()
   await guide('data','#learn/observation-data',ru?/Строка данных 2 .*без заголовка/:/Деректердің 2-жолында/,true)
   await csv.fill('x,y\n'+Array.from({length:20},(_,i)=>i+','+i*2).join('\n'))
   await click('[data-int-parse]');await csv.waitFor({state:'hidden'})
   assert.equal(await q('[data-int-error]').count(),0)
   await guide('data','#learn/observation-data',ru?/Вставить CSV/:/CSV қою/)
   assert.doesNotMatch(check.context.at(-1).text,/Строка данных 2|Деректердің 2-жолында/)
   check.corrected=true
  }
  if(id==='knowledge-notebook'){
   const tab=key=>click('[data-knowledge-exercise="'+key+'"]')
   await tab('source-trace');await guide('source-trace','#knowledge/source-trace')
   await tab('fair-route');const delay=q('[data-field=delay]');await delay.fill('999')
   assert(await q('[data-knowledge-save]').isDisabled())
   await guide('fair-route','#knowledge/fair-route',ru?/целое число/:/бүтін сан/,true)
   await delay.fill('1');assert(await q('[data-knowledge-save]').isEnabled())
   await tab('poster-lab')
   await q('[data-field=headline]').fill('PRIVATE')
   await q('[data-field=note]').fill('SECRET');await q('[data-field=snapshot-title]').fill('PRIVATE')
   await click('[data-practice-save]');await q('[data-practice-snapshot]').first().waitFor()
   await click('[data-knowledge-save]')
   await q('[data-knowledge-save-status]').filter({hasText:/Проект сохранён|Жоба сақталды/}).waitFor()
   await guide('poster-lab','#knowledge/poster-lab',ru?/Записей: 1/:/Жазба саны: 1/,false,true)
   await enter(link);await q('[data-study-page=poster-lab]').waitFor();check.followed='poster-lab'
  }
  if(id==='motion-lab'){
   await click('[data-geo-journal]>summary')
   await q('[data-geo-coordinate=bx]').fill('0');await q('[data-geo-coordinate=bx]').press('Enter')
   await q('[data-geo-conclusion]').fill('PRIVATE');await click('[data-geo-record]')
   await guide('vector','#learn/station-scale',ru?/проекция 3 клет\.(?!\.)/:/проекция 3 тор\.(?!\.)/,false,true)
   assert.match(await by('guide-selection').innerText(),/B/)
   await hide()
   await q('[data-geo-coordinate=ax]').focus()
   await show();assert.match(await by('guide-selection').innerText(),/A/)
   assert.equal(await reply.count(),0);await hide();check.selectionChanged=true
  }
  if(id==='spatial'){
   const panel=async key=>{
    const button=q('[data-sp-panel='+key+']')
    if(await button.getAttribute('aria-expanded')!=='true')await button.click()
   }
   await guide('spatial','#learn/conveyor-motion')
   await panel('library');await guide('library','#learn/sorter-observation')
   await click('[data-sp-insert=sensor]');await guide('sensor','#learn/sorter-observation',ru?/сигнал присутствия/:/бар-жоғын білдіретін/)
   await panel('experiments');await guide('experiments','#learn/sorter-observation')
   await panel('console');await guide('console','#learn/logic-condition')
   await panel('program');await q('[data-logic-text]').fill('PRIVATE');await click('[data-sp-play]')
   await q('.sp-notice').waitFor()
   await guide('program','#learn/logic-condition',ru?/Начни с первого сообщения/:/Алғашқы тексеру/,true)
  }
  check.status='PASS'
 }catch(e){
  check.status='FAIL';check.error=String(e.stack);check.url=p.url();await shot('fail-'+id).catch(()=>{})
 }finally{
  result.checks.push(check);console.log(lang,id,check.status,check.error?.slice(0,340)??'')
  await emit();await ctx.close()
 }
}
;(async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch()
 try{
  result.browser=b.version()
  for(const [lang,width] of [['ru',1440],['kk',390]])for(const group of groups){
   if(!process.env.BAGYT_GUIDE_MODULE||process.env.BAGYT_GUIDE_MODULE===group[0])await run(b,lang,width,group)
  }
  assert.deepEqual(result.external,[]);assert.deepEqual(result.errors,[])
  assert(result.checks.length&&result.checks.every(r=>r.status==='PASS'))
 }finally{await b.close();await emit()}
})().catch(e=>{console.error(e);process.exitCode=1})
