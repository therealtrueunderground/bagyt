const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const {createHash}=require('node:crypto')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE||'http://127.0.0.1:4181/app/'),after=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46443/app/')
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a9/app-editorial'
const sha=b=>createHash('sha256').update(b).digest('hex')
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch(),all=[]
 try{
 for(const lang of ['ru','kk'])for(const width of [320,390,1440])for(const [stage,u] of [['a8',before],['a9',after]]){
  const height=width===1440?900:844
  const ctx=await b.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===u.origin?r.continue():r.abort())
  const p=await ctx.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(6500)
  const file=stage+'-'+lang+'-'+width
  const shot=tag=>p.screenshot({path:path.join(out,file+'-'+tag+'.png'),animations:'disabled'})
  try{
   await p.goto(new URL('?lang='+lang+'#home',u).href)
   const swap=q('[data-entry-swap]'),link=q('[data-create-entry=cover]'),canvas=q('[data-entry-art]')
   await canvas.waitFor();await p.evaluate(()=>document.fonts.ready)
   const first=await shot('first')
   const another=await shot('repeat')
   const colors=await q('.entry-exhibit').evaluate(e=>getComputedStyle(e).backgroundColor)
   const top=(await swap.boundingBox()).y
   assert(top<height,'first action must be visible without scrolling')
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
   const original=await canvas.evaluate(el=>el.toDataURL())
   assert(!original.includes('data:,'));assert.equal(await swap.getAttribute('aria-pressed'),'false')
   await swap.press('Enter')
   await p.waitForFunction(old=>document.querySelector('[data-entry-art]')?.toDataURL()!==old,original)
   assert.equal(await swap.getAttribute('aria-pressed'),'true')
   assert.equal(await link.getAttribute('href'),'#create/cover/swapped')
   await shot('changed')
   if(stage==='a9'){
    assert.equal(colors,'rgb(246, 245, 237)')
    assert.equal(await q('[data-entry-trial]').count(),2)
    await link.press('Enter')
    await p.waitForURL(/#create\/cover\/swapped$/)
    await q('[data-cover-swap]').waitFor()
   }
   all.push({stage,lang,width,color:colors,swapTop:Math.round(top),unchangedFrameEqual:sha(first)===sha(another),canvasChanged:true})
  }catch(e){await shot('failed').catch(()=>{});throw e}
  finally{await ctx.close()}
 }
 }finally{await b.close()}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),before:before.href,after:after.href,comparisons:all},null,2))
})().catch(e=>{console.error(e);process.exitCode=1})
