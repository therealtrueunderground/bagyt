// Takes the pictures of the public site from the running application, so they never show something it cannot do.
//
//   PLAYWRIGHT_PACKAGE=/path/to/playwright-core node scripts/site-pictures.cjs http://127.0.0.1:4181/app/
//
// Needs a graphics card: software rendering draws the same scene without soft shadows.
const { mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');

const base = process.argv[2], out = resolve(process.argv[3] ?? '.cache/site-pictures');
if (!base) throw new Error('Usage: node scripts/site-pictures.cjs <address of the application> [folder]');
mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const open = async (hash, width, height, scale = 2) => {
    const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, serviceWorkers: 'block' })).newPage();
    await page.goto(new URL('?lang=ru#' + hash, base).href);
    return page;
  };
  const only = (page, css) => page.evaluate(text => { document.getElementById('shot-style')?.remove(); const s = document.createElement('style'); s.id = 'shot-style'; s.textContent = text; document.head.append(s); }, css);
  const scene = (page, name) => page.locator('.sl-scene').screenshot({ path: resolve(out, name + '.png') });

  // One shift by its own clock: the trouble, the finding, the result.
  const page = await open('shift/line', 1366, 860);
  await page.locator('[data-shift-start]').click(); await page.locator('[data-line-shift]:not([data-busy])').waitFor({ timeout: 60000 });
  await only(page, '.sl-pin, .hl-sound { visibility: hidden !important; }'); await page.waitForTimeout(900); await scene(page, 'line-broken');
  await page.locator('.sl-chain [data-part=sorter]').click(); await page.locator('[data-measure]').click();
  await only(page, '.hl-sound, .sl-pin:not([data-read=bad]) { visibility: hidden !important; }'); await page.waitForTimeout(1600); await scene(page, 'line-found');
  await only(page, '.sl-pin, .hl-sound { visibility: hidden !important; }'); await page.locator('[data-repair]').click();
  // The scene leaves the page together with the last box, so the last picture before that is the one.
  for (let i = 0; !await page.locator('[data-shift-after]').count() && i < 200; i++) await scene(page, 'line-works').catch(() => undefined);
  // The installation window of a phone and of a computer.
  const phone = await open('shift', 390, 780); await phone.locator('[data-shift]').first().waitFor(); await phone.waitForTimeout(1800); await phone.screenshot({ path: resolve(out, 'shot-shifts.png') });
  const work = async (page, id, name, act) => {
    await page.evaluate(next => { location.hash = '#shift/' + next; }, id); await page.locator(`[data-shift-page="${id}"] [data-shift-start]`).click(); await page.waitForTimeout(2500); await act();
    await page.screenshot({ path: resolve(out, name + '.png') });
  };
  await work(phone, 'line', 'shot-line', async () => { await phone.locator('[data-line-shift]:not([data-busy])').waitFor({ timeout: 60000 }); await phone.locator('.sl-chain [data-part=sorter]').click(); await phone.locator('[data-measure]').click(); await phone.waitForTimeout(1500); });
  await work(phone, 'moon', 'shot-moon', async () => { await phone.locator('#sm-height').fill('920'); await phone.locator('[data-moon-try]').click(); await phone.waitForTimeout(8300); });
  const wide = await open('shift/line', 1366, 768, 1); await wide.locator('[data-shift-start]').waitFor();
  await work(wide, 'line', 'shot-wide', async () => { await wide.locator('[data-line-shift]:not([data-busy])').waitFor({ timeout: 60000 }); await wide.waitForTimeout(700); });
  // What a messenger shows next to a link to the site.
  const share = await open('', 1200, 630, 1); await share.goto(new URL('../?lang=ru', base).href); await share.locator('[data-shift]').first().waitFor(); await share.waitForTimeout(2200); await share.screenshot({ path: resolve(out, 'share.png') });

  await browser.close();
  console.log('Pictures:', out);
})().catch(error => { console.error(error); process.exitCode = 1; });
