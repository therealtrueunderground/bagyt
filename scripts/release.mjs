// Puts finished packages on the download page of the site.
//
//   node scripts/release.mjs <folder>   checks the four files and writes apps/site/src/published.ts
//   node scripts/release.mjs --check    downloads what the page offers and compares every byte
//
// The desktop files come from the "installers" workflow (gh run download), the phone one from scripts/android-sign.sh.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { address, fileName, isPackage, kinds, packages } from '../apps/site/src/releases.ts'

const root = resolve(import.meta.dirname, '..'), list = join(root, 'apps/site/src/published.ts')
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
/** The first bytes say what a file really is, whatever its name says. */
const signs = {
  exe: b => b.toString('latin1', 0, 2) === 'MZ',
  apk: b => b.toString('latin1', 0, 4) === 'PK\x03\x04',
  deb: b => b.toString('latin1', 0, 8) === '!<arch>\n',
  appimage: b => b.toString('latin1', 1, 4) === 'ELF' && b.toString('latin1', 8, 11) === 'AI\x02',
}

export function describe(kind, version, bytes, date) {
  if (!signs[kind](bytes)) throw new Error(`Not a real package: ${fileName(kind, version)}`)
  const item = { kind, version, date, file: fileName(kind, version), bytes: bytes.length, sha256: sha256(bytes) }
  if (!isPackage(item)) throw new Error('The site would not accept: ' + JSON.stringify(item))
  return item
}

if (process.argv[1] === import.meta.filename) {
  const [what] = process.argv.slice(2)
  if (what === '--check') {
    if (!packages.length) throw new Error('Nothing is published')
    for (const item of packages) {
      const response = await fetch(address(item)); if (!response.ok) throw new Error(`${response.status} ${address(item)}`)
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length !== item.bytes || sha256(bytes) !== item.sha256) throw new Error('A different file is published: ' + item.file)
      console.log(`${item.file}: ${bytes.length} bytes, the sum matches`)
    }
  } else {
    if (!what) throw new Error('Usage: node scripts/release.mjs <folder> | --check')
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')), date = new Date().toISOString().slice(0, 10)
    const missing = kinds.map(kind => fileName(kind, version)).filter(name => !existsSync(join(what, name)))
    if (missing.length) throw new Error('Missing: ' + missing.join(', '))
    const items = kinds.map(kind => describe(kind, version, readFileSync(join(what, fileName(kind, version))), date))
    const rows = items.map(item => '  { ' + Object.entries(item).map(([key, value]) => `${key}: ${typeof value === 'number' ? value : `'${value}'`}`).join(', ') + ' },\n').join('')
    writeFileSync(list, `// Written by scripts/release.mjs from the finished files. Do not edit the numbers by hand.\nexport const published = [\n${rows}] as const\n`)
    for (const item of items) console.log(item.file, item.bytes, item.sha256)
    console.log(`Written: ${relative(root, list)}\nNext: gh release create v${version} ${items.map(item => join(what, item.file)).join(' ')} --title "BAĞYT ${version}" --notes-file <notes>`)
  }
}
