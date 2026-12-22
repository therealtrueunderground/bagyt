// A class from both sides: the teacher sets a lesson, a pupil solves it on one device,
// continues on another and the teacher reads the answer. Needs a server with accounts.
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const openLessonSteps = require('./lesson-steps.cjs');

const url = process.env.BAGYT_URL, evidence = process.env.BAGYT_EVIDENCE || '';
assert(url, 'BAGYT_URL is required');
(async () => {
  if (evidence) mkdirSync(evidence, { recursive: true });
  const browser = await chromium.launch(), errors = [], tail = Date.now().toString(36);
  const device = async (width, height, lang = 'ru') => {
    const page = await (await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' })).newPage();
    openLessonSteps(page); page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    page.at = async hash => { await page.goto(url + '?lang=' + lang + hash); };
    page.shot = async name => {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': no sideways scrolling');
      if (evidence) await page.screenshot({ path: join(evidence, name + '.png'), fullPage: true });
    };
    return page;
  };
  try {
    const teacher = await device(1440, 900), pupil = await device(390, 844), home = await device(1024, 768, 'kk');
    await teacher.at('#account'); await teacher.click('[data-school-mode=new]'); await teacher.check('input[value=teacher]');
    await teacher.fill('#sc-login', 't-' + tail); await teacher.fill('#sc-name', 'Гүлнар'); await teacher.fill('#sc-password', 'password-1'); await teacher.click('.sc-main');
    assert.match(await teacher.innerText('[data-recovery]'), /^\w{4}-\w{4}-\w{4}$/); await teacher.click('.sc-main');
    await teacher.fill('#sc-class', '8 «Б»'); await teacher.click('[data-new-class] .sc-main');
    const code = await teacher.innerText('[data-class-code]');
    await teacher.selectOption('#sc-lesson', 'gear-ratio'); await teacher.fill('#sc-due', '2030-01-15'); await teacher.click('[data-assign] .sc-main');

    // The pupil starts as a guest and brings the solved task along.
    await pupil.at('#learn/gear-ratio');
    const answer = async (page, task, value) => { const form = page.locator(`form[data-learning-point="task:${task}"]`); await (task === 'driven-speed' ? form.locator('input').first().fill(value) : form.locator(`input[value="${value}"]`).check()); await form.locator('button[type=submit]').click(); };
    await answer(pupil, 'driven-speed', '240'); await answer(pupil, 'driven-speed', '60');
    await pupil.at('#account'); await pupil.click('[data-school-mode=new]');
    await pupil.fill('#sc-login', 'p-' + tail); await pupil.fill('#sc-name', 'Данияр'); await pupil.fill('#sc-password', 'password-2'); await pupil.fill('#sc-code', code.toLowerCase());
    assert(await pupil.isChecked('[name=take]')); await pupil.click('.sc-main'); await pupil.click('[data-school] .sc-main');
    await pupil.locator('[data-school-sync=done]').waitFor(); assert.equal(await pupil.locator('[data-assigned="gear-ratio"]').count(), 1); await pupil.shot('pupil');

    // The same account on another device continues from there.
    await home.at('#account'); await home.fill('#sc-login', 'p-' + tail); await home.fill('#sc-password', 'password-2'); await home.click('.sc-main');
    await home.locator('[data-school-sync=done]').waitFor(); await home.shot('home');
    await home.at('#learn/gear-ratio'); await answer(home, 'gear-direction', 'opposite'); await answer(home, 'gear-trade', 'slow-strong');
    await home.waitForResponse(r => r.url().endsWith('/api/progress') && r.request().method() === 'PUT' && r.ok(), { timeout: 15000 });

    await teacher.reload(); await teacher.click('[data-class]');
    const cell = teacher.locator('[data-cell="gear-ratio"]'); await cell.waitFor();
    assert.equal(await cell.getAttribute('data-state'), 'done'); await cell.click();
    assert.match(await teacher.innerText('[data-answers]'), /60[\s\S]*Решено\. Попыток: 2/); await teacher.shot('teacher');

    // A second pupil at the same computer starts clean.
    await pupil.click('[data-school-leave]'); await pupil.locator('[data-school-form=login]').waitFor();
    assert.equal(await pupil.evaluate(() => localStorage.getItem('bagyt.learning.progress.v1')), null);
    await pupil.fill('#sc-login', 'p-' + tail); await pupil.fill('#sc-password', 'wrong-one'); await pupil.click('.sc-main'); await pupil.locator('.sc-problem').waitFor();
    assert.deepEqual(errors, []); console.log('PASS school');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
