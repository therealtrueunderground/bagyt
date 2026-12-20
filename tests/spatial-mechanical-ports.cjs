// Runs in isolated synthetic Chromium profiles, using existing Studio import/export and real controls.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {Euler,Matrix4,Quaternion,Vector3}=require(path.resolve('packages/workspace/node_modules/three/build/three.cjs'));
const base=new URL(process.env.BAGYT_URL);
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
const red=process.env.BAGYT_MATE_BASELINE==='1';
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/spatial-mechanical-ports');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const vec=(a)=>new Vector3(...a);
const local=n=>new Matrix4().compose(vec(n.position),new Quaternion().setFromEuler(new Euler(...n.rotation.map(i=>i*Math.PI/180),'XYZ')),vec(n.scale));
const find=(s,id)=>s.nodes.find(n=>n.id===id);
function nominalPort(s,id,sign,axis=1){
 const n=find(s,id);let m=local(n),p=n.parent;
 while(p){const a=find(s,p);m.premultiply(local(a));p=a.parent;}
 return new Vector3().setComponent(axis,sign*n.size[axis]/2).sub(vec(n.pivot)).applyMatrix4(m);
}
const ext=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[];
 try{for(const [lang,width] of red?[['ru',1440]]:[['ru',1440],['kk',1100]]){
  const context=await b.newContext({viewport:{width,height:900},locale:lang,serviceWorkers:'block',reducedMotion:'reduce'});
  const outside=[],errors=[];
  await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin)return r.continue();outside.push(u.origin);return r.abort();});
  const p=await context.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(9500);p.on('pageerror',e=>errors.push(e.message));
  const stage=q('[data-sp-studio]'),shelf=q('[data-sp-panel=library]');
  const doc=async()=>{
   await stage.locator('.sp-document').getByRole('button',{name:lang==='ru'?'Экспорт':'Экспорт',exact:true}).click();
   const result=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());await p.keyboard.press('Escape');return result;
  };
  const scene=async()=>ext(await doc());
  const initial=new URL('?lang='+lang+'#studio',base).href;
  const select=id=>q('[data-sp-object][data-id='+id+']').click();
  const mate=q('[data-sp-mechanical]'),input=q('[data-sp-mate-target]');
  const submit=q('[data-sp-mate-apply]');
  const status=id=>q('[data-sp-mate-status='+id+']').waitFor();
  const shot=name=>p.screenshot({path:path.join(out,lang+'-'+name+'.png'),animations:'disabled'});
  const kind=lang==='ru'?'plane':'conveyor', child=lang==='ru'?'pin-a':'pin-b';
  try{
   await p.goto(initial);await q('[data-hub-action=engineering-empty]').click();await stage.waitFor();
   if(await shelf.getAttribute('aria-expanded')!=='true')await shelf.click();
   await q('[data-sp-insert=box]').click();
   await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
   const seed=await doc(),s=ext(seed),primitive=s.nodes[0];
   const fixtures=(id,kind,position,change={})=>({...structuredClone(primitive),id,kind,name:id,parent:'frame',position,body:'static',...change});
   const angle=[11,0,-5];
   const frame=fixtures('frame','group',[.45,.22,-1.03],{body:'none',parent:null,size:[1,1,1],rotation:[5,8,18],scale:[1.4,.78,1.22]});
   const receiver=fixtures('fixture',''+kind,[.28,1.86,-.23],{size:[2.35,.35,1.31],pivot:[.07,.04,.12],rotation:angle,locked:true});
   const moving=fixtures(child,'support',[-.91,.52,.77],{size:[.28,.88,.32],pivot:[.02,-.01,.014],rotation:angle});
   const equalRole=fixtures('other-pin','support',[1.8,.29,1.2],{rotation:angle});
   const wrongDirection=fixtures('angled','plane',[1.2,2.8,1.9],{rotation:[6,0,26]});
   const rightTypeWrongProfile=fixtures('stop-profile','plane',[.6,1.71,3.2],{rotation:angle});
   const endStop=fixtures('end-stop','obstacle',[3.18,1.64,2.12],{size:[.21,.62,.59],rotation:angle});
   const witness=fixtures('unchanged','sphere',[3.1,.2,-1.14],{parent:null,size:[.32,.55,.76]});
   s.nodes=[frame,receiver,moving,equalRole,wrongDirection,rightTypeWrongProfile,endStop,witness];
   seed.title=lang==='ru'?'Сборка: монтаж опоры':'Құрастыру: тіректі орнату';
   await p.goto(initial);const choose=p.waitForEvent('filechooser');await q('[data-hub-action=import]').click();
   await (await choose).setFiles({name:'mechanical-placement.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(seed))});
   await q('dialog[open] [data-action=accept-import]').click();await stage.waitFor();await select(child);
   if(red){
    assert.equal(await mate.count(),0,'baseline already has mechanical port controls');
    await shot('00-before-no-mechanical-ports');results.push({lang,width,mechanicalPortCommandPresent:false,source:child,target:kind});continue;
   }
   await mate.locator('summary').press('Enter');await input.waitFor();
   const before=await scene(),beforeGap=nominalPort(before,child,1).distanceTo(nominalPort(before,'fixture',-1));
   assert(beforeGap>1.25,beforeGap);
   const tryTarget=async(value,outcome)=>{await input.selectOption(value);await submit.press('Enter');await status(outcome);};
   await tryTarget('other-pin:top','profile');assert.deepEqual((await scene()).nodes,before.nodes);
   await tryTarget('stop-profile:edge','profile');assert.deepEqual((await scene()).nodes,before.nodes);
   await tryTarget('angled:base','direction');assert.deepEqual((await scene()).nodes,before.nodes);
   await shot('01-rejected-rotation');
   await tryTarget('fixture:base','aligned');const after=await scene();
   const gap=nominalPort(after,child,1).distanceTo(nominalPort(after,'fixture',-1));
   assert(gap<1.5e-6,gap);assert.deepEqual(find(after,child).rotation,moving.rotation);assert.deepEqual(find(after,child).pivot,moving.pivot);
   assert.deepEqual(after.program,before.program);assert.equal(find(after,child).parent,'frame');
   for(const n of before.nodes.filter(n=>n.id!==child))assert.deepEqual(find(after,n.id),n);
   await shot('02-placed-in-world');
   await q('[data-sp-undo]').click();assert.deepEqual((await scene()).nodes,before.nodes);
   await q('[data-sp-redo]').click();assert.deepEqual((await scene()).nodes,after.nodes);
   await tryTarget('fixture:base','aligned');assert.deepEqual((await scene()).nodes,after.nodes);
   await q('[data-sp-undo]').click();assert.deepEqual((await scene()).nodes,before.nodes,'repeated alignment added an undo step');
   await q('[data-sp-redo]').click();
   await select('end-stop');await mate.locator('summary').press('Enter');
   await tryTarget('stop-profile:edge','aligned');const complete=await scene();
   const edgeGap=nominalPort(complete,'end-stop',-1,0).distanceTo(nominalPort(complete,'stop-profile',1,0));
   assert(edgeGap<1.5e-6,edgeGap);assert.deepEqual(find(complete,child),find(after,child));
   await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
   await p.reload();await stage.waitFor();const reopened=await scene();assert.deepEqual(reopened.nodes,complete.nodes);
   assert.equal(reopened.snap,false);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
   results.push({lang,width,kind,source:child,parent:{translation:frame.position,rotation:frame.rotation,scale:frame.scale},beforeGap,afterGap:gap,edgeGap,
    equalRoleRejected:true,otherProfileRejected:true,misorientedRejected:true,lockedDestinationUnchanged:true,undoRedo:true,repeatIdempotent:true,exactReopen:true,physicsAndProgramUnchanged:true});
  }finally{await context.close();}
 }}finally{await b.close();}
 await fs.writeFile(path.join(out,red?'before-fix.json':'result.json'),JSON.stringify({build:base.href,browser:b.version(),scope:'Engineering Studio placement only; not a force joint or program connection',results},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
