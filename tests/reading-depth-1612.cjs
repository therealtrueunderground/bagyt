const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4181/app/');
assert.equal(url.hostname,'127.0.0.1');
const out=process.env.BAGYT_EVIDENCE||'.cache/reader-depth';
const repro=process.env.BAGYT_READING_REPRO==='1';
const go=(p,lang,route='#learn/reading')=>p.goto(new URL('?lang='+lang+route,url).href);
const by=(p,s)=>p.getByTestId('reading-'+s);
const close=p=>p.keyboard.press('Escape');
const results=[];
fs.mkdirSync(out,{recursive:true});
async function ready(p){
  await by(p,'text').waitFor();await p.evaluate(()=>document.fonts.ready);
}
async function panel(p,n){
  if(['notes','marks','source','words','practice'].includes(n))await by(p,'more').click();
  await by(p,n).click();
}
async function note(p,n){
  await panel(p,'notes');
  await by(p,'note').fill(n);
  await by(p,'save-note').press('Enter');
  await p.locator('[role=status]').filter({hasText:/Заметка сохранена|Жазба сақталды/}).waitFor();
  await close(p);
}
async function read(p,i){
  await by(p,'chapter').selectOption(String(i));
  await panel(p,'notes');
  const s=await by(p,'note').inputValue();
  await close(p);
  return s;
}
async function capture(p,n){
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal reader overflow '+n);
  await p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
}
async function full(b,lang,width,height){
  const c=await b.newContext({locale:lang,viewport:{width,height},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'});
  const p=await c.newPage();p.setDefaultTimeout(8000);
  const err=[],ext=[];
  p.on('pageerror',e=>err.push(e.message));
  c.on('request',req=>{const u=new URL(req.url());if(/^https?:$/.test(u.protocol)&&u.origin!==url.origin)ext.push(u.href)});
  const id=lang+'-'+width;
  try {
    await go(p,lang);await ready(p);
    assert.equal(await by(p,'chapter').locator('option').count(),360);
    assert.equal(await by(p,'text').getAttribute('lang'),'ru');
    assert.equal(await p.locator('html').getAttribute('lang'),lang);
    await capture(p,id+'-full-book');
    await by(p,'chapter').selectOption('358');
    const page=await by(p,'text').innerText();
    assert(page.length>300);
    await by(p,'bookmark').press('Enter');
    assert.equal(await by(p,'bookmark').getAttribute('aria-pressed'),'true');
    const msg=lang==='ru'?'Локальная проверка: наблюдение о главе.':'Жергілікті тексеріс: тарау туралы жазба.';
    await by(p,'text').locator('p').first().evaluate(node=>{
      const range=document.createRange();const first=node.firstChild;
      range.setStart(first,0);range.setEnd(first,Math.min(42,first.textContent.length));
      const s=window.getSelection();s.removeAllRanges();s.addRange(range);
    });
    await by(p,'selection').waitFor();
    await by(p,'excerpt-practice').click();
    assert((await by(p,'excerpt').innerText()).length>=12);
    await close(p);
    await note(p,msg);
    await panel(p,'settings');
    await by(p,'size').selectOption('24');
    await by(p,'spacing').selectOption('1.9');
    await by(p,'width').selectOption('54');
    await p.locator('.bgr-options select').last().selectOption('night');
    assert.equal(await by(p,'root').getAttribute('data-paper'),'night');
    await capture(p,id+'-settings');
    await close(p);
    await panel(p,'search');
    await by(p,'query').fill('Пьер');
    await by(p,'query').press('Enter');
    await by(p,'result').first().click();
    const mark=by(p,'text').locator('mark').first();
    await mark.waitFor();
    assert.match(await mark.innerText(),/пьер/iu);
    await capture(p,id+'-search');
    await panel(p,'marks');
    await p.locator('.bgr-locations button').filter({hasText:msg}).click();
    await by(p,'text').waitFor();
    assert.equal(await by(p,'chapter').inputValue(),'358');
    assert.equal(await by(p,'text').innerText(),page);
    await p.locator('[data-testid=reading-root][data-reading-save=saved]').waitFor();
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:15000});
    await c.setOffline(true);
    await p.reload();await ready(p);
    assert.equal(await by(p,'chapter').inputValue(),'358');
    assert.equal(await by(p,'bookmark').getAttribute('aria-pressed'),'true');
    assert.equal(await by(p,'root').getAttribute('data-paper'),'night');
    await panel(p,'notes');
    assert.equal(await by(p,'note').inputValue(),msg);
    await capture(p,id+'-reopen');
    await close(p);
    await by(p,'library').press('Enter');
    const book=by(p,'open-letter-'+lang);
    await book.click();await ready(p);
    assert.equal(await by(p,'text').getAttribute('lang'),lang);
    assert.equal(await by(p,'chapter').locator('option').count(),3);
    await by(p,'chapter').selectOption('2');
    await capture(p,id+'-story');
    assert.deepEqual(err,[]);assert.deepEqual(ext,[]);
    return {lang,width,height,chapters:360,originalStoryChapters:3,offline:true,externalRequests:0};
  }finally{await c.close();}
}
async function twoTabs(b){
  const c=await b.newContext({viewport:{width:1440,height:900}});
  try{
    const a=await c.newPage(),d=await c.newPage();
    a.setDefaultTimeout(8000);d.setDefaultTimeout(8000);
    await go(a,'ru');await ready(a);
    await go(d,'ru');await ready(d);
    await by(a,'chapter').selectOption('358');
    await by(d,'chapter').selectOption('359');
    await note(a,'Независимая запись А');
    await note(d,'Независимая запись Б');
    const e=await c.newPage();await go(e,'ru');await ready(e);
    const notes=[await read(e,358),await read(e,359)];
    if(repro){
      assert.notDeepEqual(notes,['Независимая запись А','Независимая запись Б']);
      return {reproduced:true,notes};
    }
    assert.deepEqual(notes,['Независимая запись А','Независимая запись Б']);
    await a.reload();await ready(a);
    await d.reload();await ready(d);
    await by(a,'chapter').selectOption('359');
    await by(d,'chapter').selectOption('359');
    await note(a,'Первая сохранённая запись');
    await panel(d,'notes');
    await by(d,'note').fill('Другая версия второй вкладки');
    await by(d,'save-note').press('Enter');
    await d.locator('[data-reading-save=conflict]').waitFor();
    assert.equal(await by(d,'note').inputValue(),'Другая версия второй вкладки');
    await capture(d,'two-tabs-conflict');
    await e.reload();await ready(e);
    assert.equal(await read(e,359),'Первая сохранённая запись');
    return {notes,A:'first version persisted',B:'second text retained in open editor',conflict:true};
  }finally{await c.close();}
}
async function delayedExit(b) {
  const c=await b.newContext({viewport:{width:1440,height:900}});
  try {
    const p=await c.newPage();p.setDefaultTimeout(8000);
    await go(p,'ru');await ready(p);
    await p.locator('[data-testid=reading-root][data-reading-save=saved]').waitFor();
    await panel(p,'notes');
    await by(p,'note').fill('Запись до выбора выхода');
    // Hold the genuine local transaction briefly in this synthetic profile.
    // The app uses its normal, unmodified IndexedDB path.
    await p.evaluate(()=>new Promise((resolve,reject)=>{
      const r=indexedDB.open('bagyt-learning-records-v1',1);
      r.onerror=()=>reject(r.error);
      r.onsuccess=()=>{
        const db=r.result, t=db.transaction('records','readwrite');
        t.oncomplete=()=>db.close();
        const start=performance.now(), s=t.objectStore('records');
        function keep(){const q=s.get('bagyt.reading.v1.shelf');q.onsuccess=()=>{if(performance.now()-start<800)keep();};}
        keep();resolve();
      };
    }));
    await by(p,'library').press('Enter');
    await p.locator('.bgr-reader[inert][aria-busy=true]').waitFor();
    await p.keyboard.insertText('правка после запроса выхода');
    await by(p,'open-tolstoy').waitFor();
    await by(p,'open-tolstoy').click();await ready(p);
    await panel(p,'notes');
    assert.equal(await by(p,'note').inputValue(),'Запись до выбора выхода');
    return {inertDuringCommit:true,originalNoteRestored:true};
  } finally {await c.close();}
}
(async()=>{
  const b=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage'],executablePath:process.env.CHROMIUM_BIN||undefined});
  try{
    const concurrent=await twoTabs(b);
    if(!repro)for(const row of [['ru',1440,900],['kk',390,844],['ru',360,800],['kk',320,640]])results.push(await full(b,...row));
    const guard=repro?null:await delayedExit(b);
    const proof={browser:b.version(),concurrent,guard,results};
    fs.writeFileSync(path.join(out,'reader.json'),JSON.stringify(proof,null,2));console.log(proof);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

