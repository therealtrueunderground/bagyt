import test from 'node:test'
import assert from 'node:assert/strict'
import {editorBase, editorLink} from '../src/links.ts'

test('non-loopback site needs matching HTTPS Web build pins', () => {
  const preview = 'https://web.preview.invalid'
  const site = 'site.preview.invalid'
  const exact = preview + '/'
  assert.equal(editorBase(site), '')
  assert.equal(editorBase(site, 'http://127.0.0.1:4179/'), '')
  assert.equal(editorBase(site, exact), '')
  assert.equal(editorBase(site, exact, preview), exact)
  assert.equal(editorBase('127.0.0.1'), undefined)
  assert.equal(editorBase(site, 'https://', 'https://'), '')
  const target = new URL(editorLink(exact,'kk','shadows',false,40,undefined,preview))
  assert.equal(target.origin,preview)
  assert.equal(target.searchParams.get('depth'),'40')
  assert.equal(target.searchParams.get('lang'),'kk')
  assert.equal(target.hash,'#atlas')
  for (const other of ['https://other.preview.invalid/','https://web.preview.invalid.evil.invalid/',
      'https://user@web.preview.invalid/','http://web.preview.invalid/','https://web.preview.invalid/private',
      'https://web.preview.invalid/?remote=1','https://web.preview.invalid/#external','https://web.preview.invalid:80/']) {
    assert.equal(editorBase(site,other,preview),'')
    assert.equal(editorLink(other,'ru','home',false,undefined,undefined,preview),null)
  }
  assert.equal(editorBase(site,'https://192.168.1.10/','https://192.168.1.10'),'')
  assert.equal(editorBase(site,'https://service.local/','https://service.local'),'')
})
