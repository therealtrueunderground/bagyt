// Served Web build, synthetic guest only. No preloaded project or storage mocks.
// BAGYT_URL=http://127.0.0.1:4179 node tests/plan-workspace.cjs [chromium|firefox|webkit]
// Optional BAGYT_PLAN_SHOTS: capture real viewports at entry and after rotation.
const openHidden=require('./lesson-steps.cjs');
const siteSection=require('./site-section.cjs');
const assert = require('node:assert/strict');
const {join} = require('node:path');
const engines = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname));

async function verify(browser, lang, width) {
  const page = openHidden(await browser.newPage({viewport:{width, height:860}, hasTouch:width<600, reducedMotion:'reduce'}));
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
  const shot = async name => {
    if (!process.env.BAGYT_PLAN_SHOTS) return;
    if (name==='overlap') await q('.collision-note').evaluate(el=>{
      window.scrollBy(0,el.getBoundingClientRect().top-84);
    });
    await page.screenshot({animations:'disabled',
      path:join(process.env.BAGYT_PLAN_SHOTS,['b','plan',lang,width,name].join('-')+'.png')});
  };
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
      await siteSection(page,'workshop');
    }
    await q('[data-v1-start-tool=plan]').click();
    await ready();
    assert.equal(new URL(page.url()).hash, '#plan');
    assert.equal(await q('.v1-shell').getAttribute('lang'),lang);
    assert.equal(await q('button.object').count(),0);
    assert.equal(await q('[data-family-prepare]').count(),0);
    const hint=q('.board [data-first-open]');
    assert.equal(await hint.count(),1);
    await shot('start');
    if (width<600) await hint.tap(); else await hint.click();
    await q('[data-plan-first-table]').waitFor();
    await q('.board [data-first-skip]').click();
    assert.equal(await hint.getAttribute('aria-expanded'),'false');
    assert.equal(await q('button.object').count(),0,'hiding help must not create anything');
    await q('.v1-plan-room summary').click();
    await q('[data-plan-room-width]').fill('730');
    await q('[data-plan-room-depth]').fill('455');
    await q('[data-plan-room-apply]').click();
    await saved();
    const dimensions = q('.measurement b');
    assert.match(await dimensions.textContent(), /730 × 455/);
    await hint.click();
    await q('[data-plan-first-table]').click();
    await q('.board [data-first-skip]').press('Escape');
    assert.equal(await hint.getAttribute('aria-expanded'),'false');
    await position(333,100);
    // The 140 cm table fits alone, but its right edge would be cut off.
    await q('[data-plan-room-width]').fill('400');
    await q('[data-save=changed]').waitFor({state:'attached'});
    assert.ok(await q('[data-v1-pin-project]').isDisabled());
    assert.ok(await q('.project-actions button.solid').isDisabled());
    assert.equal(await q('[data-family-prepare]').count(),0);
    await q('[data-plan-room-apply]').click();
    await q('.foot p').filter({hasText:/\S/}).waitFor();
    assert.match(await q('.foot p').textContent(), /473 × 170/);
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
    const step = async (forward,expectedX) => {
      await q('.project-actions button').nth(forward ? 1 : 0).click();
      await saved();
      assert.equal(await coordinate('x').inputValue(), String(expectedX));
    };
    await step(false,125);
    await step(true,193);

    // Desk 1: [333,473) × [100,170). Desk 2 becomes [300,370) × [0,140).
    await position(300,0);
    await q('[data-overlaps=false]').waitFor();
    const turn=q('[data-action=rotate]');
    await turn.click();
    await saved();
    await ready();
    const conflict=q('.collision-note');
    assert.match(await conflict.textContent(), /37 × 40 см/);
    assert.equal(await q('.object[data-overlap=true]').count(),2);
    assert.equal(await q('[data-pass=true][data-overlaps=true]').count(),1);
    assert.match(await q('[data-pass=true] span').first().textContent(), /≥ 120/);
    assert.ok(await canvas.evaluate(c=>{
      const [left,top,s]=c.dataset.bounds.split(',').map(Number);
      const rect=c.getBoundingClientRect();
      const x=(left+351.5*s)*c.width/rect.width, y=(top+120*s)*c.height/rect.height;
      const pixels=c.getContext('2d').getImageData(Math.round(x)-2,Math.round(y)-2,5,5).data;
      return pixels.some((red,i)=>i%4===0 && red>125 && red-pixels[i+1]>80 && red-pixels[i+2]>60);
    }),'the shared patch must be marked on the real canvas');
    await shot('overlap');
    await position(263,0);
    await q('[data-overlaps=false]').waitFor();
    assert.equal(await conflict.count(),0,'touch is not overlap');
    await position(264,0);
    assert.match(await conflict.textContent(), /1 × 40 см/);
    await position(660,0);
    await turn.click();
    assert.match(await q('.foot p').textContent(), /90°.*0–590/);
    await coordinate('x').fill('661');
    await coordinate('x').press('Enter');
    assert.match(await q('.foot p').textContent(), /0–660/);
    assert.equal(await coordinate('x').inputValue(),'660');
    await step(false,264); // rejected turn and coordinate did not pollute undo
    await step(true,660);
    await position(193,240);
    await turn.click();
    await saved();
    await q('[data-overlaps=false]').waitFor();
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
    await siteSection(page,'path');
    await q('[data-v1-path-project] [data-v1-thumb]').waitFor();
    await q('[data-v1-path-project]').click();
    await ready();
    await page.reload();
    await ready();
    await saved();
    assert.match(await dimensions.textContent(), /730 × 455/);
    assert.equal(await q('button.object').count(),2);
    assert.equal(await hint.count(),1,'one hint after edits, navigation and reload');
    await q('button.object[data-id="' + id + '"]').click();
    assert.equal(await coordinate('x').inputValue(),'193');
    assert.equal(await coordinate('y').inputValue(),'240');
    assert(await q('[data-placement=grid]').isChecked(), 'Placement is not project data');
    // Cover a real desk then extend the rug into the aisle. It is editable but
    // must not occlude the desk, count as a collision or block a valid route.
    const passage=await q('[data-passage]').getAttribute('data-passage');
    await q('[data-add=rug]').click();
    await saved();
    const rugId=await canvas.getAttribute('data-selected');
    assert(rugId && rugId!==id);
    await position(170,215);
    const cover=q('button.object[data-kind=rug]');
    const w=q('[data-size=width]');
    assert.equal(await w.inputValue(),'180');
    await w.fill('200');
    await w.press('Enter');
    await saved();
    assert.match(await q('[data-plan-area]').textContent(),/2[,.]2\s*м²/);
    await w.fill('561');
    await w.press('Enter');
    assert.equal(await w.inputValue(),'200');
    assert.match(await q('.plan-notice').textContent(), /1–560/);
    await q('.project-actions button').nth(0).click();
    await saved();
    assert.equal(await w.inputValue(),'180');
    await q('.project-actions button').nth(1).click();
    await saved();
    assert.equal(await w.inputValue(),'200');
    await ready();
    await canvas.scrollIntoViewIfNeeded();
    const [l,t,s]=(await canvas.getAttribute('data-bounds')).split(',').map(Number);
    const desk={x:l+263*s,y:t+275*s};
    if(width<600)await canvas.tap({position:desk});else await canvas.click({position:desk});
    assert.equal(await canvas.getAttribute('data-selected'),id);
    await cover.click();
    await q('[data-selection-copy]').click();
    await saved();
    assert.equal(await cover.count(),2);
    await q('[data-action=remove]').click();
    await saved();
    assert.equal(await cover.count(),1);
    await cover.click();
    await position(530,0);
    assert.equal(await q('[data-passage]').getAttribute('data-passage'),passage);
    await q('[data-overlaps=false]').waitFor();
    await q('.route-lab summary').click();
    await q('[data-route-run]').click();
    await q('[data-route-state=found]').waitFor();
    await position(170,215);
    await ready();
    await canvas.scrollIntoViewIfNeeded();
    await shot('floor-cover');
    await page.reload();
    await ready();
    await saved();
    assert.equal(await cover.getAttribute('data-id'),rugId);
    await cover.click();
    assert.equal(await coordinate('y').inputValue(),'215');
    assert.equal(await w.inputValue(),'200');
    assert.equal(await q('[data-passage]').getAttribute('data-passage'),passage);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log({lang, width, room:[730,455], snapped:[193,240], undoRedo:true, rotatedOverlap:[37,40], bounds:true, route:true, png:true, reloaded:true, rugUnderDesk:true, widthCm:200});
  } finally { await page.close(); }
}

(async () => {
  const browser = await engines[process.argv[2] || 'chromium'].launch();
  try {
    await verify(browser,'ru',1280);
    await verify(browser,'kk',360);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
