// Exercise the shipped Atlas on a loopback production build, without touching app storage.
// BAGYT_URL=http://127.0.0.1:4179 node tests/atlas-browser.cjs
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const url = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname), 'loopback only');

async function review(browser, lang, width) {
  const page = openHidden(await browser.newPage({viewport:{width, height:width > 700 ? 900 : 780}, reducedMotion:'reduce'}));
  const failures = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e=>failures.push(e.message));
  page.on('request', r=>{
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== url.origin) failures.push('nonlocal request');
  });
  const q = s=>page.locator(s);
  const tab = key => q('[data-atlas-catalog="'+key+'"]');
  const open = id => q('[data-atlas-open="'+id+'"]');
  const node = id => q('[data-atlas-node="'+id+'"]');
  async function exhibit(id, width) {
    const lead = open(id);
    const photo = lead.locator('img');
    assert.equal(await photo.evaluate(async img=>{await img.decode();return img.naturalWidth}),width);
    assert.ok(await photo.getAttribute('alt'));
    assert.ok(await q('.va-lead .va-credit a').count());
    const size = await lead.boundingBox();
    assert.ok(size && size.height >= 44 && size.width >= 44);
  }
  async function check(screen) {
    await page.evaluate(()=>document.fonts.ready);
    const overflow = await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
    assert(overflow <= 0, screen+' overflow '+overflow);
    if (process.env.BAGYT_V1_SHOTS) {
      await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.BAGYT_V1_SHOTS,lang+'-'+width+'-atlas-'+screen+'.png')});
    }
  }
  try {
    await page.goto(url.origin+'/?lang='+lang+'#atlas');
    await tab('interest').waitFor();
    assert.equal(await q('.v1-atlas [role=tab]').count(), 6);
    await exhibit('interest:space',540);
    await check('interests');
    const localFilter = q('[data-atlas-filter]');
    const query = lang === 'ru' ? 'Ғарыш' : 'Космос';
    await localFilter.fill(query);
    assert.equal(await q('.va-lead').count(),0);
    await open('interest:space').click();
    await node('interest:space').waitFor();
    const linked = id => q('[data-atlas-link="'+id+'"]');
    const branch = async id => {
      await linked(id).click();
      await node(id).waitFor();
      assert.equal(await q('[data-atlas-blank]:visible, [data-probe]:visible').count(),0);
    };
    const home = async () => {
      await q('[data-space-home]').click();
      await node('interest:space').waitFor();
      assert.equal(await q('[data-atlas-source=space]').count(),0);
    };
    const photo = async width => assert.equal(await q('.va-earth img, [data-space-flagship] figure img').evaluate(async image=>{
      await image.decode(); return image.naturalWidth;
    }), width);
    await photo(540);
    await check('space-hub');
    assert.equal(await q('[data-atlas-blank]:visible, [data-probe]:visible').count(),0);
    await branch('phenomenon:space-sky');
    await photo(1280);
    await check('space-sky');
    await branch('concept:space-sky');
    await branch('action:space-sky');
    await branch('profession:space-sky');
    await home();
    await branch('phenomenon:space-planet');
    const days = q('[data-space-calendar] input');
    assert.equal(await days.inputValue(),'365');
    assert.match(await q('.va-years').innerText(),/322/);
    await days.press('End');
    assert.equal(await days.inputValue(),'687');
    await check('space-planet');
    await branch('concept:space-orbit');
    await branch('phenomenon:space-orbit');
    assert.match(await q('[data-orbit-covered]').innerText(),/^(Больше половины|Жартысынан көп)$/);
    await q('[data-orbit-height="35786"]').click();
    assert.match(await q('[data-orbit-covered]').innerText(),/^(Меньше половины|Жартысынан аз)$/);
    assert.match(await q('[data-orbit-period]').innerText(),/23.+56/);
    await check('space-orbit');
    await home();
    await branch('phenomenon:space-star');
    const temperature = q('[data-space-spectrum] input');
    assert.ok(Number(await q('[data-space-ratio]').getAttribute('data-space-ratio')) < 1);
    await temperature.press('End');
    assert.ok(Number(await q('[data-space-ratio]').getAttribute('data-space-ratio')) > 1);
    await check('space-star');
    await home();
    await branch('phenomenon:space');
    await q('[data-atlas-source=space] summary').click();
    await q('[data-atlas-source=space] details[open] p').waitFor();
    await check('space');
    await branch('concept:space');
    await branch('action:space');
    assert.ok((await q('[data-finding="action:space"] p').innerText()).includes('12:00'));
    assert.ok(!decodeURIComponent(page.url()).includes(query));
    await q('[data-atlas-return]').click();
    assert.equal(await localFilter.inputValue(),query);
    await localFilter.fill('');
    await tab('interest').press('ArrowRight');
    await q('[data-atlas-catalog=phenomenon][aria-selected=true]:focus').waitFor();
    await page.keyboard.press('End');
    await q('[data-atlas-catalog=template][aria-selected=true]:focus').waitFor();

    await tab('phenomenon').click();
    await exhibit('phenomenon:evidence-charyn',1280);
    await check('phenomena');
    await q('[data-atlas-via="concept:evidence"]').click();
    await node('concept:evidence').waitFor();
    await q('[data-atlas-return]').click();
    await q('[data-atlas-open="phenomenon:evidence-charyn"]:focus').waitFor();
    await tab('profession').click();
    await exhibit('profession:space-sky',1280);
    await check('professions');
    // Every route opens actual material. Non-editor branches may not suggest a substitute trial.
    for (const [lens, group] of [['interest','nature'],['profession','evidence'],['phenomenon','print'],['template','plan']]) {
      await tab(lens).click();
      const id = lens+':'+group;
      await open(id).click();
      await node(id).waitFor();
      assert.equal(await q('[data-probe]:visible').count(), 0);
      assert.equal(await q('[data-atlas-blank]:visible').count(), group === 'plan' ? 1 : 0);
      const sheet = q('[data-atlas-source='+group+']');
      await sheet.locator('summary').click();
      await sheet.locator('details[open] p').waitFor();
      await check(group);
      await q('[data-atlas-link]').first().click();
      await q('[data-atlas-back]').click();
      await node(id).waitFor();
      await q('[data-atlas-return]').click();
      await q('[data-atlas-open="'+id+'"]:focus').waitFor();
    }

    await tab('interest').click();
    await open('interest:print-art').click();
    await node('interest:print-art').waitFor();
    const art = await q('.va-outside p').innerText();
    assert.match(art, /буквы|әріп/i);
    assert.doesNotMatch(art, /типограф|баспа|тираж/i);
    await q('[data-atlas-return]').click();
    await tab('subject').click();
    assert.equal(await q('[data-probe]').count(), 0, 'an unrelated trial mounted before its first visit');
    await q('[data-atlas-grade]').selectOption('4');
    await open('subject:nature').click();
    await q('[data-atlas-topic="concept:light-shadow"]').click();
    await node('concept:light-shadow').waitFor();
    await q('[data-probe=light]').waitFor();
    await q('[data-atlas-return]').click();
    assert.equal(await q('[data-atlas-grade]').inputValue(), '4');
    await q('[data-atlas-grade]').selectOption('6');
    await check('subject');
    await tab('concept').click();
    assert.equal(await q('[data-atlas-grade]').inputValue(), '6');
    await open('concept:plan').click();
    await node('concept:plan').waitFor();
    assert.match(await q('.va-school[open]').innerText(), /№399 · 16\.09\.2022/);
    await q('[data-atlas-return]').click();
    assert.equal(await q('[data-atlas-grade]').inputValue(), '6');
    await q('[data-atlas-grade]').selectOption('0');
    await q('[data-atlas-grade]').selectOption('8');
    assert.match(await open('concept:evidence').innerText(), lang === 'ru' ? /Русский язык/ : /Орыс тілі/);
    assert.match(await open('concept:evidence').innerText(), lang === 'ru' ? /Казахский язык/ : /Қазақ тілі/);
    await open('concept:evidence').click();
    await node('concept:evidence').waitFor();
    const aims = q('.va-school[open] [data-curriculum]');
    assert.equal(await aims.count(), 2);
    const fragments = lang === 'ru' ? ['rus','z7969','z11265'] : ['kaz','z181','z185'];
    for (const [i,skill] of [/автор/, /противореч|қайшылық/].entries()) {
      const label = await aims.nth(i).locator('span').first().innerText();
      assert.match(label, /^8\.2\.7\.1/);
      assert.match(label, skill);
      const a = aims.nth(i).locator('a');
      assert.equal(await a.getAttribute('href'), 'https://old.adilet.zan.kz/'+fragments[0]+'/docs/V2200029767#'+fragments[i+1]);
      assert.match(await a.innerText(), /01\.09\.2025/);
    }
    await check('school-sources');
    await q('[data-atlas-return]').click();
    assert.equal(await q('[data-atlas-grade]').inputValue(),'8');
    await tab('subject').click();
    assert.match(await open('subject:guide').innerText(), lang === 'ru' ? /Русский язык/ : /Орыс тілі/);
    await q('[data-atlas-grade]').selectOption('0');

    // A local probe draft must survive a catalog detour. Don't mistake a hidden canvas for an active trial.
    await tab('phenomenon').click();
    await open('phenomenon:light').click();
    await q('[data-probe-distance]').fill('47');
    await q('[data-atlas-return]').click();
    await open('phenomenon:guide').click();
    await q('[data-probe-text='+lang+']').fill('Астана');
    await q('[data-atlas-return]').click();
    await open('phenomenon:light').click();
    assert.equal(await q('[data-probe-distance]').inputValue(), '47');
    await q('[data-atlas-return]').click();
    await open('phenomenon:guide').click();
    assert.equal(await q('[data-probe-text='+lang+']').inputValue(), 'Астана');
    await q('[data-atlas-return]').click();
    await tab('profession').click();
    await open('profession:guide').click();
    // Navigating between two pages with identically keyed disclosure/school siblings
    // used to leave the old controls active as well (one, then two, then three).
    const depth=q('[data-topic-options]');
    const oneDepth=async id=>{
      await node(id).waitFor();
      assert.equal(await depth.count(),1,id+' should have a single depth chooser');
      assert.equal(await depth.getAttribute('data-topic-options'),'guide');
      assert.equal(await depth.getAttribute('open'),null);
    };
    await oneDepth('profession:guide');
    await check('guide-profession');
    await linked('action:guide').click();
    await oneDepth('action:guide');
    await check('guide-action');
    await linked('profession:guide').click();
    await oneDepth('profession:guide');
    await check('guide-return');
    await q('[data-role-skills="action:guide"] [data-atlas-link="concept:guide-description"]').click();
    await oneDepth('concept:guide-description');
    await q('[data-atlas-back]').click();
    await depth.locator('summary').press('Enter');
    await q('[data-topic-help]').click();
    await q('[data-topic-follow="action:guide"]').click();
    await oneDepth('action:guide');
    assert.equal(await q('[data-probe-text='+lang+']').inputValue(),'Астана');
    assert.deepEqual(failures, []);
    console.log(lang,width,'Atlas: keyboard, material, graph return, grade, both drafts');
  } finally {
    await page.close();
  }
}

(async()=>{
  const browser = await chromium.launch();
  try {
    for (const lang of ['ru','kk']) for (const width of [320,1366]) await review(browser,lang,width);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
