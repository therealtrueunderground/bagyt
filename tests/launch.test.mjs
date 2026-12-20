import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '..');
function launch(args, override = {}) {
  const env = { ...process.env };
  delete env.BAGYT_DESKTOP;
  delete env.BAGYT_DESKTOP_SHA256;
  const run = spawnSync(process.execPath, ['scripts/launch.mjs', ...args], {
    cwd: root, env: { ...env, ...override }, encoding: 'utf8', timeout: 5000,
  });
  assert.ifError(run.error);
  assert.equal(run.signal, null);
  return run;
}

test('launcher describes the shared entry without compiling; no public host or ambiguous modes', () => {
  const help = launch(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /both\|web\|desktop\|demo\|unified/);
  for (const args of [['other'], ['web', 'desktop'], ['--host', '0.0.0.0'], ['desktop', '--port', '4181'],
    ['--port', '443'], ['--port', '65536'], ['--port', '4179.1'], ['demo','--site-port','4179'],
    ['web','--site-port','4180'], ['unified','--port','4179'],
    ['unified','--port','4180'], ['unified','--site-port','4182'], ['demo','--site-port','http://localhost']]) {
    assert.notEqual(launch(args).status, 0, args.join(' '));
  }
});

test('an explicit Desktop must be pinned; a mismatched file never launches', () => {
  const env = { BAGYT_DESKTOP: 'package.json' };
  assert.match(launch(['desktop'], env).stderr, /BAGYT_DESKTOP_SHA256/);
  const mismatch = launch(['desktop'], { ...env, BAGYT_DESKTOP_SHA256: '0'.repeat(64) });
  assert.notEqual(mismatch.status, 0);
  assert.match(mismatch.stderr, /SHA-256 не совпал/);
});

test('occupied loopback origin fails before builds and leaves its owner alone', async t => {
  const owner = createServer();
  t.after(() => owner.close());
  owner.listen(0, '127.0.0.1');
  await once(owner, 'listening');
  const port = String(owner.address().port);
  const run = launch(['--', 'web', '--no-open', '--port', port]);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /EADDRINUSE/);
  assert.match(run.stderr, new RegExp('127\\.0\\.0\\.1:' + port));
  assert.equal(owner.listening, true);
});

test('an occupied demo Site port leaves its owner and releases the reserved Web port', async t => {
  const owner = createServer();
  t.after(() => owner.close());
  owner.listen(0, '127.0.0.1');
  await once(owner, 'listening');
  const free = createServer();
  free.listen(0, '127.0.0.1');
  await once(free, 'listening');
  const other = String(free.address().port);
  await new Promise(done => free.close(done));
  const port = String(owner.address().port);
  const run = launch(['demo','--no-open','--port',other,'--site-port',port]);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, new RegExp('EADDRINUSE.*127\\.0\\.0\\.1:' + port,'s'));
  assert.equal(owner.listening, true);
  const bound = createServer();
  t.after(() => bound.close());
  bound.listen(Number(other),'127.0.0.1');
  await once(bound,'listening');
});


test('occupied unified origin refuses fallback and preserves the exact owner address', async t => {
  const owner = createServer();
  t.after(() => owner.close());
  owner.listen(0, '127.0.0.1');
  await once(owner, 'listening');
  const port = String(owner.address().port);
  const run = launch(['unified','--no-open','--port',port]);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /EADDRINUSE/);
  assert(run.stderr.includes('http://127.0.0.1:'+port+'/app/'));
  assert.match(run.stderr, /Адрес не заменён, хранилище не изменено/);
  assert.match(run.stderr, /Для изолированной QA-проверки задайте другой порт явно/);
  assert.equal(owner.listening, true);
});
