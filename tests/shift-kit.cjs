// What every scenario of the shifts needs: a page with the board, a way into a shift and the checks of its layout.
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');

const base = process.env.BAGYT_URL, evidence = process.env.BAGYT_EVIDENCE || '';
assert(base, 'BAGYT_URL is required');
if (evidence) mkdirSync(evidence, { recursive: true });
const errors = [];
let browser;
const open = async () => { browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); return browser; };

async function visit(options = {}) {
  const { lang = 'ru', width = 1280, height = 800, calm = true, flat = false } = options;
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: calm ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
  // Without WebGL, by its old name too, every shift must still be playable from start to finish.
  if (flat) await context.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return String(kind).includes('webgl') ? null : real.call(this, kind, ...rest); }; });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/WebGL|404/i.test(m.text())) errors.push(m.text()); });
  await page.goto(new URL('?lang=' + lang + '#shift', base).href);
  await page.locator('[data-shift-board] [data-shift]').first().waitFor();
  return page;
}
const text = (page, selector) => page.locator(selector).innerText();
const left = async page => +await page.getAttribute('.sh-clock', 'data-left');
async function fits(page, name) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ': страница шире экрана');
  // Words of the interface stay whole and inside their buttons.
  const cut = await page.evaluate(() => [...document.querySelectorAll('.sh button, .sh a, .sb a')].filter(e => e.offsetParent && !e.classList.contains('sl-pin') && e.scrollWidth > e.clientWidth + 1).map(e => e.innerText.slice(0, 40)));
  assert.deepEqual(cut, [], name + ': текст не помещается');
  // A word never breaks in the middle: Kazakh words are long, and phones are narrow.
  const torn = await page.evaluate(() => { const found = [], walk = document.createTreeWalker(document.querySelector('.sh, .sb') ?? document.body, NodeFilter.SHOW_TEXT), range = document.createRange(); for (let node; (node = walk.nextNode());) { if (!node.parentElement.offsetParent || node.parentElement.closest('.se-code, .se-address')) continue; for (const word of node.data.matchAll(/[\p{L}]{3,}/gu)) { range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length); const rows = [...range.getClientRects()].filter(r => r.width > 1); if (rows.length > 1 && Math.abs(rows[0].top - rows.at(-1).top) > 8) found.push(word[0]); } } return found; });
  assert.deepEqual(torn, [], name + ': слово разорвано');
  const low = await page.evaluate(() => [...document.querySelectorAll('.sh button, .sh a')].filter(e => { const r = e.getBoundingClientRect(); return e.offsetParent && r.height && r.height < 43.5 && !e.closest('p') }).map(e => e.innerText.slice(0, 30)));
  assert.deepEqual(low, [], name + ': мелкие кнопки');
  if (evidence) await page.screenshot({ path: join(evidence, name + '.png'), fullPage: true });
}
async function start(page, id) {
  await page.evaluate(next => { location.hash = '#shift/' + next; }, id);
  await page.locator(`[data-shift-page="${id}"][data-stage="brief"] [data-shift-start]`).click();
  await page.locator(`[data-shift-page="${id}"][data-stage="work"]`).waitFor(); if (['lamps', 'sumo', 'leak', 'bug', 'cut'].includes(id)) await idle(page, id);
}
const after = page => page.locator('[data-shift-after]').waitFor({ timeout: 60000 });
const ready = page => page.waitForFunction(() => { const e = document.querySelector('[data-line-shift]'); return e && !('busy' in e.dataset); }, null, { timeout: 60000 });
const lesson = page => page.getAttribute('[data-shift-lesson]', 'data-shift-lesson');
const idle = (page, id) => page.waitForFunction(id => { const e = document.querySelector(`[data-${id}-shift]`); return e && !('busy' in e.dataset); }, id, { timeout: 90000 }), still = page => idle(page, 'lamps');
/** Halves the garland by the readings of the tester. The burnt lamp is never read from the page. */
async function findLamp(page, first = 1, last = 16) {
  while (first < last) {
    const n = first + (last - first + 1) / 2 - 1; await page.locator(`[data-lamp="${n}"]`).click(); await page.locator('[data-lamps-measure]').click(); await still(page);
    if (await page.getAttribute(`[data-lamp="${n}"]`, 'data-read') === 'ok') first = n + 1; else last = n;
  }
  return first;
}
async function changeLamp(page, n) { await page.locator('[data-lamps-power=on]').click(); await page.locator(`[data-lamp="${n}"]`).click(); await page.locator('[data-lamps-swap]').click(); await still(page); await page.locator('[data-lamps-power=off]').click(); }
const slide = (page, value) => page.locator('#sm-height').fill(String(value));

/** Finds the broken part the way a person would: by the readings, without knowing the answer. */
async function solveLine(page, order) {
  await ready(page);
  for (const part of order) {
    await page.locator(`.sl-chain [data-part="${part}"]`).click(); await page.locator('[data-measure]').click();
    if (await page.locator(`.sl-chain [data-part="${part}"][data-read="bad"]`).count()) { await page.locator('[data-repair]').click(); break; }
  }
  await after(page);
}
const chain = ['battery', 'switch', 'motor', 'belt', 'sensor', 'rule', 'sorter'];
const russian = async (page, name) => { const said = await page.locator('.sh, .sb').last().innerText(), found = said.match(/[А-Яа-яё]*(?:ыйся|ться|щий|ждёт|смен[аыу]|осталось|Выбери|Нажми)[а-яё]*/g); assert.equal(found, null, name + ': русские слова в казахском тексте'); };

// The four shifts of shift-code-browser.cjs.
const tune = (page, key, value) => page.locator(`[data-sumo=${key}]`).fill(String(value));
/** Measures the floor of this hall and sets the robot by the readings. */
async function tuneSumo(page, limit) {
  for (const x of ['white', 'strip']) { await page.locator(`[data-sumo-read=${x}]`).click(); await idle(page, 'sumo'); }
  await tune(page, 'limit', limit); await tune(page, 'turn', 150); await tune(page, 'speed', .45); await tune(page, 'ballast', 70); await page.locator('[data-sumo-seat=wheels]').click();
}
const attack = async (page, spot) => { await page.locator(`[data-leak=${spot}]`).click(); await page.locator('[data-leak-try]').click(); await idle(page, 'leak'); return page.getAttribute(`[data-leak=${spot}]`, 'data-mark'); };
const mend = async (page, spot, fix) => { await page.locator(`[data-leak=${spot}]`).click(); await page.locator(`[data-leak-fix=${fix}]`).click(); return attack(page, spot); };
const touch = async (page, ...list) => { for (const step of list) await page.locator(`.sq-screen [data-step=${step}]`).click(); };
const facts = async page => { await page.locator('[data-bug-say=want-fact]').click(); await page.locator('[data-bug-say=got-fact]').click(); };
/** Cuts by the best rule and then exchanges parts, reading the plan from the screen, until the fifth bar is empty. */
async function planBars(page) {
  await page.locator('[data-cut-test]').click(); await idle(page, 'cut'); await page.locator('[data-cut-kerf]').fill('3'); await page.locator('[data-cut-order=long]').click(); await page.locator('[data-cut-place=tight]').click(); await page.locator('[data-cut-run]').click(); await idle(page, 'cut');
  assert.equal(await page.getAttribute('[data-cut-shift]', 'data-bars'), '5');
  const plan = await page.evaluate(() => [...document.querySelectorAll('.ct-bar')].map(row => [...row.querySelectorAll('[data-piece]')].map(p => [+p.dataset.piece, Math.round(parseFloat(p.textContent.replace(',', '.')) * 1000)])));
  const fits = row => row.reduce((sum, p) => sum + p[1], 0) + 3 * (row.length - 1) <= 11700, last = plan.at(-1)[0];
  for (let a = 0; a < 4; a++) for (let c = a + 1; c < 4; c++) for (const p of plan[a]) for (const q of plan[c]) {
    const one = plan[a].map(x => x === p ? q : x), two = plan[c].map(x => x === q ? p : x); if (!fits(one) || !fits(two)) continue;
    const home = fits([...one, last]) ? a : fits([...two, last]) ? c : -1; if (home < 0) continue;
    await page.locator(`[data-piece="${p[0]}"]`).click(); await page.locator(`[data-piece="${q[0]}"]`).click(); await page.locator(`[data-piece="${last[0]}"]`).click(); await page.locator(`[data-free="${home}"]`).click();
    assert.equal(await page.getAttribute('[data-cut-shift]', 'data-bars'), '4'); return;
  }
  throw Error('обмен не найден');
}

module.exports = { after, assert, attack, changeLamp, chain, errors, facts, findLamp, fits, idle, left, lesson, mend, open, planBars, ready, russian, slide, solveLine, start, still, text, touch, tuneSumo, visit };
