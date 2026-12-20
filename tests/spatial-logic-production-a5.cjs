const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {test}=require('node:test');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const studio=new URL(process.env.BAGYT_LOGIC_STUDIO_URL||'http://127.0.0.1:46353/app/');
assert.equal(studio.hostname,'127.0.0.1');
studio.hash='learn/conveyor-motion';
const out=process.env.BAGYT_LOGIC_STUDIO_EVIDENCE||'.cache/qa-1612-a5/logic/production';
const text={
 ST:'M_HOLD := (START OR M_HOLD) AND NOT BACK;\nMOTOR := M_HOLD;\nLAMP := SENSOR;',
 IL:'LD START\nANDN BACK\nST MOTOR\nNOT\nST LAMP',
};
const graphs={
 LD:{nodes:[['TRUE'],['CONTACT','START'],['NC','BACK'],['AND'],['OUTPUT','MOTOR']],edges:[[1,2,0],[1,3,0],[2,4,0],[3,4,1],[4,5,0]]},
 FBD:{nodes:[['INPUT','START'],['INPUT','BACK'],['SR'],['OUTPUT','MOTOR']],edges:[[1,3,0],[2,3,1],[3,4,0]]},
 SFC:{nodes:[['INITIAL'],['TRANSITION','START'],['STEP','MOTOR'],['TRANSITION','BACK']],edges:[[1,2,0],[2,3,0],[3,4,0],[4,1,0]]},
 GATES:{nodes:[['INPUT','START'],['INPUT','BACK'],['XOR'],['OUTPUT','MOTOR']],edges:[[1,3,0],[2,3,1],[3,4,0]]},
};
test('Studio users author six distinct control routes and restore the program', {timeout:240000},async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const summary=[];await fs.mkdir(out,{recursive:true});
 try{
  for(const language of ['ST','IL','LD','FBD','SFC','GATES']){
   const page=await browser.newPage({viewport:{width:1440,height:900}});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   const q=s=>page.locator(s),click=(s,options)=>q(s).first().click({timeout:9000,...options}), select=(s,v)=>q(s).selectOption(v);
   const pane=s=>click('[data-sp-panel="'+s+'"]');
   const shot=tag=>page.screenshot({path:path.join(out,language+'-'+tag+'.png')});
   const wire=async(a,b,to)=>{await click('[data-logic-wire="n'+a+'"]');await click('[data-logic-port="n'+b+':'+to+'"]');};
   const bit=async(name,value)=>q('[data-sp-signal="'+name+'"][data-sp-value="'+Number(value)+'"]').waitFor({timeout:5000});
   const step=async(n=1)=>{for(let i=0;i<n;i++)await click('[data-sp-step]');};
   const togg=async(i)=>{await q('[data-sp-manual]').nth(i).click();await step(2);};
   const expect=async(value,label)=>{await bit('MOTOR',value);summary.push({language,label,motor:Number(value),speed:await q('[data-sp-live-speed]').first().textContent()});};
   try{
    await page.goto(studio.href);
    await click('[data-learning-step="project"]');await click('[data-learning-open-studio]');
    await q('[data-sp-studio]').waitFor();
    await click('[data-sp-object="switch"]');const enabled=q('[data-sp-field="enabled"]');if(await enabled.isChecked())await enabled.uncheck();
    await click('[data-sp-object="conveyor"]');
    await pane('program');await click('[data-logic-expand]');
    await q('dialog.sl-dialog[open] [data-logic-expanded="true"]').waitFor();
    if(language==='ST'||language==='IL'){
     if(language==='IL'){await select('[data-logic-language]','IL');await click('[data-logic-blank]');}
     const code=q('[data-logic-text]'),bad=language==='ST'?'TEMP := FALSE;\nMOTOR := @;':'LD START\nNOT START';
     const offset=language==='ST'?bad.indexOf('@'):bad.lastIndexOf('START');
     await code.fill(bad);
     const diag=q('[data-logic-diagnostics] li button:not([data-sp-study-open])');
     await diag.waitFor();assert.match(await diag.textContent(),language==='ST'?/2:10/:/2:5/);
     await diag.click();assert.equal(await code.evaluate(e=>e.selectionStart),offset);
     await code.fill(language==='ST'?'MOTOR := TR':'LD ST');
     assert(await q('.sl-lines').textContent());assert((await q('.sl-token').allTextContents()).includes(language==='ST'?':=':'LD'));
     await code.press('End');await code.press('Control+Space');
     await q('.sl-toolbar button').getByText(language==='ST'?'TRUE':'START',{exact:true}).click();
     assert.equal(await code.inputValue(),language==='ST'?'MOTOR := TRUE':'LD START');
     await shot('text-editor');
     await code.fill(text[language]);await click('[data-logic-undo]');
     assert.notEqual(await q('[data-logic-text]').inputValue(),text[language]);await click('[data-logic-redo]');assert.equal(await q('[data-logic-text]').inputValue(),text[language]);
    }else{
     await select('[data-logic-language]',language);await click('[data-logic-blank]');
     const graph=graphs[language];
     for(const [kind,name] of graph.nodes){
      await select('[data-logic-add-kind]',kind);await click('[data-logic-add]');
      if(name)await q('[data-logic-signal]').fill(name);
     }
     await click('[data-logic-fit]');
     for(const [a,b,to] of graph.edges)await wire(a,b,to);
     if(language==='FBD'){
      await click('.sl-connections summary');await click('[data-logic-edge-remove="1"]');
      assert(await q('[data-logic-diagnostics] li').count()>0);
      await click('[data-logic-expand]');await click('[data-sp-step]');assert.equal(await q('[data-sp-studio]').getAttribute('data-sp-run'),'stopped');
      await click('[data-logic-expand]');
      await click('[data-logic-undo]');assert.equal(await q('[data-logic-diagnostics] li').count(),0);
      await click('[data-logic-redo]');assert(await q('[data-logic-diagnostics] li').count()>0);
      await wire(2,3,1);
     }
     if(language==='GATES'){
      await click('[data-logic-node="n3"] .sl-node-title');
      assert.deepEqual(await q('[data-logic-truth] tbody tr').allTextContents(),['000','011','101','110']);
      for(const i of [1,2,4])await click('[data-logic-node="n'+i+'"] .sl-node-title',{modifiers:['Shift']});
      await q('[data-logic-group-name]').fill('Разветвитель');await click('[data-logic-group]');assert.equal(await q('[data-logic-group-id]').count(),1);
      const grip=q('[data-logic-node="n1"] .sl-node-grip'), prior=await grip.boundingBox(), neighbor=await q('[data-logic-node="n2"]').boundingBox();
      assert(prior&&neighbor);const startX=prior.x+prior.width/2,startY=prior.y+6;
      await page.mouse.move(startX,startY);await page.mouse.down();await page.mouse.move(startX+26,startY+17,{steps:7});await page.mouse.up();
      assert(await q('[data-logic-node="n2"]').evaluate(el=>el.getBoundingClientRect().left)>neighbor.x+18);
      await click('[data-component-shelf=logic] [data-component-shelf-open]');await q('[data-component-title]').fill('Виртуальный XOR');
      await click('[data-component-publish-local]');
      const saved=q('[data-component-shelf=logic] li[data-component-state=ready]').filter({hasText:'Виртуальный XOR'});
      await saved.locator(':scope > button').waitFor();
      await click('[data-logic-example]');await click('[data-logic-blank]');
      await saved.locator(':scope > button').click();await saved.locator('[data-component-insert]').click();await click('[data-logic-fit]');
      assert.equal(await q('[data-logic-node]').count(),4);assert.equal(await q('[data-logic-group-id]').count(),1);
     }
    }
    assert.equal(await q('[data-logic-diagnostics] li').count(),0,language);await shot('program');
    await page.keyboard.press('Escape');await q('[data-logic-expanded="false"]').waitFor();
    await pane('console');await step(2);await expect(false,'initial');
    await togg(0);await bit('START',true);await expect(true,'start');
    if(language==='GATES'){
     await togg(1);await bit('BACK',true);await expect(false,'both');
     await togg(1);await expect(true,'start-only');
     await togg(0);await expect(false,'neither');
    }else{
     await togg(0);await bit('START',false);
     const latched=['ST','FBD','SFC'].includes(language);await expect(latched,'release');
     if(language==='ST'){
      await click('[data-sp-play]');
      await q('[data-sp-signal="SENSOR"][data-sp-value="1"]').waitFor({timeout:17000});
      await bit('LAMP',true);await click('[data-sp-pause]');await shot('physical-sensor');
      summary.push({language,label:'dynamic box through optical zone -> SENSOR -> LAMP',sensor:1,lamp:1});
     }
     if(latched){await togg(1);await bit('BACK',true);await expect(false,'reset');}
    }
    await click('[data-sp-play]');await click('[data-sp-pause]');assert.equal(await q('[data-sp-studio]').getAttribute('data-sp-run'),'paused');
    await pane('program');await q('[data-logic-scan]').waitFor();await click('[data-logic-scan] summary');await shot('trace');
    await click('[data-sp-stop]');
    await click('[data-sp-save]');
    await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor({timeout:6000});
    const persistedURL=page.url();await page.reload();await q('[data-sp-studio]').waitFor();
    if(await q('[data-sp-panel="program"]').getAttribute('aria-expanded')!=='true')await pane('program');
    if(text[language])assert.equal(await q('[data-logic-text]').inputValue(),text[language]);
    else assert.equal(await q('[data-logic-edge]').count(),graphs[language].edges.length);
    if(language==='GATES'){
     assert.equal(await q('[data-logic-group-id]').count(),1);
     await click('[data-component-shelf=logic] [data-component-shelf-open]');
     const recovered=q('[data-component-shelf=logic] li[data-component-state=ready]').filter({hasText:'Виртуальный XOR'});
     await recovered.locator(':scope > button').waitFor();assert.equal(await recovered.count(),1);
    }
    assert.deepEqual(errors,[],persistedURL);await shot('reopened');
   }catch(e){await shot('failure').catch(()=>{});throw new Error(language+': '+e.message,{cause:e});}
   finally{await page.close();}
  }
 }finally{await browser.close();await fs.writeFile(path.join(out,'results.json'),JSON.stringify(summary,null,2)+'\n');}
});

test('actual editor displays seven truth tables and illustrates TON, CTU and DFF scans',{timeout:120000},async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:900}}), report={}, errors=[];
 page.on('pageerror',e=>errors.push(e.message));await fs.mkdir(out,{recursive:true});
 const q=s=>page.locator(s),click=s=>q(s).first().click({timeout:8500}), select=(s,v)=>q(s).selectOption(v);
 const add=async(kind,name)=>{await select('[data-logic-add-kind]',kind);await click('[data-logic-add]');if(name)await q('[data-logic-signal]').fill(name);};
 const blank=async()=>{await click('[data-logic-example]');await click('[data-logic-blank]');};
 const connect=async(a,b,port)=>{await click('[data-logic-wire="n'+a+'"]');await click('[data-logic-port="n'+b+':'+port+'"]');};
 const input=(name,on)=>q('[data-logic-input="'+name+'"]').setChecked(on);
 const scan=async(expected)=>{await click('[data-logic-step]');assert.equal(await q('[data-logic-output="MOTOR"]').textContent(),String(expected));};
 try{
  await page.goto(studio.href);
  await click('[data-learning-step="project"]');await click('[data-learning-open-studio]');
  await click('[data-sp-panel="program"]');await click('[data-logic-expand]');
  await select('[data-logic-language]','GATES');await click('[data-logic-blank]');
  const logicCanvas=q('[data-logic-canvas]'), plane=logicCanvas.locator('.sl-plane');
  const beforeView=await plane.evaluate(e=>getComputedStyle(e).transform);
  await logicCanvas.press('ArrowRight');
  const panned=await plane.evaluate(e=>getComputedStyle(e).transform);assert.notEqual(panned,beforeView);
  await q('[data-logic-zoom]').press('End');assert.equal(await q('[data-logic-zoom]').inputValue(),'2');
  const zoomed=await plane.evaluate(e=>getComputedStyle(e).transform);assert.notEqual(zoomed,panned);
  await click('[data-logic-fit]');
  report.viewport={initial:beforeView,panned,zoomed};
  const tables={AND:'0001',OR:'0111',NOT:'10',NAND:'1110',NOR:'1000',XOR:'0110',XNOR:'1001'};
  for(const [kind,values] of Object.entries(tables)){
   await add(kind);const results=(await q('[data-logic-truth] tbody tr td:last-child').allTextContents()).join('');
   assert.equal(results,values,kind);report[kind]=results;await click('[data-logic-remove]');
  }
  for(const kind of ['TON','CTU','DFF']){
   await blank();await add('INPUT','START');await add('INPUT','BACK');await add(kind);await add('OUTPUT','MOTOR');
   await click('[data-logic-fit]');
   await connect(1,3,0);if(kind!=='TON')await connect(2,3,1);await connect(3,4,0);
   assert.equal(await q('[data-logic-diagnostics] li').count(),0);
   if(!(await q('[data-logic-test-mode]').isChecked()))await q('[data-logic-test-mode]').check();
   await input('START',false);await input('BACK',false);
   const result=[];const tick=async(expected)=>{await scan(expected);result.push(expected);};
   await tick(0);
   if(kind==='TON'){
    await input('START',true);await tick(0);await tick(1);const count=await q('.sl-units').filter({hasText:/^Такт виртуальной сцены/}).textContent();assert.match(count,/0,0167 s/);
    await input('START',false);await tick(0);
   }else if(kind==='CTU'){
    await input('START',true);await tick(0);await tick(0);await input('START',false);await tick(0);
    await input('START',true);await tick(1);await input('BACK',true);await tick(0);
   }else{
    await input('START',true);await tick(0);await input('BACK',true);await tick(0);await tick(1);
    await input('START',false);await tick(1);await input('BACK',false);await tick(1);
    await input('BACK',true);await tick(1);await tick(0);
   }
   report[kind]=result;
   await page.screenshot({path:path.join(out,'sandbox-'+kind+'.png')});
  }
  await blank();await add('NOT');await add('NOT');await add('OUTPUT','MOTOR');await click('[data-logic-fit]');
  await connect(1,2,0);await connect(2,1,0);await connect(2,3,0);
  const diagnostics=q('[data-logic-diagnostics] li');
  assert.match(await diagnostics.first().textContent(),/цикл/i);
  // An invalid graph is not executable even when all mandatory ports are wired.
  assert.equal(await q('[data-logic-step]').isDisabled(),true);
  await click('[data-logic-undo]');
  assert(await diagnostics.count()>=2);
  report.rejected={combinationalCycle:true,unconnectedRequiredInput:true,stepDisabled:true};
  await page.screenshot({path:path.join(out,'sandbox-rejected-cycle.png')});
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'editor-state-tests.json'),JSON.stringify(report,null,2)+'\n');
 }catch(e){await page.screenshot({path:path.join(out,'editor-state-failure.png')}).catch(()=>{});throw e;}
 finally{await browser.close();}
});
