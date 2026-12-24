// The page of the server on this laptop: the address for the phone and four buttons. Only this computer can open it.
import { createReadStream, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { qr } from '../together/qr.mjs';

const policy = "default-src 'none'; img-src 'self'; font-src 'self'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export function createPanel({ host, assets, picture, state, actions }) {
  const file = (res, path, type) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=3600', 'x-content-type-options': 'nosniff' }); createReadStream(path).on('error', () => res.destroy()).pipe(res); };
  return (req, res, next) => {
    const path = (req.url ?? '/').split('?')[0];
    // The phone comes through a proxy and another site cannot name this host, so both see an ordinary missing page.
    if (!/^\/laptop(?:\/|$)/.test(path) || req.headers.host !== host || req.headers['x-forwarded-for'] !== undefined) return next();
    const send = (status, body, type = 'application/json; charset=utf-8') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'content-security-policy': policy, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' }); res.end(body); };
    const fail = error => { console.error('Страница сервера:', error.message); if (!res.headersSent) send(500, '{"error":"failed"}'); };
    if (req.method === 'POST') {
      const name = path.slice('/laptop/'.length);
      if (req.headers.origin !== 'http://' + host || !Object.hasOwn(actions, name)) return send(403, '{}');
      req.resume(); return void Promise.resolve().then(() => actions[name]()).then(() => send(200, '{}'), fail);
    }
    if (req.method !== 'GET') return send(405, '{}');
    if (path === '/laptop' || path === '/laptop/') return send(200, page, 'text/html; charset=utf-8');
    if (path === '/laptop/page.js') return send(200, script, 'text/javascript; charset=utf-8');
    if (path === '/laptop/state') return void state().then(now => send(200, JSON.stringify({ ...now, code: now.phone ? qr(now.phone).map(row => row.join('')) : null })), fail);
    if (path === '/laptop/bars.webp') return file(res, picture, 'image/webp');
    const font = /^\/laptop\/(montserrat|inter)\.woff2$/.exec(path)?.[1];
    if (font) { let name; try { name = readdirSync(assets).find(x => x.startsWith(font + '-') && x.endsWith('.woff2')); } catch { /* no build yet */ } if (name) return file(res, join(assets, name), 'font/woff2'); }
    send(404, '{}');
  };
}

const page = `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BAĞYT на этом ноутбуке</title><link rel="icon" href="/app/icon-192.png">
<style>
@font-face{font-family:Head;src:url(/laptop/montserrat.woff2);font-weight:100 900}@font-face{font-family:Text;src:url(/laptop/inter.woff2);font-weight:100 900}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;min-height:100vh;display:grid;align-items:center;background:#0a1626;color:#fff;font:400 1.0625rem/1.5 Text,system-ui,sans-serif}
main{width:min(100%,66rem);margin:auto;padding:2.5rem 1.5rem;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2rem 4rem;align-items:center}
h1{margin:0;font:700 clamp(2rem,5vw,3.125rem)/1.1 Head,system-ui,sans-serif;letter-spacing:-.02em;text-wrap:balance}h2{margin:0 0 .25rem;font:700 1.25rem/1.3 Head,system-ui,sans-serif}
p{margin:0}.state{display:flex;align-items:center;gap:.625rem;margin-bottom:.875rem;font-weight:600}.state i{width:.75rem;height:.75rem;border-radius:50%;background:#43c98a}main[data-on=false] .state i{background:#8b98aa}main[data-busy=true] .state i{background:#ffb14a}
.lead{margin-top:.875rem;color:#c6d3e4;max-width:34rem}.row{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1.75rem}
a.go,button{display:inline-flex;align-items:center;min-height:48px;padding:.5rem 1.375rem;border:1px solid #6d7f97;border-radius:10px;background:none;color:#fff;font:600 1rem/1.3 Text,system-ui,sans-serif;text-decoration:none;cursor:pointer}
a.go{background:#1a62e0;border-color:#1a62e0}a.go:hover{background:#0b57d0}button:hover{border-color:#fff}button:disabled{opacity:.55;cursor:default}:focus-visible{outline:3px solid #ffc46b;outline-offset:3px}
.phone{display:grid;justify-items:center;gap:1rem;width:19rem;text-align:center}.code{position:relative;width:100%;padding:1.125rem;border-radius:1rem;background:#fff}.code svg{display:block;width:100%;height:auto}.phone a{color:#a9c8ff;overflow-wrap:anywhere;font-size:.9375rem}
.phone p{color:#c6d3e4;font-size:.9375rem}.bars{width:12rem;height:12rem}
dl{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.25rem 2rem;margin:0;padding-top:1.5rem;border-top:1px solid #2b3d56}dt{color:#9fb0c6;font-size:.9375rem}dd{margin:.125rem 0 .625rem;overflow-wrap:anywhere}dd button{min-height:44px}
@media(max-width:52rem){main{grid-template-columns:minmax(0,1fr);padding:1.5rem 1.25rem}.phone{width:100%;max-width:19rem;justify-self:center}dl{grid-template-columns:minmax(0,1fr)}}
</style>
<main data-on="true"><section><p class="state" role="status"><i></i><span id="state">Сервер работает</span></p><h1>BAĞYT на\u00a0этом ноутбуке</h1>
<p class="lead" id="lead">Аккаунты, классы и прогресс хранятся здесь. Вкладку можно закрыть, сервер продолжит работать.</p>
<div class="row"><a class="go" id="open" href="/app/">Открыть BAĞYT</a><button type="button" data-do="stop">Остановить</button></div></section>
<section class="phone" aria-labelledby="phone"><h2 id="phone">На телефоне</h2><div class="code" id="code" hidden></div><img class="bars" id="bars" src="/laptop/bars.webp" alt="" hidden><a id="address" hidden></a><p id="hint"></p></section>
<dl><div><dt>Версия</dt><dd id="version"></dd><button type="button" data-do="update">Обновить</button></div><div><dt>Копия данных</dt><dd id="copy"></dd><button type="button" data-do="backup">Скопировать сейчас</button></div><div><dt>Вместе с ноутбуком</dt><dd id="auto"></dd><button type="button" data-do="auto">Включать</button></div></dl></main><script src="/laptop/page.js"></script></html>`;

const script = `'use strict';
const $ = id => document.getElementById(id), main = document.querySelector('main'), buttons = [...document.querySelectorAll('[data-do]')]; let stopped = false, drawn = '', since = 0;
function draw(rows) {
  if (rows.join() === drawn) return; drawn = rows.join();
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path'), n = rows.length;
  svg.setAttribute('viewBox', '0 0 ' + n + ' ' + n); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'QR-код с адресом для телефона'); svg.setAttribute('shape-rendering', 'crispEdges');
  path.setAttribute('d', rows.flatMap((row, y) => [...row].map((v, x) => v === '1' ? 'M' + x + ' ' + y + 'h1v1h-1z' : '')).join('')); path.setAttribute('fill', '#0a1626'); svg.append(path); $('code').replaceChildren(svg);
}
function off(text) {
  main.dataset.on = 'false'; $('state').textContent = text; $('lead').textContent = 'Чтобы включить снова, открой в меню приложений «BAĞYT · сервер».';
  for (const id of ['code', 'address', 'open']) $(id).hidden = true; $('bars').hidden = false; $('hint').textContent = 'Телефон сейчас не подключится.'; for (const b of buttons) b.disabled = true;
}
async function look() {
  let now; try { const r = await fetch('/laptop/state', { cache: 'no-store' }); if (!r.ok) throw 0; now = await r.json(); since = 0; }
  catch { if (stopped) off('Сервер остановлен'); else if (++since > 3) off('Сервер не отвечает'); return; }
  if (stopped) return;
  main.dataset.on = 'true'; main.dataset.busy = String(now.updating); $('state').textContent = now.updating ? 'Обновляется, прежняя версия работает' : 'Сервер работает';
  $('lead').textContent = 'Аккаунты, классы и прогресс хранятся здесь. Вкладку можно закрыть, сервер продолжит работать.'; $('open').hidden = false; $('open').href = now.here;
  $('code').hidden = $('address').hidden = !now.phone; $('bars').hidden = Boolean(now.phone);
  if (now.phone) { draw(now.code); $('address').href = now.phone; $('address').textContent = now.phone.replace('https://', ''); $('hint').textContent = 'Включи Tailscale на телефоне и наведи камеру. Адрес открывается только на твоих устройствах.'; }
  else $('hint').textContent = now.why + '. На самом ноутбуке всё работает.';
  $('version').textContent = now.version ? now.version.commit + ', ' + new Date(now.version.at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + (now.fresh ? '. Свежая' : '. Код уже новее') : 'Неизвестна';
  $('copy').textContent = now.backup ? now.backup + '. Всего ' + now.copies : 'Ещё нет'; $('auto').textContent = now.auto ? 'Включается сам' : 'Включается вручную';
  for (const b of buttons) b.disabled = now.updating; document.querySelector('[data-do=auto]').textContent = now.auto ? 'Не включать самому' : 'Включать самому';
}
for (const b of buttons) b.addEventListener('click', async () => {
  for (const x of buttons) x.disabled = true; stopped = b.dataset.do === 'stop';
  const done = await fetch('/laptop/' + b.dataset.do, { method: 'POST' }).then(r => r.ok, () => false); if (!done) { stopped = false; $('state').textContent = 'Не получилось. Причина: pnpm laptop log'; for (const x of buttons) x.disabled = false; return; }
  if (stopped) off('Сервер остановлен'); else setTimeout(look, 600);
});
look(); setInterval(() => { if (!document.hidden && !stopped) look(); }, 2500);
`;
