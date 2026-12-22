// One task for the whole room: phones repair the line, the big screen shows it. No internet needed.
//
//   node scripts/together.mjs [--port 4190] [--address 192.168.1.5] [--no-open] [--dir ready-build]
//
// The laptop and the phones must share one network: Wi-Fi or the laptop's own hotspot.
// The screen opens on this computer only. The network sees one page with the task and nothing else of BAĞYT.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createRoom } from '../server/together/room.mjs';
import { phoneDoor, screenDoor } from '../server/together/http.mjs';
import { staticFiles } from './serve.mjs';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({ options: { port: { type: 'string', default: '4190' }, address: { type: 'string' }, dir: { type: 'string' }, 'no-open': { type: 'boolean' } } });
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1024 || port > 65534) throw new Error('--port: число от 1024 до 65534. Телефоны получат следующий порт.');

/** Home and school networks first; virtual machines, containers and private tunnels are not where the phones are. */
export function reachable(all = networkInterfaces()) {
  const rows = Object.entries(all).filter(([name]) => !/^(?:lo|docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|wg|tailscale|zt)/.test(name)).flatMap(([name, list]) => list.filter(a => a.family === 'IPv4' && !a.internal).map(a => ({ name, address: a.address })));
  const rank = ({ name, address }) => (/^(?:wl|wifi|wi-fi|ap)/i.test(name) ? 0 : 2) + (/^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address) ? 0 : 1);
  return rows.filter(({ address }) => !address.startsWith('169.254.')).sort((a, b) => rank(a) - rank(b)).map(row => row.address);
}
const addresses = () => (values.address ? [values.address] : reachable()).slice(0, 3).map(address => `http://${address}:${port + 1}/`);

let dir = values.dir && resolve(values.dir);
if (!dir) {
  dir = join(root, '.cache/launch/together'); await mkdir(dir, { recursive: true });
  const build = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'build', 'apps/web', '--outDir', join(dir, 'app'), '--emptyOutDir', '--base', '/app/', '--logLevel', 'warn'], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', VITE_BAGYT_SYNTHETIC_ACCOUNTS: '0' } });
  const [code] = await once(build, 'exit'); if (code !== 0) throw new Error('Сборка остановилась.');
}
const room = createRoom(), // A slide deck on this computer may show the screen inside a slide.
  pages = staticFiles(dir, { framed: true }), screen = screenDoor(room, addresses);
const limits = { requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 16384 };
const inner = createServer(limits, (req, res) => screen(req, res, () => pages(req, res))), outer = createServer(limits, phoneDoor(room));
inner.listen(port, '127.0.0.1'); outer.listen(port + 1, '0.0.0.0');
await Promise.all([once(inner, 'listening'), once(outer, 'listening')]);
const here = `http://127.0.0.1:${port}/app/#together`;
console.log(`Экран: ${here}\nТелефоны: ${addresses().join('  ') || 'сети нет, включи Wi-Fi или точку доступа'}`);
if (!values['no-open']) spawn(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [here], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
const stop = () => { for (const server of [inner, outer]) { server.close(); server.closeAllConnections(); } process.exit(0); };
process.once('SIGINT', stop); process.once('SIGTERM', stop);
