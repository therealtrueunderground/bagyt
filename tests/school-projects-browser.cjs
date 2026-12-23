// Laboratory projects of one pupil on two devices, and two pupils at one computer.
const studioMenu=require('./studio-menu.cjs');
const assert = require('node:assert/strict');
const { mkdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');

const url = process.env.BAGYT_URL, evidence = process.env.BAGYT_EVIDENCE || '';
assert(url, 'BAGYT_URL is required');
(async () => {
  if (evidence) mkdirSync(evidence, { recursive: true });
  const browser = await chromium.launch(), errors = [], login = 'lab-' + Date.now().toString(36);
  const device = async (width, height) => {
    const page = await (await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', acceptDownloads: true })).newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
    page.at = hash => page.goto(url + '?lang=ru' + hash);
    page.titles = async () => { await page.at('#projects'); await page.locator('#my-projects').waitFor(); await page.waitForTimeout(600); return (await page.locator('.vp-files [data-project-slot] strong').allInnerTexts()).sort(); };
    page.saved = () => page.waitForResponse(r => r.url().includes('/api/projects/') && r.request().method() === 'PUT' && r.ok(), { timeout: 20000 });
    page.enter = async (name, make, take) => {
      await page.at('#account'); if (make) await page.click('[data-school-mode=new]');
      await page.fill('#sc-login', name); await page.fill('#sc-password', 'password-1'); if (make) await page.fill('#sc-name', name);
      const box = page.locator('[name=take]'); if (await box.count()) await box.setChecked(Boolean(take)); else assert(!take, 'guest work is offered');
      await page.click('.sc-main'); if (make) { assert.match(await page.innerText('[data-recovery]'), /^\w{4}-\w{4}-\w{4}$/); await page.click('[data-school] .sc-main'); }
      await page.locator('[data-school-sync=done]').waitFor();
    };
    page.rename = async title => { await studioMenu(page,'projectSettings'); const box = page.locator('dialog[open] input, [data-sp-studio] form input[type=text]').first(); await box.fill(title); const put = page.saved(); await page.keyboard.press('Enter'); await put; };
    page.shot = async name => { assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': no sideways scrolling'); if (evidence) await page.screenshot({ path: join(evidence, name + '.png') }); };
    return page;
  };
  const databases = page => page.evaluate(async () => (await indexedDB.databases()).map(d => d.name).sort());
  try {
    const home = await device(1440, 900), tablet = await device(1024, 768);
    // A guest builds something first and takes it into the new account.
    await home.at('#studio'); await home.click('[data-hub-action=engineering-sample]'); await home.locator('[data-sp-studio]').waitFor();
    const [title] = await home.titles(); assert(title); assert.match(await home.innerText('.vp-mast'), /хранятся на этом устройстве/);
    await home.enter(login, true, true); await home.shot('account');
    assert.deepEqual(await home.titles(), [title]); assert.match(await home.innerText('.vp-mast'), /в аккаунте/); await home.shot('projects');

    // The same project opens on another device and a change comes back while it is open here.
    await tablet.enter(login, false, false); assert.deepEqual(await tablet.titles(), [title]);
    await home.locator('.vp-files [data-project-slot]').first().click(); await home.locator('[data-sp-studio]').waitFor();
    await tablet.locator('.vp-files [data-project-slot]').first().click(); await tablet.locator('[data-sp-studio]').waitFor();
    await tablet.rename('Линия с планшета');
    await home.waitForTimeout(500); await home.evaluate(() => dispatchEvent(new Event('online')));
    await home.waitForFunction(() => document.querySelector('[data-studio-project=active]')?.innerText.trim() === 'Линия с планшета', null, { timeout: 15000 }); await home.shot('arrived');
    await home.rename('Линия дома'); // saves on top of what has arrived, without a conflict
    assert.deepEqual(await home.titles(), ['Линия дома']);

    // Both change it apart: nobody loses anything.
    await home.locator('.vp-files [data-project-slot]').first().click(); await home.locator('[data-sp-studio]').waitFor();
    await tablet.route('**/api/**', r => r.abort());
    await studioMenu(tablet,'projectSettings'); await tablet.locator('dialog[open] input, [data-sp-studio] form input[type=text]').first().fill('Линия без сети'); await tablet.keyboard.press('Enter');
    await tablet.waitForFunction(() => document.querySelector('[data-studio-project=active]')?.innerText.trim() === 'Линия без сети');
    await home.rename('Линия дома, вторая'); await tablet.waitForTimeout(800); await tablet.unroute('**/api/**');
    const both = tablet.saved(); await tablet.evaluate(() => dispatchEvent(new Event('online'))); await both;
    assert.deepEqual(await tablet.titles(), ['Линия без сети · с этого устройства', 'Линия дома, вторая']); await tablet.shot('both-versions');
    await home.at('#account'); await home.at('#projects'); await home.locator('.vp-files [data-project-slot]').nth(1).waitFor(); assert.deepEqual(await home.titles(), await tablet.titles());

    // Everything can be taken away as one archive.
    await home.at('#account'); const file = home.waitForEvent('download'); await home.click('[data-projects-export]');
    const zip = readFileSync(await (await file).path()); assert.equal(zip.subarray(0, 2).toString(), 'PK'); assert(zip.includes(Buffer.from('Линия дома, вторая.json'))); assert.match(await home.innerText('.sc-account'), /в архиве: 2/);

    // The next person at this computer starts with an empty shelf, and nothing of the first one stays behind.
    const trace = page => page.evaluate(() => localStorage.getItem('bagyt:topic-depth:v1:probe'));
    await home.evaluate(() => localStorage.setItem('bagyt:topic-depth:v1:probe', 'заметка Аиды'));
    await home.click('[data-school-leave]'); await home.locator('[data-school-form=login]').waitFor();
    assert.deepEqual((await databases(home)).filter(name => name.startsWith('bagyt:person:')), []); assert.deepEqual(await home.titles(), []); assert.equal(await trace(home), null);
    await home.enter(login + '-2', true, false); assert.deepEqual(await home.titles(), []); assert.equal(await trace(home), null);
    await home.at('#account'); await home.click('[data-school-leave]'); await home.locator('[data-school-form=login]').waitFor();
    await home.enter(login, false, false); assert.equal((await home.titles()).length, 2); assert.equal(await trace(home), 'заметка Аиды');
    assert.deepEqual(errors, []); console.log('PASS school projects');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
