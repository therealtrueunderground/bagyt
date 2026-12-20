const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-hub-compatibility');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const kind='bagyt-work-kind-v1';
const sceneOf=p=>Object.values(p.extensions).find(ext=>ext?.version===1&&Array.isArray(ext?.nodes)&&Array.isArray(ext?.program?.nodes));

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const observed=[];
 try{
  for(const {lang,width} of [{lang:'ru',width:1440},{lang:'kk',width:1100}]){
   const c=await b.newContext({viewport:{width,height:900},locale:lang,acceptDownloads:true,serviceWorkers:'block',reducedMotion:'reduce'});
   const outside=[],errors=[];
   await c.route('**/*',r=>{
    const address=new URL(r.request().url());if(address.origin===u.origin)return r.continue();
    outside.push(address.origin);return r.abort();
   });
   const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(10000);
   p.on('pageerror',e=>errors.push(e.message));
   const hub=q('.studio-hub'),stage=q('[data-sp-studio]'),original='Контрольная 017';
   const importButton=q('[data-hub-action=import]'), dialog=q('dialog[open]:has([data-hub-import-preview])');
   const recent=q('[data-hub-recent]');
   const save=async()=>{await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();};
   const press=action=>q('[data-hub-action='+action+']').press('Enter');
   const heads=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('bagyt:guest');r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{
     const db=r.result,tx=db.transaction('heads','readonly'),rs=tx.objectStore('heads').getAll();
     tx.oncomplete=()=>{db.close();resolve(rs.result.map(x=>[x.revision,x.stamp]));};
     tx.onerror=()=>{db.close();reject(tx.error);};
    };
   }));
   async function toHubUi(){
    if(await q('[data-studio-menu=file]').isVisible()){
     await q('[data-studio-menu=file]').click();await q('[data-studio-command=close]').press('Enter');
    }else{
     const button=p.getByRole('button',{name:lang==='ru'?'Studio':'Studio',exact:true}).first();
     if(await button.isVisible())await button.press('Enter');
     else await p.goto(new URL('?lang='+lang+'#studio',u).href); // same-origin direct entry is also an original STU-01 route
    }
    await hub.waitFor();
   }
   async function read(){
    await stage.locator('.sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
    const result=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());
    await p.keyboard.press('Escape');return result;
   }
   async function upload(text){
    const file=p.waitForEvent('filechooser');await importButton.press('Enter');
    await (await file).setFiles({name:'local-synthetic.json',mimeType:'application/json',buffer:Buffer.from(text)});
   }
   async function enter(s,value){const field=q(s);await field.fill(String(value));await field.press('Enter');}
   const shot=n=>p.screenshot({path:path.join(out,lang+'-'+n+'.png'),animations:'disabled'});
   try{
    await p.goto(new URL('?lang='+lang+'#studio',u).href);await hub.waitFor();
    assert.equal(await recent.count(),0);
    for(const name of ['astro-research','spatial','int-research','motion-lab']){
     const facts=q('[data-hub-manifest="'+name+'"]');
     await facts.locator(':scope > summary').press('Enter');
     assert.equal(await facts.locator('[data-hub-compatible=true]').isVisible(),true);
     assert.equal(await facts.locator('[data-hub-required]').isVisible(),true);
     assert.match(await facts.innerText(),name==='motion-lab'?/v2/:/v1/);
     await facts.locator(':scope > summary').press('Enter');
    }
    await press('engineering-empty');await stage.waitFor();
    assert.equal(await q('[data-sp-object]').count(),0);
    const library=q('[data-sp-panel=library]');
    if(await library.getAttribute('aria-expanded')!=='true')await library.click();
    await q('[data-sp-insert=box]').click();
    await enter('[data-sp-field=positionX]',1.75);
    await q('[data-sp-rename]').click();
    const naming=q('.sp-dialog[open]');await naming.locator('input').fill(original);
    await naming.locator('.sp-primary').click();await naming.waitFor({state:'detached'});
    await save();
    const authored=await read();assert.equal(authored.title,original);assert.equal(sceneOf(authored).nodes[0].position[0],1.75);
    await toHubUi();await recent.getByText(original,{exact:true}).waitFor();
    await press('engineering-sample');await stage.waitFor();
    await q('[data-sp-object=conveyor]').first().waitFor();assert((await q('[data-sp-object=conveyor]').count())>=2);
    await q('[data-sp-object=conveyor]').first().click();
    await enter('[data-sp-field=speed]',2.125);
    await save();
    const sample=await read();assert.notEqual(sample.id,authored.id);
    assert.equal(sceneOf(sample).nodes.find(n=>n.kind==='conveyor').speed,2.125);
    await toHubUi();await p.reload();await hub.waitFor();
    await recent.getByText(sample.title,{exact:true}).waitFor();await recent.getByText(original,{exact:true}).waitFor();
    await shot('01-hub-recent-after-reload');
    const before=await heads();
    await upload('{"bad JSON":');
    await q('[data-hub-message]').waitFor();
    assert.equal(await dialog.count(),0);assert.deepEqual(await heads(),before);

    const portable={...structuredClone(authored),title:'Тест 018 · импорт'};
    sceneOf(portable).nodes[0].position[0]=3.5;
    await upload(JSON.stringify(portable));await dialog.waitFor();
    assert.equal(await dialog.locator('[data-hub-manifest=spatial][open]').isVisible(),true);
    await shot('02-supported-format-before-commit');
    await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await heads(),before);
    assert(await importButton.evaluate(e=>new Promise(resolve=>setTimeout(()=>resolve(document.activeElement===e),25))));

    await upload(JSON.stringify(portable));await dialog.waitFor();
    await q('[data-action=accept-import]').press('Enter');await stage.waitFor();
    await q('[data-sp-object=box]').click();
    assert.equal(await q('[data-sp-field=positionX]').inputValue(),'3.5');assert.equal((await heads()).length,before.length+1);
    await toHubUi();
    await recent.getByText(original,{exact:true}).press('Enter');await stage.waitFor();
    await q('[data-sp-object=box]').click();
    assert.equal(await q('[data-sp-field=positionX]').inputValue(),'1.75','same-family import did not preserve original');
    await toHubUi();assert.equal((await heads()).length,before.length+1);

    const unknown=structuredClone(portable);
    unknown.title='Тест 019 · только просмотр';unknown.extensions[kind]='example-unknown-tool';unknown.extensions['bagyt-neutral-archive-v1']={test:'synthetic',n:180};
    await upload(JSON.stringify(unknown));await dialog.waitFor();
    assert.equal(await dialog.locator('[data-hub-import-readonly]').isVisible(),true);
    await shot('03-unknown-format-before-commit');
    await q('[data-action=accept-import]').press('Enter');
    const preserved=q('.app-frame[data-view=preserved]');
    await preserved.waitFor();assert.equal(await stage.count(),0);
    const [download]=await Promise.all([p.waitForEvent('download'),
     preserved.getByRole('button',{name:lang==='ru'?'Скачать проект':'Жобаны жүктеп алу',exact:true}).click()]);
    const dest=path.join(out,lang+'-unknown-preserved.json');await download.saveAs(dest);
    assert.deepEqual(JSON.parse(await fs.readFile(dest,'utf8')).extensions,unknown.extensions);
    assert.equal((await heads()).length,before.length+2);
    assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
    observed.push({lang,width,manifestChecks:4,newEmptyAndEditableSample:true,recentsAfterReload:true,
     malformedNeverWritten:true,cancellationNeverWritten:true,originalUntouched:true,unavailablePreservedAndExportable:true});
   }catch(e){await shot('failed').catch(()=>{});throw e;}finally{await c.close();}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:u.href,observed},null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
