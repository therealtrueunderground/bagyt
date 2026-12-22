// Actual Site and production Web, synthetic isolated browsers only.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const site = new URL(process.env.BAGYT_SITE || 'http://127.0.0.1:4181/');
const web = new URL(process.env.BAGYT_URL || new URL('/app/',site));
assert(site.hostname === '127.0.0.1' && web.hostname === '127.0.0.1');
const out = process.env.BAGYT_EVIDENCE || '.cache/cover-contrast-e2e';
mkdirSync(out,{recursive:true});
const url = (base,lang,hash='') => new URL('?lang='+lang+hash,base).href;
const recording = process.env.BAGYT_RECORD_ONLY === '1';
const sums = a => createHash('sha256').update(a).digest('hex');

async function route(browser,lang,width,height,record=false) {
  const c = await browser.newContext({locale:lang,viewport:{width,height},isMobile:width<600,hasTouch:width<600,
    deviceScaleFactor:1,reducedMotion:'reduce',acceptDownloads:true,
    ...(record?{recordVideo:{dir:join(out,'videos'),size:{width:1120,height:700}}}:{})});
  await c.route('**/*',r => [site.origin,web.origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  const p = openHidden(await c.newPage());
  const q = s => p.locator(s);
  const errors = [];
  p.on('pageerror',error=>errors.push(String(error)));
  p.setDefaultTimeout(9000);
  const prefix = lang+'-'+width+'x'+height;
  const images = [];
  const canvas = () => q('[data-print-canvas]').evaluate(el=>el.toDataURL('image/png'));
  const note = lang==='ru'?'В маленьком размере тёмные буквы лучше видны.':'Шағын өлшемде қою әріптер анық көрінеді.';
  const title = lang==='ru'?'Тест: моя афиша':'Сынақ: өз афишам';
  const photo = async name => {
    await p.evaluate(()=>document.fonts.ready);
    const g = await p.evaluate(()=>({
      width:innerWidth,height:innerHeight,dpr:devicePixelRatio,scrollX,scrollY,
      page:document.documentElement.scrollWidth,
      boxes:[...document.querySelectorAll('h1,[data-cover-lesson],[data-cover-save],[data-print-canvas],[data-print-note],[data-contrast-sample]')].map(e=>{
        const {x,y,width,height}=e.getBoundingClientRect();
        const s=getComputedStyle(e);return {tag:e.tagName,x,y,width,height,font:s.fontSize,color:s.color,bg:s.backgroundColor};
      }),
    }));
    assert(g.page <= g.width,'horizontal overflow at '+prefix+' '+name);
    const path = join(out,prefix+'-'+name+'.png');
    await p.screenshot({path,animations:'disabled'});
    images.push({name,path,...g});
    if(recording) await p.waitForTimeout(name==='04-explanation'?3400:2200); // Hold visible states for the proof recording.
  };
  try {
    await p.goto(url(site,lang));
    const link=p.locator('a[href$="#create/cover"]').first();
    await link.waitFor();
    await photo('01-site');
    const t0=performance.now();
    await link.click();
    assert.equal(new URL(p.url()).pathname,web.pathname);
    await q('[data-cover-play]').waitFor();
    assert.equal(await p.locator('html').getAttribute('lang'),lang);
    const time=Math.round(performance.now()-t0);
    await photo('02-cover');
    const first=await canvas();
    await q('[data-print-cell="5"]').press('Enter');
    assert.notEqual(await canvas(),first);
    await q('[data-cover-undo]').click();
    assert.equal(await canvas(),first);
    await q('[data-cover-title]').fill(title);
    await q('[data-cover-observation]').fill(note);
    await q('[data-cover-swap]').click();
    const image=await canvas();
    assert.notEqual(image,first);
    await photo('03-observation');
    await q('[data-cover-lesson]').click();
    await q('[data-lesson="cover-contrast"]').waitFor();
    const ratio=await q('[data-contrast-value]').textContent();
    await q('[data-contrast-toggle]').press('Enter');
    assert.notEqual(await q('[data-contrast-value]').textContent(),ratio);
    await q('input[name="cover-contrast/transfer"][value=light]').check();
    await q('[data-lesson=cover-contrast] form button[type=submit]').click();
    await q('[data-status=incorrect]').waitFor();
    await q('input[name="cover-contrast/transfer"][value=dark]').check();
    await q('[data-lesson=cover-contrast] form button[type=submit]').click();
    await q('[data-status=correct]').waitFor();
    await photo('04-explanation');
    await q('[data-return-cover]').click();
    assert.equal(await canvas(),image,'same pixels after lesson');
    assert.equal(await q('[data-cover-observation]').inputValue(),note);
    await q('[data-cover-save]').click();
    await p.waitForURL(u=>u.hash==='#print');
    await q('[data-save=saved]').waitFor();
    await q('[data-print-mode=guided]').waitFor();
    assert.equal(await canvas(),image,'persisted project uses actual cover');
    assert.equal(await q('[data-print-note]').inputValue(),note);
    await photo('05-project');
    await p.getByRole('button',{name:lang==='ru'?'Настройки':'Баптаулар',exact:true}).click();
    await q('dialog[open] input[value=studio]').check();
    await q('dialog[open] .preference-language select').selectOption(lang==='ru'?'kk':'ru');
    await q('dialog[open].preferences-dialog footer button').click();
    await q('[data-print-mode=studio]').waitFor();
    assert.equal(await canvas(),image);
    const newLanguage=lang==='ru'?'kk':'ru';
    await p.goto(url(web,newLanguage,'#projects'));
    const entry = q('[data-project-slot]').filter({hasText:title});
    await entry.waitFor();
    const slot=await entry.getAttribute('data-project-slot');
    assert.equal(await entry.count(),1,'one committed project');
    await entry.click();
    await q('[data-print-mode=studio]').waitFor();
    assert.equal(await q('[data-print-note]').inputValue(),note);
    assert.equal(await canvas(),image);
    // A cold reload of the saved document shell, then read/act without a network.
    await p.evaluate(async()=>{await navigator.serviceWorker.ready;});
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:6000});
    await c.setOffline(true);
    await p.reload();
    await q('[data-print-mode=studio]').waitFor();
    assert.equal(await q('[data-print-note]').inputValue(),note);
    assert.equal(await canvas(),image);
    const copy=q('.cover-project-links button').first();
    await copy.click();
    await q('[data-status=correct]').waitFor();
    await q('.bagyt-learning__model').click();
    await q('[data-save=saved]').waitFor();
    assert.equal(await canvas(),image,'offline lesson return returns to existing slot');
    await photo('06-offline-return');
    assert.deepEqual(errors,[]);
    console.log(prefix,'PASS all',time+' ms Site click→editor (local sample)');
    return {prefix,slot,firstGestureMs:time,sha256Canvas:sums(image),images};
  } finally {await c.close();}
}

async function conflict(browser) {
  const c=await browser.newContext({viewport:{width:1280,height:800}});
  try{
    const a=openHidden(await c.newPage()),b=openHidden(await c.newPage());
    a.setDefaultTimeout(8000);b.setDefaultTimeout(8000);
    await a.goto(url(web,'ru','#create/cover'));
    await a.locator('[data-cover-title]').fill('Одна исходная обложка');
    await a.locator('[data-cover-save]').click();
    await a.locator('[data-save=saved]').waitFor();
    await b.goto(url(web,'ru','#print'));
    await b.locator('[data-save=saved]').waitFor();
    const apply=async(page,text)=>{
      await page.locator('[data-print-note]').fill(text);
      await page.locator('[data-print-save]').click();
    };
    await apply(a,'Запись из первой вкладки.');
    await a.locator('[data-save=saved]').waitFor();
    await apply(b,'Отдельная запись второй вкладки.');
    await b.locator('[data-save=storeConflict]').waitFor();
    assert.equal(await b.locator('[data-print-note]').inputValue(),'Отдельная запись второй вкладки.');
    await b.getByRole('button',{name:'Сохранить правки как отдельный проект',exact:true}).click();
    await b.locator('[data-save=saved]').waitFor();
    assert.equal(await b.locator('[data-print-note]').inputValue(),'Отдельная запись второй вкладки.');
    await a.goto(url(web,'ru','#projects'));
    const projects=a.locator('[data-project-slot]').filter({hasText:'Одна исходная обложка'});
    await a.waitForFunction(()=>document.querySelectorAll('.vp-open[data-project-slot]').length===2);
    assert.equal(await projects.count(),2);
    const slots=await projects.evaluateAll(els=>els.map(e=>e.dataset.projectSlot));
    assert.equal(new Set(slots).size,2);
    const notes=[];
    for(const slot of slots){
      await a.locator('[data-project-slot="'+slot+'"]').click();
      await a.locator('[data-save=saved]').waitFor();
      notes.push(await a.locator('[data-print-note]').inputValue());
      await a.goto(url(web,'ru','#projects'));
    }
    assert.deepEqual(notes.sort(),['Запись из первой вкладки.','Отдельная запись второй вкладки.'].sort());
    console.log('PASS: real two-tab write conflict, original kept, distinct recovered copy');
    return {slots,notes};
  } finally {await c.close();}
}

(async()=>{
  const b = await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage'],slowMo:recording?160:0});
  try{
    const cases=[
      ['ru',1440,900,true],['kk',1280,800],['ru',1024,768],['kk',768,1024],['ru',390,844],['kk',320,640],
    ];
    const results=[];
    for(const args of (recording?cases.slice(0,1):cases))results.push(await route(b,...args));
    const recovery=recording?null:await conflict(b);
    writeFileSync(join(out,'cover-contrast.json'),JSON.stringify({browser:b.version(),results,recovery},null,2));
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

