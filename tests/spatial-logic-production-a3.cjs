const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const { chromium }=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
test('production Engineering Studio executes six authored programs and activates a virtual drive',{timeout:180000},async()=>{
 const here=new URL(process.env.BAGYT_LOGIC_STUDIO_URL||'http://127.0.0.1:46338/app/');
 assert.equal(here.hostname,'127.0.0.1'); here.hash='learn/conveyor-motion';
 const evidence=process.env.BAGYT_LOGIC_STUDIO_EVIDENCE||'.cache/qa-1612-a3/logic/production';
 await fs.mkdir(evidence,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[];
 try{
  for(const language of ['ST','IL','LD','FBD','SFC','GATES']){
   const page=await browser.newPage({viewport:{width:1440,height:900}});
   const errors=[]; page.on('pageerror',error=>errors.push(error.message));
   const q=s=>page.locator(s), click=s=>q(s).first().click({timeout:8500});
   const selected='[data-sp-object="conveyor"]';
   try{
    await page.goto(here.href);
    await click('[data-learning-step="project"]');await click('[data-learning-open-studio]');
    await q('[data-sp-studio]').waitFor({timeout:12000});
    await click(selected);
    await click('[data-sp-panel="program"]');
    if(language==='ST')await q('[data-logic-text]').fill('MOTOR := START;');
    else {
     await q('[data-logic-language]').selectOption(language);
     await click('[data-logic-replace]');
     if(language==='IL')await q('[data-logic-text]').fill('LD START\nST MOTOR');
     else {
      await click('[data-logic-node="b"] .sl-node-title');
      await q('[data-logic-signal]').fill('START');
     }
    }
    assert.equal(await q('[data-logic-diagnostics] li').count(),0,language);
    await page.screenshot({path:path.join(evidence,language+'-program.png')});
    await click('[data-sp-panel="console"]');
    await click('[data-sp-step]');
    const start=q('[data-sp-signal="START"]');
    const manual=q('[data-sp-manual]').first();
    await start.waitFor();
    if(await start.getAttribute('data-sp-value')==='1')await manual.click();
    await start.and(q('[data-sp-value="0"]')).waitFor();
    await click('[data-sp-step]');
    const motor=q('[data-sp-signal="MOTOR"]');
    if(language!=='SFC') await motor.and(q('[data-sp-value="0"]')).waitFor({timeout:4000});
    else { 
     // SFC legitimately latches after the previous step with the example switch ON.
     await click('[data-sp-stop]');await click('[data-sp-object="switch"]');
     const enabled=q('[data-sp-field="enabled"]');if(await enabled.isChecked())await enabled.uncheck();
     await click(selected);await click('[data-sp-step]');
     await motor.and(q('[data-sp-value="0"]')).waitFor({timeout:4000});
    }
    await page.screenshot({path:path.join(evidence,language+'-motor-off.png')});
    if(await start.getAttribute('data-sp-value')==='0')await manual.click();
    for(let i=0;i<8;i++)await click('[data-sp-step]');
    await start.and(q('[data-sp-value="1"]')).waitFor({timeout:4000});
    await motor.and(q('[data-sp-value="1"]')).waitFor({timeout:4000});
    const speed=Number((await q('[data-sp-live-speed]').first().textContent()).trim().replace(',','.'));
    assert(speed>0,language+': '+speed);
    const active=await q('[data-sp-live-active]').first().textContent();
    assert.equal(active,'1',language);
    assert.deepEqual(errors,[],language);
    await page.screenshot({path:path.join(evidence,language+'-motor-on.png')});
    results.push({language,motorOff:0,motorOn:1,speed,active});
   }catch(error){
    await page.screenshot({path:path.join(evidence,language+'-failure.png')}).catch(()=>{});
    throw new Error(language+': '+error.message,{cause:error});
   }finally{await page.close();}
  }
 }finally{await browser.close();await fs.writeFile(path.join(evidence,'results.json'),JSON.stringify(results,null,2)+'\n');}
});

