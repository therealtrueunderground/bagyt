const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_KNOWLEDGE_URL||'http://127.0.0.1:46418/app/');
assert.equal(base.hostname,'127.0.0.1');
const out=process.env.BAGYT_KNOWLEDGE_EVIDENCE||'.cache/qa-1612-a7/knowledge/authoring';
const url=(hash,lang)=>new URL('?lang='+lang+hash,base).href;
test('Knowledge authoring: 320 RU, 390 KK, 1440 RU, old and new paths, no invented grading',{timeout:130000},async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
 const result=[];
 try{for(const [width,lang] of [[320,'ru'],[390,'kk'],[1440,'ru']]){
  const page=await b.newPage({viewport:{width,height:900},acceptDownloads:true});const pageErrors=[],thirdParty=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==base.origin)thirdParty.push(r.url());});
  const q=s=>page.locator(s),click=s=>q(s).first().click({timeout:8000}),fill=(s,x)=>q(s).fill(x),check=s=>q(s).check();
  const address=id=>q('[data-study-page="'+id+'"]').waitFor();
  const frame=async name=>{
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,name+' overflow');
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:path.join(out,lang+'-'+width+'-'+name+'.png'),fullPage:true});
   if(await q('[data-practice]').count())await q('[data-practice]').screenshot({path:path.join(out,lang+'-'+width+'-'+name+'-workbench.png')});
  };
  const evaluate=async expected=>{await click('[data-practice-check]');await q('[data-practice-result][data-result="'+expected+'"]').waitFor();};
  const save=async name=>{await fill('[data-field=snapshot-title]',name);const before=await q('[data-practice-snapshot]').count();await click('[data-practice-save]');
   await page.waitForFunction(n=>document.querySelectorAll('[data-practice-snapshot]').length===n,before+1);};
  const nav=id=>click('[data-knowledge-link="'+id+'"]');
  try{
   await page.goto(url('',lang));await click('[data-knowledge-index]');await address('index');
   assert.equal(await q('[data-study-section]').count(),4);
   assert.equal(await q('[data-knowledge-node]').count(),7);
   await click('[data-knowledge-area=society]');assert.equal(await q('[data-knowledge-node]').count(),1);
   await fill('[data-knowledge-search]','qzx-no-such-item');assert.equal(await q('[data-knowledge-node]').count(),0);
   await fill('[data-knowledge-search]','');await click('[data-knowledge-area=all]');
   await frame('01-index');
   await click('[data-study-path=source-trace]');await address('source-trace');
   await click('[data-knowledge-jump]');assert.equal(await page.evaluate(()=>document.activeElement.id),'kp-title');
   await check('[data-source-choice=D1]');await check('[data-date="1974"]');await evaluate('revise');
   await check('[data-date="1976"]');await check('[data-source-choice=D3]');await evaluate('revise');
   await check('[data-source-choice=D2]');await evaluate('ok');
   await fill('[data-field=line]',lang==='ru'?'Зал открыт 12 мая 1976; D2.':'Зал 1976 жылы 12 мамырда ашылды; D2.');
   await fill('[data-field=note]',lang==='ru'?'Журнал не сообщает число постоянных читателей.':'Журнал тұрақты оқырман санын көрсетпейді.');
   await save('D2');
   await frame('02-source');
   await nav('source-lesson');await address('source-lesson');
   await nav('source-trace');await address('source-trace');assert.match(await q('[data-field=line]').inputValue(),/D2/);
   await nav('source-lesson');await click('[data-knowledge-open=source-lesson]');await q('[data-lesson=reading-evidence]').waitFor();
   await click('[data-study-back=source-lesson]');await address('source-lesson');await nav('source-trace');await address('source-trace');
   await q('[data-field=archive]').selectOption('1');
   await check('[data-date="1993"]');await check('[data-source-choice=S2]');await evaluate('ok');
   await fill('[data-field=line]','18.09.1993 · S2');await save('S2');
   await q('[data-practice-snapshot] input').nth(0).check();await q('[data-practice-snapshot] input').nth(1).check();
   assert.match(await q('[data-practice-compare]').textContent(),/D2.*S2/);
   await page.reload();await address('source-trace');assert.equal(await q('[data-practice-snapshot]').count(),2);
   assert.equal(await q('[data-field=line]').inputValue(),'18.09.1993 · S2');
   const downloadPromise=page.waitForEvent('download');await click('[data-practice-export]');const download=await downloadPromise;
   const record=JSON.parse(await fs.readFile(await download.path(),'utf8'));assert.equal(record.record.draft.source,'D2');
   await page.goto(url('#knowledge/fair-route',lang));await address('fair-route');
   await check('[data-route-choice=a]');await evaluate('revise');
   await check('[data-route-choice=b]');await evaluate('ok');assert.equal(await q('[data-route-total=b]').textContent(),'16');await save('B16');
   await fill('[data-field=delay]','100');assert.equal(await q('[data-field=delay]').getAttribute('aria-invalid'),'true');assert.equal(await q('[data-route-total=b]').textContent(),'16');
   await fill('[data-field=delay]','8');assert.equal(await q('[data-route-total=b]').textContent(),'24');
   await fill('[data-field=budget]','17');await check('[data-route-choice=none]');await evaluate('ok');await save('No route');
   await frame('03-society');
   await nav('path-formula');await address('path-formula');await nav('fair-route');await address('fair-route');assert.equal(await q('[data-field=delay]').inputValue(),'8');
   await page.goto(url('#knowledge/poster-lab',lang));await address('poster-lab');await evaluate('revise');
   await fill('[data-field=headline]',lang==='ru'?'Открытая студия новых идей без рекламы':'Жарнамасыз жаңа идеялардың ашық шеберханасы');
   await fill('[data-field=body]',lang==='ru'?'Пройди к залу и возьми бумагу для эскиза.':'Залға кіріп, нобайға арналған қағаз ал.');
   await fill('[data-field=foreground]','#000000');await evaluate('ok');assert.equal(Number(await q('[data-contrast]').getAttribute('data-contrast')),21);
   await save('Black');await check('[data-field=compact]');assert.equal(Number(await q('[data-contrast]').getAttribute('data-contrast')),21);
   await fill('[data-field=foreground]','#777777');await evaluate('revise');await save('Grey');
   await frame('04-poster');
   if(width===390){
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:10000});
    await page.context().setOffline(true);
    await page.reload();await address('poster-lab');assert.equal(await q('[data-practice-snapshot]').count(),2);
    assert.equal(await q('[data-field=foreground]').inputValue(),'#777777');
    await page.context().setOffline(false);
   }
   if(width===1440){
    await page.goto(url('#knowledge/observe-course',lang));await address('observe-course');
    await click('[data-knowledge-link=sample-lesson]');await address('sample-lesson');
    await click('[data-knowledge-open=sample-lesson]');await q('[data-lesson=sample-variation]').waitFor();
    await click('[data-study-back=sample-lesson]');await address('sample-lesson');
    await click('[data-knowledge-link=observe-course]');await address('observe-course');
    await click('[data-knowledge-link=moon-lesson]');await address('moon-lesson');
    await click('[data-knowledge-open=moon-lesson]');await q('[data-lesson=moon-phases]').waitFor();
    await click('[data-study-back=moon-lesson]');await address('moon-lesson');
   }
   await page.goto(url('#knowledge/no-such-item',lang));await address('missing');
   await click('[data-study-path=lunar-light]');await address('lunar-light');assert.equal(await q('[data-study-stage]').count(),4);
   if(width===320){
    await page.evaluate(()=>localStorage.setItem('bagyt.knowledge.v1.poster-lab.shelf','[corrupt'));
    await page.goto(url('#knowledge/poster-lab',lang));await address('poster-lab');await q('[data-practice-storage-error]').waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('bagyt.knowledge.v1.poster-lab.shelf')),'[corrupt');
    await fill('[data-field=snapshot-title]','must not overwrite');assert.equal(await q('[data-practice-save]').isEnabled(),false);
   }
   assert.deepEqual(pageErrors,[]);assert.deepEqual(thirdParty,[]);
   result.push({lang,width,originalPaths:4,landingPaths:7,archiveSnapshots:2,transport:[16,24],posterContrast:21,offlineReload:width===390,courseLessons:width===1440?2:0,corruptShelfPreserved:width===320,thirdParty,pageErrors});
  }catch(e){await page.screenshot({path:path.join(out,lang+'-'+width+'-failure.png'),fullPage:true}).catch(()=>{});throw e;}
  finally{await page.close();}
 }}finally{await b.close();await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');}
});
