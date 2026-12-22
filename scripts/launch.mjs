// One foreground command for the actual clients. Never inject a browser IPC mock.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { constants, createReadStream } from 'node:fs';
import { access, lstat, mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bagytAiPlugin, loadOpenAiKey } from './bagyt-ai-server.mjs';
import { schoolPlugin } from './serve.mjs';

const root = resolve(import.meta.dirname, '..');
// Bagyt AI: OPENAI_API_KEY from the project's .env reaches Desktop and the local Web server only.
loadOpenAiKey(root);
const host = '127.0.0.1';
const usage = `node scripts/launch.mjs [both|web|desktop|demo|unified] [--port 4179] [--site-port 4180] [--no-open]
По умолчанию: Web и нативный Desktop. Ctrl+C останавливает запуск.
demo: сайт и Web на loopback без регистрации и внешних зависимостей.
unified: Site / и Web /app/ на одном адресе, постоянный адрес по умолчанию http://127.0.0.1:4181/.
Для своих работ всегда используйте один выбранный адрес и профиль браузера; для QA задавайте отдельный порт явно.
Готовый Desktop: задайте BAGYT_DESKTOP и доверенный BAGYT_DESKTOP_SHA256.
Аккаунты и классы: ~/.local/share/bagyt-web/school.sqlite, другой файл задаёт BAGYT_DATA.`;

function options() {
  const args = process.argv.slice(2);
  if (args[0] === '--') args.shift(); // pnpm run start -- web
  const { positionals, values } = parseArgs({
    args, allowPositionals: true,
    options: { port: { type: 'string' }, 'site-port': { type: 'string' }, 'no-open': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  const [mode = 'both'] = positionals;
  const port = values.port ?? (mode === 'unified' ? '4181' : '4179');
  const sitePort = values['site-port'] ?? '4180';
  const validPort = value => /^[1-9][0-9]{3,4}$/.test(value) && +value >= 1024 && +value <= 65535;
  if (positionals.length > 1 || !['both', 'web', 'desktop', 'demo', 'unified'].includes(mode) ||
      !validPort(port) || (mode === 'demo' ? !validPort(sitePort) || +port === +sitePort : values['site-port'] !== undefined) ||
      (mode === 'unified' && ['4179','4180'].includes(port)) ||
      (mode === 'desktop' && (values.port || values['no-open']))) throw new Error(usage);
  return { mode, port: Number(port), sitePort: Number(sitePort), open: !values['no-open'], help: values.help };
}

let child, web, site;
const reservations = [];
let stopping = false;
function stop() {
  stopping = true;
  child?.kill('SIGTERM');
  void web?.close();
  void site?.close();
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
function assets(app, args = [], overrides = {}) {
  return run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', 'apps/' + app, ...args],
    { ...process.env, NODE_ENV: 'production', VITE_BAGYT_SYNTHETIC_ACCOUNTS: '0', ...overrides });
}

async function output(app, port) {
  // Do not empty another preview's dist, or follow a link outside the cache.
  let dir = root;
  for (const name of ['.cache', 'launch', app + '-' + port]) {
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

async function reserve(port) {
  const reservation = createServer(socket => socket.destroy());
  reservations.push(reservation);
  reservation.listen({host, port, exclusive:true});
  await once(reservation, 'listening');
}

async function launch({ mode, port, sitePort, open, help }) {
  if (help) return console.log(usage);
  if (mode !== 'desktop') {
    // Reserve the port while building so two launchers cannot empty the same output.
    await reserve(port);
    if (mode === 'demo') await reserve(sitePort);
  }
  const binary = ['web','demo','unified'].includes(mode) ? undefined : await desktopBinary();
  if (mode === 'unified') {
    const outDir = await output('unified',port);
    const appDir = join(outDir,'app');
    const appURL = `http://${host}:${port}/app/`;
    // Site must build first: emptying its dedicated dir must not erase Web.
    // The unified bundle resolves its current loopback port, unlike split demo.
    await assets('site',['--outDir',outDir,'--emptyOutDir'],{
      VITE_BAGYT_WEB_URL: '/app/',
      VITE_BAGYT_PREVIEW_WEB_ORIGIN: '',
    });
    await assets('web',['--outDir',appDir,'--emptyOutDir','--base','/app/']);
    const { preview } = await import('vite');
    await new Promise(resolve => reservations[0].close(resolve));
    if (stopping) return;
    web = await preview({
      root:join(root,'apps/site'), configFile:false, envDir:false, appType:'mpa', plugins:[bagytAiPlugin(),schoolPlugin()],
      build:{outDir}, preview:{host,port,open,strictPort:true,cors:false},
    });
    console.log(`BAĞYT: http://${host}:${port}/ · Web: ${appURL}`);
    console.log('Хранилище привязано к адресу и порту. Прежние проекты не переносятся автоматически.');
  } else if (mode !== 'desktop') {
    const outDir = await output('web',port);
    await assets('web', ['--outDir', outDir, '--emptyOutDir']);
    const siteDir = mode === 'demo' ? await output('site',sitePort) : undefined;
    if (siteDir) await assets('site',['--outDir',siteDir,'--emptyOutDir'],{
      VITE_BAGYT_WEB_URL: `http://${host}:${port}/`,
      VITE_BAGYT_PREVIEW_WEB_ORIGIN: '',
    });
    const { preview } = await import('vite');
    await new Promise(resolve => reservations[0].close(resolve));
    if (stopping) return;
    web = await preview({
      root: join(root, 'apps/web'), configFile: false, envDir: false, plugins: [bagytAiPlugin(), schoolPlugin()],
      build: { outDir },
      preview: { host, port, open:open && !siteDir, strictPort: true, cors: false },
    });
    if (stopping) return;
    console.log(`BAĞYT Web: http://${host}:${port}/`);
    if (siteDir) {
      await new Promise(resolve => reservations[1].close(resolve));
      if (stopping) return;
      site = await preview({
        root:join(root,'apps/site'), configFile:false, envDir:false, appType:'mpa',
        build:{outDir:siteDir}, preview:{host,port:sitePort,open,strictPort:true,cors:false},
      });
      if (stopping) return;
      console.log(`BAĞYT Site: http://${host}:${sitePort}/`);
    }
  }
  if (binary) await run(binary, []);
  else await once(web.httpServer, 'close');
}

let launchOptions;
try {
  launchOptions = options();
  await launch(launchOptions);
} catch (err) {
  if (!stopping) {
    console.error(err.message);
    if (err.code === 'EADDRINUSE') {
      console.error('Действующий процесс не остановлен. Адрес не заменён, хранилище не изменено.');
      if (launchOptions?.mode === 'unified') {
        const address = `http://${host}:${launchOptions.port}/app/`;
        console.error(`Для своих работ сохраните ${address} и тот же профиль браузера. Если адрес занят другим приложением, освободите его и повторите запуск.`);
        console.error('Для изолированной QA-проверки задайте другой порт явно. Другой origin не видит прежние проекты.');
      } else {
        console.error('Для проверки на другом адресе укажите свободный --port, а в demo при необходимости также --site-port.');
      }
    }
    process.exitCode ??= 1;
  }
} finally {
  for (const reservation of reservations) if (reservation.listening) reservation.close();
  await web?.close();
  await site?.close();
}
