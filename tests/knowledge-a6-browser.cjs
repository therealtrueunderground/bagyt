const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const fs=require('node:fs/promises'),path=require('node:path')
const after=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46385/app/')
const before=new URL(process.env.BAGYT_BASELINE||'http://127.0.0.1:46375/app/')
assert([after,before].every(u=>u.hostname==='127.0.0.1'))
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/final/knowledge'
const link=(base,lang,hash)=>new URL('?lang='+lang+hash,base).href
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const rows=[]
 try{
  for(const [lang,w,h] of [['ru',1440,900],['kk',390,844]]){
   const c=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',hasTouch:w<500})
   const p=openHidden(await c.newPage()),errors=[],foreign=[]
   p.setDefaultTimeout(10000)
   p.on('pageerror',err=>errors.push(String(err)))
   p.on('request',r=>{const url=new URL(r.url());if(url.protocol.match(/^https?:$/)&&![before.origin,after.origin].includes(url.origin))foreign.push(url.hostname)})
   const q=s=>p.locator(s),click=s=>q(s).click()
   const capture=async id=>{
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow: '+id)
    await p.screenshot({path:path.join(out,lang+'-'+id+'.png'),animations:'disabled'})
   }
   try{
    await p.goto(link(before,lang,'#home'));await q('[data-create-entry=cover]').waitFor();await capture('01-home-before')
    await p.goto(link(after,lang,'#home'));await q('[data-create-entry=cover]').waitFor();await capture('02-home-after')
    await click('[data-knowledge-index]')
    await q('[data-study-page=index]').waitFor()
    assert.equal(await q('[data-study-section]').count(),4)
    await capture('03-knowledge-index')
    await click('[data-study-path=motion-workshop]')
    await q('[data-study-page=motion-workshop]').waitFor()
    assert.equal(await q('[data-study-stage]').count(),4)
    await capture('04-motion-stages')
    await click('[data-study-action=theory]')
    const practice=q('[data-learning-step=practice]')
    await practice.click()
    const form=q('[data-lesson=conveyor-motion] form'), answer=form.getByRole('textbox')
    await answer.fill('5 м');await form.locator('button[type=submit]').click()
    await form.locator('[data-status=incorrect]').waitFor()
    await answer.fill(lang==='ru'?'6 м':'600 см');await form.locator('button[type=submit]').click()
    await form.locator('[data-status=correct]').waitFor()
    await capture('05-lesson-correct')
    await click('[data-study-back=motion-workshop]')
    if(w>=500){
     await click('[data-study-action=work]')
     await q('[data-sp-studio]').waitFor()
     assert.equal(await q('[data-sp-object]').count(),0)
     await click('[data-sp-panel=library]')
     await click('[data-sp-insert=plane]')
     await click('[data-sp-insert=box]')
     await click('[data-sp-save]')
     await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor()
     await click('[data-studio-menu=help]');await click('[data-studio-command=knowledge]')
     await q('[data-study-page=motion-workshop]').waitFor()
     await click('[data-study-action=review]')
     await q('[data-atlas-node="profession:robot"]').waitFor()
     await capture('06-actual-profession')
     await click('[data-study-back=motion-workshop]')
     await click('[data-study-action=work]')
     await q('[data-sp-object=box]').waitFor()
     assert.equal(await q('[data-sp-object=box]').count(),1)
     await capture('07-reopened-own-project')
     await p.goto(link(after,lang,'#knowledge/reading-cover'))
    }else {
     await p.goto(link(after,lang,'#knowledge/reading-cover'))
    }
    await q('[data-study-page=reading-cover]').waitFor()
    await click('[data-study-action=observe]')
    await p.getByTestId('reading-root').waitFor()
    await p.getByTestId('reading-chapter').selectOption('358')
    await p.getByTestId('reading-bookmark').click()
    assert.equal(await p.getByTestId('reading-bookmark').getAttribute('aria-pressed'),'true')
    await click('[data-study-back=reading-cover]')
    await click('[data-study-action=theory]')
    await q('[data-lesson=reading-evidence]').waitFor()
    await click('[data-study-back=reading-cover]')
    await click('[data-study-action=work]')
    await q('[data-cover-play]').waitFor()
    await click('[data-print-cell="5"]')
    const title=lang==='ru'?'Мой эскиз к главе':'Тарауға арналған нобай'
    await q('[data-cover-title]').fill(title)
    await capture('08-authored-cover')
    await click('[data-cover-save]')
    await q('.app-frame[data-view=print]').waitFor()
    await q('[data-print-workspace]').waitFor().catch(async()=>q('[data-print-cell]').first().waitFor())
    assert.deepEqual(errors,[]);assert.deepEqual(foreign,[])
    rows.push({lang,width:w,errorThenCorrect:true,linkedCareer:w>=500,engineeringSavedAndReopened:w>=500,editionChapterBookmark:359,ownCover:title,errors,foreign})
   }catch(err){await p.screenshot({path:path.join(out,lang+'-failure.png')}).catch(()=>{});throw err}
   finally{await c.close()}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(rows,null,2))
  console.log(rows)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

