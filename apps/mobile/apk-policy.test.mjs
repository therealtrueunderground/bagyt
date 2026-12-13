import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { policies, secureTemplate } from './android-privacy.mjs'
import { sdk, aapt, checkPackagedPrivacy, checkElf, nativeInventory, checkApkDigest, checkReleaseDex, requireUnsigned } from './apk-policy.mjs'

test('Known bad bytes remain denied with a matching expected digest', () => {
  const bad = 'ccde889f9f201d1577c065654d6e42ae6573022e32f6052b26894fdb38c4c521'
  assert.throws(() => checkApkDigest(bad, bad), /Blocked legacy/)
  assert.throws(() => checkApkDigest('b'.repeat(64), 'a'.repeat(64)), /differs/)
  assert.throws(() => checkApkDigest('a'.repeat(64), 'aaaa'), /full expected/)
  checkApkDigest('a'.repeat(64), 'a'.repeat(64))
})

// Build only temporary linked resources; never a signed or runnable application.
function link(t, alter = {}) {
  const dir = fileURLToPath(new URL('./.cache/', import.meta.url))
  mkdirSync(dir, { recursive: true })
  const tmp = mkdtempSync(join(dir, 'aapt2-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const source = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="kz.bagyt.mobile">' +
    '<application android:allowBackup="true" android:usesCleartextTraffic="false">' +
    '<activity android:name="kz.bagyt.mobile.MainActivity" android:windowSoftInputMode="adjustResize" />' +
    '<provider android:name="androidx.core.content.FileProvider" android:authorities="kz.bagyt.mobile.fileprovider" android:exported="false" android:grantUriPermissions="true">' +
    '<meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/file_paths" /></provider>' +
    '</application></manifest>'
  const manifest = secureTemplate(source)
  writeFileSync(join(tmp, 'AndroidManifest.xml'), alter.manifest?.(manifest) ?? manifest)
  mkdirSync(join(tmp, 'res/xml'), { recursive: true })
  for (const [name, rules] of Object.entries(policies)) {
    writeFileSync(join(tmp, 'res/xml', name), alter[name]?.(rules) ?? rules)
  }
  if (alter.qualifier) {
    mkdirSync(join(tmp, 'res/xml-v33'))
    writeFileSync(join(tmp, 'res/xml-v33/bagyt_backup.xml'), '<full-backup-content />')
  }
  const resources = join(tmp, 'values.zip')
  const archive = join(tmp, 'policy.ap_')
  aapt('compile', '--dir', join(tmp, 'res'), '-o', resources)
  aapt('link', '-o', archive, '--manifest', join(tmp, 'AndroidManifest.xml'),
    '-I', join(sdk, 'platforms/android-36/android.jar'), resources)
  return archive
}

test('AAPT2: linked legacy and modern rules match policy', t => {
  const apk = link(t)
  checkPackagedPrivacy(apk)
  checkPackagedPrivacy(apk, { release: true })
})

test('AAPT2: release candidate rejects debug/test builds and swapped FileProvider policy', t => {
  for (const flag of ['debuggable', 'testOnly']) {
    const archive = link(t, { manifest: xml => xml.replace('<application', '<application android:' + flag + '="true"') })
    assert.throws(() => checkPackagedPrivacy(archive, { release: true }), new RegExp(flag))
  }
  const swapped = link(t, { manifest: xml => xml.replace('@xml/file_paths', '@xml/bagyt_backup') })
  assert.throws(() => checkPackagedPrivacy(swapped, { release: true }), /Wrong rule resource: file_paths/)
})

test('Release DEX requires an R8 release marker, not debug or plain D8', () => {
  const dex = (compiler, mode) => Buffer.from('dex\n039\x00~~' + compiler +
    JSON.stringify({ backend: 'dex', 'compilation-mode': mode }) + '\x00')
  checkReleaseDex(dex('R8', 'release'))
  assert.throws(() => checkReleaseDex(dex('R8', 'debug')), /release mode/)
  assert.throws(() => checkReleaseDex(dex('D8', 'release')), /Missing R8 marker/)
})

test('Unsigned ARM64 inspection never treats a signed, broken or unverifiable APK as unsigned', () => {
  const stderr = 'DOES NOT VERIFY\nERROR: Missing META-INF/MANIFEST.MF\n'
  requireUnsigned({ status: 1, stderr })
  requireUnsigned({ status: 1, stderr: 'Picked up JAVA_TOOL_OPTIONS: -Xmx48m\n' + stderr })
  for (const result of [
    { status: 0, stderr: '' }, { status: null, error: new Error('ENOENT') },
    { status: 1, stderr: 'Could not initialize VM' },
    { status: 1, stderr: 'DOES NOT VERIFY\nERROR: Digest mismatch' },
    { status: 1, stderr: stderr + 'ERROR: Invalid signer' },
  ]) assert.throws(() => requireUnsigned(result))
})

test('AAPT2: reject dev server LAN permission or cleartext in packaged manifest', t => {
  const lan = link(t, { manifest: xml => xml.replace('<application',
    '<uses-permission android:name="android.permission.ACCESS_LOCAL_NETWORK" /><application') })
  assert.throws(() => checkPackagedPrivacy(lan), /local network/)
  const http = link(t, { manifest: xml => xml.replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true"') })
  assert.throws(() => checkPackagedPrivacy(http), /Cleartext/)
})

test('AAPT2: require IME resizing on the main activity, not on an unrelated one', t => {
  const wrong = link(t, { manifest: xml => xml.replace('adjustResize', 'adjustPan')
    .replace('</application>', '<activity android:name=".Other" android:windowSoftInputMode="adjustResize" /></application>') })
  assert.throws(() => checkPackagedPrivacy(wrong), /adjustResize/)
  const missing = link(t, { manifest: xml => xml.replace(' android:windowSoftInputMode="adjustResize"', '') })
  assert.throws(() => checkPackagedPrivacy(missing), /adjustResize/)
})

test('AAPT2: reject Auto Backup enabled after template generation', t => {
  const archive = link(t, { manifest: xml => xml.replace('allowBackup="false"', 'allowBackup="true"') })
  assert.throws(() => checkPackagedPrivacy(archive), /Auto Backup must be disabled/)
})

test('AAPT2: reject swapped resource despite both rules being packaged', t => {
  const archive = link(t, { manifest: xml => xml.replace('@xml/bagyt_extraction', '@xml/bagyt_backup') })
  assert.throws(() => checkPackagedPrivacy(archive), /Wrong rule resource: bagyt_extraction/)
})

test('AAPT2: reject missing database exclusion for device transfer only', t => {
  const archive = link(t, {
    'bagyt_extraction.xml': xml => xml.replace(/(<device-transfer>[\s\S]*?)<exclude domain="database" path="\."\/>/, '$1'),
  })
  assert.throws(() => checkPackagedPrivacy(archive), /Compiled policy mismatch: bagyt_extraction/)
})

test('AAPT2: reject additional API-specific policy override', t => {
  assert.throws(() => checkPackagedPrivacy(link(t, { qualifier: true })), /Unexpected alternative rule/)
})

test('AAPT2: reject broad FileProvider paths from an unmodified template', t => {
  const archive = link(t, { 'file_paths.xml': xml => xml.replace('Pictures/', '.') })
  assert.throws(() => checkPackagedPrivacy(archive), /FileProvider/)
})

test('CLI: an unsigned resource archive is not a verified APK', t => {
  const tool = fileURLToPath(new URL('./apk-policy.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [tool, link(t)], { encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /DOES NOT VERIFY|No.*signature|Missing META-INF|No.*signer/i)
})

test('A single-target APK needs exactly one BAĞYT library for the requested ABI', () => {
  const arm = 'lib/arm64-v8a/libbagyt_mobile_lib.so'
  const x64 = 'lib/x86_64/libbagyt_mobile_lib.so'
  assert.deepEqual(nativeInventory(['AndroidManifest.xml', arm], 'aarch64'), [arm])
  assert.deepEqual(nativeInventory([x64], 'x86_64'), [x64])
  for (const entries of [[], [x64], [arm, arm], [arm, x64], [arm, 'lib/arm64-v8a/../libfoo.so']]) {
    assert.throws(() => nativeInventory(entries, 'aarch64'))
  }
})

test('LLVM output: ABI and every segment must match a 16 KiB page', () => {
  const header = 'Class: ELF64\nType: DYN (Shared object file)\nMachine: AArch64\n'
  const first = '  LOAD 0x000000 0x000000 0x000000 0x100 0x100 R E 0x4000\n'
  const second = '  LOAD 0x15ac58 0x162c58 0x162c58 0x238 0x7df0 RW 0x4000\n'
  checkElf(header + first + second, 'aarch64')
  assert.throws(() => checkElf(header, 'aarch64'), /No ELF/)
  assert.throws(() => checkElf(header + first, 'x86_64'), /machine/)
  assert.throws(() => checkElf(header + first + second.replace('0x4000', '0x1000'), 'aarch64'), /alignment/)
  assert.throws(() => checkElf(header + first + second.replace('0x15ac58', '0x15ac59'), 'aarch64'), /offset/)
})
