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

test('explicit unified app follows the actual canonical loopback origin without changing public pins', () => {
  for (const [host, origin] of [
    ['127.0.0.1','http://127.0.0.1:46733'],
    ['127.0.0.1','http://127.0.0.1:46735'],
    ['localhost','http://localhost:46735'],
    ['[::1]','http://[::1]:46735'],
  ]) {
    const app = editorBase(host,'/app/',undefined,origin)
    assert.equal(app,origin+'/app/')
    assert.equal(editorLink(app,'kk','learn'),origin+'/app/?lang=kk#learn')
  }
  const origin = 'http://localhost:46735'
  const options = ['','/','http://127.0.0.1:46735','https://site.preview.invalid',
   origin+'/other',origin+'?x=1',origin+'/#start','file:///tmp','http://name@localhost:46735']
  for (const invalid of options) assert.equal(editorBase('localhost','/app/',undefined,invalid),'')
  assert.equal(editorBase('localhost','https://localhost:4181/app/',undefined,origin),'https://localhost:4181/app/')
  assert.equal(editorBase('site.preview.invalid','/app/','https://site.preview.invalid','https://site.preview.invalid'),'')
  assert.equal(editorLink(editorBase('site.preview.invalid','/app/',undefined,'https://site.preview.invalid'),'ru','home'),null)
})
