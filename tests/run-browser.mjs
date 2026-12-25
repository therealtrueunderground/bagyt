// Every current browser scenario against a fresh production build.
//
//   PLAYWRIGHT_PACKAGE=/path/to/playwright-core node tests/run-browser.mjs [--all] [name ...]
//
// Without --all it runs the *-browser.cjs scenarios, the ones every push goes through. With --all it adds
// the longer ones: recorded flights, transfers between two addresses, rare failures. That takes about half an hour.
// Starts its own servers with a throwaway account database and with the paid helper off.
// The flight to the Moon and back needs a graphics card: see space-expedition-browser.cjs.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const all = process.argv.includes('--all'), asked = process.argv.slice(2).filter(x => x !== '--all');
// These need more than a browser. They are named at the end and never counted as passed.
const elsewhere = {
  ...(!process.env.BAGYT_OLD_WEB_APP && { 'web-offline-upgrade-a10': 'BAGYT_OLD_WEB_APP=.cache/<прежняя сборка>/app, новую берёт из этого прогона' }),
  'spatial-transfer-return-a4': 'после tests/spatial-native-a4.sh, с проектом из десктопа',
  'web-project-quota-a10': 'bash tests/web-physical-capacity-a10.sh',
  'reading-local-recovery-qa': 'bash tests/reading-physical-capacity-a10.sh',
};
const scripts = readdirSync(import.meta.dirname).filter(f => f.endsWith('.cjs')).map(f => ({ f, source: readFileSync(join(import.meta.dirname, f), 'utf8') }));
const helpers = new Set(scripts.flatMap(s => [...s.source.matchAll(/require\('\.\/([\w-]+\.cjs)'\)/g)].map(m => m[1])));
const files = scripts.filter(({ f }) => f.endsWith('-browser.cjs') || all && !helpers.has(f)).map(({ f, source }) => ({
  name: f.replace(/(-browser)?\.cjs$/, ''), file: join(import.meta.dirname, f), inApp: source.includes('/app/'), split: source.includes('BAGYT_DEMO_SITE_URL'),
  flights: source.includes('BAGYT_LUNAR_PROJECT') && !f.endsWith('-browser.cjs'), unit: /require\(['"]node:test['"]\)/.test(source),
}));
const chosen = files.filter(t => (!asked.length || asked.includes(t.name)) && !Object.hasOwn(elsewhere, t.name)), left = files.filter(t => (!asked.length || asked.includes(t.name)) && Object.hasOwn(elsewhere, t.name));
const freePort = () => new Promise(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const temp = mkdtempSync(join(tmpdir(), 'bagyt-browser-')), out = join(root, '.cache', 'browser-tests'), servers = [], failed = [];
mkdirSync(out, { recursive: true });

async function serve(mode, sitePort, name = mode) {
  const port = await freePort();
  const child = spawn(process.execPath, ['scripts/launch.mjs', mode, '--port', String(port), ...(sitePort ? ['--site-port', String(sitePort)] : []), '--no-open'], { cwd: root, detached: true, env: { ...process.env, OPENAI_API_KEY: 'off', BAGYT_DATA: join(temp, name + '.sqlite') } });
  servers.push(child);
  await new Promise((done, fail) => {
    let log = ''; const read = chunk => { log += chunk; if (log.includes('Web: http')) done(); };
    child.stdout.on('data', read); child.stderr.on('data', read); child.once('exit', () => fail(new Error(log.slice(-2000))));
  });
  return `http://127.0.0.1:${port}/`;
}
// A shared machine without a graphics card draws a 3D scene several times slower than a laptop.
function script(args, env, timeout = 420000) {
  return new Promise(done => {
    let log = '';
    const child = spawn(process.execPath, args, { cwd: root, timeout, env: { ...process.env, ...env } });
    child.stdout.on('data', c => { log += c; }); child.stderr.on('data', c => { log += c; });
    child.once('close', code => done({ ok: code === 0, log }));
  });
}
/** Real flights for the scenarios that open a finished recording: simulated once, then replayed by the application. */
async function recordFlights(web) {
  const lunar = join(temp, 'lunar'), earth = join(temp, 'earth'); mkdirSync(earth);
  for (const result of [await script(['tests/space-lunar-expedition.mjs', '--export-dir', lunar], {}, 420000),
    await script(['tests/space-browser.cjs', '--guided'], { BAGYT_URL: web, BAGYT_SPACE_SHOTS: earth, BAGYT_SPACE_RECORDINGS: earth })]) if (!result.ok) throw new Error('Полёты не записаны: ' + result.log.slice(-1200));
  return { BAGYT_LUNAR_PROJECT: join(lunar, 'surface.json'), BAGYT_LUNAR_PROJECTS: lunar, BAGYT_SPACE_RECORDINGS: earth };
}
function run(test, web, unified, split, extra) {
  const url = test.split ? split.web : test.inApp ? unified + 'app/' : web, evidence = join(out, test.name);
  mkdirSync(evidence, { recursive: true });
  return script([...(test.unit ? ['--test'] : []), test.file], { BAGYT_URL: url, BAGYT_WEB_URL: url, BAGYT_SITE: unified.slice(0, -1), BAGYT_EVIDENCE: evidence, ...(test.split && { BAGYT_DEMO_SITE_URL: split.site }),
    ...(!test.file.endsWith('-browser.cjs') && extra(test, web, unified, evidence)) });
}
try {
  const web = await serve('web'), unified = await serve('unified'), hands = Math.max(1, Math.min(4, availableParallelism() >> 1)), queue = [];
  // Neighbours by name are alike and equally heavy: they are spread over the run, not started together.
  for (let from = 0, step = Math.ceil(chosen.length / hands); from < step; from++) for (let i = from; i < chosen.length; i += step) queue.push(chosen[i]);
  // One scenario walks from the Site on its own address to the application.
  const sitePort = chosen.some(t => t.split) && await freePort();
  const split = sitePort && { web: await serve('demo', sitePort), site: `http://127.0.0.1:${sitePort}/` };
  const second = chosen.some(t => t.name === 'local-origin-a9') && await serve('unified', undefined, 'second');
  const flights = chosen.some(t => t.flights) && await recordFlights(web);
  const build = url => join(root, '.cache', 'launch', (url === web ? 'web-' : 'unified-') + new URL(url).port);
  const extra = (test, web, unified, evidence) => ({ BAGYT_SITE_ORIGIN: unified, BAGYT_INT_URL: unified + 'app/', BAGYT_LOGIC_URL: unified + 'app/', BAGYT_LOGIC_STUDIO_URL: unified + 'app/',
    BAGYT_PROD_DIR: build(web), BAGYT_NEW_WEB_APP: join(build(unified), 'app'), BAGYT_PROD_APP: join(build(unified), 'app'), BAGYT_SPACE_SHOTS: evidence, BAGYT_INT_STUDIO_EVIDENCE: evidence, BAGYT_LOGIC_EVIDENCE: evidence, BAGYT_LOGIC_STUDIO_EVIDENCE: evidence,
    ...(second && { BAGYT_ORIGIN_FROM: second + 'app/', BAGYT_ORIGIN_TARGET: unified + 'app/' }), ...(test.flights && flights) });
  await Promise.all(Array.from({ length: hands }, async () => {
    for (let test; (test = queue.shift());) {
      let result = await run(test, web, unified, split, extra), again = false, first = '';
      // One retry tells a slow machine from a broken scenario; the retry is always reported.
      if (!result.ok) { again = true; first = result.log.slice(-900); result = await run(test, web, unified, split, extra); }
      console.log(`${result.ok ? '✔' : '✖'} ${test.name}${again && result.ok ? ' (со второго раза)' : ''}`);
      if (again && result.ok) console.log(first.trim().replace(/^/gm, '    '));
      if (!result.ok) { failed.push(test.name); console.log(result.log.slice(-1800)); }
    }
  }));
  console.log(`Прошли ${chosen.length - failed.length} из ${chosen.length}.`);
  for (const test of left) console.log(`Не запускался: ${test.name} (${elsewhere[test.name]})`);
  if (failed.length || !chosen.length) process.exitCode = 1;
} finally {
  for (const child of servers) try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Already gone. */ }
  rmSync(temp, { recursive: true, force: true });
}
