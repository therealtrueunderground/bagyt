// What stays after a shift: the city on the map, the diary and the card for parents, in both languages and on a narrow phone.
const fs = require('node:fs');
const { after, assert, errors, fits, open, start, text, visit } = require('./shift-kit.cjs');

(async () => {
  const browser = await open();
  try {
    let page = await visit(); await page.locator('[data-city-map]').waitFor(); assert.equal(await page.locator('[data-lit-count]').getAttribute('data-lit-count'), '0'); await fits(page, 'map-ru');
    // A press between two cities is answered by the nearest one; the keyboard reaches every city.
    const box = await page.locator('.km-map').boundingBox(), press = (x, y) => page.mouse.click(box.x + x / 1000 * box.width, box.y + y / 575 * box.height);
    await press(655, 222); assert.equal(await page.locator('[data-city-map]').getAttribute('data-city-map'), 'karaganda'); await press(776, 450); assert.equal(await page.locator('[data-map-shift]').count(), 2);
    await page.locator('[data-city=astana]').focus(); await page.keyboard.press('Enter'); assert.deepEqual(await page.locator('[data-map-shift]').evaluateAll(x => x.map(a => a.dataset.mapShift)), ['news', 'bug']);

    const publish = async () => { await page.locator('[data-news-publish]').waitFor(); for (const cut of await page.locator('[data-set=cut]').all()) await cut.click(); await page.locator('[data-news-publish]').click(); await after(page); };
    await page.locator('[data-map-shift=news]').click(); await page.locator('[data-shift-start]').click(); await publish();
    assert.match(await text(page, '[data-city-lit=astana]'), /первый огонь/); await fits(page, 'lit-ru');
    await page.locator('[data-shift-again]').click(); await publish(); assert.equal(await page.locator('[data-city-lit]').count(), 0, 'город загорается один раз');

    await page.locator('.sh-feel [data-feel=more]').click(); await page.locator('#sh-note').fill('Моя личная заметка'); await page.locator('#sh-note').blur(); await page.locator('.sh-go a[href="#shift/diary"]').click();
    const card = page.locator('canvas[data-card-ready]'); await card.waitFor(); const said = await card.getAttribute('aria-label');
    assert.match(said, /Фактчекер[^\n]*хочется ещё[\s\S]*Спроси меня вечером/); assert.doesNotMatch(said, /личная заметка|опозд/); await fits(page, 'card-ru');
    await page.locator('[data-card-lang=kk]').check(); await page.locator('canvas[data-card-ready][lang=kk]').waitFor(); assert.match(await card.getAttribute('aria-label'), /Кешке менен сұра/);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-card-save]').click()]); assert.equal(file.suggestedFilename(), 'bagyt-auysymdar.png'); assert.equal(fs.readFileSync(await file.path()).subarray(1, 4).toString(), 'PNG');
    await page.evaluate(() => { location.hash = '#shift'; }); await page.locator('[data-lit-count="1"]').waitFor(); assert.equal(await page.locator('[data-city=astana][data-lit]').count(), 1); await page.context().close();

    // In the Android application the picture goes through the bridge, and there is nothing to print or download.
    page = await visit({ width: 320, height: 700, lang: 'kk' });
    await page.context().addInitScript(() => { window.bagytShare = { postMessage: message => { window.sentCard = message; } }; localStorage.setItem('bagyt-shifts-v1', JSON.stringify({ robot: { day: 20811, intime: true, left: 1, times: 1, feel: 'more' } })); });
    await page.evaluate(() => { location.hash = '#shift/diary'; }); await page.reload(); await page.locator('canvas[data-card-ready]').waitFor(); await fits(page, 'card-kk');
    assert.match(await text(page, '[data-shift-diary]'), /24 желтоқсан/); assert.equal(await page.locator('[data-card-save], .sh-print').count(), 0);
    await page.locator('[data-card-send]').click(); await page.waitForFunction(() => window.sentCard); const sent = JSON.parse(await page.evaluate(() => window.sentCard));
    assert.equal(Buffer.from(sent.png, 'base64').subarray(1, 4).toString(), 'PNG'); assert.match(sent.text, /Робот бағдарламашысы/); await page.context().close();

    /* No name on the map hides under the circle of another city or runs into another name, whichever city is chosen. */
    for (const lang of ['ru', 'kk']) for (const width of [320, 390, 600, 768, 1024, 1366]) {
      page = await visit({ lang, width, height: 800 }); await page.locator('.km-map').waitFor(); await page.evaluate(() => document.fonts.ready);
      const hidden = await page.evaluate(() => {
        const found = new Set(), cities = [...document.querySelectorAll('.km-map button')], box = e => e.getBoundingClientRect(), cross = (a, b) => a.width && b.width && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        for (const chosen of cities) { chosen.click(); for (const city of cities) for (const other of cities) if (other !== city && (cross(box(city.querySelector('span')), box(other.querySelector('i'))) || cross(box(city.querySelector('span')), box(other.querySelector('span'))))) found.add(city.dataset.city + ' и ' + other.dataset.city); }
        return [...found];
      });
      assert.deepEqual(hidden, [], `${lang} ${width}: подписи на карте`); await page.context().close();
    }

    assert.deepEqual([...new Set(errors)], []);
    console.log('После смены: карта, огни города, дневник и карточка родителю, два языка, телефон и мост Android.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
