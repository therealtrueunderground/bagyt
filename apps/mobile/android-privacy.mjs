import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const domains = ['root', 'file', 'database', 'sharedpref', 'external',
  'device_root', 'device_file', 'device_database', 'device_sharedpref']
function exclusions(indent) {
  return domains.map(d => ' '.repeat(indent) + '<exclude domain="' + d + '" path="."/>').join('\n')
}

export const policies = {
  // Wry writes camera captures only in getExternalFilesDir(DIRECTORY_PICTURES).
  // Do not expose broad cache / shared storage roots through FileProvider.
  'file_paths.xml': [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<paths xmlns:android="http://schemas.android.com/apk/res/android">',
    '  <external-files-path name="bagyt_pictures" path="Pictures/" />',
    '</paths>', '',
  ].join('\n'),
  'bagyt_backup.xml': '<full-backup-content>\n' + exclusions(2) + '\n</full-backup-content>\n',
  'bagyt_extraction.xml': [
    '<data-extraction-rules>',
    '  <cloud-backup>', exclusions(4), '  </cloud-backup>',
    '  <device-transfer>', exclusions(4), '  </device-transfer>',
    '</data-extraction-rules>', '',
  ].join('\n'),
}

const attributes = {
  allowBackup: 'false',
  fullBackupContent: '@xml/bagyt_backup',
  dataExtractionRules: '@xml/bagyt_extraction',
}

// Only the standard Tauri template; fail closed on template changes or custom rules.
export function secureTemplate(xml) {
  const matches = xml.match(/<application\b[^>]*>/g)
  if (matches?.length !== 1 || /android:backupAgent\s*=/.test(xml)) {
    throw new Error('Review unexpected Android manifest')
  }
  const [original] = matches
  let tag = original
  for (const [key, value] of Object.entries(attributes)) {
    const name = 'android:' + key
    const next = name + '="' + value + '"'
    if (tag.includes(next)) continue
    if (key === 'allowBackup' && tag.includes('android:allowBackup="true"')) {
      tag = tag.replace('android:allowBackup="true"', next)
    } else if (tag.includes(name)) {
      throw new Error('Review existing ' + name)
    } else {
      tag = tag.replace('<application', '<application\n        ' + next)
    }
  }
  return xml.replace(original, () => tag)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = new URL('./src-tauri/gen/android/app/src/main/', import.meta.url)
  const manifest = new URL('AndroidManifest.xml', dir)
  const before = readFileSync(manifest, 'utf8')
  const after = secureTemplate(before)
  const apply = process.argv[2] === '--apply'
  if (apply) mkdirSync(new URL('res/xml/', dir), { recursive: true })
  for (const [name, expected] of Object.entries(policies)) {
    const file = new URL('res/xml/' + name, dir)
    try {
      const current = readFileSync(file, 'utf8')
      if (current !== expected) {
        const template = name === 'file_paths.xml' && current === expected.replace(
          '  <external-files-path name="bagyt_pictures" path="Pictures/" />',
          '  <external-path name="my_images" path="." />\n  <cache-path name="my_cache_images" path="." />')
        if (!apply || !template) throw new Error('Unexpected ' + name)
        writeFileSync(file, expected)
      }
    } catch (error) {
      if (!apply || error.code !== 'ENOENT') throw error
      writeFileSync(file, expected, { flag: 'wx' })
    }
  }
  if (before !== after) {
    if (!apply) throw new Error('Unsafe Android backup settings; run android:init')
    writeFileSync(manifest, after)
  }
}
