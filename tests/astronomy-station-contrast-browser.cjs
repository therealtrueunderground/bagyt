// Existing stationary optical exhibit, isolated profile and exact loopback builds.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/station-contrast')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,checks:[],outside:[],errors:[]}
const hit=locator=>locator.evaluate(el=>{
 const r=el.getBoundingClientRect(),target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
 return el===document.activeElement&&(el===target||el.contains(target))&&r.height>=44
})
const canvasInk=locator=>locator.evaluate(c=>{
 const ctx=c.getContext('2d'),data=ctx.getImageData(0,0,c.width,c.height).data,pixels=new Map()
 for(let i=0;i<data.length;i+=4){
  const key=[data[i],data[i+1],data[i+2]].join(',')
  pixels.set(key,(pixels.get(key)||0)+1)
 }
 const get=color=>color.match(/\d+/g)?.slice(0,3).join(',')
 const css=getComputedStyle(c),ink=get(css.color),paper=get(css.backgroundColor)
 const luminance=rgb=>rgb.split(',').map(x=>Number(x)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  .reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0)
 const base=paper?luminance(paper):0
 const contrastPixels=[...pixels].reduce((n,[rgb,count])=>{
  const l=luminance(rgb)
  return n+((Math.max(l,base)+.05)/(Math.min(l,base)+.05)>=3?count:0)
 },0)
 return {ink,paper,inkPixels:pixels.get(ink)||0,paperPixels:pixels.get(paper)||0,contrastPixels,
  oldPaperPixels:pixels.get('23,40,59')||0,area:c.width*c.height,touchAction:css.touchAction}
})
async function run(b,u,lang,width){
 const changed=u.href===after.href,narrow=width===320,tag=(changed?'after':'before')+'-'+lang+'-'+width
 const ctx=await b.newContext({viewport:{width,height:900},locale:lang,reducedMotion:'reduce',
  forcedColors:narrow?'active':'none',colorScheme:narrow?'dark':'light',serviceWorkers:'block'})
 await ctx.route('**/*',r=>{
  const a=new URL(r.request().url())
  if(a.origin===u.origin)return r.continue()
  result.outside.push(a.origin);return r.abort()
 })
 let p
 const open=async href=>{
  p=await ctx.newPage();p.setDefaultTimeout(9500);p.on('pageerror',e=>result.errors.push(String(e)))
  await p.goto(href)
  if(narrow)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 }
 const test=id=>p.getByTestId('station-'+id),astro=id=>p.getByTestId('astronomy-'+id)
 const snap=async(key,el)=>{
  await el.evaluate(e=>e.scrollIntoView({block:'center'}))
  assert((await p.evaluate(()=>document.documentElement.scrollWidth))<=width+1)
  await p.screenshot({path:path.join(out,tag+'-'+key+'.png'),animations:'disabled'})
 }
 const measure=async status=>{
  await test('measure').click();assert.equal(await test('result').getAttribute('data-result'),status)
 }
 const value=async()=>{
  if(changed)return Number(await test('result').locator('[data-station-signal]').getAttribute('data-station-signal'))
  return Number((await test('result').innerText()).match(/Сигнал:\s*(\d+(?:\.\d+)?)\/100/)?.[1])
 }
 await open(new URL('?lang='+lang+'#studio/space/observations',u).href)
 await astro('station-tab').click()
 await measure('empty')
 const record={tag}
 if(changed){
  assert.equal(await test('result').locator('[data-station-reading]').count(),0)
  await test('fix').press('Enter');assert(await hit(test('add-optics')))
  assert.equal(await test('select-optics').count(),0)
  await snap('01-empty',test('result'))
  record.emptyFocusNoChange=true
 }
 await test('example').click()
 await test('select-screen').click()
 await test('top').click()
 await snap('02-scene',test('canvas'))
 const image=await canvasInk(test('canvas'))
 assert(image.area>1000)
 if(changed){
  assert(image.ink!==image.paper&&image.contrastPixels>image.area*.002&&image.paperPixels/image.area>.5,JSON.stringify(image))
  assert.equal(image.touchAction,'none')
  if(narrow){
   assert.equal(image.ink,'255,255,255');assert.equal(image.paper,'0,0,0')
   const shelf=test('workspace').locator('[data-component-shelf-open]')
   await shelf.evaluate(e=>e.scrollIntoView({block:'center'}))
   const wordGeometry=await shelf.evaluate(el=>{
    const node=el.firstChild,s=node.textContent,layout=el.getBoundingClientRect()
    return {label:s,height:layout.height,width:layout.width,pieces:[...s.matchAll(/\S+/g)].map(match=>{
     const r=document.createRange();r.setStart(node,match.index);r.setEnd(node,match.index+match[0].length)
     return r.getClientRects().length
    })}
   })
   assert.deepEqual(wordGeometry.pieces,[1,1]);assert(wordGeometry.height>=44&&wordGeometry.width<=width)
   assert.equal(wordGeometry.label,'Компонент қоры')
   await snap('03-component-label',shelf)
   record.shelf=wordGeometry
  }
 }else assert(image.oldPaperPixels/image.area>.5,JSON.stringify(image))
 record.image=image
 await measure('shade');assert.equal(await value(),0)
 if(changed){
  await test('fix').press('Enter');assert(await hit(test('light')))
  await test('record').click()
  const note=test('result').locator('[data-station-record-note]')
  assert.equal(await note.getAttribute('data-studio-state'),'error')
  assert.equal(await test('snapshot').count(),0)
  await note.getByRole('button').press('Enter');assert(await hit(test('prediction')))
 }
 await test('prediction').fill(lang==='ru'?'При переносе экрана сигнал станет сильнее.':'Қалқан ауысса, сигнал күшейеді.')
 await test('conclusion').fill(lang==='ru'?'При этих условиях сигнала нет.':'Бұл шарттарда сигнал жоқ.')
 await test('record').click()
 assert.equal(await test('snapshot').count(),1)
 await test('z').fill('2.25');await test('z').press('Enter')
 await test('undo').click();assert.equal(await test('z').inputValue(),'0')
 await test('redo').click();assert.equal(await test('z').inputValue(),'2.25')
 await measure('clear')
 assert.equal(await value(),49.69)
 await snap('04-measurement',test('result'))
 await test('conclusion').fill(lang==='ru'?'После переноса появился сигнал 49,69.':'Қалқан ауысқан соң 49,69 сигналы шықты.')
 await test('record').click()
 await astro('save').click()
 await astro('status').getByText(/Проект сохранён|Жоба сақталды/).waitFor()
 const reopen=new URL(p.url());reopen.searchParams.set('lang',lang==='kk'?'ru':'kk')
 await p.close();await open(reopen.href);await astro('station-tab').click()
 assert.equal(await test('snapshot').count(),2)
 await test('snapshot').first().click();await test('repeat').click()
 await measure('clear');assert.equal(await value(),49.69)
 await test('snapshot').last().click();assert.equal(await test('opened').count(),2)
 assert((await test('opened').last().innerText()).includes('/100.'))
 record.saved=[0,49.69];record.reopened=true
 result.checks.push(record);await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch({args:['--disable-dev-shm-usage']});result.browser=b.version()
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
