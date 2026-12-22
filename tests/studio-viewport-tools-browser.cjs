// The view cube, scale, dimension line, frame selection, exact axis steps, simulation speed,
// caption dragging, formulas and picture/model export, all through the visible controls.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const app=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-viewport-tools');
assert(app.hostname==='127.0.0.1'&&app.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const near=(a,b,tolerance,label)=>assert(Math.abs(a-b)<=tolerance,label+': '+a+' ≠ '+b);
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[],outside=[];
 async function open(language,viewport,extra={}){
  const context=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true,...extra});
  await context.route('**/*',r=>new URL(r.request().url()).origin===app.origin||/^(blob|data):/.test(r.request().url())?r.continue():(outside.push(r.request().url()),r.abort()));
  const p=await context.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(new URL('?lang='+language+'#studio',app).href);await p.locator('[data-hub-action=engineering-empty]').click();
  await p.locator('.sp-graphics canvas').waitFor();
  return {context,p,q:s=>p.locator(s)};
 }
 try{
  const {context,p,q}=await open('ru',{width:1440,height:900});
  const canvas=q('.sp-graphics canvas'),view=q('[data-sp-view]'),field=k=>q('[data-sp-field='+k+']');
  const number=async k=>Number(await field(k).inputValue());
  const put=async(k,v)=>{await field(k).fill(String(v));await field(k).press('Enter');};
  const steps=()=>q('[data-sp-revision=done]').count();
  const library=q('[data-sp-panel=library]');
  if(await library.getAttribute('aria-expanded')!=='true')await library.click();
  for(const x of [-1,1]){await q('[data-sp-insert=box]').click();await put('positionX',x);await put('positionZ',0);}
  await library.click();

  // Dragging the caption moves the object as one command.
  await q('[data-sp-command-history] summary').click();
  const before=await steps(),caption=q('.sp-number:has([data-sp-field=positionX]) > span');
  let r=await caption.boundingBox();
  await p.mouse.move(r.x+5,r.y+r.height/2);await p.mouse.down();await p.mouse.move(r.x+55,r.y+r.height/2,{steps:10});
  near(await number('positionX'),2,.001,'the field follows the pointer');
  await p.mouse.up();near(await number('positionX'),2,.001,'50 px');assert.equal(await steps(),before+1);
  await q('[data-sp-undo]').click();near(await number('positionX'),1,1e-9,'one Undo returns the whole drag');
  r=await caption.boundingBox();
  await p.keyboard.down('Shift');await p.mouse.move(r.x+5,r.y+9);await p.mouse.down();await p.mouse.move(r.x+15,r.y+9,{steps:5});await p.mouse.up();await p.keyboard.up('Shift');
  near(await number('positionX'),1.1,1e-9,'Shift is a hundredth per pixel');

  // A formula is typed like in a notebook, with a comma.
  await field('positionX').click();await p.keyboard.press('Control+A');await p.keyboard.type('0,5*(1+1)');await p.keyboard.press('Enter');
  near(await number('positionX'),1,1e-9,'formula');
  await field('positionX').click();await p.keyboard.press('Control+A');await p.keyboard.type('2*(');await p.keyboard.press('Tab');
  await q('.sp-number [role=alert]').waitFor();assert.match(await q('.sp-number [role=alert]').innerText(),/Проверь выражение/);
  await field('positionX').press('Escape');near(await number('positionX'),1,1e-9,'an unfinished formula changes nothing');

  // Exact steps by axis for all three tools.
  const axis=async(tool,key,text)=>{await canvas.focus();await p.keyboard.press(tool);await p.keyboard.press(key);
   await q('[data-sp-axis-entry]').waitFor();await p.keyboard.type(text);await p.keyboard.press('Enter');await q('[data-sp-axis-entry]').waitFor({state:'detached'});};
  await axis('w','x','1,25*2');near(await number('positionX'),3.5,1e-6,'step along X');
  await axis('e','y','90');near(Math.abs(await number('rotationY')),90,1e-3,'turn around Y');
  await q('[data-sp-undo]').click();await q('[data-sp-undo]').click();near(await number('positionX'),1,1e-6,'both steps undone');
  await canvas.focus();await p.keyboard.press('z');await p.keyboard.type('abc');await p.keyboard.press('Enter');
  await q('[data-sp-axis-entry] [role=alert]').waitFor();await p.screenshot({path:path.join(out,'01-axis-entry.png')});
  await p.keyboard.press('Escape');await q('[data-sp-axis-entry]').waitFor({state:'detached'});near(await number('positionZ'),0,1e-9,'cancelled');

  // Cube faces, isometry and projection agree with the camera list.
  for(const face of ['front','right','top']){
   await view.selectOption('perspective');await q('[data-sp-isometric]').click();
   await q('[data-sp-face='+face+']').click();assert.equal(await view.inputValue(),face);
   await p.waitForTimeout(80);const cell=await q('[data-sp-face='+face+']').boundingBox();
   near(cell.width,cell.height,2,face+' faces the reader');
  }
  await p.screenshot({path:path.join(out,'02-top.png')});
  // From above the pointer reading and the bar must describe the same picture.
  r=await canvas.boundingBox();
  const at=async(dx)=>{await p.mouse.move(r.x+r.width*.4+dx,r.y+r.height*.5);await q('[data-sp-cursor]').waitFor();await p.waitForTimeout(60);
   return (await q('[data-sp-cursor]').getAttribute('data-sp-cursor')).split(',').map(Number);};
  const left=await at(0),right=await at(150),bar=q('[data-sp-scale]');
  const perPixel=Number(await bar.getAttribute('data-sp-scale'))/Number(await bar.getAttribute('data-sp-scale-pixels'));
  near((right[0]-left[0])/150,perPixel,perPixel*.01,'the bar measures the scene');
  const wide=Number(await bar.getAttribute('data-sp-scale'));
  await canvas.focus();for(let i=0;i<9;i++)await p.keyboard.press('+');await p.waitForTimeout(100);
  assert(Number(await bar.getAttribute('data-sp-scale'))<wide,'a closer view shows a shorter length');
  await q('[data-sp-projection]').click();assert.equal(await view.inputValue(),'perspective');
  await canvas.focus();await p.keyboard.press('Numpad5');assert.equal(await view.inputValue(),'ortho');
  await q('[data-sp-isometric]').click();

  // A frame takes both boxes, and the scene itself shows the distance.
  await canvas.focus();await p.keyboard.press('Control+A');await p.keyboard.press('f');await p.keyboard.press('Escape');await p.keyboard.press('b');
  r=await canvas.boundingBox();
  await p.mouse.move(r.x+20,r.y+60);await p.mouse.down();await p.mouse.move(r.x+r.width-110,r.y+r.height-50,{steps:8});
  await p.screenshot({path:path.join(out,'03-frame.png')});await p.mouse.up();
  assert.equal(await q('[data-sp-object][aria-pressed=true]').count(),2);
  await q('[data-sp-dimension]').waitFor();assert.equal(await q('[data-sp-dimension]').innerText(),'2 м');
  await q('[data-sp-length-unit]').selectOption('centimetre');assert.equal(await q('[data-sp-dimension]').innerText(),'200 см');
  assert.match(await bar.innerText(),/см$/);await p.screenshot({path:path.join(out,'04-dimension.png')});
  await q('[data-sp-length-unit]').selectOption('metre');

  // Picture and model are real files of this scene.
  const file=async command=>{await q('[data-studio-menu=file]').click();const wait=p.waitForEvent('download');await q('[data-studio-command='+command+']').click();
   const d=await wait;return {name:d.suggestedFilename(),data:await fs.readFile(await d.path())};};
  const png=await file('exportImage');assert.match(png.name,/\.png$/);assert.equal(png.data.subarray(1,4).toString(),'PNG');assert(png.data.length>8000);
  await fs.writeFile(path.join(out,'scene.png'),png.data);
  const glb=await file('exportModel');assert.match(glb.name,/\.glb$/);assert.equal(glb.data.subarray(0,4).toString(),'glTF');
  const document=JSON.parse(glb.data.subarray(20,20+glb.data.readUInt32LE(12)).toString());assert(document.meshes.length>=2);

  // Speed changes the pace, not the calculation step.
  const run=async rate=>{await q('[data-sp-rate]').selectOption(rate);await q('[data-sp-play]').click();await p.waitForTimeout(1500);await q('[data-sp-pause]').click();
   const tick=Number(await q('[data-sp-tick]').getAttribute('data-sp-tick'));if(rate==='2')await p.screenshot({path:path.join(out,'05-run.png')});await q('[data-sp-stop]').click();return tick;};
  const slow=await run('0.25'),fast=await run('2');
  // A slow computer limits the fast pace, never the calculation.
  assert(slow>0&&fast>slow*1.5,'0.25× gave '+slow+' ticks, 2× gave '+fast);
  await p.setViewportSize({width:1280,height:640});await q('[data-sp-panel=console]').click();
  await q('[data-sp-object=box]').first().click({trial:true});assert((await q('.sp-tree-scroll').boundingBox()).height>=70);
  await context.close();

  const phone=await open('kk',{width:390,height:844},{hasTouch:true,isMobile:true});
  assert.equal(await phone.p.evaluate(()=>document.documentElement.scrollWidth),390);
  // The invitation to add the first object is not covered by the cube.
  assert.equal(await phone.q('.sp-cube').isVisible(),false);
  await phone.q('[data-sp-add]').tap();await phone.q('[data-sp-insert=box]').tap();
  await phone.q('[data-sp-face=front]').waitFor();await phone.q('[data-sp-isometric]').tap();
  assert.equal(await phone.p.evaluate(()=>[...document.querySelectorAll('.sp-cube-actions button')].every(b=>b.getBoundingClientRect().height>=44)),true);
  // The list of objects keeps its place next to the growing set of buttons, here and in a low window with a panel open.
  await phone.q('[data-sp-object=box]').tap({trial:true});
  await phone.q('.sp-view').scrollIntoViewIfNeeded();await phone.p.screenshot({path:path.join(out,'06-phone-kk.png')});
  await phone.context.close();
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({ticks:{slow,fast},png:png.data.length,glb:glb.data.length,perPixel},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
