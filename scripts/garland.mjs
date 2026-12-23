// The dark garland for a room: this computer is the server, the big screen and nothing else is needed.
//
//   node scripts/garland.mjs                 phones in the same Wi-Fi
//   node scripts/garland.mjs --public        phones anywhere, through their own mobile internet
//   node scripts/garland.mjs --show folder   a slide deck from this folder opens instead of the bare screen
//
// Other options: --port 4190, --address 192.168.1.5, --no-open.
// --public asks Cloudflare for a temporary address without an account; it disappears with the program. Start it
// a quarter of an hour before the show: the address may need that long to become known.
// Only the page for phones is reachable from outside. The screen and the deck answer on this computer alone.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { garlandPhone, garlandScreen } from '../server/together/garland/http.mjs';
import { createGarland } from '../server/together/garland/room.mjs';
import { reachable } from '../server/together/network.mjs';
import { openTunnel } from '../server/together/tunnel.mjs';
import { localFolder } from '../server/together/garland/folder.mjs';

const { values } = parseArgs({ options: { port: { type: 'string', default: '4190' }, address: { type: 'string' }, show: { type: 'string' }, public: { type: 'boolean' }, 'no-open': { type: 'boolean' } } });
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1024 || port > 65534) throw new Error('--port: число от 1024 до 65534. Телефоны получат следующий порт.');

let tunnel = null;
const near = () => (values.address ? [values.address] : reachable()).slice(0, 2).map(host => `http://${host}:${port + 1}/`), addresses = () => [...tunnel?.address ? [tunnel.address] : [], ...near()];
const room = createGarland(), deck = values.show ? localFolder(resolve(values.show), '/show') : null, screen = garlandScreen(room, addresses);
const limits = { requestTimeout: 15000, headersTimeout: 10000, maxHeaderSize: 16384 };
const missing = (_, res) => { res.writeHead(404); res.end(); };
const inner = createServer(limits, (req, res) => screen(req, res, () => deck ? deck(req, res, () => missing(req, res)) : missing(req, res))), outer = createServer(limits, garlandPhone(room));
inner.listen(port, '127.0.0.1'); outer.listen(port + 1, '0.0.0.0');
await Promise.all([once(inner, 'listening'), once(outer, 'listening')]);

const here = `http://127.0.0.1:${port}/${deck ? 'show/' : 'garland/'}`;
const report = () => console.log(`Экран: ${here}\nТелефоны: ${addresses().join('  ') || 'сети нет, включи Wi-Fi'}`);
if (values.public) tunnel = openTunnel({ port: port + 1, changed(address) { room.touch(); if (address) { console.log('Мобильный интернет готов.'); report(); } } });
report();
if (!values['no-open']) spawn(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [here], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
const stop = () => { for (const server of [inner, outer]) { server.close(); server.closeAllConnections(); } process.exit(0); };
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, stop);
process.once('exit', () => tunnel?.stop());
