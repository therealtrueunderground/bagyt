// BAĞYT on this laptop as a server: one icon starts it, the page of the server opens by itself.
//
//   pnpm laptop                  start (the first time it also builds and adds the icon to the menu)
//   pnpm laptop stop             stop
//   pnpm laptop status           what is running and on which addresses
//   pnpm laptop update           build the current code and switch to it; if the build fails, the old one stays
//   pnpm laptop backup           copy accounts, classes and progress now (it is also done once a day)
//   pnpm laptop restore FILE     bring a copy back; what was there is copied first
//   pnpm laptop autostart on|off start together with the computer
//   pnpm laptop log              the last messages
//   pnpm laptop remove           take the service and the icon away; the data stays
//
// On this computer: http://127.0.0.1:4185/. The phone gets an encrypted address through Tailscale, port 8443, and only
// devices of the same Tailscale account can open it. Nothing is published to the internet or to the Wi-Fi around.
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build, dataFile, openPublic } from './serve.mjs';
import { createPanel } from '../server/laptop/panel.mjs';

const root = resolve(import.meta.dirname, '..'), self = fileURLToPath(import.meta.url), run = promisify(execFile);
const PORT = Number(process.env.BAGYT_LAPTOP_PORT ?? 4185), DOOR = Number(process.env.BAGYT_LAPTOP_DOOR ?? 8443), UNIT = process.env.BAGYT_LAPTOP_UNIT ?? 'bagyt', KEEP = 14;
const place = join(root, '.cache', UNIT === 'bagyt' ? 'laptop' : 'laptop-' + UNIT), site = join(place, 'site'), here = `http://127.0.0.1:${PORT}`;
const units = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'systemd/user'), menu = join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'applications');
const icon = join(menu, UNIT + '-server.desktop');
const quiet = (command, args, options = {}) => run(command, args, { timeout: 20000, ...options }).then(r => r.stdout.trim(), () => null);
const notify = text => void quiet('notify-send', ['-a', 'BAĞYT', '-i', join(root, 'apps/web/public/icon-192.png'), 'BAĞYT', text]);
const say = text => { console.log(text); if (!process.stdout.isTTY) notify(text); };

/* ---- copies ---- */
export function backup(file = dataFile(), folder = join(dirname(file), 'backups'), now = new Date()) {
  if (!existsSync(file)) return null;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15), copy = join(folder, `school-${stamp}.sqlite`);
  if (!existsSync(copy)) {
    // VACUUM INTO takes a whole and consistent copy while the server works.
    const db = new DatabaseSync(file, { readOnly: true }); try { db.prepare('VACUUM INTO ?').run(copy); } finally { db.close(); } chmodSync(copy, 0o600);
  }
  for (const old of copies(folder).slice(KEEP)) unlinkSync(join(folder, old));
  return copy;
}
/** Newest first. */
export const copies = folder => existsSync(folder) ? readdirSync(folder).filter(name => /^school-\d{8}-\d{6}\.sqlite$/.test(name)).sort().reverse() : [];
export function restore(copy, file = dataFile()) {
  const db = new DatabaseSync(copy, { readOnly: true }); let sound = false, ours = false;
  try { sound = db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok'; ours = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").get()); } catch { /* not a database at all */ } finally { db.close(); }
  if (!sound || !ours) throw new Error(sound ? 'Это не копия BAĞYT, ничего не изменено.' : 'Файл повреждён или это не копия BAĞYT, ничего не изменено.');
  const before = backup(file), fresh = file + '.new';
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); copyFileSync(copy, fresh); chmodSync(fresh, 0o600);
  for (const tail of ['-wal', '-shm']) rmSync(file + tail, { force: true });
  renameSync(fresh, file); return before;
}

/* ---- the door for the phone ---- */
async function door(open) {
  const status = JSON.parse(await quiet('tailscale', ['status', '--json']) ?? '{}');
  if (status.BackendState !== 'Running') return { why: 'Tailscale на ноутбуке выключен' };
  const host = status.CertDomains?.[0]; if (!host) return { why: 'В Tailscale не включены сертификаты HTTPS' };
  const web = JSON.parse(await quiet('tailscale', ['serve', 'status', '--json']) || '{}').Web?.[`${host}:${DOOR}`], target = web?.Handlers?.['/']?.Proxy;
  // Another program may already own this port: it stays as it is.
  if (web && target !== here) return { why: `Порт ${DOOR} в Tailscale занят другой программой` };
  if (!open) { if (web) await quiet('tailscale', ['serve', `--https=${DOOR}`, 'off']); return {}; }
  if (!web && await quiet('tailscale', ['serve', '--bg', `--https=${DOOR}`, here]) === null) return { why: 'Tailscale не открыл адрес для телефона' };
  return { origin: `https://${host}:${DOOR}` };
}

/* ---- the service ---- */
const active = async unit => (await quiet('systemctl', ['--user', 'show', unit, '-p', 'ActiveState', '--value'])) ?? '';
const alive = async () => { try { return (await fetch(here + '/healthz', { signal: AbortSignal.timeout(1500) })).status === 204; } catch { return false; } };
const built = () => { try { return JSON.parse(readFileSync(join(site, 'version.json'), 'utf8')); } catch { return null; } };
const code = async () => { const [commit, about, dirty] = await Promise.all([quiet('git', ['-C', root, 'rev-parse', '--short', 'HEAD']), quiet('git', ['-C', root, 'log', '-1', '--format=%s']), quiet('git', ['-C', root, 'status', '--porcelain', '-uno'])]); return { commit, about, dirty: Boolean(dirty) }; };

async function make() {
  const next = join(place, 'next'), old = join(place, 'old'); mkdirSync(place, { recursive: true });
  const version = { ...await code(), at: new Date().toISOString() };
  await build(next); writeFileSync(join(next, 'version.json'), JSON.stringify(version));
  rmSync(old, { recursive: true, force: true }); if (existsSync(site)) renameSync(site, old); renameSync(next, site); rmSync(old, { recursive: true, force: true });
}
function install() {
  const node = existsSync('/usr/bin/node') ? '/usr/bin/node' : process.execPath, quote = text => `"${text.replace(/(["\\$`])/g, '\\$1')}"`;
  mkdirSync(units, { recursive: true }); mkdirSync(menu, { recursive: true });
  writeFileSync(join(units, UNIT + '.service'), `[Unit]
Description=BAĞYT on this laptop
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
WorkingDirectory=${root}
Environment=BAGYT_LAPTOP_PORT=${PORT} BAGYT_LAPTOP_DOOR=${DOOR} BAGYT_LAPTOP_UNIT=${UNIT}${process.env.BAGYT_DATA ? ' ' + quote('BAGYT_DATA=' + process.env.BAGYT_DATA) : ''}
ExecStart=/usr/bin/systemd-inhibit --what=idle --who=BAGYT --why="The server is on" ${quote(node)} ${quote(self)} serve
Restart=on-failure
RestartSec=3
TimeoutStopSec=15
NoNewPrivileges=yes
UMask=0077

[Install]
WantedBy=default.target
`);
  const exec = word => `${quote(node)} ${quote(self)} ${word}`;
  writeFileSync(icon, `[Desktop Entry]
Type=Application
Name=BAĞYT · сервер
Comment=Запустить BAĞYT на этом ноутбуке и открыть его на телефоне
Exec=${exec('start')}
Icon=${join(root, 'apps/web/public/icon-512.png')}
Terminal=false
Categories=Education;
Keywords=bagyt;багыт;бағыт;сервер;
Actions=stop;update;

[Desktop Action stop]
Name=Остановить
Exec=${exec('stop')}

[Desktop Action update]
Name=Обновить до текущего кода
Exec=${exec('update')}
`);
}
const show = () => { if (!process.argv.includes('--no-open')) spawn('xdg-open', [here + '/laptop'], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); };
async function wait() {
  for (let i = 0; i < 60; i++) { if (await alive()) return; if (await active(UNIT) === 'failed') break; await new Promise(done => setTimeout(done, 250)); }
  throw new Error('Сервер не ответил. Причина: pnpm laptop log');
}

const commands = {
  async start() {
    if (await active(UNIT) !== 'active') {
      if (await alive()) throw new Error(`Адрес ${here} занят другой программой BAĞYT.`);
      if (!built()) { say('Первый запуск: собираю BAĞYT, это недолго.'); await make(); }
      install(); await quiet('systemctl', ['--user', 'daemon-reload']); await quiet('systemctl', ['--user', 'reset-failed', UNIT]);
      await run('systemctl', ['--user', 'start', UNIT]); await wait();
    }
    await commands.status(); show();
  },
  async stop() { await quiet('systemctl', ['--user', 'stop', UNIT]); await door(false); say('Сервер BAĞYT остановлен. Данные на месте.'); },
  async status() {
    if (!await alive()) return say('Сервер BAĞYT выключен. Запуск: pnpm laptop');
    const state = await (await fetch(here + '/laptop/state')).json();
    console.log(`На ноутбуке: ${here}/\nНа телефоне: ${state.phone ?? 'нет адреса. ' + state.why}\nСборка: ${state.version?.commit ?? '?'} · ${state.version?.about ?? ''}${state.fresh ? '' : '\nКод новее сборки: pnpm laptop update'}\nКопий данных: ${state.copies}${state.backup ? ', последняя ' + state.backup : ''}`);
  },
  async update() {
    say('Собираю текущий код. Сервер пока работает на прежней версии.');
    backup(); try { await make(); } catch (error) { throw new Error('Обновить не вышло, работает прежняя версия. ' + error.message); }
    if (await active(UNIT) === 'active') { install(); await quiet('systemctl', ['--user', 'daemon-reload']); await run('systemctl', ['--user', 'restart', UNIT]); await wait(); }
    say('BAĞYT на ноутбуке обновлён.');
  },
  async backup() { const copy = backup(); say(copy ? 'Копия: ' + copy : 'Данных ещё нет, копировать нечего.'); },
  async restore(file) {
    if (!file) throw new Error('Какую копию вернуть? Список: ' + (copies(join(dirname(dataFile()), 'backups')).join(', ') || 'пусто'));
    const copy = existsSync(file) ? resolve(file) : join(dirname(dataFile()), 'backups', basename(file)); if (!existsSync(copy)) throw new Error('Нет такой копии: ' + file);
    const on = await active(UNIT) === 'active'; if (on) await run('systemctl', ['--user', 'stop', UNIT]);
    try { const before = restore(copy); say('Данные возвращены из ' + basename(copy) + (before ? '. Прежние сохранены: ' + basename(before) : '')); } finally { if (on) { await run('systemctl', ['--user', 'start', UNIT]); await wait(); } }
  },
  async autostart(word) {
    if (word !== 'on' && word !== 'off') throw new Error('pnpm laptop autostart on или off');
    if (!built()) await make(); install(); await quiet('systemctl', ['--user', 'daemon-reload']); await run('systemctl', ['--user', word === 'on' ? 'enable' : 'disable', UNIT]);
    say(word === 'on' ? 'Сервер будет включаться вместе с ноутбуком.' : 'Сервер больше не включается сам.');
  },
  async log() { console.log(await quiet('journalctl', ['--user', '-u', UNIT, '-n', '60', '--no-pager', '-o', 'cat'])); },
  async remove() { await commands.stop(); await quiet('systemctl', ['--user', 'disable', UNIT]); rmSync(join(units, UNIT + '.service'), { force: true }); rmSync(icon, { force: true }); await quiet('systemctl', ['--user', 'daemon-reload']); say('Служба и значок убраны. Данные остались: ' + dataFile()); },

  /* What the service itself runs. */
  async serve() {
    const origins = [here], state = { origin: null, why: 'Проверяю Tailscale' }, folder = join(dirname(dataFile()), 'backups');
    const look = async () => { const found = await door(true); state.origin = found.origin ?? null; state.why = found.why ?? ''; origins.splice(1, 1, ...(found.origin ? [found.origin] : [])); };
    const daily = () => { try { const last = copies(folder)[0]; if (!last || Date.now() - statSync(join(folder, last)).mtimeMs > 20 * 3600000) backup(); } catch (error) { console.error('Копия не сделана:', error.message); } };
    const panel = createPanel({
      host: `127.0.0.1:${PORT}`, assets: join(site, 'app/assets'), picture: join(root, 'packages/workspace/src/media/winter/wave.webp'),
      async state() {
        const [now, updating, auto] = await Promise.all([code(), active(UNIT + '-update'), quiet('systemctl', ['--user', 'is-enabled', UNIT])]), version = built(), list = copies(folder);
        return { here: here + '/app/', phone: state.origin && state.origin + '/app/', why: state.why, version, fresh: Boolean(version) && version.commit === now.commit && version.dirty === now.dirty, copies: list.length, backup: list[0] ? statSync(join(folder, list[0])).mtime.toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' }) : null, updating: ['active', 'activating'].includes(updating), auto: auto === 'enabled' };
      },
      actions: {
        stop: () => { setTimeout(() => process.kill(process.pid, 'SIGTERM'), 200); },
        backup: () => { backup(); },
        // A process of its own: the update restarts this one.
        update: () => run('systemd-run', ['--user', '--collect', '--quiet', '--unit', UNIT + '-update', '--working-directory', root, '--setenv', `BAGYT_LAPTOP_PORT=${PORT}`, '--setenv', `BAGYT_LAPTOP_DOOR=${DOOR}`, '--setenv', `BAGYT_LAPTOP_UNIT=${UNIT}`, ...(process.env.BAGYT_DATA ? ['--setenv', 'BAGYT_DATA=' + process.env.BAGYT_DATA] : []), process.execPath, self, 'update']),
        auto: async () => { const on = await quiet('systemctl', ['--user', 'is-enabled', UNIT]) === 'enabled'; await run('systemctl', ['--user', on ? 'disable' : 'enable', UNIT]); },
      },
    });
    const { server, close } = await openPublic({ origins, out: site, trustProxy: true, first: panel });
    server.listen(PORT, '127.0.0.1'); await once(server, 'listening'); daily(); await look(); console.log(`BAĞYT: ${here}/ · телефон: ${state.origin ?? state.why}`);
    // Tailscale may start later than this service, and the laptop sleeps and wakes.
    const watch = setInterval(() => { void look().catch(() => {}); daily(); }, 60000);
    const stop = async () => { clearInterval(watch); await Promise.race([door(false).catch(() => {}), new Promise(done => setTimeout(done, 4000))]); await close(); process.exit(0); };
    process.once('SIGTERM', stop); process.once('SIGINT', stop);
  },
};

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(self)) {
  const [name = 'start', ...rest] = process.argv.slice(2).filter(word => !word.startsWith('--')), command = Object.hasOwn(commands, name) ? commands[name] : null;
  if (!command) { console.error('Команды: ' + Object.keys(commands).filter(x => x !== 'serve').join(', ')); process.exitCode = 1; }
  else command(...rest).then(() => { if (name !== 'serve') process.exit(); }, error => { console.error(error.message); if (!process.stdout.isTTY && name !== 'serve') notify(error.message); process.exit(1); });
}
