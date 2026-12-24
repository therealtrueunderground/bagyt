// Collects the licences of everything that travels inside the applications into ui/licenses.txt, shown in the settings.
//
//   node scripts/licenses.mjs           writes the file
//   node scripts/licenses.mjs --check   fails when a library was added or updated without it
//
// Libraries for the desktop and phone shells are read from the crates that Cargo has already downloaded.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..'), target = join(root, 'ui/licenses.txt')
const read = path => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n').trim()
const line = '-'.repeat(72)

const materials = `Fonts: Montserrat and Inter, SIL Open Font License 1.1, reduced to the letters BAĞYT needs.

Earth: Earth Day Map, Solar System Scope / INOVE, CC BY 4.0
  https://www.solarsystemscope.com/textures/
Moon: CGI Moon Kit, NASA's Scientific Visualization Studio
  https://svs.gsfc.nasa.gov/4720/
Charyn Canyon: kalpaktravel, CC BY 2.0
  https://commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg
Star trails over Paranal: ESO/F. Kamphues, CC BY 4.0
  https://www.eso.org/public/images/potw2040a/
Mars: NASA/JPL-Caltech, Viking images processed by USGS
  https://science.nasa.gov/3d-resources/mars/
The Blue Marble, Apollo 17: NASA Johnson Space Center, AS17-148-22727
  https://science.nasa.gov/earth/earth-observatory/the-blue-marble-from-apollo-17-1133/
The seasons: NASA/Goddard Space Flight Center Conceptual Image Lab, Walt Feimer (HTSI)
  https://svs.gsfc.nasa.gov/20063/
A year on Mars: Courtesy NASA/JPL-Caltech
  https://www.jpl.nasa.gov/videos/mars-in-a-minute-how-long-is-a-year-on-mars/
Shadow Zone: Steve Dutch, USGS, public domain
  https://www.usgs.gov/media/videos/shadow-zone
"War and Peace" by Leo Tolstoy: text prepared by the contributors of Wikisource, CC BY-SA
  https://ru.wikisource.org/
Changes made to these materials are described in
  https://github.com/therealtrueunderground/bagyt/blob/main/NOTICE
NASA, JPL, USGS, ESO and the authors do not endorse BAĞYT.`

/** Every library that the browser part really loads, with everything those load in turn. */
export function browserLibraries() {
  const found = new Map()
  const walk = dir => {
    for (const [name, range] of Object.entries(JSON.parse(read(join(dir, 'package.json'))).dependencies ?? {})) {
      if (range.startsWith('workspace:')) continue
      let at = dir
      while (!existsSync(join(at, 'node_modules', name, 'package.json'))) { if (at === dirname(at)) throw new Error('Not installed: ' + name); at = dirname(at) }
      const real = realpathSync(join(at, 'node_modules', name)), own = JSON.parse(read(join(real, 'package.json'))), key = `${own.name} ${own.version}`
      if (found.has(key)) continue
      const file = readdirSync(real).find(entry => /^licen[cs]e/i.test(entry)); if (!file) throw new Error('No licence text: ' + key)
      found.set(key, read(join(real, file))); walk(real)
    }
  }
  for (const group of ['apps', 'packages']) for (const name of readdirSync(join(root, group))) if (existsSync(join(root, group, name, 'package.json'))) walk(join(root, group, name))
  found.set('Tabler Icons 3.34.1 (outline subset)', read(join(root, 'apps/desktop/public/tabler-icons.LICENSE')))
  return found
}

function shellLibraries() {
  const crates = new Map()
  for (const platform of ['x86_64-unknown-linux-gnu', 'x86_64-pc-windows-msvc', 'aarch64-linux-android']) {
    const { packages } = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', platform], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 ** 2, stdio: ['ignore', 'pipe', 'inherit'] }))
    for (const item of packages) if (item.source) crates.set(`${item.name} ${item.version}`, item)
  }
  const texts = new Map()
  const rows = [...crates].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([key, item]) => {
    const dir = dirname(item.manifest_path), files = readdirSync(dir).filter(name => /^(?:licen[cs]e|copying|notice|copyright)/i.test(name) && statSync(join(dir, name)).isFile()), owners = new Set()
    for (const name of files) {
      const text = read(join(dir, name))
      for (const row of text.split('\n')) if (/^\s*(?:portions )?copyright\s+(?:\(c\)|©|\d{4})/i.test(row) && !/\[yyyy\]|\{yyyy\}|<year>/i.test(row)) owners.add(row.trim().replace(/\s+/g, ' '))
      // One copy of every distinct licence is enough once the names of the owners are taken out of it.
      const body = text.replace(/^\s*(?:portions )?copyright\b.*$/gim, '').replace(/\s+/g, ' ').trim().toLowerCase()
      const kind = /apache license.{0,40}version 2\.0/.test(body) ? 'Apache License 2.0' : /mozilla public license.{0,20}2\.0/.test(body) ? 'Mozilla Public License 2.0' : /permission is hereby granted, free of charge/.test(body) ? 'MIT License' : ''
      const id = kind || body; if (!texts.has(id) || (kind && text.length > texts.get(id).length)) texts.set(id, text)
    }
    return `${key} · ${item.license ?? 'see its repository'}${item.repository ? ' · ' + item.repository : ''}${[...owners].slice(0, 6).map(owner => '\n    ' + owner).join('')}`
  })
  return { rows, texts: [...texts.values()] }
}

function write() {
  const groups = new Map(); for (const [name, text] of browserLibraries()) groups.set(text, [...(groups.get(text) ?? []), name])
  const shell = shellLibraries(), font = read(join(root, 'ui/fonts/montserrat.LICENSE.txt')), inter = read(join(root, 'ui/fonts/inter.LICENSE.txt'))
  const parts = [
    'BAĞYT · MIT License\n\n' + read(join(root, 'LICENSE')), 'PICTURES, MAPS, FILMS, TEXTS\n\n' + materials, 'FONTS\n\n' + font + '\n\n' + inter,
    ...[...groups].map(([text, names]) => names.sort().join('\n') + '\n\n' + text),
    'LIBRARIES OF THE DESKTOP AND PHONE APPLICATIONS\nThe browser version does not contain them.\n\n' + shell.rows.join('\n'), ...shell.texts,
  ]
  writeFileSync(target, parts.join(`\n\n${line}\n\n`) + '\n')
  console.log(`ui/licenses.txt: ${browserLibraries().size} browser libraries, ${shell.rows.length} crates, ${shell.texts.length} texts, ${statSync(target).size} bytes`)
}

export const missing = (text = read(target)) => [...browserLibraries().keys()].filter(name => !text.includes(name))
if (process.argv[1] === import.meta.filename) {
  if (process.argv[2] === '--check') { const names = missing(); if (names.length) { console.error('Run node scripts/licenses.mjs, missing: ' + names.join(', ')); process.exitCode = 1 } } else write()
}
