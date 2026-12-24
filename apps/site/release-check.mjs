// Packages are published in GitHub Releases and only listed on the site. This plugin keeps the files
// themselves, keys and local evidence out of the site: neither built in nor served by the dev server.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const packages = ['aab', 'apk', 'deb', 'rpm', 'appimage', 'ipa', 'dmg', 'pkg', 'exe', 'msi', 'msix', 'zip', '7z', 'tar', 'tgz', 'tar.xz', 'tar.gz', 'tar.zst', 'tar.bz2']
const isPackage = name => packages.some(suffix => name.toLowerCase().endsWith('.' + suffix))

export function checkPublicDirectory(root) {
  for (const child of readdirSync(root, { withFileTypes: true })) {
    assert(!child.isSymbolicLink(), 'Symlinks are not allowed in Site public assets')
    assert(!/^(?:downloads|releases)$/i.test(child.name) && !isPackage(child.name), 'Native artifacts are not public Site assets')
    if (child.isDirectory()) checkPublicDirectory(join(root, child.name))
  }
}

export function siteReleaseGate() {
  return {
    name: 'bagyt-site-release-gate',
    config() {
      checkPublicDirectory(join(here, 'public'))
      // Must precede Vite's fsDenyGlob compilation. Preserve the Vite defaults.
      return { server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.cache/site-releases/**', '**/*.{' + packages.join(',') + '}'] } } }
    },
    configResolved(config) {
      assert(config.server.fs.strict && config.fsDenyGlob(join(here, '../../.cache/site-releases/proof.json')), 'Private release directory must not be served')
      assert(config.fsDenyGlob(join(here, '../mobile/debug.apk')), 'Workspace artifacts must not be served')
    },
    generateBundle(_, bundle) {
      assert(!Object.keys(bundle).some(isPackage), 'Native artifacts must not enter the Site build')
    },
  }
}
