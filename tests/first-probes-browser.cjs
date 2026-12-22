// Production loopback QA. Brand-new synthetic browser profiles, no partner or pupil data.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const root = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4242/');
assert(['localhost','127.0.0.1','[::1]'].includes(root.hostname));
const out = process.env.BAGYT_EVIDENCE || '.cache/first-probes';
fs.mkdirSync(out,{recursive:true});
const cases = [
  {lang:'ru',width:1366,height:768,deviceScaleFactor:1},
  {lang:'kk',width:360,height:740,deviceScaleFactor:2},
  {lang:'ru',width:320,height:650,deviceScaleFactor:2,forcedColors:'active'},
];

async function check(browser, {lang,width,height,deviceScaleFactor,forcedColors}) {
  const touch=width<500;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,hasTouch:touch,isMobile:touch,forcedColors});
  const errors=[], outside=[];
  context.on('request', request=>{
    const url=new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.origin!==root.origin) outside.push(url.hostname);
  });
  const page=openHidden(await context.newPage());
  page.setDefaultTimeout(11_000);
  page.on('pageerror', error=>errors.push(error.message));
  const q=s=>page.locator(s);
  const url=fragment=>new URL('?lang='+lang+fragment,root).href;
  const shots=[];
  const shot=async name=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal page overflow');
    const file=lang+'-'+width+'-'+name+'.png';
    await page.screenshot({path:path.join(out,file),animations:'disabled'});
    shots.push(file);
  };
  const press=async selector=>touch?q(selector).tap():q(selector).press('Enter');
  try {
    await page.goto(url('#home'));
    assert.equal(await q('input[type=password]').count(),0);
    const overview=await q('[data-entry-trial]').evaluateAll(links=>links.map(link=>{
      const box=link.getBoundingClientRect();
      return [link.dataset.entryTrial,Math.round(box.top),Math.round(box.bottom),Math.round(box.width),Math.round(box.height)];
    }));
    assert.equal(overview.length,2);
    assert(overview.every(([,top,bottom,w,h])=>top>=0&&bottom<=height&&w>=44&&h>=44),JSON.stringify(overview));
    await shot('01-home');
    await press('[data-entry-trial=charyn]');
    assert.equal(new URL(page.url()).hash,'#atlas/charyn');
    await q('[data-charyn-first]').waitFor();
    assert(await q('.vc-history img').evaluate(async img=>{await img.decode(); return img.naturalWidth===1280&&!!img.alt}));
    await shot('02-charyn-start');
    await press('[data-charyn-first]');
    assert.equal(await q('[data-charyn-question=visitors]').getAttribute('aria-pressed'),'true');
    assert.equal(await q('[data-charyn-source=decree]').getAttribute('aria-pressed'),'true');
    await q('[data-charyn-verdict=unsupported]:focus').waitFor();
    const unknown=await q('[data-charyn-verdict]').innerText();
    assert.match(unknown,/нет даты первого визита|келген күні жоқ/);
    await shot('03-charyn-open-question');
    await q('[data-charyn-question=park]').click();
    assert.match(await q('[data-charyn-verdict=supported]').innerText(),/2004/);
    await q('[data-charyn-source=unesco]').click();
    await q('[data-charyn-question=reserve]').click();
    assert.match(await q('[data-charyn-verdict=supported]').innerText(),/2018/);
    await q('[data-charyn-role=curator]').click();
    const orig=await q('[data-reading-caption]').innerText();
    await q('[data-reading-detail=image]').check();
    const edited=await q('[data-reading-caption]').innerText();
    assert.notEqual(orig,edited);
    await shot('04-charyn-caption');
    await page.reload();
    await q('[data-charyn-role=curator][aria-pressed=true]').waitFor();
    assert.equal(await q('[data-reading-caption]').innerText(),edited);
    await q('.vc-transfer summary').click();
    await q('[data-charyn-transfer=poster]').click();
    await q('[data-charyn-transfer-result=retry]').waitFor();
    await q('[data-charyn-transfer=record]').click();
    await q('[data-charyn-transfer-result=supported]').waitFor();
    await shot('05-charyn-transfer');
    await q('.vc-exit').click();
    await q('[data-entry-trial=moon]').waitFor();
    await press('[data-entry-trial=moon]');
    assert.equal(new URL(page.url()).hash,'#atlas/moon');
    await q('[data-moon-phase=first]').waitFor();
    await q('[data-moon-phase=first]').click();
    assert.equal(await q('[data-moon-light]').getAttribute('data-moon-side'),'right');
    assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),.5);
    await q('[data-flagship-moon] button').filter({hasText:/Запомнить|белгілеу/}).first().click();
    await q('[data-moon-phase=third]').click();
    assert.equal(await q('[data-moon-light]').getAttribute('data-moon-side'),'left');
    assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),.5);
    assert.match(await q('[data-moon-comparison]').innerText(),lang==='ru'?/справа.*слева/s:/оң жақта.*сол жақта/s);
    await shot('06-moon-comparison');
    await q('[data-moon-phase=full]').click();
    assert.equal(Number(await q('[data-moon-light]').getAttribute('data-moon-light')),1);
    await q('[data-flagship-moon] a[href="#home"]').click();
    await q('[data-entry-trial=charyn]').waitFor();
    await q('[data-entry-trial=charyn]').click();
    await q('[data-charyn-role=curator][aria-pressed=true]').waitFor();
    assert.equal(await q('[data-reading-caption]').innerText(),edited);
    if (width===360) {
      await page.waitForFunction(()=>!!navigator.serviceWorker?.controller,{},{timeout:15_000});
      await context.setOffline(true);
      await page.reload({waitUntil:'domcontentloaded'});
      await q('[data-reading-caption]').waitFor();
      assert.equal(await q('[data-reading-caption]').innerText(),edited);
      await q('.vc-exit').click();
      await q('[data-entry-trial=moon]').click();
      await q('[data-moon-phase=full]').click();
      assert.equal(await q('[data-moon-light]').getAttribute('data-moon-side'),'whole');
      await shot('07-offline');
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(outside,[]);
    return {lang,width,height,deviceScaleFactor,forcedColors:forcedColors||null,input:touch?'touch':'keyboard first',overview,openQuestion:unknown,caption:edited,offline:width===360,externalRequests:outside.length,pageErrors:errors.length,shots};
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
  try {
    const results=[];
    for(const scenario of cases) {
      const result=await check(browser,scenario);
      console.log(scenario.lang,scenario.width,'PASS');
      results.push(result);
    }
    fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({chromium:browser.version(),results},null,2));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
