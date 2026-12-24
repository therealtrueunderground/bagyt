// The 3D scenes of the shifts with every movement played to the end, the way most people see them.
// Kept apart from shift-browser.cjs and shift-code-browser.cjs: without a graphics card these minutes are the longest.
const { assert, attack, errors, open, planBars, start, still, text, tuneSumo, visit } = require('./shift-kit.cjs');

(async () => {
  const browser = await open();
  try {
    /* The 3D line really runs: parts can be chosen on it and the right repair ends the shift. */
    const page = await visit({ calm: false, width: 900, height: 620 }); await start(page, 'line'); await page.locator('.sl-pin[data-pin=sorter]:not(:disabled)').waitFor({ timeout: 90000 });
    await page.locator('.sl-pin[data-pin=sorter]').click(); await page.locator('[data-measure]').click(); assert.match(await text(page, '.sl-say'), /колёса не повернулись/); await page.locator('[data-repair]').click(); await page.locator('[data-shift-after=intime]').waitFor({ timeout: 90000 });
    /* The lamps can be chosen on the stage itself, and the lift brings the answer. */
    await start(page, 'lamps'); await page.waitForTimeout(3000); const stage = await page.locator('.sg-scene canvas').boundingBox();
    await page.mouse.click(stage.x + stage.width * .5, stage.y + stage.height * .5); await page.locator('[data-lamp][aria-pressed=true]').waitFor({ timeout: 30000 });
    await page.locator('[data-lamps-measure]').click(); await still(page); assert.match(await text(page, '.sl-say'), /За лампой/);

    /* The long movements of the 3D scenes play to the end: a bout, an attack and the saw. */
    await start(page, 'sumo'); await tuneSumo(page, 410); await page.locator('[data-sumo-fight]').click(); await page.locator('[data-sumo-skip]').waitFor({ timeout: 30000 }); await page.locator('[data-shift-after=intime]').waitFor({ timeout: 180000 });
    await start(page, 'leak'); assert.equal(await attack(page, 'search'), 'open'); await start(page, 'cut'); await planBars(page); await page.locator('[data-cut-launch]').click(); await page.locator('[data-shift-after=intime]').waitFor({ timeout: 240000 }); await page.context().close();

    assert.deepEqual([...new Set(errors)], []);
    console.log('Смены: 3D-сцены линии, гирлянды, сумо, дневника и раскроя.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
