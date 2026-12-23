// Chrome on a connected Android phone, over USB. Works only in the tab it has opened itself:
// the owner's other tabs are never listed, read or closed.
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const adb = [process.env.ADB, join(homedir(), 'Android/Sdk/platform-tools/adb')].find(path => path && existsSync(path)) ?? 'adb';
export const shell = (...args) => execFileSync(adb, ['shell', ...args], { encoding: 'utf8', timeout: 30000 }).trim();
export const device = (...args) => execFileSync(adb, args, { encoding: 'utf8', timeout: 300000 }).trim();

/** Opens `url` in a new tab. Every address on 127.0.0.1 is carried from this computer through the cable. */
export async function openTab(url, port = 9333) {
  const local = /^http:\/\/127\.0\.0\.1:(\d+)/.exec(url)?.[1];
  if (local) device('reverse', `tcp:${local}`, `tcp:${local}`);
  // Chrome opens a link from another application in a tab of its own; the mark tells this tab from all others.
  const mark = 'phone-check=' + Math.random().toString(36).slice(2), first = new URL(url); first.search += (first.search ? '&' : '?') + mark;
  shell('am', 'start', '-a', 'android.intent.action.VIEW', '-n', 'com.android.chrome/com.google.android.apps.chrome.IntentDispatcher', '-d', `'${first.href}'`, '--es', 'com.android.browser.application_id', 'kz.bagyt.check');
  device('forward', `tcp:${port}`, 'localabstract:chrome_devtools_remote');
  let target;
  for (let i = 0; i < 40 && !target; i++) target = await fetch(`http://127.0.0.1:${port}/json/list`).then(async r => (await r.json()).find(tab => tab.url.includes(mark))).catch(() => undefined) ?? await new Promise(r => setTimeout(r, 400));
  if (!target) throw new Error('Chrome на телефоне не ответил: включи отладку по USB и разблокируй экран.');
  const socket = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(), events = []; let id = 0;
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('Нет связи с вкладкой')); });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data), wait = waiting.get(message.id);
    if (wait) { waiting.delete(message.id); message.error ? wait.fail(new Error(message.error.message)) : wait.done(message.result); } else if (message.method) events.push(message);
  };
  const send = (method, params = {}) => new Promise((done, fail) => { waiting.set(++id, { done, fail }); socket.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Log.enable');
  const page = {
    send, events,
    wait: ms => new Promise(done => setTimeout(done, ms)),
    async go(next) { await send('Page.navigate', { url: next }); await page.until('document.readyState === "complete"'); },
    async js(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    async until(expression, ms = 30000) { for (const end = Date.now() + ms; Date.now() < end; await page.wait(150)) if (await page.js(expression).catch(() => false)) return; throw new Error('Не дождались: ' + expression); },
    async tap(selector) {
      const at = await page.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`);
      if (!at) throw new Error('Нет на экране: ' + selector);
      await page.wait(120);
      const [x, y] = await page.js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    async shot(file) { writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); return file; },
    /** Milliseconds between frames while the page works for `ms`. */
    frames: ms => page.js(`new Promise(done => { const all = []; let last = performance.now(), end = last + ${ms}; const next = now => { all.push(now - last); last = now; now < end ? requestAnimationFrame(next) : done(all.slice(1)) }; requestAnimationFrame(next) })`),
    problems: () => events.filter(e => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded' && e.params.entry.level === 'error').map(e => e.params.exceptionDetails?.exception?.description ?? e.params.entry?.text),
    async close() { await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => undefined); socket.close(); if (local) try { device('reverse', '--remove', `tcp:${local}`); } catch { /* Already gone. */ } device('forward', '--remove', `tcp:${port}`); },
  };
  await page.until('document.readyState === "complete"', 60000);
  return page;
}
export const summary = all => { const s = [...all].sort((a, b) => a - b), at = k => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * k))]); return { кадров: s.length, медиана: at(.5), p95: at(.95), худший: at(1), кадровВСекунду: Math.round(1000 * s.length / s.reduce((a, b) => a + b, 0)) }; };
