// Everyday tools of the 3D editor: ways of looking, velocity arrows, proportions, nesting and placing by dragging,
// cut and paste, the Add menu and errors in the status bar.
const openHidden = require('./lesson-steps.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=process.env.BAGYT_URL||'http://127.0.0.1:4179/app/';
const out=process.env.BAGYT_EVIDENCE;
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true}),errors=[];
  const p=openHidden(await context.newPage());p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  const q=s=>p.locator(s),field=n=>q('[data-sp-field='+n+']'),number=async n=>Number(await field(n).inputValue());
  const put=async(n,v)=>{await field(n).fill(String(v));await field(n).press('Tab');};
  const shot=async n=>out&&p.screenshot({path:path.join(out,n+'.png')});
  const menu=async(name,command)=>{await q('[data-studio-menu='+name+']').click();await q('[data-studio-command='+command+']').click();};
  const objects=()=>q('[data-sp-object]').count();
  const picture=async()=>(await q('.sp-graphics canvas').screenshot()).toString('base64');
  // The scene without the DOM drawn over it: the letters of the cube are smoothed a little differently every time.
  const ground=async()=>{const r=await q('.sp-graphics canvas').boundingBox();return (await p.screenshot({clip:{x:r.x+20,y:r.y+60,width:r.width-180,height:r.height-120}})).toString('base64');};
  await p.goto(base+'?lang=ru#studio');await q('[data-hub-action=engineering-empty]').click();await q('.sp-graphics canvas').waitFor();

  // The Add menu belongs to a laboratory with a scene, and Shift+A leads to its search.
  await menu('add','addConveyor');await put('positionX',0);await put('positionY',.5);await put('positionZ',0);
  await menu('add','addBox');await put('positionX',-1);await put('positionY',1.1);await put('positionZ',0);
  assert.equal(await objects(),2);
  await q('.sp-graphics canvas').focus();await p.keyboard.press('Shift+A');
  await q('[data-sp-component-query]:focus').waitFor();

  // A part dragged from the library lands under the pointer, not at the centre of the view.
  const view=await q('.sp-graphics canvas').boundingBox();
  await q('[data-sp-insert=cylinder]').hover();await p.mouse.down();await p.mouse.move(view.x+view.width*.5,view.y+view.height*.5,{steps:6});
  const drop=[view.x+view.width*.72,view.y+view.height*.62];await p.mouse.move(...drop,{steps:6});await p.mouse.up();
  assert.equal(await objects(),3,'dropped once');
  const landed=[await number('positionX'),await number('positionZ')];
  await q('[data-sp-panel=library]').click();await p.waitForTimeout(200);
  assert(Math.hypot(...landed)>.6,'away from the centre: '+landed);
  await q('[data-sp-undo]').click();assert.equal(await objects(),2);await p.keyboard.press('Escape');

  // Proportions: one number changes the three together, and only while the box is ticked.
  await q('[data-sp-object=box]').click();
  const size=async()=>[await number('sizeX'),await number('sizeY'),await number('sizeZ')],was=await size();
  await q('[data-sp-proportions]').check();await put('sizeX',was[0]*2);
  (await size()).forEach((v,i)=>assert(Math.abs(v-was[i]*2)<1e-6,'side '+i+' '+v));
  await q('[data-sp-undo]').click();assert.deepEqual(await size(),was,'one step back');
  await q('[data-sp-proportions]').uncheck();await put('sizeX',.8);assert.deepEqual(await size(),[.8,was[1],was[2]]);
  await put('rotationY',30);await q('[data-sp-neutral=rotation]').click();assert.equal(await number('rotationY'),0);
  assert.equal(await q('[data-sp-neutral=rotation]').count(),0);

  // Nesting by dragging a row; a parent cannot go inside its own child.
  const row=kind=>q('.sp-tree-row:has([data-sp-object='+kind+'])').first();
  const depth=()=>q('.sp-tree-scroll li li [data-sp-object=box]').count();
  await row('box').dragTo(row('conveyor'));assert.equal(await depth(),1,'the box is inside the conveyor');
  await q('[data-sp-object=box]').click();assert.equal(await number('positionX'),-1,'it did not move');
  await row('conveyor').dragTo(row('box'));await q('.sp-notice').waitFor();assert.equal(await depth(),1);
  const list=await q('.sp-tree-scroll').boundingBox();
  await row('box').dragTo(q('.sp-tree-scroll'),{targetPosition:{x:list.width/2,y:list.height-12}});assert.equal(await depth(),0,'back at the root');

  // Cut keeps the object for Paste.
  await q('[data-sp-object=box]').click();await q('.sp-graphics canvas').focus();
  await p.keyboard.press('Control+X');assert.equal(await objects(),1);
  await p.keyboard.press('Control+V');assert.equal(await objects(),2);assert.equal((await size())[0],.8);
  await put('positionX',-1);await put('positionY',1.1);await put('positionZ',0);

  // Three pictures of the same scene; the project itself does not change.
  await q('[data-sp-save]').click();await q('[data-sp-save]').waitFor();await p.waitForTimeout(400);
  const status=await q('[data-sp-save-status]').innerText(),pictures=[];
  await p.keyboard.press('Escape');
  for(const mode of ['material','solid','wire','material']){await q('[data-sp-shading]').selectOption(mode);await p.waitForTimeout(250);pictures.push(await picture());await shot('shading-'+pictures.length+'-'+mode);}
  assert.equal(new Set(pictures.slice(0,3)).size,3);assert.equal(pictures[3],pictures[0],'materials come back exactly');
  assert.equal(await q('[data-sp-save-status]').innerText(),status,'looking is not editing');

  // Arrows follow what moves: a falling box has one of the length the caption promises, a still one has none.
  await put('positionY',4);await q('[data-sp-panel=console]').click();
  await q('.sp-graphics canvas').focus();await p.keyboard.press('Control+A');await p.keyboard.press('f');await q('[data-sp-vectors]').uncheck();await p.waitForTimeout(150);
  const frame=async on=>{await q('[data-sp-vectors]').setChecked(on);await p.waitForTimeout(200);return picture();};
  const still=await frame(false);assert.equal(await frame(true),still,'nothing moves, nothing is drawn');
  await q('[data-sp-play]').click();await p.waitForTimeout(500);await q('[data-sp-pause]').click();
  const falling=await frame(false),marked=await frame(true);await shot('velocity');
  assert.notEqual(marked,falling,'the arrow is drawn');assert.equal(await frame(false),falling,'and only the arrow');
  await q('[data-sp-stop]').click();

  // Every part of the library is drawn; the search sits in the title, so the parts keep the height of the panel.
  await q('[data-sp-panel=library]').click();
  const drawn=await q('.sp-stock-row [data-sp-picture]').evaluateAll(all=>all.map(e=>e.dataset.spPicture));
  assert(drawn.length>=16&&drawn.every(v=>v==='geometry'),drawn.join());
  await q('[data-sp-component-query]').fill('конв');assert.equal(await q('[data-sp-component-results]').getAttribute('data-sp-component-results'),'1');
  await q('[data-sp-component-query]').fill('');await q('[data-sp-panel=library]').click();

  // The status bar tells where the selection is in the world, and how many objects there are.
  await q('[data-sp-object=box]').click();await put('positionX',-1);
  assert.equal(Number((await q('[data-sp-where]').getAttribute('data-sp-where')).split(' ')[0]),-1);
  await q('[data-sp-frame]').focus();await p.keyboard.press('Control+A');assert.equal(await q('[data-sp-count]').getAttribute('data-sp-count'),'2');
  assert.equal(await q('[data-sp-where]').count(),0,'several objects have no single place');

  // The dark theme is the look of the device: remembered, readable, and never a change of the project.
  await q('[data-studio-menu=window]').click();await p.keyboard.press('Escape');await p.mouse.move(4,450);await p.waitForTimeout(150);
  const before=await q('[data-sp-save-status]').innerText(),day=await ground();
  await menu('window','theme');await q('[data-sp-theme=dark]').waitFor();await p.waitForTimeout(250);
  assert(await ground()!==day,'the scene itself is dark');assert.equal(await q('[data-sp-save-status]').innerText(),before);await shot('dark');
  const pale=await p.evaluate(()=>{
   const x=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
   const rgba=c=>{x.clearRect(0,0,1,1);x.fillStyle=c;x.fillRect(0,0,1,1);const d=x.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
   const lum=c=>{const f=v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4;return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);};
   const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])),bad=[];
   for(const e of document.querySelectorAll('.app-frame :is(button,label,legend,h1,h2,h3,p,span,output,summary,small,select)')){
    if(![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&e.tagName!=='SELECT'||e.closest('[aria-hidden=true],[disabled],[aria-disabled=true],.visually-hidden')||
     !e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||e.getBoundingClientRect().width<2)continue;
    const stack=[];for(let n=e;n;n=n.parentElement){const c=rgba(getComputedStyle(n).backgroundColor);if(c[3])stack.push(c);if(c[3]>=1)break;}
    let back=[255,255,255];for(const c of stack.reverse())back=over(c,back);
    const a=lum(over(rgba(getComputedStyle(e).color),back)),b=lum(back),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    if(ratio<4.5)bad.push(e.textContent.trim().slice(0,24)+' '+ratio.toFixed(2));
   }return bad;});
  assert.deepEqual(pale,[],'text on the dark theme');
  await menu('window','theme');await q('[data-sp-theme=light]').waitFor();await p.mouse.move(4,450);await p.waitForTimeout(250);assert(await ground()===day,'the light comes back exactly');

  // A mistake in the program is counted in the status bar and leads to the line.
  await q('[data-sp-panel=program]').click();await q('[data-logic-text]').fill('MOTOR := := ;');
  await q('[data-sp-panel=console]').click();
  await q('[data-sp-problems]').click();await q('[data-logic-text]').waitFor();await shot('problems');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),1440);

  // A long title and an open library on a small window: Run stays in sight and under the pointer.
  await q('[data-sp-rename]').click();await q('dialog[open] input').fill('Сортировочная линия для большого склада посылок, второй вариант');await q('dialog[open] button[type=submit]').click();
  await p.setViewportSize({width:1280,height:800});await q('[data-sp-panel=library]').click();
  for(const name of ['play','step','save','snap','undo'])await q('[data-sp-'+name+']').first().click({trial:true});
  const rows=await p.evaluate(()=>['.sp-top','.sp-toolbar','.sp-status'].map(s=>document.querySelector(s).offsetHeight));assert(rows.every(h=>h<60),'one line each: '+rows);
  assert(await q('[data-sp-save-status]').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth),'the save status is whole');
  await shot('long-title');await p.setViewportSize({width:1440,height:900});await q('[data-sp-panel=library]').click();

  // The whole window for the scene, with Run and the way back still there.
  await q('.sp-graphics canvas').focus();await p.keyboard.press('Control+Space');await q('[data-sp-full=true]').waitFor();
  const share=await p.evaluate(()=>{const r=document.querySelector('.sp-view').getBoundingClientRect();return r.width*r.height/innerWidth/innerHeight;});assert(share>=.85,'scene takes '+share);
  await q('[data-sp-play]').click({trial:true});await shot('maximized');await p.keyboard.press('Control+Space');await q('[data-sp-full=false]').waitFor();
  await q('[data-studio-workspace=intelligence]').waitFor();

  // Another laboratory has nothing to add to a scene of parts.
  await p.keyboard.press('Escape');p.on('dialog',d=>d.accept());
  await q('[data-studio-workspace=intelligence]').click();await q('[data-studio-workspace=intelligence][aria-selected=true]').waitFor();
  assert.equal(await q('[data-studio-menu=add]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Add, drop, proportions, nesting, cut, shading, arrows, library, place, theme, problems OK');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
