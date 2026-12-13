// One foreground command for the actual clients. Never inject a browser IPC mock.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { constants, createReadStream } from 'node:fs';
import { access, lstat, mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const host = '127.0.0.1';
const usage = `node scripts/launch.mjs [both|web|desktop] [--port 4179] [--no-open]
По умолчанию: Web и нативный Desktop. Ctrl+C останавливает запуск.
Готовый Desktop: задайте BAGYT_DESKTOP и доверенный BAGYT_DESKTOP_SHA256.`;

function options() {
  const args = process.argv.slice(2);
  if (args[0] === '--') args.shift(); // pnpm run start -- web
  const { positionals, values } = parseArgs({
    args, allowPositionals: true,
    options: { port: { type: 'string' }, 'no-open': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  const [mode = 'both'] = positionals;
  const port = values.port ?? '4179';
  if (positionals.length > 1 || !['both', 'web', 'desktop'].includes(mode) ||
      !/^[1-9][0-9]{3,4}$/.test(port) || +port < 1024 || +port > 65535 ||
      (mode === 'desktop' && (values.port || values['no-open']))) throw new Error(usage);
  return { mode, port: Number(port), open: !values['no-open'], help: values.help };
}

let child, web, reservation;
let stopping = false;
function stop() {
  stopping = true;
  child?.kill('SIGTERM');
  void web?.close();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
process.once('SIGHUP', stop);
// Vite also handles SIGTERM and closed stdin. Do not strand the native window.
process.once('exit', () => child?.kill('SIGTERM'));

async function run(command, args, env = process.env) {
  if (stopping) throw new Error('Запуск остановлен.');
  child = spawn(command, args, { cwd: root, stdio: 'inherit', env });
  try {
    const [code, signal] = await once(child, 'exit');
    if (code !== 0) {
      process.exitCode = code ?? 1;
      throw new Error(`${command}: ${signal || 'код ' + code}`);
    }
  } finally {
    child = undefined;
  }
}

// A separate process releases bundler memory before the guarded GTK compile.
function assets(app, ...args) {
  return run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', 'apps/' + app, ...args],
    { ...process.env, NODE_ENV: 'production', VITE_BAGYT_SYNTHETIC_ACCOUNTS: '0' });
}

async function webOutput(port) {
  // Do not empty another preview's dist, or follow a link outside the cache.
  let dir = root;
  for (const name of ['.cache', 'launch', 'web-' + port]) {
    dir = join(dir, name);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    if (!(await lstat(dir)).isDirectory()) throw new Error('Небезопасный путь кеша: ' + dir);
  }
  return dir;
}

async function desktopBinary() {
  const { BAGYT_DESKTOP: path, BAGYT_DESKTOP_SHA256: digest } = process.env;
  if (path !== undefined || digest !== undefined) {
    if (!path || !/^[a-f0-9]{64}$/i.test(digest ?? '')) throw new Error(usage);
    const binary = resolve(path);
    if (!(await stat(binary)).isFile()) throw new Error('BAGYT_DESKTOP: нужен файл приложения.');
    const hash = createHash('sha256');
    for await (const data of createReadStream(binary)) hash.update(data);
    if (hash.digest('hex') !== digest.toLowerCase()) throw new Error('Desktop: SHA-256 не совпал. Запуск отменён.');
    await access(binary, constants.X_OK);
  }

  const linux = process.platform === 'linux';
  if (linux && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    throw new Error('Desktop: нужна графическая сессия. Только Web: node scripts/launch.mjs web');
  }
  if (path) {
    console.log('Desktop: выбран готовый файл с проверенным SHA-256:', resolve(path));
    return resolve(path);
  }
  const target = join(root, 'target');
  if (linux) {
    await run('bash', ['apps/native/arch-build.sh', '--probe']);
    await access(join(root, '.cache/cargo/registry')).catch(() => {
      throw new Error('Нужен подготовленный кэш Cargo (.cache/cargo). См. README.md.');
    });
    await mkdir(target, { recursive: true });
  }
  await assets('desktop');
  if (linux) await run('bash', ['apps/native/arch-build.sh', '--build']);
  else await run('cargo', ['build', '--frozen', '--features', 'custom-protocol', '-p', 'bagyt-desktop', '-j1'],
    { ...process.env, CARGO_TARGET_DIR: target });
  return join(target, 'debug', process.platform === 'win32' ? 'bagyt-desktop.exe' : 'bagyt-desktop');
}

async function launch({ mode, port, open, help }) {
  if (help) return console.log(usage);
  if (mode !== 'desktop') {
    // Reserve the port while building so two launchers cannot empty the same output.
    reservation = createServer(socket => socket.destroy());
    reservation.listen({ host, port, exclusive: true });
    await once(reservation, 'listening');
  }
  const binary = mode === 'web' ? undefined : await desktopBinary();
  if (mode !== 'desktop') {
    const outDir = await webOutput(port);
    await assets('web', '--outDir', outDir, '--emptyOutDir');
    const { preview } = await import('vite');
    await new Promise(resolve => reservation.close(resolve));
    if (stopping) return;
    web = await preview({
      root: join(root, 'apps/web'), configFile: false, envDir: false,
      build: { outDir },
      preview: { host, port, open, strictPort: true, cors: false },
    });
    if (stopping) return;
    console.log(`BAĞYT Web: http://${host}:${port}/`);
  }
  if (binary) await run(binary, []);
  else await once(web.httpServer, 'close');
}

try {
  await launch(options());
} catch (err) {
  if (!stopping) {
    console.error(err.message);
    if (err.code === 'EADDRINUSE') console.error('Задайте другой порт: --port 4181. Действующий процесс не остановлен.');
    process.exitCode ??= 1;
  }
} finally {
  if (reservation?.listening) reservation.close();
  await web?.close();
}
