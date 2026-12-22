// Production loopback only. Fresh guest contexts, no storage injection.
// BAGYT_URL=http://127.0.0.1:4179 node tests/v1-home-browser.cjs [chromium|firefox|webkit]
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const engines = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const points = { guide:'profession:guide', light:'subject:light', plan:'concept:plan' };
const families = ['guide', 'light', 'plan', 'evidence', 'nature', 'print'];
const lenses = ['interest', 'subject', 'concept', 'profession', 'template'];

async function check(browser, lang, width) {
  const page = openHidden(await browser.newPage({ viewport:{width,height:800}, hasTouch:width<500, reducedMotion:'reduce' }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== base.origin) errors.push('nonlocal request');
  });
  page.setDefaultTimeout(6000);
  const q = css => page.locator(css);
  const help=q('[data-first-steps] > summary');
  const shot=async name=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' overflow');
    if(process.env.BAGYT_V1_SHOTS)await page.screenshot({animations:'disabled',
      path:path.join(process.env.BAGYT_V1_SHOTS,'orientation-'+lang+'-'+width+'-'+name+'.png')});
  };
  const goHome = async () => {
    await q('.v1-nav [data-section=home]').click();
    await q('.v1-home').waitFor();
    assert.equal(await q('.v1-shell').getAttribute('lang'),lang);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  try {
    await page.goto(new URL('?lang='+lang+'#home',base).href);
    await help.waitFor();
    assert.equal(await q('[data-first-steps][open]').count(),0,'no compulsory lesson');
    if(width<500)await help.tap();else await help.press('Enter');
    await q('[data-step-open=earth]').waitFor();
    assert.equal(await q('[data-step-choice=return]').count(),0,'no phantom work');
    await q('[data-step-choice=charyn]').press('Enter');
    await q('[data-step-open=charyn]').press('Escape');
    await q('[data-first-steps]:not([open]) > summary:focus').waitFor();
    await help.press('Enter');
    await q('[data-step-open=earth]').waitFor();
    await q('[data-first-steps]').scrollIntoViewIfNeeded();
    assert(await q('[data-first-steps] button').evaluateAll(buttons=>buttons.every(button=>{
      const rect=button.getBoundingClientRect();
      return rect.width>=44&&rect.height>=44;
    })),'small orientation target');
    await shot('home');
    await q('[data-step-open=earth]').click();
    await q('[data-atlas-node="concept:space-seasons"] [data-earth=motion]').waitFor();
    await q('.v1-nav [data-section=projects]').click();
    await q('.vp-shelf [data-first-steps][open]').waitFor();
    assert.equal(await q('[data-project-slot]').count(),0,'a visit cannot create work');
    await shot('empty-shelf');
    await q('[data-step-choice=charyn]').click();
    await q('[data-step-open=charyn]').click();
    await q('[data-atlas-node="phenomenon:evidence-charyn"] [data-charyn-question=reserve]').waitFor();
    await q('.v1-nav [data-section=path]').click();
    await q('.vp-path [data-first-steps] > summary').click();
    await q('[data-step-choice=make]').click();
    await q('[data-step-open=make]').click();
    await q('[data-v1-start-tool=guide]').waitFor();
    await goHome();
    const prompts = new Set();
    for (const depth of ['guided','studio','compare']) {
      await q('.v1-top button').filter({hasText:/Настройки|Баптаулар/}).click();
      await q('.web-settings select').selectOption(lang);
      await q('input[name=web-depth][value='+depth+']').check();
      await goHome();
      assert.equal(await q('.v1-shell').getAttribute('data-help-mode'),depth);
      assert.equal(await q('.v1-nav button').count(),5);
      assert.equal(await q('[data-home-start]').count(),3);
      assert.equal(await q('[data-home-catalog]').count(),lenses.length);
      if (depth !== 'studio') {
        const earth = q('[data-'+depth+'-open="phenomenon:space-earth"]');
        assert(await earth.locator('img').evaluate(async el => {
          await el.decode();
          return el.alt && el.naturalWidth === 540 && el.naturalHeight === 540;
        }));
        assert.equal(await q('[data-field-point]').count(), 0, 'Earth must not present the canyon');
        await earth.click();
        await q('[data-atlas-node="phenomenon:space-earth"] .be-earth').waitFor();
        await goHome();
        if (depth === 'compare') {
          await q('[data-compare-choice="profession:space-sensing"]').click();
          assert.equal(await q('.v1-earth-entry,[data-field-point]').count(), 0, 'The lake uses a different source');
          await q('[data-compare-open="profession:space-sensing"]').waitFor();
        }
      }
      const showCanyon = async () => {
        await q('[data-'+depth+'-choice="phenomenon:evidence-charyn"]').click();
        assert.equal(await q('.v1-earth-entry').count(), 0);
      };
      await showCanyon();
      const photo = q('.v1-field-image img');
      assert(await photo.evaluate(async el => {
        await el.decode();
        const r = el.getBoundingClientRect();
        return el.alt && el.naturalWidth === 1280 && el.naturalHeight === 960 &&
          Math.abs(r.width / r.height - 4 / 3) < .01;
      }), 'Missing or cropped source');
      for (const [key, target] of Object.entries(points)) {
        // Actions on narrow screens can scroll the photograph between checks.
        const box = await photo.boundingBox();
        const marker = q('[data-field-point='+key+']');
        const hit = await marker.boundingBox();
        assert(hit.width >= 44 && hit.height >= 44, 'small target');
        assert(hit.x >= box.x && hit.y >= box.y &&
          hit.x+hit.width <= box.x+box.width && hit.y+hit.height <= box.y+box.height);
        if (depth === 'studio') await marker.press('Enter');
        else await marker.click();
        await q('[data-field-target="'+target+'"]').waitFor();
        assert.equal(await marker.getAttribute('aria-pressed'),'true');
        assert.equal(await q('[data-field-point][aria-pressed=true]').count(),1);
        prompts.add(await q('#v1-field-view p').innerText());
        if (depth === 'compare') {
          await q('[data-field-target]').click();
          await q('[data-atlas-node="'+target+'"]').waitFor();
          await goHome();
          await showCanyon();
        }
      }
    }
    assert.equal(prompts.size,9,'depth or detail instructions repeated');
    for (const lens of lenses) {
      await q('[data-home-catalog='+lens+']').click();
      await q('[data-atlas-catalog='+lens+'][aria-selected=true]').waitFor();
      assert(await q('[data-atlas-open^="'+lens+':"]:visible').count() > 0);
      await goHome();
    }
    for (const group of families) {
      const item = '[data-home-question="phenomenon:'+group+'"]';
      for (const [kind,button] of [['phenomenon','.v1-question'],['profession','.v1-role']]) {
        await q(item+' '+button).click();
        await q('[data-atlas-node="'+kind+':'+group+'"]').waitFor();
        await goHome();
      }
    }
    const art = q('[data-home-question="phenomenon:print-art"]');
    assert.doesNotMatch(await art.innerText(), /Алгебра/i);
    await q('.v1-find').click();
    await q('dialog [role=searchbox]').fill(lang === 'ru' ? 'Мамандықтар' : 'Профессии');
    await q('dialog [data-match]').filter({hasText:lang === 'ru'?'Профессии':'Мамандықтар'}).first().click();
    await q('[data-atlas-catalog=profession][aria-selected=true]').waitFor();
    await goHome();
    const choices = q('[data-home-interest]');
    const visibleChoices = await choices.count();
    assert(visibleChoices >= 4 && visibleChoices <= 6, 'Discovery is not limited to one story');
    const chosen = await choices.first().getAttribute('data-home-interest');
    await choices.first().click();
    await q('[data-atlas-node="'+chosen+'"]').waitFor();
    await goHome();
    await q('[data-home-start=plan]').click();
    await q('canvas[data-plan-ready=true]').waitFor();
    await q('[data-add=table]').click();
    await q('[data-save=saved]').waitFor();
    await goHome();
    await q('.v1-resume').waitFor();
    await page.reload();
    await q('.v1-resume').waitFor();
    await q('.v1-top button').filter({hasText:/Настройки|Баптаулар/}).click();
    await q('.web-settings [data-first-steps] > summary').click();
    await q('[data-step-choice=return]').click();
    await q('[data-first-steps]').scrollIntoViewIfNeeded();
    await shot('resume');
    await q('[data-step-open=return]').click();
    await q('[data-project-slot]').waitFor();
    assert.equal(await q('[data-project-slot]').count(),1);
    await shot('shelf');
    await goHome();
    await q('.v1-find').click();
    await q('[data-search-scope=own]').click();
    const input = q('dialog [role=searchbox]');
    await input.fill(lang === 'ru' ? 'пространства план' : 'жоспары кеңістік');
    assert.equal(await q('dialog [data-match]').count(),1);
    await input.press('Enter');
    await q('canvas[data-plan-ready=true]').waitFor();
    assert.equal(await q('button.object').count(),1);
    await q('.v1-find').click();
    await q('[data-search-scope=roles]').click();
    await input.fill(lang === 'ru' ? 'архитектор' : 'сәулетші');
    assert(await q('dialog [data-match]').count() > 0);
    for(const match of await q('dialog [data-match] small').allTextContents()) {
      assert.equal(match,lang === 'ru' ? 'Профессия' : 'Мамандық');
    }
    await input.press('Escape');
    assert.equal(await q('dialog[open]').count(),0);
    assert.deepEqual(errors,[]);
    console.log({lang,width,prompts:prompts.size,catalogs:lenses.length,deepLinks:families.length*2});
  } finally { await page.close(); }
}

(async () => {
  const engine=process.argv[2] || 'chromium';
  const browser = await engines[engine].launch(engine==='chromium'?{executablePath:process.env.BAGYT_CHROMIUM||process.env.BAGYT_BROWSER||undefined}:{});
  try {
    await check(browser,'ru',1366);
    await check(browser,'kk',320);
    const fallback = openHidden(await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block'}));
    fallback.setDefaultTimeout(6000);
    await fallback.route('**/*.jpg', route => route.abort());
    await fallback.goto(base.href);
    await fallback.locator('[data-guided-choice="phenomenon:evidence-charyn"],[data-studio-choice="phenomenon:evidence-charyn"],[data-compare-choice="phenomenon:evidence-charyn"]').click();
    await fallback.locator('.v1-field-image[data-missing=true]').waitFor();
    for (const [key, target] of Object.entries(points)) {
      await fallback.locator('[data-field-point='+key+']').click();
      await fallback.locator('[data-field-target="'+target+'"]').waitFor();
    }
    await fallback.close();
    console.log('Text alternative passed with missing JPEG');
  } finally { await browser.close(); }
})().catch(err => {console.error(err);process.exitCode=1;});
