// The window of the 3D editor: tools on the left, tabs of the open projects, and most of the screen left to the scene.
const openHidden=require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=process.env.BAGYT_URL||'http://127.0.0.1:4179/app/';
const out=process.env.BAGYT_EVIDENCE;
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const lang of ['ru','kk']){
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  const p=openHidden(await context.newPage());p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));
  let answer=true,asked=0;p.on('dialog',d=>{asked++;return answer?d.accept():d.dismiss();});
  const q=s=>p.locator(s),canvas=q('.sp-graphics canvas');
  const shot=async n=>out&&p.screenshot({path:path.join(out,lang+'-'+n+'.png')});
  const share=()=>p.evaluate(()=>{const r=document.querySelector('.sp-view').getBoundingClientRect();return r.width*r.height/innerWidth/innerHeight;});
  const tabs=()=>q('[data-studio-project] bdi').allInnerTexts(),active=()=>q('[data-studio-project=active] bdi').innerText();
  const command=async(menu,id)=>{await q('[data-studio-menu='+menu+']').click();await q('[data-studio-command='+id+']').click();};
  const rename=async name=>{await q('[data-studio-project=active]').dblclick();await q('dialog[open] input').fill(name);await q('dialog[open] button[type=submit]').click();
   await q('[data-studio-project=active]').getByText(name,{exact:true}).waitFor();await q('[data-studio-project=active]:not([disabled])').waitFor();};
  const saved=()=>q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
  await p.goto(base+'?lang='+lang+'#studio');await q('[data-hub-action=engineering-empty]').click();await canvas.waitFor();
  const names=lang==='ru'?['Мост','Сортировка']:['Көпір','Сұрыптау'];
  await rename(names[0]);await command('add','addBox');

  // Two thirds of the screen belong to the scene with both panels open; the shelf is a narrow strip by its left edge.
  for(const [width,height] of [[1440,900],[1280,800]]){
   await p.setViewportSize({width,height});await q('[data-sp-field=name]').waitFor();
   const part=await share();assert(part>=.64,width+': scene takes '+part);
   const [shelf,view,side]=await Promise.all(['.sp-shelf','.sp-view','.sp-side'].map(s=>q(s).boundingBox()));
   assert(shelf.x===0&&shelf.width<=46&&Math.abs(view.x-shelf.width)<1&&Math.abs(side.x-view.x-view.width)<1,'shelf, scene, panels');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
   // Every tool is inside the shelf and has a name of its own.
   const tools=await q('.sp-shelf button').evaluateAll(all=>all.map(e=>({name:e.innerText.trim()||e.textContent.trim(),low:e.getBoundingClientRect().bottom})));
   assert.equal(tools.length,12);assert.equal(new Set(tools.map(x=>x.name)).size,12);assert(tools.every(x=>x.name&&x.low<=view.y+view.height));
  }
  await p.setViewportSize({width:1440,height:900});await shot('window');

  // The keys of the shelf, also on a Cyrillic layout, where they are told by their place.
  const tool=id=>q('[data-sp-tool='+id+'][aria-pressed=true]').waitFor();
  await canvas.focus();
  for(const [key,id] of [['q','select'],['w','translate'],['r','rotate'],['e','rotate'],['s','scale'],['g','translate']]){await p.keyboard.press('Key'+key.toUpperCase());await tool(id);}
  // Without arrows a click on the scene cannot move a part by accident, and naming an axis brings the arrows back.
  await p.keyboard.press('KeyQ');await tool('select');await p.keyboard.press('KeyX');await q('[data-sp-axis-entry=X] input').fill('0,5');await p.keyboard.press('Enter');
  await tool('translate');assert.equal(Number(await q('[data-sp-field=positionX]').inputValue())!==0,true);
  await p.keyboard.press('KeyM');await q('.sp-notice').waitFor();
  // A box has nothing to connect by and says so; a support opens its mounts.
  await p.keyboard.press('KeyC');await q('.sp-notice').getByText(lang==='ru'?/точками крепления/:/бекіту нүктелері/).waitFor();
  await command('add','addConveyor');await canvas.focus();await p.keyboard.press('KeyC');await q('[data-sp-mechanical][open] summary:focus').waitFor();
  await q('[data-sp-dup]').click();assert.equal(await q('[data-sp-object]').count(),3);
  await q('[data-sp-delete]').click();assert.equal(await q('[data-sp-object]').count(),2);

  // Properties give their room to the tree, and the scene does not jump.
  const wide=(await q('.sp-view').boundingBox()).width;
  await q('[data-sp-inspector]').click();await q('.sp-inspector').waitFor({state:'hidden'});assert.equal((await q('.sp-view').boundingBox()).width,wide);
  await q('[data-sp-inspector]').click();await q('.sp-inspector').waitFor();

  // An edit marks its tab; leaving asks, and a refusal changes nothing.
  await q('[data-studio-unsaved]').waitFor();await q('[data-sp-save]').click();await saved();await q('[data-studio-unsaved]').waitFor({state:'detached'});
  await q('[data-studio-project-new]').click();await q('[data-studio-project]').nth(1).waitFor();await canvas.waitFor();
  assert.equal((await tabs()).length,2);await rename(names[1]);assert.deepEqual(await tabs(),names);
  await command('add','addSensor');await q('[data-studio-unsaved]').waitFor();
  answer=false;asked=0;await q('[data-studio-project='+'""'+']').click();await p.waitForTimeout(300);
  assert.equal(asked,1);assert.equal(await active(),names[1]);assert.equal(await q('[data-sp-object=sensor]').count(),1);
  await q('[data-sp-save]').click();await saved();
  await q('[data-studio-project=""]').click();await q('[data-studio-project=active]').getByText(names[0],{exact:true}).waitFor();
  await q('[data-sp-object=box]').waitFor();assert.deepEqual(await tabs(),names,'tabs keep their places');await shot('tabs');

  // The tabs come back after a reload; another laboratory shares the row.
  await p.reload();await canvas.waitFor();await q('[data-studio-project]').nth(1).waitFor();assert.deepEqual(await tabs(),names);assert.equal(await active(),names[0]);
  answer=true;await q('[data-studio-workspace=intelligence]').click();await q('[data-studio-workspace=intelligence][aria-selected=true]').waitFor();
  await q('[data-studio-project]').nth(2).waitFor();
  await q('[data-studio-project]').getByText(names[1],{exact:true}).click();await q('[data-studio-workspace=engineering][aria-selected=true]').waitFor();await q('[data-sp-object=sensor]').waitFor();

  // Closing puts a tab away, never the project: the next one opens, and the last one leads to the hub.
  await q('[data-studio-project-close]').nth(2).click();await q('[data-studio-project]').nth(2).waitFor({state:'detached'});assert.equal(await active(),names[1]);
  await q('[data-studio-project=active]').focus();await p.keyboard.press('Delete');
  await q('[data-studio-project=active]').getByText(names[0],{exact:true}).waitFor();await q('[data-studio-project]').nth(1).waitFor({state:'detached'});
  await q('[data-studio-project-close]').click();await q('[data-hub-action=engineering-empty]').waitFor();await q('[data-studio-project]').waitFor({state:'detached'});
  for(const name of names)await q('[data-hub-recent]').getByText(name,{exact:true}).waitFor();await shot('hub');
  assert.deepEqual(errors,[]);await context.close();
  console.log(lang+': shelf, keys, share of the scene, tabs OK');
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
