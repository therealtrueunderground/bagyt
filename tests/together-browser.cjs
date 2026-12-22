// Several phones and one big screen, on two separate doors of one program.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const { createServer } = require('node:net');
const { join, resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');

const evidence = process.env.BAGYT_EVIDENCE || '', root = resolve(__dirname, '..');
assert(process.env.BAGYT_URL, 'BAGYT_URL is required'); // Run with the other scenarios; this one starts its own program.
if (evidence) mkdirSync(evidence, { recursive: true });
const free = () => new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
(async () => {
  const port = await free(), program = spawn(process.execPath, ['scripts/together.mjs', '--port', String(port), '--address', '127.0.0.1', '--no-open'], { cwd: root });
  let log = ''; program.stdout.on('data', c => { log += c; }); program.stderr.on('data', c => { log += c; });
  const browser = await chromium.launch(), errors = [];
  try {
    for (let i = 0; !log.includes('Телефоны:'); i++) { assert(i < 1200 && program.exitCode === null, log); await new Promise(done => setTimeout(done, 100)); }
    const inner = `http://127.0.0.1:${port}/`, outer = `http://127.0.0.1:${port + 1}/`;
    const open = async (url, width, height) => { const page = await (await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' })).newPage(); page.on('pageerror', e => errors.push(e.message)); await page.goto(url); return page; };
    const shot = async (page, name) => { assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': no sideways scrolling'); if (name.startsWith('phone')) { await page.waitForTimeout(900); assert(await page.evaluate(() => { const r = document.getElementById('go').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), name + ': the button is in sight'); } if (evidence) await page.screenshot({ path: join(evidence, name + '.png') }); };
    const text = (page, selector, wanted) => page.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [selector, wanted], { timeout: 60000 });

    const screen = await open(inner + 'app/?lang=ru#together', 1920, 1080); await screen.locator('[data-together=ready] .tg-code').waitFor(); await text(screen, '.tg-say p', 'Наведи камеру'); await shot(screen, 'screen-empty');
    assert.equal(await screen.innerText('[data-together-address]'), `127.0.0.1:${port + 1}`);
    const first = await open(outer, 390, 844), second = await open(outer + '?lang=kk', 360, 640), third = await open(outer, 412, 915);
    for (const page of [first, second, third]) await page.waitForFunction(() => !document.getElementById('go').disabled);
    await text(screen, '[data-together-people]', '3'); await shot(first, 'phone-start'); await shot(second, 'phone-small-kk');

    // The first run goes to the screen, the second waits, the third is answered on the phone.
    await first.click('#go'); await text(first, '#say', 'Твой запуск на экране'); await text(screen, '.tg-say p', 'ставит порог 80 см');
    for (let i = 0; i < 6; i++) await second.click('#less'); await second.click('#go'); await text(second, '#say', 'Келесі кезек');
    await third.locator('#range').fill('30'); await third.click('#go'); await text(third, '#say', 'Верно 5 из 6'); await shot(third, 'phone-low');
    assert.equal(await screen.innerText('[data-together-solved]'), '0', 'nothing is told before the line shows it'); await shot(screen, 'screen-running');
    await text(first, '#say', 'Порог высокий'); await shot(first, 'phone-high');
    await text(screen, '[data-together-solved]', '1'); await text(second, '#say', 'Желі жұмыс істеп тұр'); await text(screen, '.tg-say p', 'линия работает'); await shot(second, 'phone-solved-kk'); await shot(screen, 'screen-solved');
    assert.equal(await screen.locator('.tg-tries [data-right]').count(), 1);

    // The network sees one page. Nothing else of BAĞYT and nothing of the screen answers there.
    for (const path of ['app/', 'api/me', 'api/together', 'api/together/again', '../package.json', '.env', 'api/projects']) assert.equal((await fetch(outer + path)).status, 404, path);
    assert.equal((await fetch(inner + 'api/together/again', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://evil.example' }, body: '{}' })).status, 403);
    assert.equal((await fetch(outer + 'try', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(2000) })).status, 413);

    await first.reload(); await first.waitForFunction(() => !document.getElementById('go').disabled); assert.equal(await screen.innerText('[data-together-people]'), '3', 'a reload is the same person');
    await screen.click('[data-together-again]'); await text(screen, '[data-together-solved]', '0'); await text(second, '#say', 'Шекті жылжытып'); assert.equal(await screen.innerText('[data-together-people]'), '3');
    program.kill('SIGTERM'); await text(first, '#say', 'Связь пропала'); await text(screen, '.tg-lost', 'остановлена');
    assert.deepEqual(errors, []); console.log('PASS together');
  } finally { program.kill('SIGTERM'); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
