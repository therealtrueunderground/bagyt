import { execFileSync, spawnSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), 'Android/Sdk')
const tools = join(sdk, 'build-tools/36.0.0')
export const aapt = (...args) => execFileSync(join(tools, 'aapt2'), args, { encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })

const blockedApk = 'ccde889f9f201d1577c065654d6e42ae6573022e32f6052b26894fdb38c4c521'
export function checkApkDigest(actual, expected) {
  assert.match(actual, /^[0-9a-f]{64}$/, 'Expected a full SHA-256')
  assert.notEqual(actual, blockedApk, 'Blocked legacy BAĞYT APK (local network permission)')
  if (expected !== undefined) {
    assert.match(expected, /^[0-9a-f]{64}$/, 'Give the full expected APK SHA-256')
    assert.equal(actual, expected, 'APK SHA-256 differs from the requested build')
  }
}

async function sha256(file) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) hash.update(bytes)
  return hash.digest('hex')
}

// Compare the compiled structure, not XML comments or substrings in the template.
// The dump format is pinned to Build Tools 36. Unexpected output closes the gate.
function decode(dump) {
  return dump.trimEnd().split('\n').map(line =>
    line.replace(/ \(line=\d+\)$/, '').replace(/ \(Raw: ".*"\)$/, ''))
}

function exclusions(indent) {
  const domains = ['root', 'file', 'database', 'sharedpref', 'external',
    'device_root', 'device_file', 'device_database', 'device_sharedpref']
  return domains.flatMap(domain => ['E: exclude', '  A: domain="' + domain + '"', '  A: path="."'])
    .map(line => ' '.repeat(indent) + line)
}

export function checkPackagedPrivacy(archive, { release = false } = {}) {
  const xml = file => decode(aapt('dump', 'xmltree', archive, '--file', file))
  const manifest = xml('AndroidManifest.xml')
  assert.ok(manifest.some(l => l.trim() === 'A: package="kz.bagyt.mobile"'), 'Unexpected package')
  assert.ok(!manifest.some(l => l.includes('"android.permission.ACCESS_LOCAL_NETWORK"')),
    'Packaged client must not request local network access')
  const attributes = element => manifest.flatMap((node, i) => {
    if (node.trim() !== 'E: ' + element) return []
    const values = {}
    for (const line of manifest.slice(i + 1)) {
      if (!line.trim().startsWith('A: ')) break
      const attr = line.trim().match(/^A: http:\/\/schemas\.android\.com\/apk\/res\/android:(\w+)\(0x\w+\)=(.+)$/)
      if (attr) values[attr[1]] = attr[2]
    }
    return [values]
  })
  const apps = attributes('application')
  assert.equal(apps.length, 1, 'Expected one application')
  const [attrs] = apps
  if (release) {
    for (const flag of ['debuggable', 'testOnly']) {
      assert.ok(attrs[flag] === undefined || attrs[flag] === 'false', 'Release must not be ' + flag)
    }
  }
  const main = attributes('activity').filter(a => a.name === '"kz.bagyt.mobile.MainActivity"')
  assert.equal(main.length, 1, 'Expected one BAĞYT main activity')
  // SOFT_INPUT_ADJUST_RESIZE = 0x10. The linked host must request IME insets;
  // only the live AVD/device check can establish actual navigation hit areas.
  assert.equal(Number(main[0].windowSoftInputMode), 0x10, 'MainActivity must request adjustResize')
  assert.equal(attrs.allowBackup, 'false', 'Auto Backup must be disabled')
  assert.equal(attrs.usesCleartextTraffic, 'false', 'Cleartext traffic must be disabled')
  assert.equal(attrs.backupAgent, undefined, 'Unexpected backup agent')
  const table = aapt('dump', 'resources', archive).split('\n')
  function readRule(ref, name) {
    assert.match(ref || '', /^@0x[0-9a-f]{8}$/, 'Missing rule reference: ' + name)
    const id = table.findIndex(l => l.trim() === 'resource ' + ref.slice(1) + ' xml/' + name)
    assert.notEqual(id, -1, 'Wrong rule resource: ' + name)
    // R8 can shorten the file path. Resolve the manifest reference through
    // the resource table and always compare the full compiled rule below.
    const path = table[id + 1]?.trim().match(/^\(\) \(file\) (res\/(?:xml\/)?[\w.$-]+\.xml) type=XML$/)?.[1]
    assert.ok(path, 'Missing XML file: ' + name)
    if (!release) assert.equal(path, 'res/xml/' + name + '.xml')
    assert.doesNotMatch(table[id + 2] || '', /^\s+\(/, 'Unexpected alternative rule: ' + name)
    return xml(path)
  }
  function checkRule(ref, name, expected) {
    assert.deepEqual(readRule(ref, name), expected, 'Compiled policy mismatch: ' + name)
  }
  checkRule(attrs.fullBackupContent, 'bagyt_backup', ['E: full-backup-content', ...exclusions(4)])
  checkRule(attrs.dataExtractionRules, 'bagyt_extraction', [
    'E: data-extraction-rules', '    E: cloud-backup', ...exclusions(8), '    E: device-transfer', ...exclusions(8),
  ])
  const metadata = attributes('meta-data').filter(item => item.name === '"android.support.FILE_PROVIDER_PATHS"')
  assert.equal(metadata.length, 1, 'Expected one FileProvider paths reference')
  const provider = readRule(metadata[0].resource, 'file_paths').map(line => line.trimStart()).filter(line => !line.startsWith('N: '))
  assert.deepEqual(provider, ['E: paths', 'E: external-files-path',
    'A: name="bagyt_pictures"', 'A: path="Pictures/"'], 'Unexpected FileProvider paths')
}

// Check the actual archive, not its filename or an adjacent Cargo build.
export function nativeInventory(entries, target) {
  assert.ok(target === 'aarch64' || target === 'x86_64', 'Expected aarch64 or x86_64')
  const abi = target === 'aarch64' ? 'arm64-v8a' : target
  const libs = entries.filter(line => line.startsWith('lib/') && line.endsWith('.so'))
  assert.equal(libs.length, new Set(libs).size, 'Duplicate native archive entry')
  assert.ok(libs.includes('lib/' + abi + '/libbagyt_mobile_lib.so'), 'Missing BAĞYT library for ' + abi)
  for (const name of libs) {
    assert.match(name, /^lib\/(arm64-v8a|x86_64)\/lib[\w.+-]+\.so$/)
    assert.equal(name.split('/')[1], abi, 'Unexpected second ABI in single-target APK')
  }
  return libs
}

export function checkElf(dump, target) {
  assert.ok(target === 'aarch64' || target === 'x86_64')
  assert.match(dump, /^\s*Class:\s+ELF64\s*$/m)
  assert.match(dump, /^\s*Type:\s+DYN\b/m)
  const machine = dump.match(/^\s*Machine:\s+(.+)$/m)?.[1].trim()
  assert.equal(machine, target === 'aarch64' ? 'AArch64' : 'Advanced Micro Devices X86-64', 'Wrong ELF machine')
  const loads = dump.split('\n').filter(line => /^\s*LOAD\s/.test(line))
  assert.ok(loads.length > 0, 'No ELF load segments')
  for (const line of loads) {
    const fields = line.trim().split(/\s+/)
    const alignment = Number(fields.at(-1))
    assert.ok(Number.isSafeInteger(alignment) && alignment >= 16384, 'ELF alignment below 16 KiB')
    assert.equal(Number(fields[1]) % 16384, Number(fields[2]) % 16384, 'ELF page offset mismatch')
  }
}

// Check the actual primary DEX too: a stale mapping.txt next to the APK is
// not evidence that the code in this package passed through release R8.
export function checkReleaseDex(bytes) {
  assert.match(bytes.subarray(0, 8).toString('latin1'), /^dex\n\d{3}\x00$/)
  const marker = bytes.toString('latin1').match(/~~R8(\{[^\x00]{1,8192}\})\x00/)?.[1]
  assert.ok(marker, 'Missing R8 marker in primary DEX')
  const info = JSON.parse(marker)
  assert.equal(info.backend, 'dex', 'Unexpected R8 backend')
  assert.equal(info['compilation-mode'], 'release', 'R8 was not in release mode')
}

// A verifier startup error or an invalid signature is NOT proof of an unsigned
// release. Only recognize the explicit no-signature result from Build Tools 36.
export function requireUnsigned(result) {
  assert.ifError(result.error)
  assert.equal(result.status, 1, 'Expected an unsigned APK, not a signed package or verifier failure')
  const diagnostic = result.stderr.trim().replace(/^Picked up JAVA_TOOL_OPTIONS:[^\n]*\n/, '')
  assert.match(diagnostic, /^DOES NOT VERIFY\r?\nERROR: Missing META-INF\/MANIFEST\.MF$/,
    'Could not establish missing signature: ' + result.stderr)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const kind = process.argv.length === 6 && process.argv[3] === 'aarch64' ? process.argv[5] : ''
  const unsigned = kind === '--unsigned-release', signedRelease = kind === '--signed-release'
  if (process.argv.length < 3 || (process.argv.length > 5 && !unsigned && !signedRelease)) {
    throw new Error('Usage: node apk-policy.mjs path/to/mobile.apk [aarch64|x86_64 [expected SHA-256 [--unsigned-release | --signed-release (aarch64 only)]]]')
  }
  const apk = resolve(process.argv[2])
  const digest = await sha256(apk)
  checkApkDigest(digest, process.argv[4])
  if (unsigned) {
    requireUnsigned(spawnSync(join(tools, 'apksigner'), ['verify', apk], { encoding: 'utf8' }))
  } else {
    execFileSync(join(tools, 'apksigner'), ['verify', apk], { stdio: 'inherit' })
  }
  const release = unsigned || signedRelease
  if (release) checkReleaseDex(execFileSync('unzip', ['-p', apk, 'classes.dex'], { maxBuffer: 32 * 1024 ** 2 }))
  checkPackagedPrivacy(apk, { release })
  if (process.argv[3]) {
    const target = process.argv[3]
    assert.ok(process.env.NDK_HOME, 'Set NDK_HOME for the ELF check')
    const reader = join(process.env.NDK_HOME, 'toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf')
    const entries = execFileSync('unzip', ['-Z1', apk], { encoding: 'utf8' }).split('\n')
    for (const name of nativeInventory(entries, target)) {
      const bytes = execFileSync('unzip', ['-p', apk, name], { maxBuffer: 96 * 1024 ** 2 })
      checkElf(execFileSync(reader, ['-W', '-h', '-l', '-'], { input: bytes, encoding: 'utf8' }), target)
    }
    execFileSync(join(tools, 'zipalign'), ['-c', '-P', '16', '4', apk])
    console.log(target + ': native BAĞYT library, ELF machine, LOAD and ZIP alignment checked.')
  }
  checkApkDigest(await sha256(apk), digest)
  const mode = process.argv[4] ? 'Inspected the specified APK digest.' : 'Inspection only: no independently specified digest.'
  if (unsigned) {
    console.log('SHA-256 ' + digest + ': UNSIGNED ARM64 release candidate, static checks only. Not installable; not signed, launched or published.')
  } else {
    console.log('SHA-256 ' + digest + ': signature and packaged backup rules verified. ' + mode + ' Signer identity, install and runtime NOT verified.')
  }
}
