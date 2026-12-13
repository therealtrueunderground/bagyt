// Reproducible QA of the production Web app, not a proxy for devices or learning.
// PLAYWRIGHT_PACKAGE=/path/to/playwright BAGYT_UX_SHOTS=1 node tests/ux-review.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium, firefox} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const origin = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname));
const engine = process.argv[2] || 'chromium';
const custom = 'Күнделік авторы 1999 жылы келген. Бұл бірінші ашылуы ма?';

async function main() {
  const cache = path.join(__dirname, '..', '.cache');
  let shots;
  if (process.env.BAGYT_UX_SHOTS === '1') {
    await fs.mkdir(cache, {recursive: true});
    shots = await fs.mkdtemp(path.join(cache, 'ux-review-'));
    console.log('Screens:', shots);
  }
  const browser = await ({chromium, firefox})[engine].launch();
  try {
    const page = await browser.newPage({viewport:{width:1366,height:900}, reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      const u = new URL(request.url());
      if (u.origin !== origin.origin && u.protocol !== 'data:') external.push(u.origin);
    });
    const q = selector => page.locator(selector);
    const click = selector => q(selector).click();
    const lang = id => q('.lang select').selectOption(id);
    const narrow = () => page.setViewportSize({width:320,height:640});
    const wide = () => page.setViewportSize({width:1366,height:900});
    const view = key => q('[data-view=' + key + '] h1').waitFor();
    const snap = async name => {
      await page.evaluate(() => document.fonts.ready);
      if (shots) await page.screenshot({path:path.join(shots,name+'.png'), fullPage:true, animations:'disabled'});
      const outside = await page.evaluate(() => {
        const clip = e => e.getBoundingClientRect().left < -1 || e.getBoundingClientRect().right > innerWidth+1;
        return Array.from(document.querySelectorAll('a,button,summary,input,select,textarea'))
          .filter(e => e.getClientRects().length && clip(e)).map(e => e.outerHTML.slice(0,90));
      });
      assert.deepEqual(outside, [], name + ': interactive controls outside viewport');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
    };

    await page.goto(origin.href);
    await view('explore');
    await snap('home-ru');
    const focus = id => q('[data-focus-node="'+id+'"]').waitFor();
    await focus('interest:guide');
    await q('[data-source-place] img').evaluate(image => image.decode());
    await click('[data-place=nature]');
    await focus('topic:nature');
    await click('[data-follow="profession:nature"]');
    await focus('profession:nature');
    await click('[data-follow="interest:guide"]');
    await focus('interest:guide');
    await click('.learn-back');
    await focus('profession:nature');
    await click('[data-place=print]');
    await focus('goal:print');
    await click('[data-place=guide]');
    await focus('profession:guide');
    await page.reload();
    await focus('profession:guide');
    await click('[data-mode=studio]');
    await q('.learn-intent dl').waitFor();
    assert.equal(await q('.bj-compare').count(),0);
    await click('[data-mode=compare]');
    await click('.bj-compare summary');
    assert.equal(await q('[data-compare]').count(), 2);
    await click('.bj-compare summary');
    // Start a clean, linked Web route without the in-page return stack.
    await page.goto(new URL('?topic=interest:guide#explore',origin).href);
    await focus('interest:guide');
    await lang('kk');
    await narrow();
    await snap('home-kk-320');
    if (shots) await page.screenshot({path:path.join(shots,'first-screen-kk-320x640.png')});
    console.log('First question top (320×640):', Math.round((await q('#learn-question').boundingBox()).y));
    const action = await q('.learn-open').boundingBox();
    console.log('First action bottom (320×640):', Math.round(action.y+action.height));
    assert.ok(action.y+action.height<=640,'Action should be visible without scrolling');
    await q('.learn-jump').press('Enter');
    assert.ok(await q('[data-node]').first().evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Shift+Tab');
    assert.ok(await q('.learn-skip').evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Enter');
    assert.ok(await q('#learn-question').evaluate(el=>el===document.activeElement));
    for(const key of ['interest','subject','topic','profession','goal']){
      await q('[data-entry-select]').selectOption(key);
      await q('#bj-results [data-node^="'+key+':"]').nth(5).waitFor();
      assert.equal(await q('[data-journey]').count(),6,key);
    }
    await q('#bj-query').fill('6-сынып');
    await focus('topic:workshop');
    await click('.learn-scale summary');
    await q('.learn-scale button').last().click();
    assert.match(await q('.learn-scale output').innerText(),/1[.,]2 /);
    assert.match(await q('.learn-scale p a').getAttribute('href'),/^https:\/\/uba\.edu\.kz\//);
    await q('#bj-query').fill('сәулетші');
    await focus('profession:workshop');
    assert.deepEqual(await q('[data-journey]').evaluateAll(xs => xs.map(x=>x.dataset.journey)), ['workshop']);
    await q('#bj-query').fill('аудармашы');
    await focus('profession:guide');
    assert.deepEqual(await q('[data-journey]').evaluateAll(xs => xs.map(x=>x.dataset.journey)), ['guide']);
    await q('#bj-query').fill('xyz123');
    assert.equal(await q('[data-journey]').count(), 0);
    await snap('unknown-kk-320');
    await click('.bj-search button');
    assert.equal(await q('[data-journey]').count(), 6);

    // First select a built-in announcement. Changing language must not rewrite
    // it; substituting the diary later must not silently endorse the old text.
    await lang('ru');
    await click('[data-mode=guided]');
    assert.equal(await q('.learn-switch,.learn-intent dl,.bj-compare').count(),0);
    await click('[data-journey=evidence]');
    await view('evidence');
    await click('[data-source=poster]');
    await click('[data-claim=announced]');
    const finish = '[data-action=save-evidence]';
    await click(finish);
    await q('[data-save=saved]').waitFor();
    const label = q('.bj-sign p');
    const original = await label.innerText();
    assert.match(original, /1998/);
    await lang('kk');
    assert.equal(await label.innerText(), original);
    await click('[data-source=poster]');
    await click('[data-source=diary]');
    await click('[data-claim=opened]');
    await snap('switch-claim-kk-320');
    assert.equal(await q('[data-save=saved]').count(),0,'Edited source list cannot still be called saved');
    assert.ok(await q(finish).isDisabled(), 'Stale template was offered for a different claim');
    await click('[data-action=use-suggestion]');
    assert.match(await label.innerText(), /1999/);
    assert.ok(await q(finish).isEnabled());

    await click('[data-mode=studio]');
    await wide();
    await click('[data-source=poster]');
    await click('[data-source=copy]');
    assert.deepEqual((await q('.bj-result b').innerText()).match(/\d+/g), ['3','2']);
    await click('details:has(textarea)>summary');
    await q('textarea').fill(custom);
    await snap('studio-kk');
    assert.equal(await q('[data-save=saved]').count(),0,'An unsaved caption cannot still be called saved');
    await lang('ru');
    assert.equal(await q('textarea').inputValue(), custom);
    let dismissed;
    page.once('dialog', async d => { dismissed = d.type(); await d.dismiss(); });
    await click('.bj-after [data-journey=workshop]');
    await page.waitForFunction(() => location.hash==='#evidence');
    assert.equal(dismissed, 'confirm');
    assert.equal(await q('textarea').inputValue(), custom);
    await click(finish);
    await q('[data-save=saved]').waitFor();
    await narrow();
    await click('.bj-after [data-journey=workshop]');
    await view('workshop');
    await page.waitForFunction(() => document.activeElement === document.querySelector('main') && scrollY===0);
    await q('.evidence-card').waitFor();
    assert.ok((await q('.evidence-card').innerText()).includes(custom));
    console.log('Plan canvas top (320×640):', Math.round((await q('[data-plan]').boundingBox()).y));
    assert.ok(await q('#project-title').isHidden(),'Compact layout starts with tools closed');
    await click('.compact-tools');
    assert.ok(await q('#project-title').isVisible());
    await click('.compact-tools');

    // Keyboard-only object selection and precise placement. A wide aisle and
    // overlapping furniture can coexist: check both independent results.
    const place = async (id,x,y) => {
      await q('[data-id='+id+']').press('Enter');
      assert.equal(await q('[data-plan]').getAttribute('data-selected'), id);
      const left = q('[data-coordinate=x]');
      await left.fill(String(x));
      await left.press('Tab');
      assert.ok(await q('[data-coordinate=y]').evaluate(e=>document.activeElement===e), 'Tab from x to y');
      await page.keyboard.press('Control+A');
      await page.keyboard.type(String(y));
      await page.keyboard.press('Enter');
      await q('[data-save=saved]').waitFor();
    };
    await place('display-1',385,70);
    await lang('kk');
    await snap('inspector-kk-320');
    await wide();
    await place('table-1',330,72);
    assert.equal(await q('[data-passage]').getAttribute('data-passage'),'150');
    await q('[data-overlaps=true]').waitFor();
    await snap('overlap-kk');
    assert.equal(await q('button[data-overlap=true]').count(),2);
    assert.ok(await q('.collision-note').evaluate(e=>e.getBoundingClientRect().bottom+scrollY<=innerHeight),
      'Conflict warning must be on the first screen, not below the entire canvas');

    // Revisit the same work with reduced tool depth. Moving right 3×10 cm
    // leaves exactly the requested 120 cm, and the overlap is independent.
    await click('nav [href="#explore"]');
    await click('[data-mode=guided]');
    await click('[data-journey=workshop]');
    await click('[data-id=table-1]');
    assert.ok(await q('[data-coordinate=x]').isHidden());
    for(let i=0;i<3;i++) await page.getByRole('button',{name:'Оңға',exact:true}).click();
    await q('[data-save=saved]').waitFor();
    assert.equal(await q('[data-passage]').getAttribute('data-passage'),'120');
    assert.ok(await q('[data-overlaps=true][data-pass=true]').isVisible());

    // A field question belongs to its saved project, not every guest or every URL.
    const guest = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    guest.setDefaultTimeout(5000);
    guest.on('pageerror',error=>errors.push(error.message));
    guest.on('request',request=>{
      const u = new URL(request.url());
      if (u.origin !== origin.origin && u.protocol !== 'data:') external.push(u.origin);
    });
    const find = selector => guest.locator(selector);
    const direct = new URL('#guide',origin).href;
    await guest.goto(direct);
    await find('[data-guide-title]').waitFor();
    assert.equal(await find('[data-field-work]').count(),0);
    await guest.goto(new URL('?lang=kk&topic=profession:guide&source=charyn#explore',origin).href);
    await find('[data-focus-node="profession:guide"]').waitFor();
    assert.equal(await find('#learn-question').innerText(),'Аудиогид авторы');
    const question = await find('[data-source-place] p').innerText();
    assert.match(question,/20 секунд/);
    await find('.learn-open').click();
    await find('[data-field-work=charyn] [data-guide-title]').waitFor();
    assert.equal(await find('.tool-field > p').innerText(),question);
    const note = 'Жолдың екі жағында биік жартастар бар.';
    await find('[data-guide-title]').fill('Шарын');
    await find('[data-guide-text=kk]').fill(note);
    await find('[data-guide-text=ru]').fill('По обе стороны дороги поднимаются скалы.');
    await find('[data-guide-save]').click();
    await find('[data-save=saved]').waitFor();
    await guest.goto(direct);
    await find('[data-field-work=charyn] [data-guide-title]').waitFor();
    assert.equal(await find('[data-guide-text=kk]').inputValue(),note);
    assert.equal(await find('.tool-field > p').innerText(),question);
    await find('.tool-field summary').click();
    await find('.tool-field img').evaluate(image=>image.decode());
    await guest.close();

    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),widths:[320,1366],errors,external}));
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
