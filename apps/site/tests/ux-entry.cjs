// Compare the first viewport of the two real Site/Web builds using fresh profiles.
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const site = new URL(process.env.BAGYT_SITE || 'http://127.0.0.1:4204/');
const expected = process.env.BAGYT_ENTRY || '#learn/stellar-distance';
const out = path.resolve(process.env.BAGYT_EVIDENCE || '.cache/site-ux');
if (!['localhost', '127.0.0.1'].includes(site.hostname) || !['#home','#learn','#learn/conveyor-motion','#learn/stellar-distance'].includes(expected)) throw Error('Only local Site/Web QA');
mkdirSync(out, {recursive:true});

(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage']});
 const result=[];
 try {
  for(const [lang,width,height] of [['ru',1440,900],['kk',360,740],['ru',320,740]]){
   const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
   const page=await context.newPage();
   const errors=[]; page.on('pageerror',e=>errors.push(e.message));
   await context.route('**/*', route => ['127.0.0.1','localhost'].includes(new URL(route.request().url()).hostname)?route.continue():route.abort());
   const url=new URL(site); url.searchParams.set('lang',lang);
   await page.goto(url.href);
   const cta=page.locator('[data-optics-continue] a.action').first();
   await cta.waitFor({state:'visible'});
   const record=await page.evaluate(()=>{
    const box=s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r ? [Math.round(r.top),Math.round(r.bottom)] : null};
    return {title:document.querySelector('main h1')?.textContent,width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,hero:box('[data-optics-scene]'),action:box('[data-optics-continue] a.action')};
   });
   const name=lang+'-'+width;
   await page.screenshot({path:path.join(out,name+'-site.png'),animations:'disabled'});
   const link=new URL(await cta.getAttribute('href'));
   assert.equal(link.searchParams.get('lang'),lang);assert.equal(link.hash,expected);
   assert.ok(link.hostname==='127.0.0.1'||link.hostname==='localhost');
   await cta.click();
   await page.waitForURL(link.href);
   await page.locator(expected.startsWith('#learn')?'[data-lesson] h1':'.bagyt-home h1').waitFor({state:'visible'});
   await page.screenshot({path:path.join(out,name+'-web.png'),animations:'disabled'});
   assert.equal(await page.locator('html').getAttribute('lang'),lang);
   assert.deepEqual(errors,[]);
   assert.ok(record.action[1]<=height,'start action must be above fold');
   assert.ok(record.scrollWidth<=width+1,'horizontal overflow');
   if(expected==='#home') assert.equal(await page.locator('[data-entry-trial]').count(),2);
   result.push({lang,...record,landing:expected,webTitle:await page.locator('main h1').first().textContent()});
   await context.close();
  }
  writeFileSync(path.join(out,'result.json'),JSON.stringify({browser:browser.version(),result},null,2)+'\n');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
