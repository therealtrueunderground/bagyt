// A whole room: one big screen, a few real phones and a crowd that answers through the same door.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const { createServer } = require('node:net');
const { join, resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');

const evidence = process.env.BAGYT_EVIDENCE || '', root = resolve(__dirname, '..');
if (evidence) mkdirSync(evidence, { recursive: true });
const free = () => new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
(async () => {
  const { search } = await import('../packages/workspace/src/garland.mjs');
  const port = await free(), program = spawn(process.execPath, ['scripts/garland.mjs', '--port', String(port), '--address', '127.0.0.1', '--no-open'], { cwd: root });
  let log = ''; program.stdout.on('data', c => { log += c; }); program.stderr.on('data', c => { log += c; });
  const browser = await chromium.launch(), errors = [];
  try {
    for (let i = 0; !log.includes('Телефоны:'); i++) { assert(i < 200 && program.exitCode === null, log); await new Promise(done => setTimeout(done, 50)); }
    const inner = `http://127.0.0.1:${port}/garland/`, outer = `http://127.0.0.1:${port + 1}/`;
    const open = async (url, width, height, touch = true) => { const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 })).newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); }); await page.goto(url); return page; };
    const shot = async (page, name) => {
      const box = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth <= innerWidth, tall: document.documentElement.scrollHeight <= innerHeight + 1 })); assert(box.wide, name + ': no sideways scrolling');
      if (name.startsWith('phone')) assert(box.tall, name + ': everything fits without scrolling'); if (evidence) await page.screenshot({ path: join(evidence, name + '.png') });
    };
    const text = (page, selector, wanted) => page.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [selector, wanted], { timeout: 20000 });
    const stage = to => fetch(inner + 'stage', { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` }, body: JSON.stringify({ to }) });
    const say = (to, value = {}) => fetch(outer + to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });

    const screen = await open(inner, 1920, 1080, false); await screen.waitForSelector('body[data-ready]'); await screen.locator('#code svg').waitFor();
    const small = await open(outer, 320, 568), usual = await open(outer, 390, 844), kazakh = await open(outer + '?lang=kk', 412, 915);
    for (const page of [small, usual, kazakh]) await page.waitForFunction(() => /\d/.test(document.getElementById('me').textContent));
    const crowd = await Promise.all(Array.from({ length: 37 }, async () => (await (await say('join')).json()).id)); await text(screen, '#people', '40'); await screen.waitForTimeout(1800);
    await shot(screen, 'screen-1-join'); await shot(small, 'phone-small-wait'); await shot(usual, 'phone-wait'); await shot(kazakh, 'phone-kk-wait'); assert(await usual.locator('#row button').first().isDisabled(), 'nobody starts before the signal');

    // The person at the laptop presses one key.
    await screen.keyboard.press('ArrowRight'); await usual.waitForFunction(() => !document.querySelector('#row button').disabled); await screen.waitForTimeout(3600); await shot(screen, 'screen-2-work'); await shot(small, 'phone-small-work'); await shot(usual, 'phone-work');
    const press = (page, n) => page.locator(`#row button[data-n="${n}"]`).tap();
    const solve = async page => { let from = 1, to = 16, steps = 0; while (from < to) { const n = from + Math.floor((to - from + 1) / 2) - 1; await press(page, n); steps++; if (await page.locator('#volts').textContent() === '220 В') from = n + 1; else to = n; if (page === usual && steps === 2) await shot(page, 'phone-middle'); } assert.equal(steps, 4); return from; };
    const burnt = await solve(usual); await text(usual, '#say', `лампочка ${burnt}`); await shot(usual, 'phone-found'); await usual.click('#swap'); await usual.waitForTimeout(700); await shot(usual, 'phone-on'); await usual.locator('#lamp').waitFor(); await usual.waitForTimeout(300); await shot(usual, 'phone-lamp'); await text(screen, '#done', '1 из 40');
    // One measures lamp by lamp, one reloads the page in the middle.
    let tries = 0; while (await small.locator('#swap').isHidden()) await press(small, ++tries); await small.click('#swap'); await small.locator('#lamp').waitFor(); await text(small, '#why', tries > 4 ? 'Можно быстрее' : 'Повезло'); await shot(small, 'phone-small-lamp');
    await press(kazakh, 8); await kazakh.reload(); await kazakh.waitForFunction(() => !document.querySelector('#row button').disabled); assert(['whole', 'out', 'open'].includes(await kazakh.locator('#row button[data-n="8"]').getAttribute('data-state')) && await kazakh.locator('#row button[data-state=open]').count() < 16, 'a reload keeps the measurements'); await shot(kazakh, 'phone-kk-work');
    const answer = async id => { const { burnt: lamp } = await (await fetch(outer + 'state?id=' + id)).json(), path = []; for (let i = 0; i < 4; i++) { const { from, to } = search(lamp, path); path.push(from + Math.floor((to - from + 1) / 2) - 1); } return (await say('solved', { id, path })).status; };
    for (const id of crowd.slice(0, 12)) assert.equal(await answer(id), 200); await screen.waitForTimeout(1500); await shot(screen, 'screen-3-half');
    for (const id of crowd.slice(12, 30)) await answer(id); await text(screen, '#title', 'Поднимите телефоны'); await screen.waitForTimeout(3300); await shot(screen, 'screen-4-light'); await text(usual, '#up', 'Подними телефон'); await shot(usual, 'phone-up'); await kazakh.locator('#lamp').waitFor(); await text(kazakh, '#why', 'күйіп кеткен'); await shot(kazakh, 'phone-kk-helped');

    await screen.keyboard.press('PageDown'); await usual.locator('#ask').waitFor(); await shot(usual, 'phone-ask'); await usual.click('[data-feel=more]'); await text(usual, '#thanks', 'Записали'); await kazakh.locator('#ask').waitFor(); await shot(kazakh, 'phone-kk-ask');
    for (const [i, id] of crowd.entries()) await say('feel', { id, value: i % 5 === 0 ? 'no' : i % 3 === 0 ? 'fine' : 'more' }); await screen.waitForTimeout(1600); await shot(screen, 'screen-5-ask'); assert.match(await screen.innerText('#votes'), /Хочу ещё\s+2[0-9]/);

    // A new round keeps the people. Without any phones the room plays on the screen itself.
    await fetch(inner + 'again', { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` }, body: '{}' }); await text(screen, '#people', '40'); await usual.locator('#ask').waitFor({ state: 'hidden' }); assert.equal(await usual.locator('#row button[data-state=open]').count(), 16);
    assert.deepEqual(errors, []); console.log('PASS garland with phones');
  } finally { program.kill(); await browser.close(); }

  // Nobody has a phone: the room names lamps aloud.
  const other = await free(), lonely = spawn(process.execPath, ['scripts/garland.mjs', '--port', String(other), '--address', '127.0.0.1', '--no-open'], { cwd: root }); const again = await chromium.launch(); log = ''; lonely.stdout.on('data', c => { log += c; });
  try {
    for (let i = 0; !log.includes('Телефоны:'); i++) { assert(i < 200, log); await new Promise(done => setTimeout(done, 50)); }
    const page = await again.newPage({ viewport: { width: 1366, height: 768 } }); await page.goto(`http://127.0.0.1:${other}/garland/`); await page.waitForSelector('body[data-ready]'); await page.waitForTimeout(400); await page.keyboard.press('Space'); await page.locator('#tester:not([data-off])').waitFor(); await page.waitForTimeout(2200); if (evidence) await page.screenshot({ path: join(evidence, 'screen-solo-1.png') });
    const told = () => page.innerText('#told'), type = async n => { for (const d of String(n)) await page.keyboard.press(d); await page.waitForTimeout(n > 9 ? 80 : 780); };
    let from = 1, to = 16; for (let i = 0; from < to; i++) { const n = from + Math.floor((to - from + 1) / 2) - 1; await type(n); if (await page.textContent('#volts') === '220 В') from = n + 1; else to = n; if (i === 1 && evidence) await page.screenshot({ path: join(evidence, 'screen-solo-2.png') }); }
    assert.match(await told(), new RegExp(`лампочка ${from}`)); await type(from); await page.waitForFunction(() => document.getElementById('title').textContent === 'Горит!'); await page.waitForTimeout(3200); if (evidence) await page.screenshot({ path: join(evidence, 'screen-solo-3.png') }); console.log('PASS garland without phones');
  } finally { lonely.kill(); await again.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
