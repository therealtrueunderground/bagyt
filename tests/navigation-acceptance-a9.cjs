const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path')
const { chromium }=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46443/app/')
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a9/navigation'
const content={
 home:'[data-home-trial=sorting]',atlas:'.v1-atlas',learn:'a[href^="#learn/"]',
 workshop:'[data-home-start], [data-workshop], .v1-workshop',
 projects:'.vp-import-tools',path:'.v1-path, [data-path]'
}
const sections=['home','atlas','learn','workshop','projects','path']
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const all=[]
 try{
  for(const lang of ['ru','kk'])for(const width of [1440,320]){
   const c=await browser.newContext({viewport:{width,height:width>400?900:740},hasTouch:width<600,reducedMotion:'reduce'})
   const p=await c.newPage(),q=s=>p.locator(s)
   p.setDefaultTimeout(8500)
   const errors=[],foreign=[]
   p.on('pageerror',e=>errors.push(e.message))
   await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin)return r.continue();foreign.push(u.origin);return r.abort()})
   const current=id=>q('.v1-shell[data-section='+id+']')
   const home=()=>p.goto(new URL('?lang='+lang,base).href)
   // On a wide screen a section moves between the bar and the menu; the page shows it in one of the two.
   // The wide bar has no separate Home button: the name of the site leads there.
   const dest=id=>q(id==='home'&&width>600?'.v1-brand:visible':'nav.v1-nav button[data-section='+id+']:visible')
   const open=async id=>{
    if(!await dest(id).count()){await q('[data-v1-more]').press('Enter');await dest(id).first().waitFor()}
    assert.equal(await dest(id).count(),1,'same destination must not be shown twice')
    await dest(id).press('Enter')
    await current(id).waitFor()
    await q('main h1:visible').first().waitFor()
    assert((await q('main h1:visible').first().innerText()).trim().length>2)
    if(!['workshop','path'].includes(id))await q('main '+content[id]).first().waitFor({state:'attached'})
    if(id==='path')assert.match(await q('main h1:visible').first().innerText(),/мой путь|менің жолым/i)
    assert.equal(await p.locator('html').getAttribute('lang'),lang)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    return p.url()
   }
   try{
    await home()
    const seen={}
    for(const id of sections)seen[id]=await open(id)
    await open('atlas')
    const space=q('[data-atlas-open="interest:space"]:visible')
    await space.first().press('Enter')
    await q('[data-atlas-node="interest:space"]:visible').first().waitFor()
    await p.screenshot({path:path.join(out,lang+'-'+width+'-atlas-space.png'),animations:'disabled'})
    await home()
    await q('.v1-find').press('Enter')
    await p.getByRole('searchbox').fill(lang==='ru'?'луна':'ай фазалары')
    const search=q('dialog.v1-search[open]')
    if(!await search.getByRole('button',{name:/сравнить фазы луны|ай фазаларын салыстыру/i}).isVisible()){
      await p.getByRole('searchbox').fill(lang==='ru'?'луна':'ай фазаларын салыстыру')
    }
    await search.getByRole('button',{name:/сравнить фазы луны|ай фазаларын салыстыру/i}).press('Enter')
    await q('[data-atlas-node="interest:space"]:visible').first().waitFor()
    await p.goBack();await current('home').waitFor()
    await p.goForward();await q('[data-atlas-node="interest:space"]:visible').first().waitFor()
    assert.deepEqual(errors,[]);assert.deepEqual(foreign,[])
    all.push({lang,width,seen,spaceViaAtlasAndSearch:true,historyWorking:true})
   }catch(e){await p.screenshot({path:path.join(out,lang+'-'+width+'-failure.png')}).catch(()=>{});throw e}
   finally{await c.close()}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:browser.version(),build:base.href,all},null,2))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
