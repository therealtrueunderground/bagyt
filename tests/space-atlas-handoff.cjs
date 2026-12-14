// Production Web: ordinary Atlas controls and committed guest documents.
const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const {guest}=require('./lunar-guests.cjs')
const root=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4179')
assert.match(root.href,/^http:\/\/127\.0\.0\.1(?::\d+)?\/$/)

async function run(){
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    for(const [lang,source,topic] of [['ru','earth','phenomenon:space-earth'],['kk','observatory','interest:space']]){
      const ctx=await browser.newContext({viewport:{width:lang==='kk'?390:1440,height:900}})
      const p=await ctx.newPage()
      const errors=[]
      p.on('pageerror',e=>errors.push(e.message))
      const address=new URL(root)
      address.searchParams.set('lang',lang)
      address.searchParams.set('topic',topic)
      address.hash='atlas'
      await p.goto(address.href)
      await p.locator('[data-atlas-node="'+topic+'"]').waitFor()
      await p.locator('[data-atlas-start-flight]').click()
      const origin=p.locator('[data-space-origin="'+source+'"]')
      await origin.waitFor()
      const [saved]=await guest(p)
      assert.equal(JSON.parse(saved.text).extensions['space-lab-v1'].origin,source)
      await origin.locator('button').click()
      await p.locator('[data-atlas-node="'+topic+'"]').waitFor()
      assert.deepEqual(await guest(p),[saved])
      await p.goto(root.href+'?lang='+lang+'#projects')
      await p.locator('[data-project-slot="'+saved.slot+'"]').click()
      await origin.waitFor()
      assert.deepEqual(await guest(p),[saved])
      assert.deepEqual(errors,[])
      console.log({lang,source,revision:saved.revision,returnedAndReopened:true})
      await ctx.close()
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
