// Test the first meaningful gesture through the actual production Site + Web.
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const web = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4494/');
const site = new URL(process.env.BAGYT_SITE || 'http://127.0.0.1:4495/');
assert.equal(web.hostname,'127.0.0.1');
assert.equal(site.hostname,'127.0.0.1');
const out = process.env.BAGYT_EVIDENCE || '.cache/user-experience-review';
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox']});
  try {
    for (const [lang,width,height] of [['ru',1366,768],['ru',320,650],['kk',390,740]]) {
      const context=await browser.newContext({viewport:{width,height},hasTouch:width<600,isMobile:width<600,deviceScaleFactor:width<600?2:1,acceptDownloads:true});
      const page=openHidden(await context.newPage()), errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const q=s=>page.locator(s);
      const langURL=(base,hash='')=>new URL('?lang='+lang+hash,base).href;
      const png=sel=>q(sel).evaluate(c=>c.toDataURL());
      const shot=async name=>{
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await page.screenshot({path:path.join(out,lang+'-'+width+'-'+name+'.png'),animations:'disabled'});
      };
      try {
        await page.goto(langURL(site));await shot('01-site');
        if(await q('.menu-toggle').isVisible())await q('.menu-toggle').click();
        await q('.header a[href$="#home"]:visible').click();
        await q('[data-entry-art]').waitFor();
        const colors=await page.evaluate(()=>[getComputedStyle(document.querySelector('.entry-exhibit h1')).color,getComputedStyle(document.querySelector('.entry-exhibit')).backgroundColor]);
        const expectedColors=process.env.BAGYT_EXPECT_EDITORIAL==='a9'
          ? ['rgb(24, 46, 42)','rgb(246, 245, 237)'] : ['rgb(255, 244, 217)','rgb(20, 43, 60)'];
        assert.deepEqual(colors,expectedColors);
        await shot('02-home-before-gesture');
        const before=await png('[data-entry-art]');
        await q('[data-entry-swap]').click();
        assert.equal(await q('[data-entry-swap]').getAttribute('aria-pressed'),'true');
        const chosen=await png('[data-entry-art]');
        assert.notEqual(chosen,before);
        await shot('03-home-after-gesture');
        await q('[data-create-entry=cover]').click();
        assert.equal(new URL(page.url()).hash,'#create/cover/swapped');
        assert.equal(await png('[data-cover-play] [data-print-canvas]'),chosen);
        await q('[data-cover-design] summary').click();
        const mini='[data-cover-thumbnail]';
        const thumb=await q(mini).getAttribute('src');
        assert.match(thumb,/^data:image\/png;/);
        assert.equal(Math.round((await q(mini).boundingBox()).width),96);
        await q('[data-cover-swap]').click();
        assert.notEqual(await q(mini).getAttribute('src'),thumb);
        await q('[data-cover-undo]').click();
        assert.equal(await q(mini).getAttribute('src'),thumb);
        await shot('04-cover-actual-thumbnail');
        await q('[data-cover-color] summary').click();
        await q('[data-cover-detour=contrast]').click();
        await q('[data-return-cover]').click();
        assert.equal(await png('[data-cover-play] [data-print-canvas]'),chosen);
        const [download]=await Promise.all([page.waitForEvent('download'),q('[data-print-png]').click()]);
        assert.equal(download.suggestedFilename(),'bagyt-cover.png');
        await q('[data-cover-exit]').click();
        await q('[data-section=workshop]').click();
        await q('.workshop-further a[href="#engineering"]').waitFor();
        await q('[data-v1-more]').click();
        await q('dialog[open] [data-section=community]').waitFor();
        await shot('05-other-destinations');
        await q('dialog[open] [data-section=community]').click();
        await q('[data-contest-section=community]').waitFor();
        await q('.v1-find').click();
        await q('.v1-search input').fill(lang==='ru'?'Ток в учебной цепи':'Оқу тізбегіндегі ток');
        await q('.v1-search input').press('Enter');
        await page.waitForURL(url=>url.hash==='#learn/virtual-circuit');
        await page.goto(langURL(web,'#atlas/moon'));
        await q('[data-moon-to-explanation]').click();
        await page.waitForURL(url=>url.hash==='#learn/moon-phases');
        assert.deepEqual(errors,[]);
        console.log(lang,width,'PASS: Site, real image handoff, thumbnail+undo, Atlas return, PNG, navigation, search, Moon bridge');
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
