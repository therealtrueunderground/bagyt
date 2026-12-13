// Served Web build, synthetic guest only. No preloaded project or storage mocks.
// BAGYT_URL=http://127.0.0.1:4179 node tests/plan-workspace.cjs [chromium|firefox|webkit]
const assert = require('node:assert/strict');
const engines = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname));

async function verify(browser, lang, width) {
  const page = await browser.newPage({viewport:{width, height:860}, reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== base.origin) errors.push('nonlocal request');
  });
  page.setDefaultTimeout(8000);
  const q = css => page.locator(css);
  const canvas = q('canvas[data-plan]');
  const ready = () => q('canvas[data-plan-ready=true][data-dragging=false]').waitFor();
  const saved = () => q('[data-save=saved]').waitFor();
  const coordinate = axis => q('[data-coordinate=' + axis + ']');
  async function position(x, y) {
    for (const [axis, value] of [['x',x], ['y',y]]) {
      await coordinate(axis).fill(String(value));
      await coordinate(axis).press('Enter');
      await saved();
      assert.equal(await coordinate(axis).inputValue(),String(value));
    }
  }
  try {
    await page.goto(new URL('#workshop', base).href);
    if (lang === 'kk') {
      await q('.v1-top button').filter({hasText:/Настройки|Баптаулар/}).click();
      await q('.web-settings select').selectOption(lang);
      await q('.v1-nav [data-section=workshop]').click();
    }
    await q('[data-v1-start-tool=plan]').click();
    await ready();
    assert.equal(new URL(page.url()).hash, '#plan');
    assert.equal(await q('.v1-shell').getAttribute('lang'),lang);
    assert.equal(await q('button.object').count(),0);
    assert.equal(await q('[data-family-prepare]').count(),0);
    await q('.v1-plan-room summary').click();
    await q('[data-plan-room-width]').fill('730');
    await q('[data-plan-room-depth]').fill('455');
    await q('[data-plan-room-apply]').click();
    await saved();
    const dimensions = q('.measurement b');
    assert.match(await dimensions.textContent(), /730 × 455/);
    await q('[data-add=table]').click();
    await position(333,100);
    // The 140 cm table fits alone, but its right edge would be cut off.
    await q('[data-plan-room-width]').fill('400');
    await q('[data-save=changed]').waitFor({state:'attached'});
    assert.ok(await q('[data-v1-pin-project]').isDisabled());
    assert.ok(await q('.project-actions button.solid').isDisabled());
    assert.equal(await q('[data-family-prepare]').count(),0);
    await q('[data-plan-room-apply]').click();
    await q('.foot p').filter({hasText:/\S/}).waitFor();
    assert.match(await dimensions.textContent(), /730 × 455/);
    assert.equal(await coordinate('x').inputValue(),'333');
    assert.equal(await q('[data-plan-room-width]').inputValue(),'400');
    await q('[data-save=changed]').waitFor({state:'attached'});
    await q('[data-plan-room-discard]').click();
    await saved();
    assert.equal(await q('[data-plan-room-width]').inputValue(),'730');
    await q('[data-family-prepare]').waitFor();
    await q('.v1-plan-room summary').click();

    await q('[data-add=table]').click();
    await position(125,240);
    const id = await canvas.getAttribute('data-selected');
    assert(id);
    assert(await q('[data-placement=grid]').isChecked());
    await q('[data-placement=grid]').press('ArrowRight');
    assert(await q('[data-placement=edges]').isChecked());
    await ready();
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const [left, top, scale] = (await canvas.getAttribute('data-bounds')).split(',').map(Number);
    const x = box.x + left + (125 + 70) * scale;
    const y = box.y + top + (240 + 35) * scale;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x + 65 * scale,y,{steps:5});
    assert.equal(await canvas.getAttribute('data-dragging'),'true');
    assert.equal(await canvas.getAttribute('data-plan-ready'),null);
    await page.mouse.up();
    await saved();
    await ready();
    // 125 + 65 would be 190. The active right edge must align to 333 instead.
    assert.equal(await coordinate('x').inputValue(),String(333 - 140));
    assert.equal(await coordinate('y').inputValue(),'240');
    await q('.route-lab summary').click();
    await q('[data-route-run]').click();
    await q('[data-route-state=found]').waitFor();
    await ready();
    await q('[data-family-prepare]').click();
    const image = q('[data-family-owner] img');
    await image.waitFor();
    assert(await image.evaluate(async img => {
      await img.decode();
      const live = document.querySelector('canvas[data-plan-ready=true]');
      if (!live || !img.src.startsWith('blob:') || live.width !== img.naturalWidth || live.height !== img.naturalHeight) return false;
      const copy = document.createElement('canvas');
      copy.width = live.width;
      copy.height = live.height;
      const ctx = copy.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const a = ctx.getImageData(0,0,copy.width,copy.height).data;
      const b = live.getContext('2d').getImageData(0,0,copy.width,copy.height).data;
      return a.some((v,i) => v !== a[i%4]) && a.every((v,i) => v === b[i]);
    }), 'Private preview must match real plan pixels');
    assert.equal(await q('[data-family-code]').count(),0);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await q('[data-v1-pin-project]').click();
    await q('.v1-nav [data-section=path]').click();
    await q('[data-v1-path-project] [data-v1-thumb]').waitFor();
    await q('[data-v1-path-project]').click();
    await ready();
    await page.reload();
    await ready();
    await saved();
    assert.match(await dimensions.textContent(), /730 × 455/);
    assert.equal(await q('button.object').count(),2);
    await q('button.object[data-id="' + id + '"]').click();
    assert.equal(await coordinate('x').inputValue(),'193');
    assert.equal(await coordinate('y').inputValue(),'240');
    assert(await q('[data-placement=grid]').isChecked(), 'Placement is not project data');
    assert.deepEqual(errors,[]);
    console.log({lang, width, room:[730,455], snapped:[193,240], route:true, png:true, reloaded:true});
  } finally { await page.close(); }
}

(async () => {
  const browser = await engines[process.argv[2] || 'chromium'].launch();
  try {
    await verify(browser,'ru',1280);
    await verify(browser,'kk',360);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
