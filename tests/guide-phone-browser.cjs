// Bagyt AI over the whole screen of a phone, in a lesson. Speech recognition is played by the test: a real microphone is checked by hand.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const origin = (process.env.BAGYT_URL || 'http://127.0.0.1:4179').replace(/\/$/, '');
const out = process.env.BAGYT_EVIDENCE;
const agent = 'Mozilla/5.0 (Linux; Android 16; V2352) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

(async () => {
  const browser = await chromium.launch();
  try {
    for (const { lang, width, height, text } of [{ lang: 'ru', width: 390, height: 844 }, { lang: 'kk', width: 320, height: 640 }, { lang: 'ru', width: 844, height: 390 }, { lang: 'ru', width: 360, height: 740, text: '200%' }]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', userAgent: agent });
      await context.addInitScript(({ text }) => {
        if (text) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = text; });
        window.speech = { state: 'available', asked: 0 };
        window.SpeechRecognition = class {
          static async available() { window.speech.asked++; return window.speech.state; }
          static async install() { return true; }
          get processLocally() { return true; } set processLocally(_) {}
          start() { window.speech.live = this; } abort() { window.speech.live = undefined; }
        };
        window.heard = (words, isFinal) => window.speech.live.onresult({ results: [Object.assign([{ transcript: words }], { isFinal })] });
      }, { text });
      const page = await context.newPage(), errors = [], id = name => page.getByTestId(name);
      page.setDefaultTimeout(9000);
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/__bagyt/ai/status', route => route.fulfill({ json: { configured: false, model: '' } }));
      const shot = async name => out && page.screenshot({ path: path.join(out, [lang, width, name].join('-') + '.png') });
      const fits = async name => {
        const box = await page.evaluate(() => { const panel = document.querySelector('[data-testid=guide-panel]').getBoundingClientRect(), scroll = document.querySelector('.gp-scroll'), foot = document.querySelector('.gp-foot').getBoundingClientRect();
          return { x: panel.x, y: panel.y, w: panel.width, h: panel.height, over: scroll.scrollWidth - scroll.clientWidth, foot: foot.bottom, room: scroll.clientHeight }; });
        assert.deepEqual([box.x, box.y, box.w, box.h], [0, 0, width, height], name + ': the whole screen');
        assert(box.over <= 0, name + ': nothing is wider than the screen');
        assert(box.foot <= height + 1 && box.room > 90, name + ': the question field and the talk are both on the screen');
      };

      await page.goto(origin + '/?lang=' + lang + '#learn/moon-phases');
      await id('guide-toggle').first().tap();
      await id('guide-ai').waitFor();
      await fits('start'); await shot('start');
      assert.equal(await page.evaluate(() => window.speech.asked), 0, 'the browser is not asked about speech before a press');
      for (const name of ['guide-mic', 'guide-close', 'guide-ai-send']) { const box = await id(name).boundingBox(); assert(box.width >= 44 && box.height >= 44, name + ' is large enough for a finger'); }

      // Words appear in the field while they are said, nothing is sent, and they can be corrected.
      await id('guide-mic').tap();
      await page.waitForFunction(() => window.speech.live);
      await page.evaluate(() => window.heard('кто', false));
      await page.waitForFunction(() => document.querySelector('[data-testid=guide-ai-input]').value === 'кто');
      assert.equal(await id('guide-ai').getAttribute('data-mood'), 'listen');
      await fits('listen'); await shot('listen');
      await page.evaluate(() => window.heard('кто такой Пушкин', true));
      await page.waitForFunction(() => document.querySelector('[data-testid=guide-ai]').dataset.mood !== 'listen');
      assert.equal(await id('guide-ai-reply').count(), 0, 'speech alone sends nothing');
      await id('guide-ai-input').fill(lang === 'ru' ? 'Почему вес на Луне меньше?' : 'Салмақ айда неге аз?');
      await id('guide-ai-send').tap();
      const card = id('guide-learning-link');
      await card.waitFor();
      assert.equal(await card.getAttribute('href'), '#learn/moon-weight');
      await fits('lesson'); await shot('lesson');

      // A second press on the microphone keeps what was heard.
      await id('guide-mic').tap();
      await page.waitForFunction(() => window.speech.live);
      await page.evaluate(() => window.heard('луна', false));
      await id('guide-mic').tap();
      assert.equal(await id('guide-ai-input').inputValue(), 'луна');
      await id('guide-ai-input').fill('');

      // No recognition for the language: words about it, and the field still works.
      await page.evaluate(() => { window.speech.state = 'unavailable'; });
      await id('guide-mic').tap();
      await page.locator('.gp-notice[data-tone=unavailable]').waitFor();
      await id('guide-ai-clear').tap();
      await id('guide-ai-preset-1').tap();
      await id('guide-next').tap();
      assert.equal(await id('guide-ai-reply').count(), 2);
      await fits('hint'); await shot('hint');

      await id('guide-model').tap();
      await page.waitForFunction(() => document.querySelector('.bagyt-learning').dataset.learningPosition === 'observe');
      await page.waitForFunction(() => document.activeElement?.id === 'learning-model');
      assert.equal(await id('guide-panel').isVisible(), false);

      // Turning the phone does not lose the talk.
      await id('guide-toggle').first().tap();
      await page.setViewportSize({ width: height, height: width });
      assert.equal(await id('guide-ai-reply').count(), 2);
      await page.keyboard.press('Escape');
      await id('guide-ai').waitFor({ state: 'hidden' });

      // The helper opened before the lesson has loaded keeps what is already typed.
      let free; const held = new Promise(done => { free = done; });
      await page.route(/learning-panel/, async route => { await held; await route.continue(); });
      await page.goto('about:blank');
      await page.goto(origin + '/?lang=' + lang + '#learn/moon-phases');
      await id('guide-toggle').first().tap();
      await id('guide-ai-input').fill('луна');
      assert.equal(await page.locator('.bagyt-learning').count(), 0);
      free();
      await page.locator('.gp-here strong').waitFor();
      assert.equal(await id('guide-ai-input').inputValue(), 'луна');
      assert.deepEqual(errors, []);
      console.log(lang, width, height, text ?? '', 'phone screen, voice, lesson, model, turn OK');
      await context.close();
    }

    // The Android application has no recognition: no microphone that can only refuse, and the field takes its place.
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block', userAgent: agent.replace('V2352)', 'V2352; wv)').replace('Chrome/', 'Version/4.0 Chrome/') });
    const page = await context.newPage(), id = name => page.getByTestId(name);
    await page.route('**/__bagyt/ai/status', route => route.fulfill({ json: { configured: false, model: '' } }));
    await page.goto(origin + '/?lang=ru#learn/moon-phases');
    await id('guide-toggle').first().tap();
    await id('guide-ai').waitFor();
    assert.equal(await id('guide-mic').count(), 0, 'no microphone without recognition');
    assert((await page.locator('.gp-field').boundingBox()).width > 330, 'the field takes the whole row');
    assert(!/голос/.test(await id('guide-ai').innerText()), 'nothing promises a voice');
    await id('guide-ai-input').fill('Почему вес на Луне меньше?');
    await id('guide-ai-send').tap();
    await id('guide-learning-link').waitFor();
    if (out) await page.screenshot({ path: path.join(out, 'ru-360-app.png') });
    await context.close();
    console.log('the Android application: no microphone, the field works OK');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
