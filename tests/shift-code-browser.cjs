// Four shifts for people who write programs: the sumo robot, the school diary, the ticket application and the cutting plan.
// The same demands as in shift-browser.cjs: mistakes, both languages, 320 px, enlarged text, no 3D, less motion.
const { after, assert, attack, errors, facts, fits, idle, lesson, mend, open, planBars, russian, start, text, touch, tuneSumo, visit } = require('./shift-kit.cjs');

(async () => {
  const browser = await open();
  try {
    let page = await visit();
    /* The sumo robot: yesterday's numbers lose, measured ones win. */
    await start(page, 'sumo'); await fits(page, 'sumo-ru'); await page.locator('[data-sumo-fight]').click(); await after(page); assert.match(await text(page, '.sh-order'), /0:2/); assert.equal(await lesson(page), 'sumo-line'); await fits(page, 'sumo-lost-ru');
    // Another hall has other lamps: the threshold is measured again.
    await page.locator('[data-shift-again]').click(); await idle(page, 'sumo'); await tuneSumo(page, 350); await fits(page, 'sumo-ready-ru'); await page.locator('[data-sumo-fight]').click(); await after(page);
    assert.match(await text(page, '.sh-order'), /Принято[\s\S]*2:0/); assert.equal(await lesson(page), 'sumo-clean'); await fits(page, 'sumo-after-ru');

    /* The diary: a repair that only hides the hole does not close it. */
    await start(page, 'leak'); await fits(page, 'leak-ru'); assert.equal(await attack(page, 'marks'), 'open'); assert.equal(await mend(page, 'marks', 'weak'), 'open'); assert.match(await text(page, '.se-page'), /всё равно уходит на сервер/); assert.equal(await mend(page, 'marks', 'right'), 'shut');
    await page.locator('[data-leak-open]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Утечка[\s\S]*412 учеников/); assert.equal(await lesson(page), 'leak-search'); await fits(page, 'leak-after-ru');
    await page.locator('[data-shift-lesson]').click(); await page.getByRole('heading', { name: 'Текст, который стал командой' }).first().waitFor();
    // Another time another place is written well, so every door has to be tried again.
    await start(page, 'leak'); let holes = 0; for (const spot of ['marks', 'search', 'note', 'pack', 'pass']) if (await attack(page, spot) === 'open') { holes++; assert.equal(await mend(page, spot, 'right'), 'shut'); }
    assert.equal(holes, 4); await page.locator('[data-leak-open]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Принято[\s\S]*4 из 4/); assert.equal(await lesson(page), 'leak-clean');

    /* The tester: a report without the important step is closed, the shortest one is accepted. */
    await start(page, 'bug'); await fits(page, 'bug-ru'); await touch(page, 'window', 'pay', 'buy'); await page.locator('[data-bug-caught]').click(); assert.match(await text(page, '.sl-say'), /Здесь всё верно/);
    await page.locator('[data-bug-again]').click(); await touch(page, 'window', 'school', 'more', 'pay', 'buy'); await fits(page, 'bug-ticket-ru'); await page.locator('[data-bug-caught]').click(); assert(await page.locator('[data-bug-send]').isDisabled());
    await page.locator('[data-tape="1"]').click(); await facts(page); await fits(page, 'bug-report-ru'); await page.locator('[data-bug-send]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Не повторилось[\s\S]*всё работает/); assert.equal(await lesson(page), 'bug-closed');
    // The next complaint is about another mistake.
    await page.locator('[data-shift-again]').click(); assert.match(await text(page, '.sq-claim'), /вдвое больше/); await touch(page, 'pay', 'back', 'pay', 'buy'); await page.locator('[data-bug-caught]').click(); await page.locator('[data-bug-replay]').click(); await idle(page, 'bug'); assert.match(await text(page, '.sl-say'), /повторилась на чистом/);
    await facts(page); await page.locator('[data-bug-send]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Принято[\s\S]*новый заказ/); assert.equal(await lesson(page), 'bug-clean'); await fits(page, 'bug-after-ru');

    /* The cutting program: without the width of the cut a part comes out short, and the fifth bar is not in the store. */
    await start(page, 'cut'); await fits(page, 'cut-ru'); await page.locator('[data-cut-run]').click(); await idle(page, 'cut'); await page.locator('[data-cut-launch]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Брак|Не хватило/); assert.match(await lesson(page), /^cut-(kerf|stock)$/); await fits(page, 'cut-wrong-ru');
    await page.locator('[data-shift-again]').click(); await idle(page, 'cut'); await planBars(page); await fits(page, 'cut-four-ru'); await page.locator('[data-cut-launch]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Принято[\s\S]*13 из 13/); assert.equal(await lesson(page), 'cut-clean'); await fits(page, 'cut-after-ru');
    await page.context().close();

    /* Kazakh on a narrow phone, without 3D. */
    page = await visit({ lang: 'kk', width: 320, height: 640, flat: true });
    await start(page, 'sumo'); await fits(page, 'sumo-kk'); await russian(page, 'sumo'); await tuneSumo(page, 410); await page.locator('[data-sumo-trial]').click(); await idle(page, 'sumo'); await fits(page, 'sumo-trial-kk'); await page.locator('[data-sumo-fight]').click(); await after(page); assert.match(await text(page, '.sh-order'), /2:0/); await fits(page, 'sumo-after-kk'); await russian(page, 'sumo-after');
    await start(page, 'leak'); await fits(page, 'leak-kk'); await russian(page, 'leak'); for (const spot of ['marks', 'search', 'note', 'pack']) { assert.equal(await attack(page, spot), 'open'); await fits(page, 'leak-' + spot + '-kk'); await russian(page, 'leak-' + spot); assert.equal(await mend(page, spot, 'right'), 'shut'); } assert.equal(await attack(page, 'pass'), 'shut'); await page.locator('[data-leak-open]').click(); await after(page); assert.match(await text(page, '.sh-order'), /4-тен 4/); await fits(page, 'leak-after-kk'); await russian(page, 'leak-after');
    await start(page, 'bug'); await fits(page, 'bug-kk'); await russian(page, 'bug'); await touch(page, 'school', 'more', 'pay', 'buy'); await page.locator('[data-bug-caught]').click(); await facts(page); await fits(page, 'bug-report-kk'); await russian(page, 'bug-report'); await page.locator('[data-bug-send]').click(); await after(page); assert.equal(await lesson(page), 'bug-clean'); await fits(page, 'bug-after-kk'); await russian(page, 'bug-after');
    await start(page, 'cut'); await fits(page, 'cut-kk'); await russian(page, 'cut'); await planBars(page); await fits(page, 'cut-four-kk'); await russian(page, 'cut-four'); await page.locator('[data-cut-launch]').click(); await after(page); assert.equal(await lesson(page), 'cut-clean'); await fits(page, 'cut-after-kk'); await russian(page, 'cut-after'); await page.context().close();

    /* Text enlarged twice on a phone. */
    page = await visit({ width: 390, height: 844 }); await page.addStyleTag({ content: 'html{font-size:200%!important}' });
    for (const id of ['sumo', 'leak', 'bug', 'cut']) { await start(page, id); await page.waitForTimeout(250); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'увеличенный текст раздвинул: ' + id); }
    await page.context().close();

    /* The keyboard alone is enough, and a scene that was out of sight wakes up again. */
    page = await visit({ width: 390, height: 844 }); await start(page, 'cut'); await page.locator('[data-cut-run]').focus(); await page.keyboard.press('Enter'); await idle(page, 'cut'); const first = page.locator('[data-piece]').first(); await first.focus(); await page.keyboard.press('Enter'); assert.equal(await first.getAttribute('aria-pressed'), 'true');
    await start(page, 'sumo'); for (const y of [4000, 0, 4000, 0]) await page.evaluate(top => scrollTo(0, top), y); await page.locator('[data-sumo-trial]').click(); await idle(page, 'sumo'); assert.match(await text(page, '.sl-say'), /порог 150/); await page.context().close();

    assert.deepEqual([...new Set(errors)], []);
    console.log('Смены: сумо, дневник, тестировщик, раскрой, два языка, без 3D и с крупным текстом.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
