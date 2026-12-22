// The Bagyt AI chat as a learner meets it. The server's two endpoints are played by the test: no key, no OpenAI.
// It checks what the model is told, what the learner sees, and what happens without a key or a connection.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const origin = (process.env.BAGYT_URL || 'http://127.0.0.1:4179').replace(/\/$/, '');
const out = process.env.BAGYT_EVIDENCE;

(async () => {
  const browser = await chromium.launch();
  try {
    for (const { lang, width, height } of [{ lang: 'ru', width: 1366, height: 900 }, { lang: 'kk', width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const page = await context.newPage(), errors = [], asked = [];
      let configured = true, reply = async route => route.fulfill({ json: { text: '**Проверь** единицу: `мм` или `см`?' } });
      page.setDefaultTimeout(9000);
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/__bagyt/ai/status', route => route.fulfill({ json: { configured, model: 'test' } }));
      await page.route('**/__bagyt/ai/ask', async route => { asked.push(route.request().postDataJSON()); await reply(route); });
      const id = name => page.getByTestId(name);
      const shot = async name => out && page.screenshot({ path: path.join(out, lang + '-' + name + '.png') });
      const open = async hash => {
        await page.goto(origin + '/?lang=' + lang + '#' + hash);
        await id('guide-toggle').click();
        await id('guide-ai').waitFor();
      };

      await open('learn/line-sensor');
      assert.equal(await id('guide-ai').getAttribute('data-ai-state'), 'on');
      assert.match(await id('guide-ai').locator('header strong').innerText(), /^Bagyt AI$/);
      assert.doesNotMatch(await id('guide-ai').innerText(), /OPENAI|API|ключ|кілт/i, 'nothing about keys is shown to the learner');
      assert(await id('guide-ai-send').isDisabled(), 'an empty question cannot be sent');
      const box = await id('guide-ai').boundingBox();
      assert(box.x >= 0 && box.x + box.width <= width + 1, 'the chat fits the window');
      await shot('chat');

      // A question goes out once, with the rules for the model and the text of the learner.
      const question = lang === 'ru' ? 'С чего начать?' : 'Неден бастау керек?';
      await id('guide-ai-input').fill(question);
      await id('guide-ai-input').press('Enter');
      const answer = page.getByTestId('guide-ai-reply');
      await answer.waitFor();
      assert.equal(asked.length, 1);
      assert.equal(asked[0].messages.at(-1).text, question);
      assert(asked[0].instructions.length > 200 && asked[0].instructions.length <= 6000);
      assert.equal(await answer.locator('p').innerText(), 'Проверь единицу: мм или см?', 'Markdown marks are not shown');
      assert.equal(await answer.getAttribute('data-local'), null);

      // Shift+Enter is a new line; the next question carries the conversation.
      await id('guide-ai-input').fill('1');
      await id('guide-ai-input').press('Shift+Enter');
      assert.equal(asked.length, 1);
      await id('guide-ai-send').click();
      await answer.nth(1).waitFor();
      assert.deepEqual(asked[1].messages.map(m => m.role), ['user', 'assistant', 'user']);

      // A failure of the service still leaves the learner with a hint, and it is not sent back as the model's words.
      reply = route => route.fulfill({ status: 502, json: { error: 'server' } });
      await id('guide-ai-preset-1').click();
      await answer.nth(2).waitFor();
      assert.equal(await answer.nth(2).getAttribute('data-local'), 'true');
      assert((await answer.nth(2).locator('p').innerText()).length > 10);
      assert.doesNotMatch(await id('guide-ai').innerText(), /502|server|undefined/);
      reply = route => route.fulfill({ json: { text: 'Да' } });
      await id('guide-ai-input').fill('2');
      await id('guide-ai-input').press('Enter');
      await answer.nth(3).waitFor();
      assert.equal(asked.at(-1).messages.filter(m => m.role === 'assistant').length, 2);
      await shot('conversation');

      await id('guide-ai-clear').click();
      assert.equal(await answer.count(), 0);
      await page.keyboard.press('Escape');
      await id('guide-ai').waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.dataset.testid === 'guide-toggle');

      // Without a key nothing leaves the page, and the chat still helps.
      configured = false;
      const before = asked.length;
      await page.reload();
      await id('guide-toggle').click();
      await page.locator('[data-ai-state=off]').waitFor();
      await id('guide-ai-preset-1').click();
      await answer.waitFor();
      assert.equal(await answer.getAttribute('data-local'), 'true');
      assert.equal(asked.length, before);
      assert.deepEqual(errors, []);
      console.log(lang, width, 'chat, context, failure, no key OK');
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
