// On a slow phone the page is on screen before the last project has been read. A press made in that moment must not get lost.
const openHidden=require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:47440/app/');
assert.equal(base.hostname,'127.0.0.1');
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const lang of ['ru','kk'])for(const [hash,button,arrived] of [
   ['knowledge/source-trace','[data-knowledge-jump]','[data-practice=source-trace]'],
   ['learn/conveyor-motion','[data-learning-open-studio]','[data-sp-studio]'],
   ['learn/moon-phases','[data-learning-open-studio]','[data-astronomy-workspace],[data-testid=astronomy-workspace]'],
  ]){
   const context=await browser.newContext({viewport:{width:1280,height:850},serviceWorkers:'block',reducedMotion:'reduce'}),errors=[];
   // The disk answers a second and a half later; everything else is real.
   await context.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(...args){
     const request=open.apply(this,args),late=handler=>event=>setTimeout(()=>handler.call(request,event),1500);
     const listen=request.addEventListener.bind(request);
     Object.defineProperty(request,'onsuccess',{set:handler=>handler&&listen('success',late(handler))});
     request.addEventListener=(type,handler,options)=>listen(type,type==='success'?late(handler):handler,options);
     return request;
    };
   });
   const p=openHidden(await context.newPage());p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(new URL('?lang='+lang+'#'+hash,base).href);
   await p.locator(button).first().click();
   await p.locator(arrived).first().waitFor();
   assert.deepEqual(errors,[]);await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
