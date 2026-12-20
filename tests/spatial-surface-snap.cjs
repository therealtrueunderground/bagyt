const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const T=require(path.resolve('packages/workspace/node_modules/three/build/three.cjs'));
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/spatial-surface-snap');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const projectScene=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const V=a=>new T.Vector3(...a);
const world=(n,p)=>{
 const r=new T.Euler(...n.rotation.map(v=>v*Math.PI/180),'XYZ');
 const m=new T.Matrix4().compose(V(n.position),new T.Quaternion().setFromEuler(r),V(n.scale));
 return p?m.premultiply(p):m;
};
const place=(n,p)=>world(n,p).multiply(new T.Matrix4().makeTranslation(...n.pivot.map(v=>-v)));
const xyz=n=>n.position;
const revisionTolerance=.004;

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const c=await b.newContext({viewport:{width:1440,height:900},locale:'ru',serviceWorkers:'block',reducedMotion:'reduce'});
 const outside=[],errors=[];
 await c.route('**/*',r=>{
  const origin=new URL(r.request().url()).origin;if(origin===u.origin)return r.continue();
  outside.push(origin);return r.abort();
 });
 const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 const stage=q('[data-sp-studio]'),view=q('[data-sp-view]'),canvas=q('.sp-graphics canvas');
 const pick=id=>q('[data-sp-object][data-id='+id+']');
 const snapshot=async()=>{
  await stage.locator('.sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const doc=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
  await p.keyboard.press('Escape');return doc;
 };
 const doc=async()=>projectScene(await snapshot());
 const body=s=>s.nodes.find(n=>n.id==='snap-body');
 const shot=name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 try{
  await p.goto(new URL('?lang=ru#studio',u).href);await q('[data-hub-action=engineering-empty]').click();await stage.waitFor();
  if(await q('[data-sp-panel=library]').getAttribute('aria-expanded')!=='true')await q('[data-sp-panel=library]').click();
  await q('[data-sp-insert=box]').click();
  await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();
  const fixture=await snapshot(),scene=projectScene(fixture), base=scene.nodes[0];
  const n=(id,kind,position,more)=>({...structuredClone(base),id,kind,name:id,parent:null,position,...more});
  const parent=n('snap-parent','group',[.7,.1,0],{body:'none',size:[1,1,1],scale:[1.35,.68,1.7],rotation:[0,0,25]});
  const plate=n('snap-plate','plane',[0,1.1,0],{parent:parent.id,body:'static',size:[3.6,.30,2.4],rotation:[12,16,-13]});
  const moving=n('snap-body','box',[-2.38,2.5,.12],{size:[.52,.65,.70],rotation:[12,18,33],pivot:[.03,.06,.01]});
  const witness=n('snap-witness','cylinder',[4.2,1,-2],{size:[.42,.7,.45]});
  scene.nodes=[parent,plate,moving,witness];scene.surface=false;scene.objectSnap=false;scene.snap=false;
  fixture.title='Поверхности 024 · учебная сцена';
  await p.goto(new URL('?lang=ru#studio',u).href);
  const choose=p.waitForEvent('filechooser');
  await q('[data-hub-action=import]').click();
  await (await choose).setFiles({name:'surface-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await q('dialog[open] [data-action=accept-import]').click();
  await stage.waitFor();await pick('snap-body').click();
  await view.selectOption('top');await canvas.waitFor();

  const plateWorld=place(plate,world(parent));
  const planePoint=V([0,plate.size[1]/2,0]).applyMatrix4(plateWorld);
  // Independent world face normal computed from the transformed two tangents.
  const u1=V([1,plate.size[1]/2,0]).applyMatrix4(plateWorld).sub(planePoint);
  const v1=V([0,plate.size[1]/2,1]).applyMatrix4(plateWorld).sub(planePoint);
  const normal=v1.cross(u1).normalize();
  assert(normal.y>.5);
  function gap(n){
   const m=place(n),corners=[];
   for(const sx of [-.5,.5])for(const sy of [-.5,.5])for(const sz of [-.5,.5]){
    const a=V([sx*n.size[0],sy*n.size[1],sz*n.size[2]]).applyMatrix4(m);
    corners.push(a.sub(planePoint).dot(normal));
   }
   return Math.min(...corners);
  }
  async function drag(){
   const state=await doc(),cam=state.camera;
   assert.equal(cam.view,'top');
   await canvas.scrollIntoViewIfNeeded();
   const r=await canvas.boundingBox();assert(r&&r.height>200);
   const px=r.height*cam.zoom/9, x0=r.x+r.width/2, y0=r.y+r.height/2;
   const current=body(state), x=x0+(current.position[0]-cam.target[0])*px+r.height*.101,
    y=y0+(current.position[2]-cam.target[2])*px;
   const xEnd=Math.round(x+(planePoint.x+.08-current.position[0])*px);
   assert(x>=r.x&&xEnd<=r.x+r.width&&y>r.y&&y<r.y+r.height);
   await p.mouse.move(x,y);await p.waitForTimeout(90);await p.mouse.down();
   await p.mouse.move(xEnd,y,{steps:10});await p.mouse.up();
   await p.waitForTimeout(170);
   return body(await doc());
  }
  async function cue(flag){
   const panel=q('[data-sp-panel=console]');
   if(await panel.getAttribute('aria-expanded')!=='true')await panel.click();
   const field=q(flag);await field.check();
   await panel.click();
  }
  const zero=body(await doc());assert.deepEqual(xyz(zero),xyz(moving));
  const free=await drag();
  assert(Math.abs(free.position[0]-zero.position[0])>.4,JSON.stringify(free.position));
  assert(Math.abs(free.position[1]-zero.position[1])<1e-6);
  assert(gap(free)>.25);
  await shot('01-free-above-tilted-face');
  await q('[data-sp-undo]').click();assert.deepEqual(xyz(body(await doc())),xyz(moving));
  await cue('[data-sp-surface-snap]');
  const snapped=await drag(), contact=gap(snapped);
  assert(Math.abs(contact-.002)<revisionTolerance,JSON.stringify({contact,before:zero.position,after:snapped.position}));
  await q('[data-sp-undo]').click();assert.deepEqual(xyz(body(await doc())),xyz(moving));
  await cue('[data-sp-object-snap]');
  const combined=await drag(), aligned=gap(combined);
  assert(Math.abs(aligned-.002)<revisionTolerance,JSON.stringify({aligned,after:combined.position}));
  assert(V(combined.position).distanceTo(V(snapped.position))>.02,JSON.stringify({snapped:snapped.position,combined:combined.position}));
  const after=await doc();
  for(const original of [parent,plate,witness])assert.deepEqual(after.nodes.find(n=>n.id===original.id),original);
  assert.equal(after.snap,false);assert.equal(after.surface,true);assert.equal(after.objectSnap,true);
  await view.selectOption('perspective');
  await shot('02-tangent-alignment-with-contact');
  await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText('Сохранено',{exact:true}).waitFor();
  await p.reload();await stage.waitFor();
  assert(Math.abs(gap(body(await doc()))-.002)<revisionTolerance);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:u.href,
   freeGap:gap(free),surfaceGap:contact,combinedGap:aligned,normal:normal.toArray(),
   tangentDelta:V(combined.position).sub(V(snapped.position)).toArray(),unselectedUnchanged:true,snappingOffUnchanged:true,
   undoToFreePosition:true,reloaded:true,scope:'nominal planar surface only, no mechanical ports or physical input'},null,2));
 }catch(e){await shot('failed').catch(()=>{});throw e;}finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
