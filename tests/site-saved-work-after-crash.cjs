// Browser renderer failure simulation, never a physical power-loss test.
// Only this test's synthetic Chromium pages are crashed. No live profile or network.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/site-saved-work-after-crash');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const cases=[
 {lang:'ru',width:1440,tool:'light',topic:'phenomenon:light',term:'Почему тень растёт?',group:'atlas',
  field:'[data-light-depth]',committed:'53',draft:'69'},
 {lang:'kk',width:1100,tool:'guide',topic:'profession:guide',term:'Аудиогид авторы',group:'roles',
  field:'[data-guide-text=kk]',committed:'Екі байқаудың негізін салыстыр.',draft:'Кейін үш тәуелсіз белгі бойынша салыстыр.'}
];
function confirmed(p,slot){
 return p.evaluate(key=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('bagyt:guest');
  open.onupgradeneeded=()=>open.transaction.abort();open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction(['heads','snapshots'],'readonly');
   const h=tx.objectStore('heads').get(key);let snapshot;
   h.onsuccess=()=>{if(h.result){
    const r=tx.objectStore('snapshots').get([key,h.result.revision]);r.onsuccess=()=>snapshot=r.result;
   }};
   tx.oncomplete=()=>{db.close();resolve({head:h.result,snapshot});};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }),slot);
}
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
(async()=>{
 await fs.mkdir(out,{recursive:true});const b=await chromium.launch({args:['--disable-dev-shm-usage']});const evidence=[];
 try{for(const c of cases){
  const ctx=await b.newContext({viewport:{width:c.width,height:880},locale:c.lang,serviceWorkers:'block',reducedMotion:'reduce'});
  const outside=[],errors=[];
  ctx.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(11000);});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:')return r.continue();
   outside.push(u.origin);return r.abort();
  });
  async function again(){
   const p=await ctx.newPage();await p.goto(new URL('/?lang='+c.lang,web).href);
   await p.locator('.header').waitFor();
   if(await p.locator('.menu-toggle').isVisible())await p.locator('.menu-toggle').click();
   await p.locator('.header a[href$="#home"]:visible').first().click();
   await p.waitForURL(v=>v.pathname==='/app/'&&v.hash==='#home');
   await p.locator('.hl').waitFor();assert.equal(await p.locator('html').getAttribute('lang'),c.lang);return p;
  }
  try{
   const p=await again(),q=s=>p.locator(s),slot=a=>a.evaluate(()=>localStorage.getItem('bagyt-active-guest-project'));
   await p.keyboard.press('Control+k');
   const dialog=q('dialog.v1-search[open]');await dialog.getByRole('searchbox').fill(c.term);
   await dialog.locator('[data-match-group='+c.group+']').filter({hasText:c.term}).first().press('Enter');
   const probe=q('[data-probe='+c.tool+']');await probe.waitFor();
   if(c.tool==='light')await probe.locator('[data-probe-distance]').fill('46');
   else await probe.locator('[data-probe-text=kk]').fill('Бұл тәжірибеде екі дерек қолданамыз.');
   await probe.locator('[data-probe-continue]').press('Enter');
   await q('[data-save=saved]').waitFor();await q(c.field).fill(c.committed);
   await q('[data-'+c.tool+'-save]').press('Enter');await q('[data-save=saved]').waitFor();
   const id=await slot(p);assert(id);
   const before=await confirmed(p,id);assert(before.head&&before.snapshot);
   await q(c.field).fill(c.draft);
   assert.equal(await q(c.field).inputValue(),c.draft);
   assert.deepEqual(await confirmed(p,id),before); // not a hidden save
   const session=await ctx.newCDPSession(p),lost=p.waitForEvent('crash');
   void session.send('Page.crash').catch(()=>{});
   await lost;
   await p.close({runBeforeUnload:false});
   const returned=await again(),back=s=>returned.locator(s);
   await back('.hl-resume button').press('Enter');
   await back('[data-draft-prompt='+c.tool+']').waitFor();
   assert.equal(await slot(returned),id);
   assert.equal(await back(c.field).inputValue(),c.committed);
   assert.deepEqual(await confirmed(returned,id),before);
   await back('[data-draft-prompt='+c.tool+'] [data-draft-restore]').press('Enter');
   assert.equal(await back(c.field).inputValue(),c.draft);
   assert.deepEqual(await confirmed(returned,id),before);
   await back('[data-'+c.tool+'-save]').press('Enter');await back('[data-save=saved]').waitFor();
   const after=await confirmed(returned,id);assert.equal(after.head.revision,before.head.revision+1);assert.notDeepEqual(after.snapshot,before.snapshot);
   await returned.reload();await back(c.field).waitFor();
   assert.equal(await back(c.field).inputValue(),c.draft);assert.equal(await back('[data-draft-prompt='+c.tool+']').count(),0);
   assert.deepEqual(await confirmed(returned,id),after);
   assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
   evidence.push({lang:c.lang,width:c.width,tool:c.tool,rendererCrashEvent:true,fromRealSite:true,sameSlot:true,
    committedBeforeExplicitRestore:true,draftRestoreNoWrite:true,savedRevisionAfter:after.head.revision,
    previousSHA256:hash(before),currentSHA256:hash(after),reload:true,externalRequests:0});
  }finally{await ctx.close();}
 }}finally{await b.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({build:web.href,browser:b.version(),failure:'Chromium Page.crash',cases:evidence},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
