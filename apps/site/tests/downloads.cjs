// Opt-in QA of the empty release registry; build Site + Web with scripts/launch.mjs demo.
// Synthetic user agents exercise recommendations, not native platform support.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
function origin(name,fallback){
  const url=new URL(process.env[name]||'http://127.0.0.1:'+fallback)
  assert.match(url.href,/^http:\/\/127\.0\.0\.1:\d+\/$/)
  return url.origin
}
const site=origin('BAGYT_SITE_ORIGIN',4180),web=origin('BAGYT_WEB_ORIGIN',4179)
assert.notEqual(site,web)
const shots=process.env.BAGYT_SITE_SHOTS
const desktop=['linux','windows','macos'],mobile=['android','ios']
const cases=[
  ['linux','ru',1280,'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36'],
  ['android','kk',320,'Mozilla/5.0 (Linux; Android 16; Mobile) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36'],
  ['ios','ru',360,'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'],
  ['macos','kk',1024,'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15'],
  ['windows','ru',1280,'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36'],
  ['unknown','kk',360,'QA browser without OS hints']
]
async function check(browser,[os,lang,width,userAgent]){
  const ctx=await browser.newContext({userAgent,viewport:{width,height:820},hasTouch:width<500,isMobile:width<500,acceptDownloads:false})
  const issues=[]
  await ctx.route(u=>![site,web].includes(u.origin)&&!['blob:','data:'].includes(u.protocol),route=>{
    issues.push('unexpected origin '+new URL(route.request().url()).origin);return route.abort()
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>issues.push(e.message))
  page.on('download',()=>issues.push('unexpected download'))
  page.on('response',r=>{if(r.status()>=400)issues.push(r.url())})
  const q=s=>page.locator(s)
  const platform=q('[data-download-platform]')
  const cta=q('[data-download-product=web] a')
  async function validate(selected,locale){
    assert.equal(await platform.inputValue(),selected)
    assert.equal(await q('[data-download-recommendation]').getAttribute('data-detected'),os)
    const expected=[...(desktop.includes(selected)?[selected]:desktop),...(mobile.includes(selected)?[selected]:mobile)]
    const targets=await q('[data-download-target]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.downloadTarget,n.dataset.releaseStatus]))
    assert.deepEqual(targets.sort(),expected.map(k=>[k,'unavailable']).sort())
    assert.equal(await q('.availability .path').count(),3)
    assert.equal(await q('.availability .path a').count(),1)
    assert.equal(await q('[download],.availability a:is([href="#"],[href=""]),.availability [role=button],.availability button').count(),0)
    assert.equal(await cta.getAttribute('href'),web+'/?lang='+locale+'#home')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth))
  }
  try{
    const response=await page.goto(site+'/downloads/?lang='+lang)
    assert.equal(response.status(),200)
    await platform.waitFor()
    await validate(os==='unknown'?'all':os,lang)
    if(shots)await page.screenshot({path:join(shots,os+'-'+lang+'.png'),fullPage:true})
    for(const key of ['all',...desktop,...mobile]){
      await platform.selectOption(key)
      await validate(key,lang)
    }
    const next=lang==='ru'?'kk':'ru'
    await q('.languages button[lang='+next+']').click()
    await q('html[lang='+next+'] main h1').waitFor()
    await validate('ios',next)
    await cta.click()
    await q('.v1-shell[data-platform=web][lang='+next+']').waitFor()
    assert.equal(new URL(page.url()).origin,web)
    assert.deepEqual(issues,[])
    console.log({os,lang,width,nativeDownloads:0,actualWeb:next})
  }catch(error){
    if(shots)await page.screenshot({path:join(shots,os+'-failure.png'),fullPage:true}).catch(()=>{})
    throw error
  }finally{await ctx.close()}
}
;(async()=>{
  if(shots)mkdirSync(shots,{recursive:true})
  const browser=await chromium.launch()
  try{for(const item of cases)await check(browser,item)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
