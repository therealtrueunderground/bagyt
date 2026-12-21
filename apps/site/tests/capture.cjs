// Refresh the product tour against the real, locally served production Web.
// Each run starts empty. Never capture a regular browser profile or a family code.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const web = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert.equal(web.hostname, '127.0.0.1');
const output = process.env.BAGYT_CAPTURE_DIR || path.join(__dirname,'../public/workspaces');

async function capture(browser, lang) {
  const page = await browser.newPage({
    viewport:{width:1280,height:900},reducedMotion:'reduce',serviceWorkers:'block',
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === web.origin
    ? route.continue() : route.abort());
  const q = s => page.locator(s);
  const go = (id,source='') => page.goto(web.origin + '/?lang=' + lang + '&topic=' + encodeURIComponent(id) + source + '#atlas');
  // The workshop and the personal path live under "More"; every section keeps its address.
  const nav = id => page.evaluate(hash => { location.hash = hash; }, '#' + id);
  // Secondary fields sit in closed disclosures; open every one around the field.
  const unfold = s => q(s).first().evaluate(el => {
    for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
  });
  const saved = () => q('[data-save=saved]').waitFor();
  async function pin(n) {
    await q('[data-v1-pin-project]').click();
    await nav('projects');
    await q('[data-project-slot]').nth(n - 1).waitFor();
    await q('[data-v1-thumb]').nth(n - 1).waitFor();
  }
  async function shot(name, selector) {
    await q(selector).first().waitFor();
    if (process.env.BAGYT_NARROW_ONLY && name !== 'narrow') return;
    await page.evaluate(() => document.fonts.ready.then(() => scrollTo(0,0)));
    await page.mouse.move(0,0);
    assert.equal(await q('[data-family-code], [data-family-input], [data-family-result]').count(),0);
    assert.equal(await q('.v1-shell').getAttribute('lang'), lang);
    assert.deepEqual(errors,[]);
    const png = await page.screenshot({animations:'disabled',path:path.join(output,lang+'-'+name+'.png')});
    console.log(lang,name,png.length);
  }
  try {
    await go('catalog:profession');
    await shot('atlas','[data-atlas-open^="profession:"]');
    await go('phenomenon:light');
    await q('[data-probe-distance]').fill('60');
    await q('[data-probe-continue]').click();
    await saved();
    await shot('light','[data-light-width]');
    assert.match(await q('[data-light-width]').textContent(), /32\s/);
    await q('[data-light-depth]').fill('40');
    await q('[data-light-save]').click();
    await saved();
    assert.match(await q('[data-light-width]').textContent(), /48\s/);
    await shot('near','[data-light-width]');
    await pin(1);
    await go('profession:guide','&source=charyn');
    await q('[data-probe-continue]').click();
    await q('[data-guide-text='+lang+']').waitFor();
    await unfold('[data-guide-strategy]');
    await q('[data-guide-strategy]').selectOption('keep');
    await q('[data-guide-save]').click();
    await saved();
    await shot('guide','[data-guide-duration=ru]');
    await pin(2);
    await nav('workshop');
    await q('[data-v1-start-tool=plan]').click();
    await q('canvas[data-plan-ready=true]').waitFor();
    await q('#project-title').fill(lang==='ru'?'Читальный зал':'Оқу залы');
    await q('#project-title').press('Enter');
    await saved();
    for (const [type,x,y] of [['table',90,110],['table',320,110],['bench',95,230],['bench',330,230],['plant',40,40],['plant',470,40]]) {
      await q('[data-add='+type+']').click();
      await saved();
      for(const [axis, val] of [['x',x],['y',y]]){
        const input=q('[data-coordinate='+axis+']');
        await unfold('[data-coordinate='+axis+']');
        await input.fill(String(val));
        await input.press('Enter');
        await saved();
        assert.equal(await input.inputValue(),String(val));
      }
    }
    await shot('plan','canvas[data-plan-ready=true]');
    await pin(3);
    await shot('projects','[data-project-slot]');
    await page.setViewportSize({width:390,height:844});
    await shot('narrow','[data-v1-thumb]');
    if (process.env.BAGYT_NARROW_ONLY) return;
    await page.setViewportSize({width:1280,height:900});
    await nav('path');
    await q('#v1-path-note').fill(lang==='ru'?
      'В школьной библиотеке хочется поставить ещё один стол. Где он поместится, если оставить проход вдоль стены?':
      'Мектеп кітапханасына тағы бір үстел қойғым келеді. Қабырға бойында өтетін орын қалу үшін үстелді қай жерге қойған дұрыс?');
    await q('.vp-paper button[type=submit]').click();
    await shot('path','.vp-paper [role=status]');
  } finally { await page.close(); }
}

(async () => {
  // Only the visually inspected, synthetic H/A native capture is approved.
  // Do not silently substitute a screenshot from the browser here.
  if (process.env.BAGYT_ARCH_CAPTURE) {
    const fs = require('node:fs');
    const png = fs.readFileSync(process.env.BAGYT_ARCH_CAPTURE);
    assert.equal(require('node:crypto').createHash('sha256').update(png).digest('hex'),
      '8649379ca04a117bee27143f14ae034641a6bef893201d7d55d17ad4561881c2');
    fs.writeFileSync(path.join(output,'arch-plan.png'),png);
  }
  const browser = await chromium.launch(process.env.BAGYT_BROWSER ? {executablePath:process.env.BAGYT_BROWSER} : {});
  try { for (const lang of ['ru','kk']) await capture(browser,lang); }
  finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
