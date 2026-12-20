const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const root=new URL(process.env.BAGYT_LOGIC_URL||'http://127.0.0.1:46356/app/');
assert.equal(root.hostname,'127.0.0.1');
const out=process.env.BAGYT_LOGIC_EVIDENCE||'.cache/qa-1612-a6/logic';
const contextual=async(page)=>{
 const q=s=>page.locator(s), click=(s,opts)=>q(s).first().click({timeout:8000,...opts});
 const pane=async(name)=>{const s='[data-sp-panel="'+name+'"]';if(await q(s).getAttribute('aria-expanded')!=='true')await click(s);};
 const num=(name,value)=>q('[data-sp-field="'+name+'"]').fill(value);
 const shot=name=>page.screenshot({path:path.join(out,name+'.png')});
 const create=async()=>{
  await page.goto(new URL('#studio',root).href);
  await click('[data-hub-action="engineering"]');
  await q('[data-sp-studio]').waitFor();
  assert.equal(await q('[data-sp-object]').count(),0);
 };
 const addObject=async(kind,code,signal)=>{
  await pane('library');await click('[data-sp-insert="'+kind+'"]');
  await click('[data-sp-object="'+kind+'"]');
  const f=q('[data-sp-field="'+code+'"]');
  await f.fill(signal);await f.press('Enter');
  assert.equal(await f.inputValue(),signal);
  return q('[data-sp-object="'+kind+'"]').first().getAttribute('data-id');
 };
 const editor=async lang=>{
  await pane('program');
  await click('[data-logic-expand]');
  if(await q('[data-logic-language]').inputValue()!==lang)await q('[data-logic-language]').selectOption(lang);
  else await click('[data-logic-example]');
  await click('[data-logic-blank]');
 };
 const add=async(kind,label,signal)=>{
  await q('[data-logic-add-kind]').selectOption(kind);await click('[data-logic-add]');
  await q('[data-logic-label]').fill(label);
  if(signal)await q('[data-logic-signal]').fill(signal);
 };
 const connect=async(a,b,v)=>{
  const from=q('[data-logic-wire="n'+a+'"]'),to=q('[data-logic-port="n'+b+':'+v+'"]');
  await from.focus();await from.press('Enter');await to.focus();await to.press('Enter');
 };
 const leave=async()=>{await page.keyboard.press('Escape');await q('[data-logic-expanded="false"]').waitFor();};
 return {q,click,pane,num,shot,create,addObject,editor,add,connect,leave};
};
test('A6 neutral scene: keyboard-authored titled SFC, unbound signal warning and two real indicator states',{timeout:90000},async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await b.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const {q,click,pane,shot,create,addObject,editor,add,connect,leave}=await contextual(page);
 try{
  await create();
  const start=await addObject('switch','input','ARM'), stop=await addObject('button','input','CLEAR');await addObject('indicator','output','GLOW');
  assert.equal(await q('[data-sp-object="conveyor"]').count(),0);
  await editor('SFC');
  await add('INITIAL','Ожидание');await add('TRANSITION','Разрешение','FLOATING');await add('STEP','Свет включён','GLOW');await add('TRANSITION','Сброс','CLEAR');
  await click('[data-logic-fit]');
  assert(await q('[data-logic-warning="FLOATING"]').count());
  assert.match(await q('[data-logic-bindings]').textContent(),/читается как 0/);
  await shot('a6-sfc-unmapped');
  await click('[data-logic-warning="FLOATING"]');await q('[data-logic-signal]').fill('ARM');
  assert.equal(await q('[data-logic-warning="FLOATING"]').count(),0);
  for(const [a,b] of [[1,2],[2,3],[3,4],[4,1]])await connect(a,b,0);
  assert.equal(await q('[data-logic-edge]').count(),4);
  const title=q('[data-logic-node="n2"] .sl-node-title'), orig=await q('[data-logic-node="n2"]').getAttribute('data-logic-position');
  await title.focus();await title.press('Enter');await title.press('ArrowRight');
  assert.notEqual(await q('[data-logic-node="n2"]').getAttribute('data-logic-position'),orig);
  await click('[data-logic-undo]');assert.equal(await q('[data-logic-node="n2"]').getAttribute('data-logic-position'),orig);
  const text=await q('[data-logic-sfc]').textContent();
  for(const name of ['Ожидание','Разрешение','Свет включён','Сброс','ARM','CLEAR'])assert(text.includes(name),name);
  await shot('a6-sfc-authored');await leave();await pane('console');
  const glow=(on)=>q('[data-sp-signal="GLOW"][data-sp-value="'+Number(on)+'"]').waitFor({timeout:4000});
  await click('[data-sp-step]');await glow(false);
  await click('[data-sp-manual="'+start+'"]');await click('[data-sp-step]');await glow(true);
  await click('[data-sp-object="indicator"]');await q('[data-sp-live-active]').getByText('1',{exact:true}).waitFor();
  await pane('program');await click('[data-logic-expand]');
  await q('[data-logic-sfc-state="n3"][data-active="1"]').waitFor();
  await q('[data-logic-sfc-transition="n2"][data-fired="1"]').waitFor();
  const legibility=await q('[data-logic-node="n3"] .sl-node-title').evaluate(el=>{
   const wire=document.querySelector('.sl-wire');
   return {titleOpacity:getComputedStyle(el).opacity,titleColor:getComputedStyle(el).color,wireBackground:getComputedStyle(wire).backgroundColor};
  });
  assert.deepEqual(legibility,{titleOpacity:'1',titleColor:'rgb(34, 56, 69)',wireBackground:'rgba(0, 0, 0, 0)'});
  await shot('a6-sfc-indicator-on');
  await leave();await pane('console');
  await click('[data-sp-manual="'+start+'"]');await click('[data-sp-manual="'+stop+'"]');
  await click('[data-sp-step]');await glow(false);
  await pane('program');await click('[data-logic-expand]');
  await q('[data-logic-sfc-state="n1"][data-active="1"]').waitFor();
  await q('[data-logic-sfc-transition="n4"][data-fired="1"]').waitFor();await shot('a6-sfc-returned');
  await leave();await click('[data-sp-stop]');await click('[data-sp-save]');
  await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor({timeout:6000});
  await page.reload();await q('[data-sp-studio]').waitFor();await pane('program');
  assert.match(await q('[data-logic-sfc]').textContent(),/Разрешение/);assert.equal(await q('[data-logic-edge]').count(),4);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'sfc-result.json'),JSON.stringify({passed:true,scene:['switch','button','indicator'],conveyors:0,keyboardEdges:4,warning:'FLOATING',indicators:[0,1,0],legibility,saved:true,errors},null,2)+'\n');
 }catch(e){await shot('a6-sfc-failure').catch(()=>{});throw e;}
 finally{await b.close();}
});
test('A6 reusable local instrument JSON accepted in a clean profile and safely evaluated',{timeout:90000},async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let hero=await b.newPage({viewport:{width:1440,height:900}}), json;
 try{
  let i=await contextual(hero);await i.create();await i.editor('GATES');
  for(const args of [['INPUT','Запрос','REQUEST'],['INPUT','Блокировка','INTERLOCK'],['NAND','Отказ при двух единицах'],['OUTPUT','Дежурная лампа','STATUS']])await i.add(...args);
  await i.click('[data-logic-fit]');
  for(const [a,b,k] of [[1,3,0],[2,3,1],[3,4,0]])await i.connect(a,b,k);
  await i.click('[data-logic-node="n3"] .sl-node-title');
  assert.match(await i.q('[data-logic-explain]').textContent(),/только при двух единицах/);
  for(const a of [1,2,4])await i.click('[data-logic-node="n'+a+'"] .sl-node-title',{modifiers:['Shift']});
  const catalogue='[data-component-shelf=logic]',shelf=catalogue+' [data-component-shelf-open]';
  const local=catalogue+' [data-component-state=ready]',own=()=>i.q(local).filter({hasText:'Дежурная лампа NAND'});
  await i.click(shelf);await i.q(catalogue+' [data-component-title]').fill('Дежурная лампа NAND');
  await i.click(catalogue+' [data-component-publish-local]');await own().locator(':scope > button').click();
  await own().locator('[data-component-paper]').click();
  json=await i.q('[data-component-paste]').inputValue();assert.match(json,/Дежурная лампа NAND/);
  await i.shot('a6-component-export');await hero.close();
  hero=await b.newPage({viewport:{width:1440,height:900}});i=await contextual(hero);await i.create();await i.editor('GATES');await i.click(shelf);
  assert.equal(await i.q(local).count(),0);await i.click('.sl-transfer summary');
  const field=i.q('[data-component-paste]');
  await field.fill(JSON.stringify({...JSON.parse(json),schema:999}));
  await i.click('[data-component-import-paste]');await i.q('[data-component-shelf-issue=invalid]').waitFor();
  assert.equal(await i.q(local).count(),0);
  await field.fill(json);await i.click('[data-component-import-paste]');await own().locator('[data-component-insert]').click();
  await i.click('[data-logic-fit]');assert.equal(await i.q('[data-logic-group-id]').count(),1);
  await i.q('[data-logic-test-mode]').check();await i.click('[data-logic-step]');assert.equal(await i.q('[data-logic-output="STATUS"]').textContent(),'1');
  await i.q('[data-logic-input="REQUEST"]').check();await i.click('[data-logic-step]');assert.equal(await i.q('[data-logic-output="STATUS"]').textContent(),'1');
  await i.q('[data-logic-input="INTERLOCK"]').check();await i.click('[data-logic-step]');assert.equal(await i.q('[data-logic-output="STATUS"]').textContent(),'0');
  await i.shot('a6-component-import');
  await fs.writeFile(path.join(out,'component-result.json'),JSON.stringify({passed:true,distinctProfiles:true,unknownSchemaRefused:true,gates:['NAND'],outputs:[1,1,0]},null,2)+'\n');
 }finally{await b.close();}
});
