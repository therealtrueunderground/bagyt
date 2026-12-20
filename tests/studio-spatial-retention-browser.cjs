// No monkeypatches: compare retained DOM and actual document listeners after
// the same saved Engineering work is closed, not while Studio is rendering.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const app=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE);
assert.equal(app.origin,'http://127.0.0.1:'+app.port);
assert.equal(app.pathname,'/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const baseline=process.argv.includes('--baseline');
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:1366,height:850},reducedMotion:'reduce',serviceWorkers:'block'});
 const p=await context.newPage(),q=s=>p.locator(s);
 p.setDefaultTimeout(12000);
 const result={build:app.href,browser:browser.version(),noJavaScriptInstrumentation:true,samples:[],errors:[]};
 p.on('pageerror',error=>result.errors.push(error.message));
 const cdp=await context.newCDPSession(p);
 await cdp.send('Performance.enable');
 const studio=q('[data-sp-studio]'),hub=q('.studio-hub'),open=q('[data-hub-action=engineering-empty]');
 async function sample(label){
  const {result:{objectId}}=await cdp.send('Runtime.evaluate',{expression:'document',objectGroup:'studio-retention',returnByValue:false});
  assert(objectId);
  let capturedKeys;
  try{
   const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId});
   capturedKeys=listeners.filter(l=>l.type==='keydown'&&l.useCapture).map(l=>({script:l.scriptId,line:l.lineNumber}));
  }finally{await cdp.send('Runtime.releaseObjectGroup',{objectGroup:'studio-retention'});}
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await cdp.send('HeapProfiler.collectGarbage');
  const stats=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics
   .filter(m=>['Nodes','JSEventListeners','JSHeapUsedSize'].includes(m.name)).map(m=>[m.name,m.value]));
  const {nodes,jsEventListeners}=await cdp.send('Memory.getDOMCounters');
  const attached=await p.evaluate(()=>document.querySelectorAll('*').length);
  const item={label,documentCaptureKeydown:capturedKeys,attached,...stats,cdpNodes:nodes,cdpListeners:jsEventListeners};
  result.samples.push(item);
  return item;
 }
 async function close(){
  await q('[data-studio-menu=file]').click();await q('[data-studio-command=close]').press('Enter');
  await studio.waitFor({state:'detached'});await hub.waitFor();
 }
 try{
  await p.goto(new URL('?lang=ru#studio',app).href);await hub.waitFor();
  await sample('first-hub');
  await open.press('Enter');await studio.waitFor();await q('.sp-graphics canvas').waitFor();
  await q('[data-sp-add]').click();await q('[data-sp-insert=box]').click();
  const x=q('[data-sp-field=positionX]');await x.fill('3');await x.press('Enter');
  await q('[data-sp-save]').press('Enter');await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();
  const original=p.url();
  await close();
  const warm=await sample('warm');
  const recent=q('[data-hub-recent]').getByText('Инженерная сцена',{exact:true});
  for(let i=1;i<=(baseline?4:20);i++){
   await recent.click();await studio.waitFor();await q('.sp-graphics canvas').waitFor();
   assert.equal(p.url(),original);
   const box=q('[data-sp-object=box]');
   await box.waitFor();
   await box.press('Enter');assert.equal(await x.inputValue(),'3');
   await close();
   await sample('close-'+i);
  }
  await p.waitForTimeout(5500);
  const idle=await sample('closed-idle');
  assert.deepEqual(result.errors,[]);
  assert.equal(idle.attached,warm.attached);
  if(baseline){
   assert(idle.documentCaptureKeydown.length-warm.documentCaptureKeydown.length>=4,
    'the old real document listeners did not accumulate');
   assert(idle.cdpNodes-warm.cdpNodes>1000);
  }else{
   assert.deepEqual(idle.documentCaptureKeydown,warm.documentCaptureKeydown,'closed Studio kept capture listeners on document');
   // Check the progression, not a zero heap-diff claim: the open and close
   // creates transient React work and browser- or driver-side allocations.
   assert(idle.cdpNodes-warm.cdpNodes<450,JSON.stringify({warm,idle}));
   assert(idle.cdpListeners-warm.cdpListeners<65,JSON.stringify({warm,idle}));
  }
  result.passed=true;
 }catch(error){result.error=String(error);await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw error;}
 finally{
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');
  const a=result.samples.find(x=>x.label==='warm'),b=result.samples.at(-1);
  console.log(JSON.stringify({passed:result.passed,deltaNodes:a&&b.cdpNodes-a.cdpNodes,
   deltaListeners:a&&b.cdpListeners-a.cdpListeners,documentCaptureKeydown:[a?.documentCaptureKeydown.length,b?.documentCaptureKeydown.length]}));
  await context.close();await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
