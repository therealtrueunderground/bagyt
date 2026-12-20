// Comparable staged review of the original Knowledge activity and the A8 document.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises')
const {createHash}=require('node:crypto')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const old=new URL(process.env.BAGYT_BEFORE||'http://127.0.0.1:46421/app/')
const now=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4181/app/')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a8/final/web/design'
for(const url of [old,now])assert.equal(url.hostname,'127.0.0.1')
const hash=b=>createHash('sha256').update(b).digest('hex')
const main=['source-trace','fair-route','poster-lab']
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch(),results=[]
 try{
  for(const [width,height,lang] of [[1440,900,'ru'],[390,844,'kk'],[320,750,'ru']]){
   for(const [stage,base] of [['a7',old],['a8',now]]){
    const c=await b.newContext({viewport:{width,height},locale:lang==='kk'?'kk-KZ':'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'})
    const p=await c.newPage(),foreign=[]
    await c.route('**/*',r=>{
     const url=new URL(r.request().url())
     if(url.origin===base.origin)return r.continue()
     foreign.push(url.origin);return r.abort()
    })
    try{
     const q=s=>p.locator(s),files=name=>path.join(out,stage+'-'+lang+'-'+width+'-'+name+'.png')
     await p.goto(new URL('?lang='+lang+'#knowledge/source-trace',base).href)
     const enter=q('[data-knowledge-jump]')
     await enter.waitFor()
     await p.screenshot({path:files('entry'),animations:'disabled'})
     await enter.press('Enter')
     await q('[data-practice=source-trace]').waitFor()
     const read=()=>p.evaluate(()=>{
      const ctrl=document.querySelector('[data-field=archive]')
      const size=s=>Math.round(document.querySelector(s)?.getBoundingClientRect().height??0)
      return {firstQuestionTop:Math.round(ctrl.getBoundingClientRect().top+scrollY),scrollWidth:document.documentElement.scrollWidth,
       maxScroll:document.documentElement.scrollHeight,saveHeight:size('[data-knowledge-save]'),fileHeight:size('[data-knowledge-actions] summary')}
     })
     const measures=await read()
     assert(measures.scrollWidth<=width,stage+' '+width+' horizontal overflow '+measures.scrollWidth)
     await p.evaluate(()=>window.scrollTo(0,0))
     await q('[data-field=archive]').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
     await p.evaluate(()=>document.fonts.ready)
     const one=await p.screenshot({path:files('matched-archive'),animations:'disabled'})
     const two=await p.screenshot({path:files('matched-repeat'),animations:'disabled'})
     const stable=hash(one)===hash(two)
     if(stage==='a8'){
      await p.evaluate(()=>window.scrollTo(0,0))
      await p.screenshot({path:files('top-of-document'),animations:'disabled'})
      assert(measures.saveHeight>=44&&measures.fileHeight>=44)
      assert(measures.firstQuestionTop<Math.min(height*.73,570),'Document actions hide the first question')
      const summary=q('[data-knowledge-actions] summary')
      await summary.press('Enter')
      assert(await q('[data-knowledge-import]').isVisible())
      const commands=Math.round((await q('[data-knowledge-import]').boundingBox()).width)
      assert(commands<=width)
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      await summary.press('Enter')
      assert.equal(await q('[data-knowledge-import]').isVisible(),false)
      assert.equal(await q('[data-knowledge-exercise]').count(),main.length)
     }
     assert.deepEqual(foreign,[])
     results.push({stage,lang,width,height,...measures,repeatedFrameIdentical:stable})
    }finally{await c.close()}
   }
  }
  const fromSite=await b.newContext({viewport:{width:390,height:820},serviceWorkers:'block',reducedMotion:'reduce'})
  const p=await fromSite.newPage()
  await fromSite.route('**/*',r=>new URL(r.request().url()).origin===now.origin?r.continue():r.abort())
  await p.goto(new URL('/',now).href)
  await p.locator('.introduction .entry a.action').click()
  await p.locator('[data-lesson=conveyor-motion]').waitFor()
  assert.equal(new URL(p.url()).origin,now.origin)
  assert.equal(new URL(p.url()).pathname,'/app/')
  await p.screenshot({path:path.join(out,'a8-site-to-web-lesson-390.png')})
  await fromSite.close()
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),baseline:old.href,build:now.href,siteToLesson:true,results},null,2)+'\n')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
