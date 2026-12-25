// A newcomer who knows nothing: presses only what the tip marks, sets only the numbers it names, and must finish every shift in time.
// The two decisions the tips leave to the person, which document proves what and which repair is honest, are made by the meaning of the texts.
const { after, assert, errors, fits, open, russian, start, visit } = require('./shift-kit.cjs');

const ids = ['line', 'moon', 'apples', 'news', 'robot', 'lamps', 'sumo', 'leak', 'bug', 'cut'];
const set = (page, selector, value) => page.locator(selector).fill(String(value));
/** What the strip says now, and the controls it marks. */
const read = page => page.evaluate(() => { const box = document.querySelector('.sc'); return box && { n: box.dataset.coach, act: box.querySelector('strong')?.innerText ?? '', why: box.querySelector('.sc-why')?.innerText ?? '', marks: document.querySelectorAll('[data-next]').length }; });
const press = page => page.locator('[data-next]').first().click();
const numbers = words => (words.match(/\d+/g) ?? []).map(Number);
const papers = { park: 'decree', heritage: 'unesco', summer: 'photo', deeper: 'depth' };

const hands = {
  line: press, lamps: press,
  async moon(page, tip, memory) {
    if (!await page.locator('.sm-choose[data-next]').count()) return press(page);
    // Higher or lower than the last try: a person goes by a hundred metres, then by half of what is left.
    const log = await page.evaluate(() => [...document.querySelectorAll('.sm-log tbody tr, .sm-log [data-end]')].length), all = numbers(tip.act);
    assert(log, 'сначала репетиция');
    if (all.length === 2) return set(page, '#sm-height', all[0]);
    const up = /больше|жоғары/.test(tip.act); memory[up ? 'low' : 'high'] = all[0];
    return set(page, '#sm-height', memory.low && memory.high ? Math.round((memory.low + memory.high) / 20) * 10 : all[0] + (up ? 100 : -100));
  },
  async apples(page, tip, memory) {
    if (await page.locator('.sa-more[data-next]').count()) { const next = ['yellow', 'red', 'green'][memory.crates = (memory.crates ?? -1) + 1]; return page.locator(`[data-crate-add=${next}]`).click(); }
    const near = page.locator('.sa-album [data-near][data-next]'); if (!await near.count()) return press(page);
    // The person looks at the picture: here the eyes are the list of photographs.
    const { photos } = await import('../packages/workspace/src/shift-model.ts'), lies = photos.filter(p => p.label !== p.truth).map(p => p.id);
    for (const id of lies) { const photo = page.locator(`[data-photo="${id}"][data-near]:not([data-checked]), [data-near] [data-photo="${id}"]`); if (await photo.count() && !(memory.seen ??= []).includes(id)) { memory.seen.push(id); return photo.first().click(); } }
    throw Error('среди обведённых нет неверной подписи');
  },
  async news(page) {
    const claim = await page.evaluate(() => document.querySelector('[data-claim][data-next]')?.dataset.claim);
    if (claim) return page.locator(`[data-claim=${claim}] [data-set=${claim === 'park' ? 'keep' : 'fix'}]`).click();
    if (await page.locator('[data-news-publish][data-next]').count()) return press(page);
    const n = numbers((await read(page)).act)[0]; return page.locator(`[data-paper=${papers[Object.keys(papers)[n - 1]]}]`).click();
  },
  async robot(page, tip, memory) {
    const axis = await page.evaluate(() => document.querySelector('[data-axis][data-next]')?.dataset.axis); if (!axis) return press(page);
    const way = memory[axis] = (memory[axis] ?? -1) + 1; assert(way < 4, 'стрелка прошла полный круг'); return page.locator(`[data-axis=${axis}] [data-way="${way}"]`).click();
  },
  async sumo(page, tip) {
    const rule = await page.evaluate(() => document.querySelector('[data-rule][data-next]')?.dataset.rule); if (!rule) return press(page);
    if (rule === 'limit') { const [a, b] = numbers(tip.act); return set(page, '[data-sumo=limit]', Math.round((a + b) / 20) * 10); }
    if (rule === 'turn') return set(page, '[data-sumo=turn]', 150);
    if (rule === 'speed') return set(page, '[data-sumo=speed]', (+await page.locator('[data-sumo=speed]').inputValue() - .1).toFixed(2));
    if (/Убавь|азайт/.test(tip.act)) return set(page, '[data-sumo=ballast]', +await page.locator('[data-sumo=ballast]').inputValue() - 10);
    await page.locator('[data-sumo-seat=wheels]').click(); return set(page, '[data-sumo=ballast]', Math.min(70, +await page.locator('[data-sumo=ballast]').inputValue() + 30));
  },
  leak: async page => await page.locator('.se-fix[data-next]').count() ? page.locator('[data-leak-fix=right]').click() : press(page),
  async bug(page, tip) {
    if (await page.locator('.sq-phone[data-next]').count()) {
      const way = { вдвое: ['pay', 'back', 'pay', 'buy'], скидк: ['school', 'more', 'pay', 'buy'] }, claim = await page.locator('.sq-claim').innerText(), key = Object.keys(way).find(k => claim.includes(k)) ?? (/23:40|час|автобус/.test(claim) ? 'hour' : 'скидк');
      for (const step of way[key] ?? ['late', 'lang', 'pay', 'buy']) await page.locator(`.sq-screen [data-step=${step}]`).click(); return;
    }
    if (await page.locator('[data-bug-caught][data-next]').count()) return page.locator('[data-bug-caught]').click();
    if (await page.locator('.sq-say[data-next]').count()) { await page.locator('[data-bug-say=want-fact]').click(); return page.locator('[data-bug-say=got-fact]').click(); }
    return press(page);
  },
  cut: async (page, tip) => await page.locator('.ct-kerf[data-next]').count() ? set(page, '[data-cut-kerf]', 3) : press(page),
};

async function follow(page, id, name) {
  const memory = {}, said = [];
  for (let i = 0; i < 60; i++) {
    await page.waitForFunction(() => document.querySelector('[data-shift-after]') || !['wait', undefined].includes(document.querySelector('.sc')?.dataset.coach), null, { timeout: 90000 });
    if (await page.locator('[data-shift-after]').count()) break;
    const tip = await read(page); said.push(tip.act);
    assert(tip.marks, `${name}: подсказка «${tip.act}» ничего не отмечает`);
    await hands[id](page, tip, memory).catch(e => { throw Error(`${name}: «${said.join('» → «')}»\n${e.message}`); }); await page.waitForTimeout(60);
  }
  await after(page).catch(() => { throw Error(`${name}: не закончена. ${said.join(' → ')}`); });
  assert.equal(await page.getAttribute('[data-shift-after]', 'data-shift-after'), 'intime', `${name}: ${said.join(' → ')}\n${await page.locator('.sh-order').innerText()}`);
  return said.length;
}

(async () => {
  const browser = await open();
  try {
    const steps = {}, scene = {};
    // Every part waits for the shift much more than it computes, so the pages work side by side.
    await Promise.all([async () => {
    /* Three times each: the fault, the claims and the numbers change. */
    const page = await visit({ width: 390, height: 844, flat: true });
    for (const id of ids) { await start(page, id); steps[id] = []; for (let round = 0; round < 3; round++) { if (round) await page.locator('[data-shift-again]').click(); steps[id].push(await follow(page, id, `${id}, раз ${round + 1}`)); } }
    await page.context().close();
    }, async () => {
    const page = await visit({ width: 390, height: 844 });
    for (const id of ids) { await start(page, id); scene[id] = await follow(page, id, id + ', со сценой'); }

    /* «Показать где» brings the control into the free part of the screen, not under the pinned strip. */
    for (const id of ids) {
      await start(page, id); await page.waitForFunction(() => document.querySelector('[data-next]')); await page.locator('[data-coach-show]').click(); await page.waitForTimeout(300);
      const seen = await page.evaluate(() => { const r = document.querySelector('[data-next]').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(20, r.height / 2), hit = document.elementFromPoint(x, y); return { ok: !!hit?.closest('[data-next]'), y: Math.round(y), hit: hit?.className }; });
      assert(seen.ok, `${id}: отмеченное не видно после «Показать где» ${JSON.stringify(seen)}`);
    }
    /* On a phone the plan with the circles stays in sight while the arrows are turned. */
    await start(page, 'robot'); await page.waitForFunction(() => document.querySelector('[data-next]')); await page.locator('[data-coach-show]').click(); await page.waitForTimeout(300);
    assert(await page.evaluate(() => { const plan = document.querySelector('[data-robot-plan] svg').getBoundingClientRect(), last = document.querySelector('[data-axis=y]').getBoundingClientRect(), hit = document.elementFromPoint(plan.left + 20, plan.top + 6); return !!hit.closest('[data-robot-plan]') && last.bottom <= innerHeight; }), 'план стола не виден вместе со стрелками');
    /* Without tips nothing is marked, the goal stays, and the choice is remembered. */
    await page.locator('[data-coach-flip]').click(); assert.equal(await page.locator('[data-next]').count(), 0); await start(page, 'line'); assert.equal(await page.getAttribute('.sc', 'data-coach'), 'off'); assert.match(await page.locator('.sc-goal').innerText(), /Шесть коробок/);
    await page.locator('[data-coach-flip]').click(); await page.waitForFunction(() => document.querySelector('[data-next]')); await page.context().close();
    }, async () => {
    const page = await visit({ lang: 'kk', width: 320, height: 640, flat: true });
    for (const id of ids) { await start(page, id); await page.waitForFunction(() => document.querySelector('.sc-n')); await fits(page, 'coach-' + id + '-kk'); assert(await page.evaluate(() => { const n = document.querySelector('.sc-n'), go = document.querySelector('.sc-go'); if (!n) return true; const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right <= go.getBoundingClientRect().left; }), id + ': номер шага под кнопкой'); await russian(page, id); }
    await page.context().close();
    }, async () => {
    /* A reading next to the name of the part never breaks the word, wherever it is measured. */
    for (const [lang, width] of [['ru', 1280], ['ru', 1024], ['kk', 390], ['kk', 320]]) {
      const page = await visit({ lang, width, height: 800 }); await start(page, 'line'); await page.waitForFunction(() => document.querySelector('[data-next]'));
      for (const part of ['sensor', 'motor', 'sorter']) { await page.locator(`.sl-chain [data-part=${part}]`).click(); await page.locator('[data-measure]').click(); }
      await fits(page, `coach-line-read-${lang}-${width}`); await page.context().close();
    }
    }].map(part => part()));
    console.log('Шагов по подсказкам: ' + ids.map(id => `${id} ${steps[id].join('/')}`).join(', '));
    // The tips do not depend on the picture: with the scene the way is the same.
    for (const id of ids) assert.equal(scene[id], steps[id][0], id + ': со сценой другой путь');
    assert.deepEqual([...new Set(errors)], []);
    console.log('Подсказки смен: все десять пройдены только по ним, «Показать где», «Я сам», казахский на 320 px.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
