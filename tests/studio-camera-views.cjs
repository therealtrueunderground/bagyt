const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-camera-views');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const baseline=process.env.BAGYT_CAMERA_BASELINE==='1';
const direction={top:[0,1,0],bottom:[0,-1,0],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0]};
const offset=c=>c.position.map((v,i)=>v-c.target[i]);
const norm=(v)=>Math.hypot(...v);
const unit=c=>offset(c).map(v=>v/norm(offset(c)));
const dot=(a,b)=>a.reduce((total,v,i)=>total+v*b[i],0);
const delta=(a,b)=>norm(a.map((v,i)=>v-b[i]));
const span=c=>c.view==='perspective'?2*norm(offset(c))*Math.tan(Math.PI/8)/c.zoom:9/c.zoom;

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const c=await b.newContext({viewport:{width:1440,height:900},locale:'ru',serviceWorkers:'block',reducedMotion:'reduce'});
 const outside=[],errors=[];
 await c.route('**/*',r=>{
  const origin=new URL(r.request().url()).origin;if(origin===u.origin)return r.continue();outside.push(origin);return r.abort();
 });
 const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
 const stage=q('[data-sp-studio]'),view=q('[data-sp-view]'),canvas=q('.sp-graphics canvas');
 const record=async()=>{
  await stage.locator('.sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const result=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
  await p.keyboard.press('Escape');
  return Object.values(result.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
 };
 const camera=async()=>(await record()).camera;
 const choose=async(id)=>{await view.selectOption(id);const c=await camera();assert.equal(c.view,id);return c;};
 const frame=()=>q('.sp-view-tools button[title=F]').click();
 const shot=name=>canvas.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 async function gesture(button,dx,dy){
  await canvas.scrollIntoViewIfNeeded();
  const r=await canvas.boundingBox();assert(r&&r.width>480);
  const x=r.x+r.width*.43,y=r.y+r.height*.40;
  await p.mouse.move(x,y);await p.mouse.down({button});await p.mouse.move(x+dx,y+dy,{steps:10});await p.mouse.up({button});
 }
 try{
  await p.goto(new URL('?lang=ru#studio',u).href);await q('[data-hub-action=engineering-empty]').click();await stage.waitFor();
  const panel=q('[data-sp-panel=library]');
  if(await panel.getAttribute('aria-expanded')!=='true')await panel.click();
  await q('[data-sp-insert=sphere]').click();await panel.click();
  const x=q('[data-sp-field=positionX]');
  await x.fill('1.625');await x.press('Enter');
  const colour=q('[data-sp-field=color]');await colour.fill('#d9327f');
  await frame();const home=await camera();
  assert(Math.abs(home.target[0]-1.625)<1e-6,JSON.stringify(home));
  await gesture('right',86,-61);
  const perspective=await camera();
  assert(dot(unit(home),unit(perspective))<.994,'a real orbit must change free view');
  assert(delta(home.target,perspective.target)<1e-6);
  await shot('01-free-perspective');
  const ortho=await choose('ortho');
  await shot('02-matched-orthographic');
  const measure={perspective:span(perspective),ortho:span(ortho),ratio:span(ortho)/span(perspective)};
  await fs.writeFile(path.join(out,'projection.json'),JSON.stringify(measure,null,2));
  if(!baseline)assert(Math.abs(measure.ratio-1)<.002,JSON.stringify(measure));
  assert(dot(unit(ortho),unit(perspective))>.99999);
  const preset={};
  for(const [name,d] of Object.entries(direction)){
   const cur=await choose(name);assert(dot(unit(cur),d)>.99999,JSON.stringify({name,camera:cur}));
   assert(delta(cur.target,perspective.target)<1e-6);
   assert(Math.abs(span(cur)/span(ortho)-1)<.002);
   preset[name]=unit(cur);
   if(['top','front','bottom','right'].includes(name))await shot('view-'+name);
  }
  const returned=await choose('perspective');
  const freeSimilarity=dot(unit(returned),unit(perspective)),reverseRatio=span(returned)/span(ortho);
  await shot('03-return-from-orthographic-preset');
  if(baseline){
   assert(Math.abs(measure.ratio-1)>.08&&Math.abs(reverseRatio-1)>.08);
   assert(freeSimilarity<.98);
   await fs.writeFile(path.join(out,'before-fix.json'),JSON.stringify({build:u.href,browser:b.version(),measure,reverseRatio,
    freeSimilarity,freeBefore:unit(perspective),freeAfter:unit(returned),lossReproduced:true},null,2));
   return;
  }
  assert(freeSimilarity>.99999,'a preset must not erase free view direction');
  assert(Math.abs(reverseRatio-1)<.002);
  assert(Math.abs(span(returned)/span(perspective)-1)<.002);
  await choose('ortho');
  let zoomArea=await canvas.boundingBox();
  await p.mouse.move(zoomArea.x+zoomArea.width*.52,zoomArea.y+zoomArea.height*.52);await p.mouse.wheel(0,-110);
  await p.waitForTimeout(210);
  const authoredOrtho=await camera();
  assert(span(authoredOrtho)<span(ortho)*.99);
  const authoredPerspective=await choose('perspective');
  assert(Math.abs(span(authoredPerspective)/span(authoredOrtho)-1)<.002);
  await gesture('middle',58,38);const panned=await camera();
  assert(delta(panned.target,authoredPerspective.target)>.04);assert(dot(unit(panned),unit(authoredPerspective))>.9999);
  const area=await canvas.boundingBox();await p.mouse.move(area.x+area.width*.5,area.y+area.height*.5);
  await p.mouse.wheel(0,-130);
  await p.waitForTimeout(240);
  const zoomed=await camera();assert(span(zoomed)<span(panned)*.99);
  await frame();
  const focused=await camera();assert(delta(focused.target,home.target)<1e-6);
  const saved=await choose('left');await q('[data-sp-save]').click();
  await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();
  await p.reload();await stage.waitFor();await q('[data-sp-view]').waitFor();
  const reopened=await camera();assert.equal(reopened.view,'left');assert(delta(reopened.position,saved.position)<1e-6);
  assert(delta(reopened.target,saved.target)<1e-6);assert(Math.abs(reopened.zoom-saved.zoom)<1e-8);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:u.href,measure,preset,
   mouse:{orbit:true,pan:true,wheel:true},reverseRatio,freeSimilarity,authoredOrthoRatio:span(authoredPerspective)/span(authoredOrtho),lastFreeDirectionRetained:true,focusSelected:true,reopenedCamera:true,
   scope:'Chromium mouse-event automation, not physical trackpad or touch'},null,2));
 }catch(e){await p.screenshot({path:path.join(out,'failed.png')}).catch(()=>{});throw e;}
 finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
