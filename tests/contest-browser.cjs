/* Run from the checkout with the existing Web server and Playwright.
 * BAGYT_URL=http://127.0.0.1:4179 node tests/contest-browser.cjs
 * BAGYT_CASES=web-ru,mobile-kk and BAGYT_STEPS=routes,guide narrow a rerun.
 * Uses isolated storage, real UI actions and synthetic test content only.
 * Mobile here means Chromium viewport/touch emulation, not native Android.
 */
'use strict';
const openHidden = require('./lesson-steps.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const base = new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4179');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use a local BAĞYT Web server');
const output = path.resolve('.cache', 'contest-browser');
const cases = ['web-ru', 'web-kk', 'mobile-ru', 'mobile-kk'];
const steps = ['routes', 'bridges', 'guide', 'community', 'lab', 'circuit', 'reading', 'offline', 'restart'];
function select(key, options) {
  if (!process.env[key]) return options;
  const wanted = process.env[key].split(',').map(s => s.trim());
  assert(wanted.length && wanted.every(s => options.includes(s)), key + ': ' + options.join(','));
  return options.filter(s => wanted.includes(s));
}
const selectedCases = select('BAGYT_CASES', cases);
const selectedSteps = select('BAGYT_STEPS', steps);
const results = [];
function report(test, step, status, detail) {
  const result = { test, step, status, detail };
  results.push(result);
  console.log(JSON.stringify(result));
}

async function run(browser, test) {
  const [platform, lang] = test.split('-');
  const mobile = platform === 'mobile';
  const context = await browser.newContext({
    locale: lang === 'kk' ? 'kk-KZ' : 'ru-RU',
    viewport: mobile ? { width: 360, height: 740 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, acceptDownloads: true
  });
  const page = openHidden(await context.newPage());
  page.setDefaultTimeout(7000);
  page.setDefaultNavigationTimeout(20000);
  const errors = [];
  const watch = p => {
    p.on('pageerror', err => errors.push(err.message.slice(0, 280)));
    p.on('crash', () => errors.push('The renderer crashed'));
    p.on('websocket', () => errors.push('Unexpected WebSocket'));
  };
  await context.route(u => u.origin !== base.origin && !['blob:', 'data:'].includes(u.protocol), route => {
    errors.push('Unexpected origin: ' + new URL(route.request().url()).origin);
    return route.abort();
  });
  watch(page);
  context.on('page', watch);
  const id = name => page.getByTestId(name);
  const hit = loc => mobile ? loc.tap() : loc.click();
  const see = async loc => loc.waitFor({ state: 'visible' });
  const text = async loc => { await see(loc); return (await loc.innerText()).trim(); };
  const saved = () => see(id('lab-save-state').filter({ hasText: /^(Сохранено|Сақталды)$/ }));
  // A newly created tab can report navigator.onLine=true while the context
  // is offline. The shell deliberately does not cache requests with queries.
  const uncached = target => target.evaluate(async () => {
    try {
      const response = await fetch('/index.html?contest-network-probe=1', {
        cache: 'no-store', signal: AbortSignal.timeout(4000)
      });
      return response.status;
    } catch (error) {
      return error.name;
    }
  });
  const url = section => {
    const u = new URL(base);
    u.searchParams.set('lang', lang);
    u.hash = section;
    return u.href;
  };
  const visit = async section => {
    await page.goto(url(section), { waitUntil: 'domcontentloaded' });
    await see(page.locator('.v1-shell[data-platform="web"]'));
    const bundle = await page.locator('script[type=module][src]').first().getAttribute('src');
    const assetPrefix=new URL('assets/',base).pathname;
    assert.ok(bundle?.startsWith(assetPrefix)&&/^[^/]+-[\w-]+\.js$/.test(bundle.slice(assetPrefix.length)), 'Run against the production Web build');
  };
  const shell = section => page.locator('[data-contest-section="' + section + '"]');
  const link = section => page.locator('nav.contest-shell__nav a[href="#' + section + '"]');
  const sectionReady = async section => {
    await see(shell(section));
    await see(shell(section).locator('.contest-shell__content').first());
    await see(id(({ engineering: 'lab-board', intelligence: 'lab-intelligence',
      community: 'community', reading: 'reading-root' })[section]));
    await see(page.locator('html[lang|="' + lang + '"] body'));
    assert.equal(new URL(page.url()).hash, '#' + section);
    assert.equal(await link(section).getAttribute('aria-current'), 'page');
    assert.equal(await page.locator('nav.contest-shell__nav [aria-current="page"]').count(), 1);
  };
  const switchTo = async section => { await hit(link(section)); await sectionReady(section); };
  const shot = async name => {
    const file = path.join(output, test + '-' + name + '.png');
    await page.screenshot({ path: file, animations: 'disabled', timeout: 6500 });
  };
  const fit = async () => {
    const metrics = await page.evaluate(() => {
      const root = document.documentElement;
      const tabs = [...document.querySelectorAll('nav.contest-shell__nav a')];
      const activity = document.querySelector('.contest-shell__content');
      if (activity && tabs.length) {
        const place = activity.getBoundingClientRect();
        if (tabs.some(a => a.getBoundingClientRect().bottom > place.top + 1)) {
          throw Error('Navigation appears below or covers the activity');
        }
      }
      return [root.clientWidth, root.scrollWidth, ...tabs.map(a => a.getBoundingClientRect().height)];
    });
    assert(metrics[1] <= metrics[0] + 1, 'Page wider than viewport: ' + metrics.join(','));
    assert(metrics.length >= 6 && metrics.slice(2).every(h => h >= 43.9), 'Navigation hit area: ' + metrics.join(','));
  };
  const custom = 'QA ' + test;
  const tests = {
    async routes() {
      await visit('engineering');
      await sectionReady('engineering');
      await see(id('lab-board'));
      await fit();
      await shot('engineering');
      for (const section of ['intelligence', 'community', 'reading']) {
        await link(section).focus();
        await page.keyboard.press('Enter');
        await sectionReady(section);
        await fit();
        await shot(section);
      }
      await page.goBack({ waitUntil: 'domcontentloaded' });
      await sectionReady('community');
      const labels = await page.locator('nav.contest-shell__nav a').allInnerTexts();
      assert.equal(labels.length, 4);
      await visit('workshop');
      await see(page.locator('[data-v1-start-tool="lunar"]:visible, [data-v1-space-demo]:visible').first());
      assert.equal(await page.locator('.contest-shell').count(), 0, 'Shell leaked into Workshop');
      await shot('workshop');
      return { lang, labels, back: 'community', workshop: true };
    },
    async bridges() {
      await visit('home');
      await see(page.locator('.v1-choice-line'));
      await fit();
      const related = page.locator('details.contest-shell__related');
      const open = async section => {
        await switchTo(section);
        await hit(related.locator('summary'));
        await see(related.locator('a[href="#projects"]'));
      };
      const catalogs = {};
      for (const [kind, label, section] of [
        ['subject', /^(Атлас знаний|Білім атласы)$/, 'community'],
        ['profession', /^(Профессии|Мамандықтар)$/, 'reading']
      ]) {
        await open(section);
        await hit(related.getByRole('button', { name: label }));
        const selected = page.locator('[data-atlas-catalog="' + kind + '"][aria-selected="true"]');
        catalogs[kind] = await text(selected);
        assert.equal(new URL(page.url()).hash, '#atlas');
        await fit();
      }
      await open('intelligence');
      await hit(related.locator('a[href="#projects"]'));
      await see(page.locator('.vp-files'));
      assert.equal(new URL(page.url()).hash, '#projects');
      await fit();
      await switchTo('engineering');
      await hit(page.locator('a.contest-shell__back[href="#workshop"]'));
      await see(page.locator('[data-v1-start-tool="lunar"]:visible, [data-v1-space-demo]:visible').first());
      assert.equal(new URL(page.url()).hash, '#workshop');
      await fit();
      await switchTo('reading');
      return { home: true, catalogs, projects: true, workshop: true };
    },
    async guide() {
      const ask = async question => {
        if (await id('guide-toggle').getAttribute('aria-expanded') !== 'true') await hit(id('guide-toggle'));
        await see(id('guide-context'));
        await id('guide-input').fill(question);
        await hit(id('guide-send'));
        const reply = await text(id('guide-reply').last());
        assert(reply.length > 10, reply);
        const panel = await page.locator('.contest-shell__guide').boundingBox();
        const content = await page.locator('.contest-shell__content').boundingBox();
        assert(panel && content && (panel.y + panel.height <= content.y + 1 ||
          content.x + content.width <= panel.x + 1), 'Guide covers the activity');
        await fit();
        return reply;
      };
      await visit('reading');
      await sectionReady('reading');
      const a = await ask(lang === 'ru' ? 'Напиши отзыв за меня' : 'Менің орныма пікір жаз');
      assert.match(a, lang === 'ru' ? /Какая деталь текста/i : /Мәтіндегі қай деталь/i);
      const c = await text(id('guide-context'));
      await shot('reading-guide');
      await switchTo('engineering');
      const b = await ask(lang === 'ru' ? 'Почему не работает?' : 'Неге жұмыс істемейді?');
      assert.match(b, /сигнал/i);
      assert.notEqual(await text(id('guide-context')), c, 'Context did not change');
      assert.notEqual(a, b, 'Same answer in different contexts');
      await hit(id('guide-next'));
      const next = await text(id('guide-reply').last());
      assert.notEqual(next, b, 'Hint did not advance');
      const speech = {
        dictationOffered: await id('guide-mic').isVisible(),
        speechOffered: await id('guide-say').isVisible(),
        notice: (await id('guide-speech').innerText()).trim(),
        audioTest: 'NOT VERIFIED'
      };
      await id('guide-input').focus();
      await page.keyboard.press('Escape');
      await id('guide-input').waitFor({ state: 'hidden' });
      await see(page.locator('[data-testid="guide-toggle"]:focus[aria-expanded="false"]'));
      // The first node survives the handoff even on a new lab mount.
      await hit(id('lab-empty'));
      await hit(id('lab-add-loop'));
      await hit(id('lab-intelligence'));
      await sectionReady('intelligence');
      await hit(id('guide-toggle'));
      const cycle = id('guide-context').filter({ hasText: 'Цикл' });
      const topic = await text(cycle.locator('h3'));
      assert.equal(topic, lang === 'ru' ? 'Алгоритмы' : 'Алгоритмдер');
      return { replies: [a, b, next].map(s => s.slice(0, 75)), speech, cycle: topic };
    },
    async community() {
      await visit('community');
      await see(id('community'));
      const installed = ['bagyt.conveyor', 'bagyt.electronics', 'bagyt.logic-data'];
      for (const kit of installed) {
        await hit(id('community-install-' + kit));
        await see(page.locator('[data-testid="community-toggle-' + kit + '"][aria-pressed="true"]'));
      }
      const toggle = id('community-toggle-bagyt.electronics');
      for (const expected of ['false', 'true']) {
        await hit(toggle);
        await see(page.locator('[data-testid="community-toggle-bagyt.electronics"][aria-pressed="' + expected + '"]'));
      }
      await hit(id('community-create'));
      await id('community-name-ru').fill(custom);
      await id('community-name-kk').fill(custom);
      await id('community-param-speed').fill('3');
      await hit(id('community-save'));
      const item = page.locator('[data-testid^="community-package-local."]').filter({ hasText: custom });
      await see(item);
      const key = await item.getAttribute('data-package-id');
      assert(key && key.startsWith('local.'), key);
      await shot('custom');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        hit(id('community-export-' + key))
      ]);
      const bytes = [];
      for await (const chunk of await download.createReadStream()) bytes.push(chunk);
      const buffer = Buffer.concat(bytes);
      const manifest = JSON.parse(buffer.toString('utf8'));
      assert.equal(manifest.id, key);
      assert.equal(manifest.components[0].defaults.speed, 3);
      await hit(id('community-remove-' + key));
      await hit(id('community-confirm-remove'));
      await item.waitFor({ state: 'hidden' });
      const file = { name: 'lesson.json', mimeType: 'application/json', buffer };
      await id('community-import').setInputFiles({
        ...file, buffer: Buffer.from(JSON.stringify({ ...manifest, unknownField: true }))
      });
      await see(id('community-error'));
      assert.equal(await id('community-error').getAttribute('data-error-code'), 'fields');
      assert.equal(await item.count(), 0, 'Invalid package installed');
      await id('community-import').setInputFiles(file);
      await hit(id('community-confirm-import'));
      await see(item);
      await page.reload();
      await see(item);
      await hit(id('community-open-' + key));
      await sectionReady('engineering');
      await hit(id('lab-line'));
      await hit(id('lab-kits').getByRole('button', { name: custom }).first());
      const node = id('lab-board').getByRole('button', { name: custom }).first();
      await hit(node);
      assert((await text(id('lab-inspector'))).includes(key), 'Project did not preserve the package ID');
      await hit(id('lab-save'));
      await saved();
      await page.reload();
      await see(node);
      await shot('kit-in-project');
      return { installed, custom: key, roundTrip: true, invalidRejected: true, reopened: true };
    },
    async lab() {
      await visit('engineering');
      await hit(id('lab-line'));
      const name = 'Line ' + test;
      await id('lab-name').fill(name);
      await hit(id('lab-finish'));
      const before = await text(id('lab-output'));
      assert.match(before, /[AА]:\s*3.*[BВ]:\s*1/s);
      await hit(id('lab-intelligence'));
      await id('lab-op-0').selectOption('gt');
      await hit(id('lab-finish'));
      const after = await text(id('lab-output'));
      assert.match(after, /[AА]:\s*1.*[BВ]:\s*3/s);
      await hit(id('lab-save'));
      await saved();
      await shot('algorithm');
      await hit(id('lab-engineering'));
      await see(id('lab-board'));
      await page.reload();
      await id('lab-project').selectOption({ label: name });
      await hit(id('lab-intelligence'));
      assert.equal(await id('lab-op-0').inputValue(), 'gt');
      await hit(id('lab-train'));
      const prediction = await text(id('lab-prediction'));
      assert.match(prediction, /2 → B.*8 → A/);
      await page.locator('.bgl-block input[type=number]').first().fill('2');
      await hit(id('lab-finish'));
      const loop = await text(id('lab-output'));
      assert.match(loop, /A: 2.*B: 6/s);
      const table = page.locator('.bgl-table tbody tr');
      const linear = await text(table);
      await page.locator('select:has(option[value="square"])').selectOption('square');
      const square = await text(table);
      assert.notEqual(linear, square);
      await fit();
      return { name, before, after, reopened: true, prediction, loop, linear, square };
    },
    async circuit() {
      await visit('engineering');
      await hit(id('lab-empty'));
      for (const kind of ['battery', 'switch', 'lamp']) await hit(id('lab-add-' + kind));
      const parts = id('lab-board').getByRole('button');
      const inspector = id('lab-inspector');
      assert.equal(await parts.count(), 3);
      for (const [n, port] of ['2:v', '3:v', '1:neg'].entries()) {
        await hit(parts.nth(n));
        await inspector.getByRole('combobox').last().selectOption(port);
        await hit(inspector.getByRole('button', { name: /^(Соединить|Жалғау)$/ }));
      }
      await hit(id('lab-finish'));
      const closed = await text(inspector.locator('output'));
      assert.match(closed, /I = 0[.,]25 A/);
      await hit(parts.nth(1));
      await inspector.getByRole('checkbox').uncheck();
      await hit(parts.nth(2));
      const open = await text(inspector.locator('output'));
      assert.match(open, /I = 0 A/);
      await shot('circuit');
      return { closed, open };
    },
    async reading() {
      await visit('reading');
      await see(id('reading-root'));
      const nation = id('reading-root').locator('details.bgr-info');
      await hit(nation.locator('summary'));
      assert.match(await text(nation), /Parasat/);
      assert.equal(await nation.locator('a[href="https://reading-nation.kz/"]').count(), 1);
      await id('reading-filter').selectOption('parasat');
      await hit(id('reading-open-tolstoy'));
      const first = await text(id('reading-text'));
      assert(first.length > 500, 'Opening chapter too short');
      const chapter = id('reading-chapter');
      const chapterCount = await chapter.locator('option').count();
      assert.equal(chapterCount, 360, 'Complete novel contents');
      await shot('tolstoy');
      await hit(id('reading-next'));
      const second = await text(id('reading-text'));
      assert.notEqual(second, first, 'Page did not change');
      await hit(id('reading-bookmark'));
      await hit(id('reading-notes'));
      const note = 'Моя заметка: интонация и отношения собеседников';
      await id('reading-note').fill(note);
      await hit(id('reading-save-note'));
      await see(id('reading-root').getByRole('status').filter({ hasText: /Заметка сохранена|Жазба сақталды/ }));
      await page.reload();
      await see(id('reading-root'));
      await hit(id('reading-open-tolstoy'));
      assert.equal((await text(id('reading-text'))).slice(0, 130), second.slice(0, 130));
      assert.equal(await id('reading-bookmark').getAttribute('aria-pressed'), 'true');
      await hit(id('reading-notes'));
      assert.equal(await id('reading-note').inputValue(), note);
      await chapter.selectOption('359');
      const last = await text(id('reading-text'));
      assert.notEqual(last, first);
      assert.match(last, /эпилог/i);
      await hit(id('reading-library'));
      await hit(id('reading-open-scene'));
      await hit(id('reading-words'));
      await id('reading-word').fill('пиесы');
      await see(id('reading-root').getByRole('status').filter({hasText: /пьеса/i}));
      await hit(id('reading-practice'));
      await id('reading-answer').fill('Князь держится вяло, зато его собеседница полна энергии и охотно вступает в разговор.');
      await hit(id('reading-check'));
      const feedback = await text(id('reading-feedback'));
      assert.equal(await id('reading-feedback').getAttribute('data-result'), 'review');
      const check = async (task, answer, expected) => {
        await id('reading-task').selectOption(task);
        await id('reading-answer').fill(answer);
        await hit(id('reading-check'));
        await see(page.locator('[data-testid="reading-feedback"][data-result="' + expected + '"]'));
      };
      await check('grammar', 'будущее', 'retry');
      await check('grammar', 'прошедшее', 'correct');
      await check('punctuation', ',', 'correct');
      await check('lexicon', 'напротив', 'correct');
      await check('evidence', 'Мою мысль подтверждает короткая фраза «Отсутствующая цитата».', 'retry');
      await check('evidence', 'Неторопливость князя передана словами «говорил всегда лениво», это помогает представить его голос.', 'review');
      await fit();
      await shot('practice');
      await hit(id('reading-library'));
      const sample = 'Утро в степи. Тёплый ветер шевелил высокую траву, вдали слышался голос птицы.';
      await id('reading-import').setInputFiles({
        name: 'Steppe.txt', mimeType: 'text/plain', buffer: Buffer.from(sample.repeat(6))
      });
      await see(id('reading-text').filter({ hasText: 'ветер шевелил' }));
      await page.reload();
      await hit(page.locator('[data-testid^=reading-open-local-]').first());
      await see(id('reading-text').filter({ hasText: 'ветер шевелил' }));
      return { chapterCount, pageChars: [first.length, second.length], noteRestored: true, feedback: feedback.slice(0, 80), grammar: true, imported: true };
    },
    async offline() {
      await visit('engineering');
      await sectionReady('engineering');
      assert.equal(await uncached(page), 200);
      await context.setOffline(true);
      assert.equal(await uncached(page), 'TypeError', 'A live network was still available');
      await switchTo('intelligence');
      await switchTo('reading');
      await see(id('reading-root'));
      await switchTo('community');
      await see(id('community'));
      await switchTo('engineering');
      await hit(id('lab-line'));
      await hit(id('lab-finish'));
      const values = await text(id('lab-output'));
      assert.match(values, /[AА]:\s*3.*[BВ]:\s*1/s);
      return { inSessionOnly: true, values };
    },
    async restart() {
      await visit('reading');
      await see(id('reading-root'));
      await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 });
      assert.equal(await uncached(page), 200);
      await context.setOffline(true);
      const fresh = openHidden(await context.newPage());
      try {
        const result = await fresh.goto(url('reading'), { waitUntil: 'domcontentloaded', timeout: 15000 });
        assert(result && result.ok() && result.fromServiceWorker(), 'No cached app shell');
        await fresh.getByTestId('reading-root').waitFor({ state: 'visible', timeout: 7000 });
        await fresh.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
        await fresh.getByTestId('reading-root').waitFor({ state: 'visible', timeout: 7000 });
        assert.equal(await uncached(fresh), 'TypeError', 'A live network was still available');
        await hit(fresh.getByTestId('reading-open-tolstoy'));
        await fresh.getByTestId('reading-text').waitFor({ state: 'visible', timeout: 7000 });
        assert.equal(await fresh.getByTestId('reading-chapter').locator('option').count(), 360);
        return { newTabOffline: true, reloaded: true, servedByWorker: result.fromServiceWorker(), novel: true };
      } finally {
        await fresh.close();
      }
    }
  };
  try {
    for (const step of selectedSteps) {
      const since = errors.length;
      try {
        const details = await tests[step]();
        assert.deepEqual(errors.slice(since), [], 'Uncaught browser errors: ' + errors.slice(since).join('; '));
        report(test, step, 'PASS', details);
      } catch (err) {
        await shot(step + '-error').catch(() => {});
        report(test, step, 'FAIL', { reason: err.message.slice(0, 700), errors: errors.slice(since) });
      } finally {
        await context.setOffline(false);
      }
    }
  } finally {
    await context.close();
  }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const executablePath = process.env.CHROMIUM_PATH || process.env.CHROME_BIN;
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    console.log('Web Chromium ' + browser.version() + '; mobile = touch emulation; no Desktop/Android/voice claims.');
    for (const test of selectedCases) await run(browser, test);
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  }
  if (results.some(r => r.status !== 'PASS')) process.exitCode = 1;
})().catch(err => { console.error(err); process.exitCode = 1; });
