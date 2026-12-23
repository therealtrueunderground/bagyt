// An address for phones outside the Wi-Fi of this computer. Cloudflare gives it for free and without an account.
// The name is known at once, but their DNS may learn about it many minutes later (cloudflared issue 1835).
// Until phones can really open it, nobody sees it. A new start gives a new name and the wait begins again.
import { spawn } from 'node:child_process';

const books = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve'];
/** Do the public address books that phones ask know this name? This computer may remember an old "no", so they are asked directly. */
export async function published(name, get = fetch) {
  const answers = await Promise.all(books.map(async book => { try { return (await (await get(`${book}?type=A&name=${name}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) })).json()).Answer?.length > 0; } catch { return null; } }));
  return answers.includes(true) && !answers.includes(false);
}

export function openTunnel({ port, changed, say = console.log, start = spawn, known = published, every = 5000, patience = 20000 }) {
  let child = null, address = null, stopped = false;
  const set = value => { if (address === value) return; address = value; changed(address); };
  async function wait(mine, name) {
    const since = Date.now(); let told = false;
    while (!stopped && child === mine) {
      if (await known(name)) { if (!stopped && child === mine) set(`https://${name}/`); return; }
      if (!told && Date.now() - since >= patience) { told = true; say('Cloudflare ещё не открыл адрес для мобильного интернета. Иногда на это уходит до 15 минут. Не перезапускай программу: ожидание начнётся заново. Общий Wi-Fi уже работает.'); }
      await new Promise(done => setTimeout(done, every));
    }
  }
  function dig() {
    const mine = child = start('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'ignore', 'pipe'] }); let name = null, missing = false;
    mine.on('error', () => { missing = true; say('Адреса для мобильного интернета не будет: программа cloudflared не установлена. Телефоны подключатся через общий Wi-Fi.'); });
    mine.stderr.on('data', chunk => { if (name) return; name = String(chunk).match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)/)?.[1] ?? null; if (name) void wait(mine, name); });
    mine.on('exit', () => { if (stopped || missing || child !== mine) return; child = null; if (address) say('Адрес для мобильного интернета пропал, беру новый.'); set(null); setTimeout(() => { if (!stopped) dig(); }, every); });
  }
  dig();
  // Asked politely, cloudflared keeps open pages for half a minute more. The address has to end together with the program.
  return { get address() { return address; }, stop() { stopped = true; child?.kill('SIGKILL'); } };
}
