const assert = require('node:assert/strict')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const baseline = new URL(process.env.BAGYT_A5_BEFORE || 'http://127.0.0.1:46361/')
const after = new URL(process.env.BAGYT_A5_AFTER || 'http://127.0.0.1:46366/')
const web = new URL(process.env.BAGYT_WEB_ORIGIN || 'http://127.0.0.1:46351/app/')
for (const url of [baseline,after,web]) assert.equal(url.hostname,'127.0.0.1')
const out = process.env.BAGYT_EVIDENCE || '.cache/qa-1612-a5/design'
mkdirSync(join(out,'comparison'),{recursive:true})
const locator = '.site-hero .entry a.action'
const key = async control => { await control.focus(); await control.press('Enter') }
const measurements = (page,selectors) => page.evaluate(sels => sels.flatMap(selector => {
  const e=document.querySelector(selector); if (!e) return []
  const r=e.getBoundingClientRect(), s=getComputedStyle(e)
  return [{selector,label:(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,120),
    box:[r.x,r.y,r.width,r.height].map(v=>Math.round(v*10)/10),
    pad:[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft],gap:s.gap,
    font:[s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight],fg:s.color,bg:s.backgroundColor,radius:s.borderRadius}]
}),selectors)
;(async()=>{
 const browser=await chromium.launch(), results=[]
 try{
   for(const [width,height] of [[1440,900],[390,844],[360,800],[320,640]])for(const lang of ['ru','kk']){
    for(const [stage,site] of [['before',baseline],['after',after]]){
     const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',locale:lang==='ru'?'ru-RU':'kk-KZ'})
     try{
      const external=[]
      await context.route(u=>![site.origin,web.origin].includes(u.origin),route=>{external.push(route.request().url());return route.abort()})
      const p=await context.newPage(), prefix=stage+'-'+lang+'-'+width+'x'+height
      const errs=[];p.on('pageerror',e=>errs.push(e.message))
      await p.goto(new URL('?lang='+lang,site).href)
      const title=p.locator('h1');assert.equal(await title.count(),1)
      const preview=p.locator('.site-hero img')
      if (await preview.count()) await preview.evaluate(e=>e.decode())
      else await p.locator('[data-site-demo] input[type=range]').waitFor()
      const primary=p.locator(locator)
      const box=await primary.boundingBox()
      assert(box && box.y+box.height<=height,'First task action must be fully above the fold')
      assert(box.height>=44)
      const expected = stage==='before'?'#home':'#learn/conveyor-motion'
      assert.equal(new URL(await primary.getAttribute('href')).hash,expected)
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
      if(stage==='after')assert.equal(await primary.evaluate(e=>getComputedStyle(e).transitionDuration),'0s')
      await p.screenshot({path:join(out,'comparison',prefix+'-site.png')})
      const siteMeasured=await measurements(p,['.header','.wordmark','.header nav','.languages','.site-hero','.introduction','.site-kicker','h1','.site-lede','.site-hero .entry',locator,'.site-hero .entry .plain-link','.site-hero figure','.site-hero figcaption','.site-product-path'])
      if(stage==='before'){
       await key(primary);await p.locator('.v1-shell').waitFor()
       assert.equal(new URL(p.url()).hash,'#home')
       await p.screenshot({path:join(out,'comparison',prefix+'-web.png')})
       results.push({stage,lang,width,height,hash:expected,siteMeasured})
       continue
      }
      await p.keyboard.press('Tab')
      await key(primary)
      const lesson=p.locator('[data-lesson=conveyor-motion]')
      await lesson.waitFor()
      assert.equal(new URL(p.url()).pathname,web.pathname)
      assert.equal(await lesson.getAttribute('lang'),lang)
      const webMeasured=await measurements(p,['.v1-shell','.bagyt-learning','.bagyt-learning__outline','.bagyt-learning__lesson','.bagyt-learning h1','.lesson-progress','.bagyt-learning__steps','[data-learning-step=practice]','#learning-theory','.lesson-experiment','.lesson-experiment input[type=range]','[data-lesson] form','[data-lesson] form legend','[data-lesson] form input','[data-lesson] form button[type=submit]'])
      await p.screenshot({path:join(out,'comparison',prefix+'-web.png')})
      await key(lesson.locator('[data-learning-step=practice]'))
      const form=lesson.locator('form'), answer=form.getByRole('textbox')
      assert.equal(await p.evaluate(()=>document.activeElement?.tagName),'FORM')
      await answer.fill('5 м')
      await key(form.locator('button[type=submit]'))
      await form.locator('[data-status=incorrect]').waitFor()
      await p.screenshot({path:join(out,'comparison',prefix+'-error.png')})
      const correct=lang==='ru'?'6 м':'600 см'
      await answer.fill(correct)
      await key(form.locator('button[type=submit]'))
      await form.locator('[data-status=correct]').waitFor()
      await p.screenshot({path:join(out,'comparison',prefix+'-success.png')})
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
      if(width===1440){
       await key(lesson.locator('[data-learning-step=project]'))
       await key(lesson.locator('[data-learning-open-studio]'))
       const studio=p.locator('[data-sp-studio]')
       await studio.locator('[data-sp-object=conveyor]').first().waitFor()
       assert.equal(await studio.locator('[data-sp-object=conveyor]').count(),2)
       await p.screenshot({path:join(out,'comparison',prefix+'-studio.png')})
       await key(studio.locator('[data-sp-return-lesson]'))
       await form.locator('[data-status=correct]').waitFor()
       assert.equal(await answer.inputValue(),correct)
       // Handoff pushes entries in Web; return to the first external site via its known URL.
       await p.goto(new URL('?lang='+lang,site).href)
      } else await p.goBack()
      await primary.waitFor()
      assert.equal(new URL(p.url()).searchParams.get('lang'),lang)
      await key(p.locator('.site-hero .entry a[href$="#create/cover"]'))
      await p.locator('[data-cover-play] [data-print-canvas]').waitFor()
      assert.equal(new URL(p.url()).hash,'#create/cover')
      assert.deepEqual(errs,[])
      assert.deepEqual(external,[])
      results.push({stage,lang,width,height,hash:expected,wrongAndCorrect:true,cover:true,siteMeasured,webMeasured})
      console.log(lang,width,'task/answer/return/cover PASS')
     }finally{await context.close()}
    }
   }
 }finally{
  writeFileSync(join(out,'comparison.json'),JSON.stringify({browser:browser.version(),dpr:1,motion:'reduce',results},null,2)+'\n')
  await browser.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
