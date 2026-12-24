const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
test('all 6 editors: interacting with the rendered workspace',async ()=>{
 const {createServer}=await import('vite');
 const folder=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a3/logic';
 await fs.mkdir(folder,{recursive:true});
 const server=await createServer({configFile:false,root:path.resolve(__dirname,'..'),cacheDir:path.resolve(folder,'vite-cache'),esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:0,hmr:false,watch:null},plugins:[{
  name:'spatial-logic-test-fixture', configureServer(vite){vite.middlewares.use('/__logic-qa',(_,response)=>{response.setHeader('Content-Type','text/html; charset=utf-8');response.end('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><div id=root></div><script type=module src="/tests/spatial-logic-fixture.tsx"></script>');});}
 }]});
 let browser;
 try {
  await server.listen();const url='http://127.0.0.1:'+server.httpServer.address().port+'/__logic-qa';
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  for(const [language,locale] of [['ST','ru'],['IL','kk'],['LD','ru'],['FBD','kk'],['SFC','ru'],['GATES','kk']]){
   const page=await browser.newPage({viewport:{width:locale==='ru'?1250:900,height:820},locale:locale==='ru'?'ru-RU':'kk-KZ'});
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   await page.goto(url+'?lang='+locale);const q=s=>page.locator(s);
   await q('[data-logic-language]').waitFor();
   if(language!=='ST'){await q('[data-logic-language]').selectOption(language);await q(language==='GATES'?'[data-logic-blank]':'[data-logic-replace]').click();}
   await q('[data-logic-test-mode]').check();
   if(language==='ST'||language==='IL'){
    const buffer=q('[data-logic-text]');await buffer.fill(language==='ST'?'MOTOR := ;':'NOT SENSOR');
    await q('[data-logic-diagnostics] li').waitFor();
    assert.match(await q('[data-logic-diagnostics] li').innerText(),/1:\d+/);
    await buffer.fill(language==='ST'?'MOTOR := SENSOR;':'LD SENSOR\nST MOTOR');
   }else{
    if(language==='GATES'){
     await q('[data-logic-add-kind]').selectOption('INPUT');await q('[data-logic-add]').click();
     await q('[data-logic-add-kind]').selectOption('OUTPUT');await q('[data-logic-add]').click();
     await q('[data-logic-wire="n1"]').click();await q('[data-logic-port="n2:0"]').click();
    }
    const from=language==='GATES'?'n1':'b',to=language==='GATES'?'n2':'c';
    const node=q('[data-logic-node="'+from+'"] .sl-node-grip'), box=await node.boundingBox();assert(box);
    await page.mouse.move(box.x+box.width/2,box.y+6);await page.mouse.down();await page.mouse.move(box.x+box.width/2+28,box.y+35,{steps:6});await page.mouse.up();
    assert.notEqual((await node.boundingBox()).x,box.x);
    await q('[data-logic-wire="'+from+'"]').click();await q('[data-logic-port="'+to+':0"]').click();
    await q('[data-logic-zoom]').fill('0.9');
    assert.equal(await q('[data-logic-edge]').count(),language==='FBD'||language==='GATES'?1:2);
   }
   await q('[data-logic-step]').click();assert.equal(await q('[data-logic-output="MOTOR"]').textContent(),'0',language);
   await q('[data-logic-input="SENSOR"]').check();
   await q('[data-logic-step]').click();assert.equal(await q('[data-logic-output="MOTOR"]').textContent(),'1',language);
   if(!['ST','IL'].includes(language))assert(await q('.sl-node.sl-live').count()>0);
   await page.screenshot({path:path.join(folder,language+'-'+locale+'.png'),fullPage:true});
   await page.reload();await q('[data-logic-language]').waitFor();assert.equal(await q('[data-logic-language]').inputValue(),language);
   if(language==='ST'||language==='IL')assert.match(await q('[data-logic-text]').inputValue(),/SENSOR/);
   else assert.equal(await q('[data-logic-edge]').count(),language==='FBD'||language==='GATES'?1:2);
   assert.deepEqual(errors,[],language);
   await page.close();
  }
  const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale:'kk-KZ'});
  await phone.goto(url+'?lang=kk');const q=s=>phone.locator(s);
  await q('[data-logic-language]').selectOption('LD');await q('[data-logic-replace]').click();
  const canvas=await q('[data-logic-canvas]').boundingBox();assert(canvas);
  for(const id of ['a','b','c']){const b=await q('[data-logic-node="'+id+'"]').boundingBox();assert(b&&b.x>=canvas.x&&b.x+b.width<=canvas.x+canvas.width,id);}
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await phone.screenshot({path:path.join(folder,'LD-kk-390.png'),fullPage:true});
  await phone.close();
 }finally{await browser?.close();await server.close();}
});

