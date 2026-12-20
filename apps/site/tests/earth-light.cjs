const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict')
const after=new URL(process.env.BAGYT_SITE||'http://127.0.0.1:46388/')
const before=process.env.BAGYT_BEFORE?new URL(process.env.BAGYT_BEFORE):null
assert([after,...(before?[before]:[])].every(u=>u.hostname==='127.0.0.1'))
const dir=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/earth-fix/candidate'
const rgb=value=>(value.match(/\d+(?:\.\d+)?/g)||[]).map(Number)
const clear=value=>{const c=rgb(value);return c.length===4&&c[3]===0}
const luma=value=>{const [r,g,b]=rgb(value);return .2126*r+.7152*g+.0722*b}
const show=async(p,url,lang)=>{
 await p.goto(new URL('?lang='+lang+'#earth',url).href)
 await p.locator('#earth-view [data-earth=motion]').waitFor()
 await p.locator('#earth-view [data-earth-daylight]').waitFor()
}
const sample=page=>page.evaluate(()=>{
 const color=(sel,property='backgroundColor')=>getComputedStyle(document.querySelector(sel))[property]
 return {page:color('.other-paths'),panel:color('#earth-view .be-earth'),scene:color('#earth-view .eg-view'),
 toolbar:color('#earth-view .eg-bar'),canvas:color('#earth-view [data-earth-canvas]'),foreground:color('#earth-view .be-earth','color'),
 select:color('#earth-view .be-earth select'),selectText:color('#earth-view .be-earth select','color')}
})
;(async()=>{
 await fs.mkdir(dir,{recursive:true})
 const results=[]
 for(const fallback of [false,true]){
  const browser=await chromium.launch({args:fallback?['--disable-webgl','--no-sandbox']:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']})
  try{
   const profiles=fallback?[['ru',390,844]]:[['ru',1440,900],['kk',390,844],['ru',320,640]]
   for(const [lang,width,height] of profiles){
    const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<500,isMobile:width<500})
    const q=s=>p.locator(s),prefix=lang+'-'+width+(fallback?'-flat':'')
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(14000)
    if(before&&!fallback){
     await show(p,before,lang);await q('#earth-view [data-earth-globe=webgl2]').waitFor()
     const baseline=await sample(p);assert(luma(baseline.panel)<75&&luma(baseline.scene)<75,JSON.stringify(baseline))
     await q('#earth-view').screenshot({path:path.join(dir,prefix+'-before.png')})
    }
    await show(p,after,lang)
    const mode=fallback?'flat':'webgl2'
    await q('#earth-view [data-earth-globe='+mode+']').waitFor()
    const palette=await sample(p)
    assert(luma(palette.page)>=220,JSON.stringify(palette))
    for(const surface of ['panel','scene','toolbar','canvas'])assert.equal(clear(palette[surface]),true,surface+': '+palette[surface])
    assert(luma(palette.select)>235&&luma(palette.selectText)<90,JSON.stringify(palette))
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
    const daylight=q('#earth-view [data-earth-daylight]')
    const june=Number(await daylight.getAttribute('data-earth-daylight'))
    await q('#earth-view [data-earth-day]').last().press('Enter')
    await p.waitForFunction(j=>Number(document.querySelector('#earth-view [data-earth-daylight]').dataset.earthDaylight)!==j,june)
    const december=Number(await daylight.getAttribute('data-earth-daylight'))
    assert(Math.abs(june-16.3458)<.001&&Math.abs(december-7.6542)<.001,[june,december].join(' → '))
    let cameraChanged=false
    if(!fallback&&width>=500){
     const canvas=q('#earth-view canvas[data-earth-canvas]');await canvas.focus()
     const selected=await canvas.screenshot()
     await canvas.press('ArrowRight')
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
     const moved=await canvas.screenshot()
     cameraChanged=!selected.equals(moved);assert(cameraChanged,'Canvas continues to react to rotation')
    }
    await q('#earth').focus()
    await q('#earth-view').screenshot({path:path.join(dir,prefix+'-model.png')})
    await q('[data-earth-view=photo]').click()
    const img=q('.earth-archive img');await img.evaluate(node=>node.decode())
    assert.match(await img.evaluate(el=>getComputedStyle(el).clipPath),/^circle\(46%/)
    assert.match(await q('.earth-archive a:not([data-earth-original])').getAttribute('href'),/^https:\/\/science\.nasa\.gov\//)
    const imageFile=await img.evaluate(node=>node.currentSrc)
    const decodedOriginal=await q('[data-earth-original]').evaluate(a=>a.href)
    assert.equal(decodedOriginal,imageFile)
    const original=await p.request.get(decodedOriginal)
    assert(original.ok()&&/^image\/jpeg/i.test(original.headers()['content-type']))
    assert.equal(require('node:crypto').createHash('sha256').update(await original.body()).digest('hex'),'abd85fa8a10f016f5bb8fdc154d9f72e41ef11197d95953a7fcfa41bc8c7c810')
    await q('#earth-view').screenshot({path:path.join(dir,prefix+'-archive.png')})
    await q('[data-earth-view=model]').click();await daylight.waitFor()
    assert.equal(Number(await daylight.getAttribute('data-earth-daylight')),december)
    assert.deepEqual(errors,[])
    results.push({lang,width,height,renderer:mode,palette,june,december,cameraChanged,archiveCroppedWithoutReplacingOriginal:true,restoredDecember:true,errors})
    await p.close()
   }
  }finally{await browser.close()}
 }
 await fs.writeFile(path.join(dir,'result.json'),JSON.stringify({site:after.href,before:before?.href,results},null,2))
 console.log(results)
})().catch(e=>{console.error(e);process.exitCode=1})

