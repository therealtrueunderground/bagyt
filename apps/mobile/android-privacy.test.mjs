import test from 'node:test'
import assert from 'node:assert/strict'
import { policies, secureTemplate } from './android-privacy.mjs'

test('Android policy disables backup and names rules without changing other attributes', () => {
  const source = '<manifest><application android:allowBackup="true" android:label="BAĞYT"></application></manifest>'
  const secured = secureTemplate(source)
  assert.match(secured, /android:allowBackup="false"/)
  assert.match(secured, /android:label="BAĞYT"/)
  assert.match(secured, /android:dataExtractionRules="@xml\/bagyt_extraction"/)
  assert.match(secured, /android:fullBackupContent="@xml\/bagyt_backup"/)
  assert.equal(secureTemplate(secured), secured)
  assert.throws(() => secureTemplate('<manifest/>'))
  assert.throws(() => secureTemplate('<application android:backupAgent="Unknown"/>'))
  assert.throws(() => secureTemplate('<application android:fullBackupContent="@xml/third_party"/>'))
})

test('old cloud, modern cloud and device migration independently exclude private storage', () => {
  const modern = policies['bagyt_extraction.xml']
  for (const rules of [
    policies['bagyt_backup.xml'],
    modern.match(/<cloud-backup>([\s\S]+?)<\/cloud-backup>/)[1],
    modern.match(/<device-transfer>([\s\S]+?)<\/device-transfer>/)[1],
  ]) {
    assert.doesNotMatch(rules, /<include/)
    for (const domain of ['database', 'root', 'file', 'device_database', 'sharedpref', 'external']) {
      assert.ok(rules.includes('<exclude domain="' + domain + '" path="."/>'))
    }
  }
})
