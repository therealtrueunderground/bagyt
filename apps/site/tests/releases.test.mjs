import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveConfig } from 'vite'
import { checkPublicDirectory, siteReleaseGate } from '../release-check.mjs'
import { published } from '../src/published.ts'
import { address, fileName, isPackage, kinds, notes, packages, packagesFor, repository, size, systemFrom } from '../src/releases.ts'

const sample = (kind = 'exe', version = '1.2.3') => ({ kind, version, date: '2025-03-04', file: fileName(kind, version), bytes: 9_400_000, sha256: 'a'.repeat(64) })

test('every published package is complete, unique and leads to its own file in our releases', () => {
  assert.equal(packages.length, published.length, 'a published row was dropped as malformed')
  assert.equal(new Set(packages.map(item => item.kind)).size, packages.length)
  assert.ok(new Set(packages.map(item => item.version)).size <= 1, 'one version at a time')
  for (const item of packages) {
    const url = new URL(address(item))
    assert.equal(url.origin + url.pathname, `${repository}/releases/download/v${item.version}/${item.file}`)
    assert.equal(url.search + url.hash, '')
  }
})

test('a row with a foreign name, address, date or sum never becomes a link', () => {
  for (const kind of kinds) assert.ok(isPackage(sample(kind)), kind)
  assert.equal(fileName('apk', '1.0.0'), 'bagyt-1.0.0-android.apk')
  assert.equal(notes('1.0.0'), repository + '/releases/tag/v1.0.0')
  for (const patch of [{ version: '1.2.3-debug' }, { version: '1.2.4' }, { date: '2025-02-29' }, { date: 'today' }, { kind: 'dmg' }, { sha256: 'short' }, { sha256: 'A'.repeat(64) }, { bytes: 0 }, { bytes: 2.5e8 + .5 },
    { bytes: 512 * 1024 ** 2 }, { file: '../../file.exe' }, { file: 'bagyt-1.2.3-android.apk' }, { url: 'https://example.invalid/' }]) assert.equal(isPackage({ ...sample(), ...patch }), false, JSON.stringify(patch))
  for (const value of [null, undefined, [], 'exe', {}]) assert.equal(isPackage(value), false)
  assert.deepEqual(packagesFor(undefined), []); assert.deepEqual(packagesFor('ios'), [])
  assert.equal(size(9_400_000), '9 МБ'); assert.equal(size(120_000), '1 МБ')
})

test('the device in hand is recognised, an unknown one gets no guess', () => {
  const agents = {
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', android: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36',
    ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1', macos: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.2 Safari/605.1.15',
    linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36', chromeos: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36',
  }
  for (const [system, agent] of Object.entries(agents)) assert.equal(systemFrom(agent), system)
  assert.equal(systemFrom(agents.macos, 5), 'ios', 'an iPad introduces itself as a Mac')
  assert.equal(systemFrom('Mozilla/5.0 (Windows Phone 10.0; Android 6.0.1)'), undefined); assert.equal(systemFrom('something else'), undefined)
})

test('packages never travel inside the site: not in its folder, not in the build, not through the dev server', async t => {
  const folder = mkdtempSync(join(realpathSync(tmpdir()), 'bagyt-site-')); t.after(() => rmSync(folder, { recursive: true, force: true }))
  mkdirSync(join(folder, 'pictures')); writeFileSync(join(folder, 'pictures', 'a.webp'), ''); checkPublicDirectory(folder)
  writeFileSync(join(folder, 'pictures', 'bagyt.APK'), ''); assert.throws(() => checkPublicDirectory(folder), /Native artifacts/); rmSync(join(folder, 'pictures', 'bagyt.APK'))
  symlinkSync('/etc', join(folder, 'link')); assert.throws(() => checkPublicDirectory(folder), /Symlinks/)
  assert.throws(() => siteReleaseGate().generateBundle({}, { 'assets/local.TAR.gz': {} }), /Native artifacts/)
  const root = fileURLToPath(new URL('..', import.meta.url)), config = await resolveConfig({ root, configLoader: 'runner', logLevel: 'warn' }, 'serve')
  for (const name of ['../mobile/debug.apk', '../desktop/build.DEB', '../../.cache/site-releases/proof.json', '../../.cache/local.tar.zst', '../../.env.private', '../../.git/config']) assert.equal(config.fsDenyGlob(join(root, name)), true, name)
  assert.equal(config.fsDenyGlob(join(root, 'src/downloads.tsx')), false)
})
