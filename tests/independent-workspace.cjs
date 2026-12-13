// Independent checks against a built localhost Web renderer. No mocks or real profiles.
// node tests/independent-workspace.cjs --oracle  (Node >=22.18, no browser)
// PLAYWRIGHT_PACKAGE=/path/to/playwright node tests/independent-workspace.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function checkGeometry() {
  const {analyze, decodeProject} = await import('../packages/project-domain/src/index.ts');
  let seed = 261212, totalItems = 0, totalPairs = 0;
  const rand = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
  for (let t = 0; t < 500; t++) {
    const width = 4 + rand(28), depth = 4 + rand(26);
    const items = Array.from({length: rand(28)}, (_, i) => {
      const x = rand(width), y = rand(depth);
      return {x, y, width: 1 + rand(width-x), depth: 1 + rand(depth-y),
        id: 'n' + i, kind: 'table', label: 'ү'};
    });
    const p = decodeProject(JSON.stringify({v: 1, id: 'fixture', title: 'Жоспар',
      room: {width, depth}, items}));
    // Brute-force unit cell occupancy, not the production interval predicate.
    const occupied = Array.from({length: width}, () => Array.from({length: depth}, () => []));
    const pairs = new Set();
    for (const it of items) {
      for (let x = it.x; x < it.x + it.width; ++x) {
        for (let y = it.y; y < it.y + it.depth; ++y) {
          const cell = occupied[x][y];
          for (const id of cell) pairs.add(id + '|' + it.id);
          cell.push(it.id);
        }
      }
    }
    let gap = 0;
    while (gap < width && occupied[width-1-gap].every(cell => !cell.length)) gap++;
    const result = analyze(p);
    assert.equal(result.rightPassage, gap, 'gap in fixture ' + t);
    assert.deepEqual(result.overlaps.map(pair => pair.join('|')).sort(), [...pairs].sort(),
      'pairs in fixture ' + t);
    totalItems += items.length;
    totalPairs += pairs.size;
  }
  console.log(JSON.stringify({cases: 500, seed: 261212, totalItems, totalPairs}));
}

async function checkWeb() {
  const {firefox} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
  const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname));
  const browser = await firefox.launch();
  const out = {browser: 'Firefox ' + browser.version(), errors: [], external: []};
  try {
    const wide = {width: 1160, height: 900};
    const ctx = await browser.newContext({viewport: wide, reducedMotion: 'reduce', acceptDownloads: true});
    ctx.setDefaultTimeout(6000);
    await ctx.route('**/*', route => {
      const url = route.request().url();
      if (new URL(url).origin === base.origin) return route.continue();
      out.external.push(url);
      return route.abort();
    });
    const fresh = async () => {
      const page = await ctx.newPage();
      page.on('pageerror', err => out.errors.push(err.message));
      await page.goto(new URL('#workshop',base).href);
      await page.locator('canvas').waitFor();
      return page;
    };
    const p = await fresh(), q = selector => p.locator(selector);
    const saved = () => q('[data-save=saved]').waitFor();
    const objects = q('button.object'), title = q('#project-title');
    const lang = q('.lang select'), x = q('[data-coordinate=x]');
    const undo = q('.project-actions button').nth(0), redo = q('.project-actions button').nth(1);
    const selectDisplay = async () => {
      await q('[data-id="display-1"]').click();
      return x.inputValue();
    };
    const download = async () => {
      const [file] = await Promise.all([p.waitForEvent('download'), q('.project-actions button.solid').click()]);
      return fs.readFileSync(await file.path(), 'utf8');
    };
    const upload = text => q('input[type=file]').setInputFiles({
      name: 'copy.json', mimeType: 'application/json', buffer: Buffer.from(text)
    });
    out.build = await q('script[src]').first().getAttribute('src');
    assert.match(await objects.first().innerText(), /Стол/);
    assert.equal(await q('[data-passage]').getAttribute('data-passage'), '70');
    await lang.selectOption('kk');
    await p.reload();
    assert.match(await objects.first().innerText(), /Үстел/);
    assert.match(await objects.nth(1).innerText(), /Көрме тұғыры/);
    if (process.env.BAGYT_SHOT) {
      // Capture an ordinary guest's KK project, not the pathological label fixture.
      await p.setViewportSize({width: 320, height: 770});
      await selectDisplay();
      await x.fill('415');
      await x.press('Enter');
      await saved();
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({path: process.env.BAGYT_SHOT, fullPage: true});
      await undo.click();
      await saved();
      await p.setViewportSize(wide);
    }
    await lang.selectOption('ru');
    await title.fill('Алғашқы көрмем');
    await q('[data-add=plant]').click();
    assert.equal(await title.inputValue(), 'Алғашқы көрмем');
    assert.equal(await q('[data-save]').getAttribute('data-save'), 'changed');
    await q('.project-bar form button').click();
    await saved();
    assert.equal(await selectDisplay(), '470');
    await x.fill('415');
    await x.press('Enter');
    await saved();
    assert.equal(await q('[data-passage]').getAttribute('data-passage'), '125');
    await undo.click();
    await saved();
    assert.equal(await selectDisplay(), '470');
    await redo.click();
    await saved();
    assert.equal(await selectDisplay(), '415');

    const cv = q('canvas');
    await cv.scrollIntoViewIfNeeded();
    const [left, top, s] = (await cv.getAttribute('data-bounds')).split(',').map(Number);
    const r = await cv.boundingBox();
    const xx = r.x + left + (415 + 50)*s, yy = r.y + top + (70 + 20)*s;
    await p.mouse.move(xx, yy);
    await p.mouse.down();
    await p.mouse.move(xx-80*s, yy+10*s, {steps: 5});
    assert.equal(await cv.getAttribute('data-dragging'), 'true');
    await p.keyboard.press('Escape');
    await p.mouse.up();
    assert.equal(await cv.getAttribute('data-dragging'), 'false');
    assert.equal(await selectDisplay(), '415');

    const raw = await download(), original = JSON.parse(raw);
    assert.equal(original.title, 'Алғашқы көрмем');
    const altered = {...original, title: 'Бақылау',
      items: original.items.map((it, i) => i ? it : {...it, label: 'Қ'.repeat(120)})};
    const opaque = '{"v2":90071992547409930123456,"p":1.00000000000000000000011}';
    const incoming = JSON.stringify(altered).slice(0, -1) + ',"extensions":' + opaque + '}';
    await upload(incoming);
    await q('dialog[open]').waitFor();
    await p.keyboard.press('Escape');
    await q('dialog[open]').waitFor({state: 'hidden'});
    assert.equal(await download(), raw);
    await upload(incoming);
    await q('[data-action="accept-import"]').click();
    await saved();
    assert.equal(await title.inputValue(), 'Бақылау');
    await objects.first().click();
    await p.setViewportSize({width: 320, height: 770});
    await lang.selectOption('kk');
    out.scrollWidth = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.equal(out.scrollWidth, 320, 'long KK label must not widen the document');
    assert.ok((await q('[data-save]').boundingBox()).y < (await cv.boundingBox()).y);
    await lang.selectOption('ru');
    await p.setViewportSize(wide);
    await undo.click();
    await saved();
    assert.equal(await download(), raw);
    await redo.click();
    await saved();
    await p.reload();
    await saved();
    assert.ok((await download()).includes(opaque));

    const other = await fresh();
    await other.locator('[data-save=saved]').waitFor();
    await q('[data-add=plant]').click();
    await saved();
    const committed = await download();
    await other.locator('[data-add=bench]').click();
    await other.locator('[data-save=storeConflict]').waitFor();
    out.conflict = await other.locator('[data-save]').innerText();
    assert.match(await other.locator('button.object').last().innerText(), /Скамья/);
    await other.close({runBeforeUnload: false});
    await p.reload();
    await saved();
    assert.equal(await download(), committed, 'stale tab overwrote the committed project');
    assert.deepEqual(out.errors, []);
    assert.deepEqual(out.external, []);
    out.passed = true;
  } finally {
    console.log(JSON.stringify(out));
    await browser.close();
  }
}

(async () => {
  await checkGeometry();
  if (!process.argv.includes('--oracle')) await checkWeb();
})().catch(error => { console.error(error); process.exitCode = 1; });
