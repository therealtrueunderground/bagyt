// Every current browser scenario against a fresh production build.
//
//   PLAYWRIGHT_PACKAGE=/path/to/playwright-core node tests/run-browser.mjs [name ...]
//
// Starts its own servers with a throwaway account database and with the paid helper off.
// The flight to the Moon and back needs a graphics card: see space-expedition-browser.cjs.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const asked = process.argv.slice(2), files = readdirSync(import.meta.dirname).filter(f => f.endsWith('-browser.cjs')).map(f => {
  const name = f.slice(0, -'-browser.cjs'.length), source = readFileSync(join(import.meta.dirname, f), 'utf8');
  return { name, file: join(import.meta.dirname, f), inApp: source.includes('/app/'), split: source.includes('BAGYT_DEMO_SITE_URL') };
});
const chosen = files.filter(t => !asked.length || asked.includes(t.name));
const freePort = () => new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const temp = mkdtempSync(join(tmpdir(), 'bagyt-browser-')), out = join(root, '.cache', 'browser-tests'), servers = [], failed = [];
mkdirSync(out, { recursive: true });

async function serve(mode, sitePort) {
  const port = await freePort();
  const child = spawn(process.execPath, ['scripts/launch.mjs', mode, '--port', String(port), ...(sitePort ? ['--site-port', String(sitePort)] : []), '--no-open'], { cwd: root, detached: true, env: { ...process.env, OPENAI_API_KEY: 'off', BAGYT_DATA: join(temp, mode + '.sqlite') } });
  servers.push(child);
  await new Promise((done, fail) => {
    let log = ''; const read = chunk => { log += chunk; if (log.includes('Web: http')) done(); };
    child.stdout.on('data', read); child.stderr.on('data', read); child.once('exit', () => fail(new Error(log.slice(-2000))));
  });
  return `http://127.0.0.1:${port}/`;
}
function run(test, web, unified, split) {
  const url = test.split ? split.web : test.inApp ? unified + 'app/' : web, evidence = join(out, test.name);
  mkdirSync(evidence, { recursive: true });
  return new Promise(done => {
    let log = '';
    const child = spawn(process.execPath, [test.file], { cwd: root, timeout: 240000, env: { ...process.env, BAGYT_URL: url, BAGYT_WEB_URL: url, BAGYT_SITE: unified.slice(0, -1), BAGYT_EVIDENCE: evidence, ...(test.split && { BAGYT_DEMO_SITE_URL: split.site }) } });
    child.stdout.on('data', c => { log += c; }); child.stderr.on('data', c => { log += c; });
    child.once('close', code => done({ ok: code === 0, log }));
  });
}
try {
  const web = await serve('web'), unified = await serve('unified'), queue = [...chosen];
  // One scenario walks from the Site on its own address to the application.
  const sitePort = chosen.some(t => t.split) && await freePort();
  const split = sitePort && { web: await serve('demo', sitePort), site: `http://127.0.0.1:${sitePort}/` };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, availableParallelism() >> 1)) }, async () => {
    for (let test; (test = queue.shift());) {
      let result = await run(test, web, unified, split), again = false;
      // One retry tells a slow machine from a broken scenario; the retry is always reported.
      if (!result.ok) { again = true; result = await run(test, web, unified, split); }
      console.log(`${result.ok ? '✔' : '✖'} ${test.name}${again && result.ok ? ' (со второго раза)' : ''}`);
      if (!result.ok) { failed.push(test.name); console.log(result.log.slice(-1800)); }
    }
  }));
  console.log(`Прошли ${chosen.length - failed.length} из ${chosen.length}.`);
  if (failed.length || !chosen.length) process.exitCode = 1;
} finally {
  for (const child of servers) try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already gone. */ }
  rmSync(temp, { recursive: true, force: true });
}
