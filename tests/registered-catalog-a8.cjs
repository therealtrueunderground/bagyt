// The added data-driven course, reached from the actual catalog in RU and KK.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4181/app/')
assert.equal(base.hostname,'127.0.0.1')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a8/final/web/registered-catalog'
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch(),rows=[]
 try{
  for(const [lang,width] of [['ru',1440],['kk',390]]){
   const c=await b.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await c.newPage()
   p.setDefaultTimeout(10000)
   const external=[]
   await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin)return r.continue();external.push(u.origin);return r.abort()})
   try{
    await p.goto(new URL('?lang='+lang+'#learn',base).href)
    const q=s=>p.locator(s)
    const outline=q('details.bagyt-learning__contents')
    await outline.waitFor({state:'attached'})
    if(!await outline.evaluate(el=>el.open))await outline.locator(':scope > summary').press('Enter')
    const link=q('.lesson-course a[href="#learn/stellar-distance"]')
    const course=q('.lesson-course details').filter({has:q('a[href="#learn/stellar-distance"]')})
    assert.equal(await course.count(),1)
    if(!await course.evaluate(el=>el.open))await course.locator(':scope > summary').press('Enter')
    await p.screenshot({path:path.join(out,lang+'-course-in-catalog.png')})
    await link.press('Enter')
    await q('[data-lesson=stellar-distance]').waitFor()
    await q('.lesson-followup a[href="#learn/stellar-background"]').click()
    await q('[data-lesson=stellar-background]').waitFor()
    assert.equal(await q('[data-lesson=stellar-background]').getAttribute('lang'),lang)
    await p.screenshot({path:path.join(out,lang+'-second-lesson.png')})
    assert.deepEqual(external,[])
    rows.push({lang,width,catalogEntry:true,bothLessons:true,external})
   }finally{await c.close()}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(rows,null,2)+'\n')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
