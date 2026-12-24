// The public copy: plain files in a folder of somebody else's address, with no server behind them.
// Every page opens, no link leaves the folder by mistake, the rules of the page block nothing of ours,
// the application can be installed and then works without a network.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, existsSync } = require('node:fs');
const { createServer } = require('node:http');
const { join, resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');

assert(process.env.BAGYT_URL, 'BAGYT_URL is required'); // Run with the other scenarios; this one builds its own copy.
const root = resolve(__dirname, '..'), evidence = process.env.BAGYT_EVIDENCE || '';
if (evidence) mkdirSync(evidence, { recursive: true });
mkdirSync(join(root, '.cache'), { recursive: true });
const folder = mkdtempSync(join(root, '.cache', 'pages-test-')), out = join(folder, 'bagyt');
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', vtt: 'text/vtt', wasm: 'application/wasm', json: 'application/json', svg: 'image/svg+xml' };

(async () => {
  const server = createServer((req, res) => {
    // GitHub Pages answers the same way: a folder needs its slash, an unknown address gets 404.html.
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (existsSync(join(folder, path)) && !path.endsWith('/') && existsSync(join(folder, path, 'index.html'))) { res.writeHead(301, { location: path + '/' }); return res.end(); }
    const file = join(folder, path.endsWith('/') ? path + 'index.html' : path), known = path.startsWith('/bagyt/') && existsSync(file);
    res.writeHead(known ? 200 : 404, { 'content-type': known ? types[file.split('.').pop()] ?? 'application/octet-stream' : types.html, 'cache-control': 'max-age=600' });
    res.end(readFileSync(known ? file : join(out, '404.html')));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`, home = origin + '/bagyt/';
  let browser;
  try {
    const made = spawnSync(process.execPath, ['scripts/pages.mjs', '--origin', 'https://name.github.io', '--out', out], { cwd: root, encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr); console.log(made.stdout.trim());
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const errors = [], missing = [], outside = new Set();
    const watch = page => {
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (/Content Security Policy|Refused to|violates/i.test(m.text())) errors.push(m.text()); });
      page.on('response', r => { if (r.status() >= 400 && !/__bagyt\/ai|\/api\//.test(r.url())) missing.push(r.url()); });
      page.on('request', r => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && (u.origin !== origin || !u.pathname.startsWith('/bagyt/')) && !/__bagyt\/ai|\/api\//.test(u.pathname)) outside.add(u.href); });
      return page;
    };

    /* 1. The site: every page in both languages, every link inside the folder. */
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), site = watch(await context.newPage()), seen = new Set();
    for (const lang of ['ru', 'kk']) for (const page of ['', 'how-it-works/', 'features/', 'apps/', 'downloads/', 'parents/', 'support/', 'about/', 'legal/']) {
      const response = await site.goto(home + page + '?lang=' + lang); assert.equal(response.status(), 200, page); await site.locator('main h1').waitFor(); assert.equal(await site.locator('html').getAttribute('lang'), lang);
      for (const link of await site.locator('a[href]').evaluateAll(all => all.map(a => a.href))) if (link.startsWith(origin)) seen.add(link.split('#')[0]);
      // A closed window may hold a picture too: its address counts, its drawing cannot be seen yet.
      for (const src of await site.locator('main img').evaluateAll(all => all.map(e => e.src))) if (src.startsWith('http')) seen.add(src);
      for (const image of await site.locator('main img:visible').all()) { await image.scrollIntoViewIfNeeded(); assert(await image.evaluate(e => e.decode().then(() => e.naturalWidth > 0, () => false)), 'картинка ' + await image.getAttribute('src')); }
    }
    for (const link of seen) { assert(link.startsWith(home), 'ссылка мимо папки: ' + link); assert.equal((await context.request.get(link)).status(), 200, link); }
    const strange = await site.goto(home + 'no/such/page/'); assert.equal(strange.status(), 404); await site.locator('main h1').waitFor(); assert.match(await site.locator('main').innerText(), /Такой страницы нет/); missing.splice(0);
    // What a messenger reads without running a script.
    const html = readFileSync(join(out, 'index.html'), 'utf8'); assert.match(html, /property="og:image" content="https:\/\/name\.github\.io\/bagyt\/share\.jpg"/); assert.match(html, /http-equiv="Content-Security-Policy"/); assert(existsSync(join(out, 'share.jpg')) && existsSync(join(out, '.nojekyll')));

    /* 2. From the board of the site into the shift itself. */
    await site.goto(home + '?lang=ru'); await site.locator('[data-shift=line]').click(); await site.locator('[data-shift-page=line] [data-shift-start]').waitFor(); assert.equal(new URL(site.url()).pathname, '/bagyt/app/');
    assert.equal(await site.locator('[data-v1-utility=account]').count(), 0, 'аккаунтов без сервера нет');
    // The heavy rooms load their own files and workers under the same rules.
    for (const [hash, ready] of [['shift/moon', '[data-shift-page=moon]'], ['learn', 'main h1, main h2'], ['learn/stellar-distance', '[data-lesson=stellar-distance]'], ['studio/engineering/scene', '[data-sp-studio]'], ['studio/space', 'main h1, main h2, canvas'], ['atlas', 'main h1, main h2'], ['create/cover', '[data-cover-play]'], ['settings', '[data-install]']]) {
      await site.evaluate(next => { location.hash = next; }, hash); await site.locator(ready).first().waitFor({ timeout: 45000 });
    }
    await site.waitForTimeout(1200); await context.close();

    /* 3. Installed on a phone: the description is complete, its pictures exist, and the network is not needed any more. */
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), app = watch(await phone.newPage());
    await app.goto(home + 'app/?lang=kk#home'); await app.locator('[data-shift-board]').waitFor();
    const address = await app.locator('link[rel=manifest]').evaluate(e => e.href), manifest = await (await phone.request.get(address)).json();
    assert.equal(address, home + 'app/manifest.webmanifest'); assert.equal(new URL(manifest.start_url, address).href, home + 'app/'); assert.equal(manifest.display, 'standalone');
    for (const picture of [...manifest.icons, ...manifest.screenshots, { src: 'apple-touch-icon.png', sizes: '180x180' }]) {
      const size = await app.evaluate(async src => { const image = new Image(); image.src = src; await image.decode(); return image.naturalWidth + 'x' + image.naturalHeight; }, new URL(picture.src, address).href); assert.equal(size, picture.sizes, picture.src);
    }
    const devtools = await phone.newCDPSession(app), { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors'); assert.deepEqual(installabilityErrors.filter(e => e.errorId !== 'in-incognito'), []);
    await app.waitForFunction(() => navigator.serviceWorker.ready.then(r => !!r.active)); await app.reload(); await app.waitForFunction(() => !!navigator.serviceWorker.controller); await app.locator('[data-shift-board]').waitFor();
    server.closeAllConnections(); await new Promise(done => server.close(done)); await phone.setOffline(true); missing.splice(0);
    await app.goto(home + 'app/?lang=kk#shift/line'); await app.locator('[data-shift-start]').click(); await app.locator('[data-line-shift]:not([data-busy])').waitFor({ timeout: 90000 });
    await app.locator('.sl-chain [data-part=sorter]').click(); await app.locator('[data-measure]').click(); assert.match(await app.locator('.sl-say').innerText(), /дөңгелектер/);
    if (evidence) await app.screenshot({ path: join(evidence, 'offline-shift.png') });

    assert.deepEqual([...new Set(errors)], []); assert.deepEqual([...new Set(missing)].filter(url => !url.startsWith('blob:')), []); assert.deepEqual([...outside].filter(url => !url.startsWith('blob:')), []);
    console.log(`Публичная копия: ${seen.size} адресов сайта, приложение в папке, установка и работа без сети.`);
  } finally { await browser?.close(); server.close(); }
})().then(() => require('node:fs').rmSync(folder, { recursive: true, force: true })).catch(error => { console.error(error); process.exitCode = 1; });
