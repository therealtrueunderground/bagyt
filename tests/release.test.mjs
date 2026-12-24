import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { missing } from '../scripts/licenses.mjs'
import { describe } from '../scripts/release.mjs'

const root = new URL('../', import.meta.url), read = path => readFileSync(new URL(path, root), 'utf8')
const fake = (start, size = 200_000) => Buffer.concat([Buffer.from(start, 'latin1'), Buffer.alloc(size)])

test('a package is recognised by its bytes, not by its name', () => {
  const good = { exe: fake('MZ'), apk: fake('PK\x03\x04'), deb: fake('!<arch>\n'), appimage: fake('\x7fELF\x02\x01\x01\0AI\x02') }
  for (const [kind, bytes] of Object.entries(good)) {
    const item = describe(kind, '1.0.0', bytes, '2026-12-23'); assert.equal(item.bytes, bytes.length); assert.match(item.sha256, /^[0-9a-f]{64}$/)
    for (const [other, wrong] of Object.entries(good)) if (other !== kind) assert.throws(() => describe(kind, '1.0.0', wrong, '2026-12-23'), /Not a real package/)
  }
  assert.throws(() => describe('exe', '1.0.0', fake('MZ', 10), '2026-12-23'), /would not accept/)
  assert.throws(() => describe('exe', '1.0', good.exe, '2026-12-23'), /would not accept/)
})

test('every application of one release carries the same version', () => {
  const { version } = JSON.parse(read('package.json'))
  for (const path of ['apps/web/package.json', 'apps/site/package.json', 'apps/desktop/package.json', 'apps/mobile/package.json', 'apps/desktop/src-tauri/tauri.conf.json', 'apps/mobile/src-tauri/tauri.conf.json']) assert.equal(JSON.parse(read(path)).version, version, path)
  assert.match(read('Cargo.toml'), new RegExp(`^version = "${version.replaceAll('.', '\\.')}"$`, 'm'))
})

test('workflow files hold plain commands and publish only what has passed the check', () => {
  for (const name of ['check', 'installers', 'pages']) assert.doesNotMatch(read(`.github/workflows/${name}.yml`), /SUDO_ASKPASS|\$__/, name)
  assert.match(read('.github/workflows/pages.yml'), /workflow_run\.conclusion == 'success'/)
})

test('the licence of every library travels inside the application', () => {
  assert.deepEqual(missing(), [], 'run node scripts/licenses.mjs')
  const text = read('ui/licenses.txt')
  for (const words of ['SIL Open Font License', 'Solar System Scope', 'Courtesy NASA/JPL-Caltech', 'kalpaktravel', 'Mozilla Public License']) assert.ok(text.includes(words), words)
  const locked = [...read('Cargo.lock').matchAll(/name = "(tauri|rusqlite|wry)"\nversion = "([^"]+)"/g)]; assert.equal(locked.length, 3)
  for (const [, name, version] of locked) assert.ok(text.includes(`${name} ${version} ·`), name)
})
