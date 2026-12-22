// Production UI only; use fresh test profiles. No live requests by default.
// BAGYT_PROD_DIR=.cache/launch/web-4230 BAGYT_LIVE_MEDIA=1 BAGYT_LIVE_YOUTUBE=1 node tests/lesson-media-browser.cjs
// BAGYT_CLIENT=desktop|mobile uses that production bundle/CSP and synthetic IPC,
// never a native result. Use arch-smoke.sh for a real desktop binary.
const openHidden = require('./lesson-steps.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const platform = process.env.BAGYT_CLIENT || 'web';
assert(['desktop','mobile','web'].includes(platform));
const web = platform === 'web';
const root = resolve(__dirname, '../apps', platform);
const loopback=process.env.BAGYT_URL?new URL(process.env.BAGYT_URL):null;
if(loopback)assert(web&&loopback.protocol==='http:'&&loopback.hostname==='127.0.0.1'&&loopback.pathname==='/app/');
const dist = resolve(process.env.BAGYT_PROD_DIR || join(root, 'dist'));
const proof = resolve(process.env.BAGYT_EVIDENCE || '.cache/lesson-media-' + platform);
const live = process.env.BAGYT_LIVE_MEDIA === '1';
const youtube = web && process.env.BAGYT_LIVE_YOUTUBE === '1';
const metric = v => {
  const box = v.getBoundingClientRect();
  return { width:box.width, height:box.height, top:box.top, bottom:box.bottom, screen:innerHeight,
    focused:document.activeElement===v, controls:v.controls, currentTime:v.currentTime,
    videoWidth:v.videoWidth, videoHeight:v.videoHeight, paused:v.paused, volume:v.volume,
    track:v.textTracks?.[0]?.language, cues:v.textTracks?.[0]?.cues?.length,
    decoded:v.getVideoPlaybackQuality?.().totalVideoFrames };
};
function verifyAspect(dim) {
  assert(dim.width > 0 && Math.abs(dim.height - dim.width*9/16)<1, JSON.stringify(dim));
}
const report = { platform, scope:web?'Web':'Browser preview with real CSP and synthetic IPC, not native runtime',
  entry:readFileSync(join(dist,'index.html'),'utf8').match(/assets\/index-[^"]+\.js/)?.[0], live, youtube, results:[] };

async function run(browser, base, lang, width, height, dpr) {
  const ctx = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:dpr, locale:lang+'-'+(lang==='ru'?'RU':'KZ'),
    hasTouch:width<570, isMobile:width<570, serviceWorkers:'block' });
  const page = openHidden(await ctx.newPage());
  const t = (ru, kk) => lang === 'kk' ? kk : ru;
  const row = { lang,width,height,dpr,errors:[],external:[] };
  report.results.push(row);
  const shot = label => page.screenshot({path:join(proof, lang+'-'+width+'-'+label+'.png'),animations:'disabled',scale:'css'});
  const button = name => page.getByRole('button',{name,exact:true});
  const waitFilm = (test, arg) => page.waitForFunction(test, arg, {timeout:24000});
  const media = page.locator('.bagyt-learning__player video');
  const chapters = page.locator('[aria-labelledby="learning-video"] li button');
  const close = button(t('Закрыть плеер','Ойнатқышты жабу'));
  page.setDefaultTimeout(8500);
  page.on('pageerror', error=>row.errors.push(error.message));
  let allowNasa = false, allowYoutube = false;
  await ctx.route(u=>/^https?:$/.test(u.protocol) && u.origin !== new URL(base).origin, route=>{
    const { hostname } = new URL(route.request().url());
    if (!row.external.includes(hostname)) row.external.push(hostname);
    if (hostname === 'assets.science.nasa.gov' && allowNasa) return route.continue();
    if (allowYoutube && /(^|\.)(youtube-nocookie\.com|youtube\.com|googlevideo\.com|googleapis\.com|ytimg\.com|gstatic\.com)$/.test(hostname)) return route.continue();
    return route.abort();
  });
  if (!web) {
    await page.exposeFunction('lessonTestIpc', command=>{
      if (command === 'project_list') return [];
      if (command === 'project_read') return null;
      throw Error('Unexpected guest operation ' + command);
    });
    await page.addInitScript(()=>{ window.__TAURI_INTERNALS__ = {invoke:(command, args)=>window.lessonTestIpc(command, args)}; });
  }
  try {
    await page.goto(new URL('?lang='+lang+'#learn/moon-phases',base).href,{waitUntil:'domcontentloaded'});
    const cover = page.locator('.lesson-film-cover');
    await cover.waitFor(); await page.evaluate(()=>document.fonts.ready);
    await shot('lesson');
    await button(t('Видео','Бейне')).click();
    if (width >= 570) await cover.hover();
    assert.notEqual(await cover.evaluate(node=>getComputedStyle(node).backgroundImage),'none','Cover lost on hover');
    await shot('before-click');
    row.cover = await cover.evaluate(metric);
    verifyAspect(row.cover);
    assert.deepEqual(row.external,[]);
    assert.equal(await page.locator('.bagyt-learning__player iframe, .bagyt-learning__player video').count(),0);
    assert.equal(await page.locator('.lesson-youtube').count(),web && row.cover.width>=356 ? 1 : 0);
    await chapters.first().click();
    await page.getByRole('status').filter({hasText:t('Видео не загрузилось.', 'Бейне жүктелмеді.')}).waitFor();
    assert.deepEqual(row.external,['assets.science.nasa.gov']);
    await shot('blocked');
    await close.click();
    assert(await chapters.first().evaluate(el=>el===document.activeElement));
    await ctx.setOffline(true);
    await page.getByRole('status').filter({hasText:t('Нет сети.', 'Желі жоқ.')}).waitFor();
    assert(await chapters.first().isDisabled());
    await ctx.setOffline(false);
    await cover.waitFor();
    row.blocked = 'local text retained; focus returned; offline disabled; no auto-restart';
    if (live) {
      allowNasa = true;
      await chapters.first().click();
      await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');
        return v?.readyState>=2 && Math.abs(v.currentTime-17)<.25 && v.textTracks[0]?.cues?.length>0;});
      row.open = await media.evaluate(metric);
      assert(row.open.controls && row.open.focused && row.open.track === 'en' && row.open.cues>0);
      assert(row.open.top>=-1 && row.open.bottom<=height+1, JSON.stringify(row.open));
      verifyAspect(row.open);
      await shot('loaded');
      await button(t('Повторить фрагмент','Үзіндіні қайталау')).click();
      await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');return v&&!v.paused&&v.currentTime>17.65&&v.videoWidth>0;});
      row.play = await media.evaluate(metric);
      await shot('playing');
      await media.evaluate(v=>{v.pause();v.volume=.37;});
      row.pause = await media.evaluate(metric);
      assert(row.pause.paused && Math.abs(row.pause.volume-.37)<.01);
      if (width===1366) {
        row.fullscreen = await media.evaluate(async v=>{
          await v.requestFullscreen(); const full = document.fullscreenElement===v;
          await document.exitFullscreen(); return full && !document.fullscreenElement;
        });
        assert(row.fullscreen);
      }
      await media.evaluate(v=>{v.currentTime=67.55;return v.play();});
      await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.paused&&Math.abs(v.currentTime-68)<.30;});
      row.firstEnd = await media.evaluate(metric);
      await chapters.nth(1).click();
      await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.readyState>=2&&Math.abs(v.currentTime-68)<.25;});
      row.second = await media.evaluate(metric);
      assert(row.second.focused);
      await media.evaluate(v=>{v.currentTime=152.55;return v.play();});
      await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.paused&&Math.abs(v.currentTime-153)<.30;});
      row.secondEnd = await media.evaluate(metric);
      await close.click();
      assert(await chapters.nth(1).evaluate(el=>el===document.activeElement));
      if (width===1366) {
        await cover.click();
        await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');return !v?.paused && v?.currentTime>17.5 && v.currentTime<24;});
        row.coverPlay=await media.evaluate(metric);
        await close.click(); assert(await cover.evaluate(el=>el===document.activeElement));
      }
      await cover.waitFor();
    }
    if (youtube && width===1366) {
      await page.locator('.lesson-youtube summary').click();
      assert.deepEqual(row.external,['assets.science.nasa.gov']);
      allowYoutube=true;
      await page.locator('.lesson-youtube button').click();
      const iframe=page.locator('.bagyt-learning__player iframe');
      await iframe.waitFor();
      verifyAspect(await iframe.evaluate(metric));
      assert.match(await iframe.getAttribute('src'),/^https:\/\/www\.youtube-nocookie\.com\/embed\/u1oZ_2wMtzA\?start=12&end=42/);
      const frame=iframe.contentFrame();
      await frame.getByRole('button',{name:/Воспроизвести видео|Play video/}).first().click({timeout:18000});
      const provider=page.frames().find(f=>f.url().startsWith('https://www.youtube-nocookie.com/embed/'));
      assert(provider);
      await provider.waitForFunction(()=>Array.from(document.querySelectorAll('video')).some(v=>!v.paused&&v.videoWidth>0&&v.currentTime>12.30&&v.currentTime<42&&v.readyState>2),null,{timeout:25000});
      row.youtube=await provider.evaluate(()=>Array.from(document.querySelectorAll('video')).filter(v=>!v.paused&&v.videoWidth>0).map(v=>({time:v.currentTime,width:v.videoWidth,height:v.videoHeight})));
      assert(row.youtube.length);
      await shot('youtube');
      await close.click();
      assert.equal(await iframe.count(),0);
      allowYoutube=false;
    }
    await page.locator('[data-learning-step]').last().click();
    await page.locator('[data-learning-next-lesson]').click();
    await page.locator('[data-lesson=earth-layers]').waitFor();
    await button(t('Видео','Бейне')).click();
    await media.waitFor();
    await media.evaluate(v=>v.play());
    await waitFilm(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.currentTime>.5&&!v.paused&&v.videoWidth>0;});
    row.earth=await media.evaluate(metric);
    verifyAspect(row.earth);
    assert.equal(row.earth.track,lang);assert.equal(row.earth.cues,3);
    await shot('earth');
    await media.evaluate(v=>v.pause());
    const outline=page.locator('.bagyt-learning__contents');
    const links=outline.locator('a[href^="#learn/"]');
    row.models=[];
    for (let i=2;i<await links.count();i++) {
      if (!await outline.evaluate(el=>el.open)) await outline.locator(':scope > summary').click();
      const id=(await links.nth(i).getAttribute('href')).split('/')[1];
      const course=links.nth(i).locator('xpath=ancestor::details[parent::section][1]');
      if (!await course.evaluate(el=>el.open)) await course.locator(':scope > summary').click();
      await links.nth(i).click();
      await page.locator('[data-lesson="'+id+'"]').waitFor();
      const exercise=page.locator('.lesson-experiment');
      const slider=exercise.locator('input[type=range]');
      const sample=exercise.locator('[data-learning-sample-result]'),comparison=exercise.locator('[data-learning-source-result]');
      const value=await sample.count()?sample:await comparison.count()?comparison:exercise.locator('output,p[aria-live=polite],[data-contrast-value]');
      const before=await value.innerText();
      if (await slider.count()) await slider.press('ArrowRight');
      else if (await sample.count()) await exercise.locator('[data-learning-sample-repeat]').press('Enter');
      else if (await comparison.count()) await exercise.locator('[data-learning-source-select]').selectOption({index:1});
      else if (id==='cover-contrast') await exercise.locator('[data-contrast-toggle]').press('Enter');
      else await exercise.locator('select').selectOption({index:1});
      assert.notEqual(await value.innerText(),before,id);
      assert.equal(await page.locator('[data-status]').count(),0);
      assert.equal(await page.locator('.bagyt-learning__player').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,id);
      row.models.push(id);
      if (id==='station-scale' || id==='reading-evidence') await shot(id);
    }
    assert.deepEqual(row.models.toSorted(),['station-scale','station-volume','station-resources','signal-delay','observation-data',
      'sorter-observation','virtual-circuit','conveyor-motion','logic-condition','reading-evidence','cover-contrast',
      'history-draft','history-label','sample-variation','stellar-distance','stellar-background'].toSorted());
    assert.deepEqual(row.errors,[]);
    row.status='PASS';
  } catch (error) {
    row.status='FAIL';row.failure=error.message.split('\n').slice(0,5).join('\n');
    await shot('failed').catch(()=>{});
    process.exitCode=1;
  } finally {
    console.log(lang,width,row.status,row.failure||'');
    await ctx.close();
  }
}
async function main() {
  const {preview}=await import('vite');
  mkdirSync(proof,{recursive:true});
  const headers=web ? {} : {'Content-Security-Policy':require(join(root,'src-tauri/tauri.conf.json')).app.security.csp};
  const server=loopback?null:await preview({configFile:false,root,build:{outDir:dist},preview:{host:'127.0.0.1',port:0,headers}});
  try {
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage','--disable-background-networking']});
    report.browser=browser.version();
    const base=loopback?.href??'http://127.0.0.1:'+server.httpServer.address().port+'/';
    try {
      const profiles=[['ru',1366,768,1],['kk',1920,1080,1],['kk',360,740,2],['ru',1093,614,1.25]];
      for (const args of profiles) {
        if (process.env.BAGYT_WIDTH && String(args[1])!==process.env.BAGYT_WIDTH) continue;
        await run(browser,base,...args);
      }
      assert(report.results.length,'No matching profiles');
    } finally { await browser.close(); }
  } finally {
    await server?.close();
    writeFileSync(join(proof,'result.json'), JSON.stringify(report,null,2)+'\n');
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
