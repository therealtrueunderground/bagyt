import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dailyLimit, takeQuestion } from '../scripts/ai-daily.mjs';
import { askOpenAi, bagytAiMiddleware, loadOpenAiKey, replyText, requestBody } from '../scripts/bagyt-ai-server.mjs';

const KEY = 'sk-proj-ABCdef_0123456789-xyzXYZ0123456789';

test('Bagyt AI web: key is read only from OPENAI_API_KEY in .env and never overrides the environment', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bagyt-env-'));
  writeFileSync(join(dir, '.env'), `# comment\nOTHER=1\nOPENAI_API_KEY=${KEY}\n`);
  const env = {};
  loadOpenAiKey(dir, env);
  assert.deepEqual(env, { OPENAI_API_KEY: KEY });
  const preset = { OPENAI_API_KEY: 'sk-already-set-000000000000' };
  loadOpenAiKey(dir, preset);
  assert.equal(preset.OPENAI_API_KEY, 'sk-already-set-000000000000');
  const none = {};
  loadOpenAiKey(join(dir, 'missing'), none);
  assert.deepEqual(none, {});
});

test('Bagyt AI web: request is bounded, ends with the learner and is not stored by OpenAI', () => {
  const body = requestBody({ instructions: 'x', messages: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }, { role: 'user', text: 'c' }] });
  assert.equal(body.model, 'gpt-6-luna');
  assert.equal(body.store, false);
  assert.deepEqual(body.input.map(m => m.content[0].type), ['input_text', 'output_text', 'input_text']);
  for (const bad of [{}, { instructions: 'x', messages: [] }, { instructions: 'x', messages: [{ role: 'system', text: 'a' }] },
    { instructions: 'x', messages: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] },
    { instructions: 'x', messages: [{ role: 'user', text: 'я'.repeat(2001) }] }]) assert.throws(() => requestBody(bad), /request/);
  assert.equal(replyText({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: ' Подумай. ' }] }] }), 'Подумай.');
  assert.throws(() => replyText({ status: 'incomplete', output: [] }), /incomplete/);
});

test('Bagyt AI web: OpenAI errors become short codes; no key means no request', async () => {
  let calls = 0; const take = () => {};
  const fake = status => async () => { calls++; return { ok: status === 200, status, json: async () => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }) }; };
  const ask = { instructions: 'x', messages: [{ role: 'user', text: 'a' }] };
  assert.equal(await askOpenAi(ask, { key: KEY, take, fetchImpl: fake(200) }), 'ok');
  await assert.rejects(askOpenAi(ask, { key: KEY, take, fetchImpl: fake(401) }), e => e === 'auth');
  await assert.rejects(askOpenAi(ask, { key: KEY, take, fetchImpl: fake(429) }), e => e === 'rate');
  await assert.rejects(askOpenAi(ask, { key: KEY, take, fetchImpl: async () => { throw new TypeError('fetch failed'); } }), e => e === 'network');
  calls = 0;
  await assert.rejects(askOpenAi(ask, { key: undefined, fetchImpl: fake(200) }), e => e === 'no-key');
  assert.equal(calls, 0);
});

test('Bagyt AI web: one key sends ten questions a day, whoever asks', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bagyt-count-')), now = Date.UTC(2026, 11, 25, 12); let calls = 0;
  const ask = { instructions: 'x', messages: [{ role: 'user', text: 'a' }] };
  const fetchImpl = async () => { calls++; return { ok: true, status: 200, json: async () => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }) }; };
  const send = (at, question = ask) => askOpenAi(question, { key: KEY, fetchImpl, take: () => takeQuestion({ dir, limit: dailyLimit({}), now: at }) }).catch(error => error);
  assert.equal(await send(now, {}), 'request'); // A question that is not sent is not counted.
  const answers = await Promise.all(Array.from({ length: 25 }, () => send(now)));
  assert.deepEqual([answers.filter(x => x === 'ok').length, answers.filter(x => x === 'rate').length, calls], [10, 15, 10]);
  assert.equal(await send(now + 86400000), 'ok'); assert.equal(calls, 11);
  assert.deepEqual([dailyLimit({ BAGYT_AI_DAILY: '3' }), dailyLimit({ BAGYT_AI_DAILY: '0' })], [3, 0]); assert.throws(() => dailyLimit({ BAGYT_AI_DAILY: 'много' }));
  const file = join(dir, 'file'); writeFileSync(file, ''); assert.throws(() => takeQuestion({ dir: file, limit: 10, now }), error => error === 'storage');
});

function call(middleware, { url, method = 'POST', headers = {}, body = '' }) {
  return new Promise(resolve => {
    const handlers = {};
    const req = { url, method, headers: { host: '127.0.0.1:4179', 'content-type': 'application/json', ...headers },
      on(event, fn) { handlers[event] = fn; return req; }, destroy() {} };
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }); } };
    middleware(req, res, () => resolve({ next: true }));
    queueMicrotask(() => { handlers.data?.(Buffer.from(body)); handlers.end?.(); });
  });
}

test('Bagyt AI web: endpoint answers same-origin JSON only and passes other paths through', async () => {
  const seen = [];
  const mw = bagytAiMiddleware({ ask: async req => { seen.push(req); return 'Посмотри на ключ.'; } });
  assert.deepEqual(await call(mw, { url: '/index.html', method: 'GET' }), { next: true });
  const ok = await call(mw, { url: '/__bagyt/ai/ask', headers: { origin: 'http://127.0.0.1:4179' }, body: JSON.stringify({ instructions: 'x', messages: [{ role: 'user', text: 'q' }] }) });
  assert.deepEqual(ok, { status: 200, body: { text: 'Посмотри на ключ.' } });
  assert.equal(seen.length, 1);
  for (const bad of [{ headers: { origin: 'https://evil.example' } }, { headers: { host: 'evil.example:4179' } },
    { headers: { 'content-type': 'text/plain' } }, { method: 'GET' }]) {
    assert.equal((await call(mw, { url: '/__bagyt/ai/ask', ...bad })).status, 403, JSON.stringify(bad));
  }
  assert.equal(seen.length, 1);
  const status = await call(mw, { url: '/__bagyt/ai/status' });
  assert.equal(status.status, 200);
  assert.equal(status.body.model, 'gpt-6-luna');
  assert.equal(JSON.stringify(status.body).includes('sk-'), false);
});
