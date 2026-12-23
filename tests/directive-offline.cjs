const openHidden=require('./lesson-steps.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const http=require('node:http')
const root=path.resolve(process.env.BAGYT_PROD_DIR||'.cache/launch/web-4179')
const proof=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/directive-qa')
const ext={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.jpg':'image/jpeg','.webm':'video/webm','.mp4':'video/mp4'}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),f=u.pathname==='/'?'index.html':u.pathname.slice(1)
 if(!/^(assets\/)?[\w.-]+$/.test(f)||!fs.existsSync(path.join(root,f))){res.statusCode=404;return res.end()}
 res.setHeader('Content-Type',ext[path.extname(f)]||'application/octet-stream')
 fs.createReadStream(path.join(root,f)).pipe(res)
})
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const origin='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']})
 try {
 const ctx=await browser.newContext({viewport:{width:1440,height:900}})
 const page=openHidden(await ctx.newPage());page.setDefaultTimeout(15000)
 await page.goto(origin+'/?lang=ru#learn/station-scale')
 const input=p=>p.locator('.bagyt-learning input[type=text]')
 await input(page).fill('0,48 м²')
 await page.goto(origin+'/?lang=ru#learn/reading')
 const chapter=p=>p.getByTestId('reading-chapter')
 await chapter(page).selectOption('359')
 const article=p=>p.getByTestId('reading-text')
 await article(page).waitFor({state:'visible'})
 const after=await article(page).innerText()
 assert.ok(after.length>200)
 await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),{},{timeout:15000})
 await page.waitForTimeout(500)
 const closed=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await closed
 await page.close()
 const next=openHidden(await ctx.newPage())
 const outcome=await next.goto(origin+'/?lang=ru#learn/reading',{waitUntil:'domcontentloaded'})
 assert.equal(outcome.fromServiceWorker(),true)
 await next.waitForFunction(()=>document.querySelector('[data-testid="reading-chapter"]')?.value==='359')
 assert.equal(await article(next).innerText(),after)
 const uncached=await next.evaluate(async()=>{try{await fetch('/index.html?not-cached=617',{cache:'no-store'});return false}catch{return true}})
 assert.equal(uncached,true)
 await next.goto(origin+'/?lang=ru#learn/station-scale')
 await input(next).waitFor()
 assert.equal(await input(next).inputValue(),'0,48 м²')
 fs.mkdirSync(proof,{recursive:true})
 const summary={result:'PASS',browser:browser.version(),serverStopped:true,servedByWorker:true,chapter:360,positionPreserved:true,learningDraftPreserved:true,uncachedNetworkFails:true}
 fs.writeFileSync(path.join(proof,'offline-cold.json'),JSON.stringify(summary,null,2)+'\n')
 console.log(JSON.stringify(summary))
 }finally{await browser.close();if(server.listening)server.close()}
}
run().catch(e=>{console.error(e);if(server.listening)server.close();process.exitCode=1})
