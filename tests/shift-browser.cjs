// The first six working shifts from the board to the diary: right and wrong decisions, lateness, both languages,
// a narrow phone, enlarged text, a device without 3D and a person who asked for less motion.
const { after, assert, changeLamp, chain, errors, findLamp, fits, left, lesson, open, ready, russian, slide, solveLine, start, still, text, visit } = require('./shift-kit.cjs');

(async () => {
  const browser = await open();
  try {
    /* 1. The whole board in Russian, with every decision right. */
    let page = await visit(); await fits(page, 'board-ru');
    assert.equal(await page.locator('[data-shift]').count(), 10); assert.match(await text(page, '[data-shift-board]'), /Десять рабочих мест/);
    assert.equal(await page.locator('.sb-state[data-done]').count(), 0);
    await page.locator('[data-shift="line"]').click(); await fits(page, 'line-brief-ru'); await page.locator('.sh-before [data-feel=fine]').click(); await page.locator('[data-shift-start]').click(); await ready(page);
    assert.match(await text(page, '.sl-seen'), /падают с конца линии на пол/);
    await solveLine(page, ['rule', 'sorter']);
    assert.equal(await left(page), 18); assert.match(await text(page, '.sh-order'), /Машина ушла вовремя[\s\S]*плита/);
    assert.match(await text(page, '.sh-trick'), /за 2 замера/); await fits(page, 'line-after-ru');
    assert.equal(await lesson(page), 'line-clean'); assert.match(await text(page, '#sh-feel'), /А теперь/);
    await page.locator('.sh-feel [data-feel=more]').click(); assert.match((await text(page, '.sh-turned')).replace(/\s+/g, ' '), /До смены Может быть После Хочу/); assert.match(await text(page, '.sh-feel'), /Ответ изменился/); await page.locator('#sh-note').fill('Плита не поворачивалась, проверил порог и плиту.'); await page.locator('#sh-note').blur();
    // The same shift again brings another fault, and measuring the wrong half of the chain is noticed.
    await page.locator('[data-shift-again]').click(); await ready(page);
    assert.match(await text(page, '.sl-seen'), /Линия стоит/); await solveLine(page, ['sensor', ...chain.slice(0, 4)]);
    assert.match(await text(page, '.sh-trick'), /лишних замеров 1/); assert.equal(await lesson(page), 'line-early'); assert.equal(await page.locator('.sh-next a[target=_blank]').count(), 3);

    await start(page, 'moon'); await slide(page, 890); await page.locator('[data-moon-try]').click();
    await page.locator('.sm-log [data-end=soft]').waitFor(); assert.equal(await left(page), 7);
    // 890 metres is enough on the simulator and not enough for the real altimeter.
    await page.locator('[data-moon-land]').click(); await after(page);
    assert.match(await text(page, '.sh-order'), /Авария[\s\S]*Удар о поверхность/); assert.match(await text(page, '.sh-trick'), /без запаса/); assert.equal(await lesson(page), 'moon-exact'); await fits(page, 'moon-crash-ru');
    await page.locator('[data-shift-again]').click(); await slide(page, 920); await page.locator('[data-moon-land]').click(); await after(page);
    assert.match(await text(page, '.sh-order'), /Принято[\s\S]*Есть посадка/); assert.match(await text(page, '.sh-trick'), /запас/);
    await page.locator('[data-shift-again]').click(); await slide(page, 1300); await page.locator('[data-moon-land]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Топливо кончилось/); assert.equal(await lesson(page), 'moon-dry');
    // The lesson about the mistake opens as this very lesson, and so does the one in the list of ways.
    assert.equal(await page.locator('.sh-next a[href="#learn/braking-height"]').count(), 1); await page.locator('[data-shift-lesson]').click(); await page.getByRole('heading', { name: 'Хватит ли запаса на наблюдение?' }).first().waitFor();

    await start(page, 'apples'); assert.equal(await page.getAttribute('[data-apples-shift]', 'data-apples-shift'), '7');
    const wrong = page.locator('.sa-crate [data-wrong]'); assert.equal(await wrong.count(), 5);
    // Every mistake leads to the photographs behind it.
    await wrong.first().click(); assert.equal(await page.locator('.sa-album [data-near]').count(), 3); assert.match(await text(page, '.sl-say'), /Ошибка/); await fits(page, 'apples-ru');
    for (const id of ['p3', 'p6', 'p7']) { await page.locator(`[data-photo="${id}"]`).click(); await page.locator('[data-apple-check]').click(); assert.match(await text(page, '.sl-say'), /исправлена/); }
    await page.locator('[data-apple-train]').click(); await page.waitForFunction(() => document.querySelector('[data-apples-shift]')?.dataset.applesShift === '9');
    assert.equal(await page.locator('.sa-crate [data-wrong]').count(), 3); await page.locator('[data-crate-add=yellow]').click(); await page.locator('[data-apple-train]').click(); await after(page);
    assert.match(await text(page, '.sh-order'), /стало 12 из 12/);

    await start(page, 'news'); assert(await page.locator('[data-news-publish]').isDisabled());
    await page.locator('[data-paper=blog]').click(); for (const c of ['park', 'heritage', 'summer', 'deeper']) await page.locator(`[data-claim=${c}] [data-set=keep]`).click();
    await page.locator('[data-news-publish]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Нужна поправка[\s\S]*Всемирного наследия[\s\S]*2019/); assert.match(await text(page, '.sh-trick'), /ничего не доказал/);
    await page.locator('[data-shift-again]').click(); for (const id of ['decree', 'unesco', 'photo', 'depth']) await page.locator(`[data-paper=${id}]`).click();
    assert.equal(await left(page), 2); await page.locator('[data-claim=park] [data-set=keep]').click(); for (const c of ['heritage', 'summer', 'deeper']) await page.locator(`[data-claim=${c}] [data-set=fix]`).click();
    assert.match(await text(page, '[data-claim=heritage]'), /биосферных резерватов/); await fits(page, 'news-ru'); await page.locator('[data-news-publish]').click(); await after(page); assert.match(await text(page, '.sh-order'), /без ошибок/);
    // Right by luck: the editor still asks where it comes from.
    await page.locator('[data-shift-again]').click(); await page.locator('[data-claim=park] [data-set=keep]').click(); for (const c of ['heritage', 'summer', 'deeper']) await page.locator(`[data-claim=${c}] [data-set=cut]`).click();
    await page.locator('[data-news-publish]').click(); await after(page); assert.match(await text(page, '.sh-order'), /Без источника/);

    await start(page, 'robot'); await page.locator('[data-robot-run]').click(); await page.waitForFunction(() => /Мимо|Взял/.test(document.querySelector('.sl-say').innerText));
    await page.locator('[data-axis=y] [data-way="0"]').click(); assert(await page.locator('[data-robot-run]').isDisabled(), 'две стрелки на одной линии'); assert.match(await text(page, '.sl-say'), /полоску/);
    await page.locator('[data-axis=x] [data-way="1"]').click(); await page.locator('[data-axis=y] [data-way="2"]').click(); assert.equal((await text(page, '.sr-matrix')).replace(/\s+/g, ' '), '0 −1 1 0'); await fits(page, 'robot-ru');
    await page.locator('[data-robot-run]').click(); await after(page); assert.match(await text(page, '.sh-order'), /снова берёт детали/); assert.equal(await page.locator('.sh-turned').count(), 0, 'вопрос до смены пропущен'); await page.locator('.sh-feel [data-feel=no]').click();

    await start(page, 'lamps'); assert.equal(await page.locator('[data-lamp]').count(), 16); await fits(page, 'lamps-ru');
    const burnt = await findLamp(page); assert.equal(await left(page), 13); await fits(page, 'lamps-found-ru'); await changeLamp(page, burnt); await after(page);
    assert.equal(await left(page), 7); assert.match(await text(page, '.sh-order'), /Принято[\s\S]*Оркестр вышел под огни/); assert.match(await text(page, '.sh-trick'), /Четыре замера/); assert.equal(await lesson(page), 'lamps-clean'); await fits(page, 'lamps-after-ru');
    // A lamp touched while the wire is live ends the shift, however right the lamp is.
    await page.locator('[data-shift-again]').click(); await still(page); const second = await findLamp(page); assert.notEqual(second, burnt, 'другая смена, другая лампа'); await page.locator('[data-lamps-swap]').click(); await after(page);
    assert.match(await text(page, '.sh-order'), /Снят с работ[\s\S]*Защита сработала/); assert.equal(await lesson(page), 'lamps-live'); await page.locator('[data-shift-lesson]').click(); await page.getByRole('heading', { name: 'Почему сначала выключают?' }).first().waitFor();
    // Lamps changed at random: the concert starts in the dark.
    await start(page, 'lamps'); for (const n of [1, 2, 3, 5]) { await changeLamp(page, n); assert.match(await text(page, '.sl-say'), new RegExp(`Лампа ${n} была целой`)); }
    assert.equal(await left(page), 1); await changeLamp(page, await findLamp(page)); await after(page); assert.match(await text(page, '.sh-order'), /С опозданием[\s\S]*в темноте/); assert.equal(await lesson(page), 'lamps-guessed');
    // The keyboard alone is enough.
    await page.locator('[data-shift-again]').click(); await still(page); await page.locator('[data-lamp="8"]').focus(); await page.keyboard.press('Enter'); await page.locator('[data-lamps-measure]').focus(); await page.keyboard.press('Enter'); await still(page);
    assert.match(await text(page, '.sl-say'), /За лампой 8/); assert.equal(await left(page), 22);

    /* 2. The diary keeps the person's own words after a reload. */
    await page.evaluate(() => { location.hash = '#shift/diary'; }); await page.reload(); await page.locator('[data-shift-diary] li').first().waitFor();
    assert.equal(await page.locator('[data-shift-diary] li').count(), 6); const diary = await text(page, '[data-shift-diary]');
    assert.match(diary, /Хочется ещё: наладчик/); assert.match(diary, /Не моё: программист робота/); assert.match(diary, /Плита не поворачивалась/); assert.match(diary.replace(/\s+/g, ' '), /До смены Может быть После Хочу/); await fits(page, 'diary-ru');
    await page.evaluate(() => { location.hash = '#shift'; }); await page.locator('.sb-state[data-done]').first().waitFor(); assert.equal(await page.locator('.sb-state[data-done]').count(), 6);
    await page.evaluate(() => { location.hash = '#home'; }); await page.locator('.hl [data-shift-board]').waitFor(); await page.context().close();

    /* 3. Kazakh on a narrow phone, without 3D: nothing is lost except the picture. */
    page = await visit({ lang: 'kk', width: 320, height: 640, flat: true }); await fits(page, 'board-kk');
    await start(page, 'line'); await fits(page, 'line-kk'); await russian(page, 'line'); await solveLine(page, ['rule', 'sorter']); await fits(page, 'line-after-kk'); await russian(page, 'line-after');
    await start(page, 'moon'); await slide(page, 920); await page.locator('[data-moon-land]').click(); await after(page); await fits(page, 'moon-after-kk'); await russian(page, 'moon');
    await start(page, 'apples'); await fits(page, 'apples-kk'); await russian(page, 'apples');
    // Time runs out: repeating the same training teaches nothing new, checking everything takes too long.
    for (const id of ['p1', 'p2', 'p4', 'p5', 'p8', 'p9', 'p10', 'p11', 'p12', 'p3', 'p6']) { await page.locator(`[data-photo="${id}"]`).click(); await page.locator('[data-apple-check]').click(); }
    await page.locator('[data-crate-add=red]').click(); await page.locator('[data-apple-train]').click(); await after(page); assert.equal(await page.getAttribute('[data-shift-after]', 'data-shift-after'), 'late'); assert.match(await text(page, '.sh-order'), /Дайын емес/);
    await start(page, 'news'); await fits(page, 'news-kk'); await russian(page, 'news');
    await start(page, 'robot'); await fits(page, 'robot-kk'); await russian(page, 'robot');
    await page.evaluate(() => { location.hash = '#shift/lamps'; }); await page.locator('[data-shift-page=lamps][data-stage=brief]').waitFor(); await fits(page, 'lamps-brief-kk'); await russian(page, 'lamps-brief');
    await start(page, 'lamps'); await page.locator('.sg-scene p', { hasText: '3D қолжетімсіз' }).waitFor(); const dark = await findLamp(page); await fits(page, 'lamps-kk'); await russian(page, 'lamps'); await changeLamp(page, dark); await after(page); await fits(page, 'lamps-after-kk'); await russian(page, 'lamps-after'); await page.context().close();

    /* 4. The truck leaves without the boxes when parts are replaced at random. */
    page = await visit({ width: 390, height: 844 });
    /* At the desk nothing of the application lies over the controls; outside of it the menu and the helper are back. */
    const over = () => page.evaluate(() => ['.v1-touch-nav', '.bg-floating-guide'].map(s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }));
    assert.deepEqual(await over(), [true, true], 'табло: меню и помощник на месте');
    await start(page, 'line'); await ready(page); assert.deepEqual(await over(), [false, false], 'рабочий экран: меню и помощник закрывают кнопки');
    await page.evaluate(() => { location.hash = '#shift/moon'; }); await page.locator('[data-shift-page=moon][data-stage=brief]').waitFor(); assert.deepEqual(await over(), [true, true], 'после работы меню и помощник не вернулись');
    await start(page, 'line'); await ready(page);
    for (const part of ['battery', 'switch', 'motor', 'belt', 'sensor']) { await page.locator(`.sl-chain [data-part="${part}"]`).click(); await page.locator('[data-repair]').click(); await page.waitForFunction(() => /Не помогло/.test(document.querySelector('.sl-say').innerText)); }
    await page.locator('.sl-chain [data-part=sorter]').click(); await page.locator('[data-repair]').click(); await after(page);
    assert.equal(await left(page), -6); assert.match(await text(page, '.sh-order'), /С опозданием[\s\S]*машина уже ушла/); assert.match(await text(page, '.sh-trick'), /наугад/); assert.match(await text(page, '.sh-clock'), /опоздали на 6 мин/); await fits(page, 'line-late-ru');

    /* 5. Text enlarged twice on a phone: nothing is wider than the screen and every button answers for itself. */
    await page.addStyleTag({ content: 'html{font-size:200%!important}' });
    const large = async name => { await page.waitForTimeout(250); assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'увеличенный текст раздвинул: ' + name); };
    await large('наряд'); await page.evaluate(() => { location.hash = '#shift'; }); await page.locator('.sb [data-shift]').first().waitFor(); await large('табло');
    for (const id of ['moon', 'apples', 'news', 'lamps', 'robot']) { await start(page, id); await large(id); }
    for (const [axis, way] of [['x', 1], ['y', 2]]) { const button = page.locator(`[data-axis=${axis}] [data-way="${way}"]`); await button.click(); assert.equal(await button.getAttribute('aria-pressed'), 'true', 'нажалась соседняя стрелка'); }
    await page.locator('[data-robot-run]').click(); await after(page); await large('наряд робота'); await page.context().close();

    assert.deepEqual([...new Set(errors)], []);
    console.log('Смены: табло, линия, Луна, яблоки, редакция, робот, гирлянда, дневник, два языка, без 3D и с крупным текстом.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
