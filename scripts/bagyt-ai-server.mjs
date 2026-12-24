// Bagyt AI for the local Web launcher: a same-origin endpoint that forwards a bounded
// tutoring conversation to OpenAI. The key comes from OPENAI_API_KEY (the project's .env)
// and never reaches the page. Mirrors apps/native/src/ai.rs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { takeQuestion } from './ai-daily.mjs';

export const MODEL = 'gpt-6-luna';
const MAX_INSTRUCTIONS = 6000, MAX_MESSAGES = 12, MAX_MESSAGE = 2000, MAX_BODY = 64 * 1024;

export const validKey = key => typeof key === 'string' && /^sk-[A-Za-z0-9_-]{17,397}$/.test(key);

/** Read only OPENAI_API_KEY from <root>/.env unless it is already in the environment. */
export function loadOpenAiKey(root, env = process.env) {
  if (env.OPENAI_API_KEY?.trim()) return;
  let text;
  try { text = readFileSync(join(root, '.env'), 'utf8'); } catch { return; }
  const key = parseEnv(text).OPENAI_API_KEY?.trim();
  if (key) env.OPENAI_API_KEY = key;
}

export const currentKey = (env = process.env) => {
  const key = env.OPENAI_API_KEY?.trim();
  return validKey(key) ? key : undefined;
};

export function requestBody(ask) {
  const instructions = typeof ask?.instructions === 'string' ? ask.instructions.trim() : '';
  const messages = Array.isArray(ask?.messages) ? ask.messages : [];
  if (!instructions || [...instructions].length > MAX_INSTRUCTIONS) throw 'request';
  if (!messages.length || messages.length > MAX_MESSAGES || messages.at(-1)?.role !== 'user') throw 'request';
  const input = messages.map(m => {
    const text = typeof m?.text === 'string' ? m.text.trim() : '';
    if (!text || [...text].length > MAX_MESSAGE || !['user', 'assistant'].includes(m.role)) throw 'request';
    return { role: m.role, content: [{ type: m.role === 'user' ? 'input_text' : 'output_text', text }] };
  });
  return { model: MODEL, instructions, input, reasoning: { effort: 'none' }, max_output_tokens: 400, store: false };
}

export function replyText(body) {
  if (!Array.isArray(body?.output)) throw 'format';
  const text = body.output.filter(i => i?.type === 'message').flatMap(i => i.content ?? [])
    .filter(p => p?.type === 'output_text' && typeof p.text === 'string').map(p => p.text).join('').trim();
  if (!text) throw body.status === 'incomplete' ? 'incomplete' : 'format';
  return text;
}

export function statusError(code) {
  if (code === 401 || code === 403) return 'auth';
  if (code === 404) return 'model';
  if (code === 429) return 'rate';
  return code >= 400 && code < 500 ? 'request' : 'server';
}

export async function askOpenAi(ask, { key = currentKey(), fetchImpl = fetch, take = takeQuestion } = {}) {
  if (!key) throw 'no-key';
  const body = requestBody(ask);
  take();
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(45_000),
    });
  } catch (error) { throw error?.name === 'TimeoutError' ? 'timeout' : 'network'; }
  if (!response.ok) throw statusError(response.status);
  return replyText(await response.json().catch(() => { throw 'format'; }));
}

// Only same-origin JSON from a loopback host: blocks other sites and DNS rebinding.
function trusted(req) {
  const host = req.headers.host ?? '';
  if (!/^(127\.0\.0\.1|localhost):\d{2,5}$/.test(host)) return false;
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return false;
  const origin = req.headers.origin;
  return origin === undefined || origin === 'http://' + host;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', chunk => { size += chunk.length; if (size > MAX_BODY) { reject('request'); req.destroy(); } else chunks.push(chunk); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject('request'); } });
    req.on('error', () => reject('request'));
  });
}

export function bagytAiMiddleware({ ask = askOpenAi } = {}) {
  return async (req, res, next) => {
    const path = (req.url ?? '').split('?')[0];
    if (!path.startsWith('/__bagyt/ai/')) return next();
    const send = (code, data) => {
      res.statusCode = code;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'POST' || !trusted(req)) return send(403, { error: 'request' });
    try {
      if (path === '/__bagyt/ai/status') return send(200, { configured: !!currentKey(), model: MODEL });
      if (path === '/__bagyt/ai/ask') return send(200, { text: await ask(await readJson(req)) });
      return send(404, { error: 'request' });
    } catch (error) {
      const code = typeof error === 'string' ? error : 'server';
      console.error(`Bagyt AI: OpenAI request failed (${code})`);
      return send(code === 'request' ? 400 : 502, { error: code });
    }
  };
}

/** Vite plugin for `vite preview` servers started by scripts/launch.mjs. */
export function bagytAiPlugin() {
  return { name: 'bagyt-ai', configurePreviewServer(server) { server.middlewares.use(bagytAiMiddleware()); } };
}
