import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { newProject, newToolProject, encodeProject } from '@bagyt/project-domain'
import { counter, manifest, mutation, parsePage } from '../src/sync-wire.ts'

const target = {
  account: crypto.randomUUID(), device: crypto.randomUUID(), workspace: crypto.randomUUID(),
  generation: '9007199254740993',
}
const text = encodeProject(newProject('Жоба · план', 'doc'))
const project = crypto.randomUUID()
const raw = Buffer.from(text).toString('base64')
const change = { project, artifact: 'document', toolId: 'bagyt-project', schemaVersion: 1,
  toolVersion: '1.0', contentId: 'workspace', contentRevision: '1.0', payload: raw,
  change: '9007199254740993', revision: '1' }
const page = { workspace: target.workspace, generation: target.generation,
  after: change.change, head: change.change, changes: [change] }
const start = '9007199254740992'

test('manifest hashes integer generation, ordered metadata and UTF-8 bytes without JS rounding', async () => {
  const nonce = crypto.randomUUID()
  const body = await manifest(target, nonce, [{ id: project, text }])
  const hash = (data:string) => createHash('sha256').update(data).digest('hex')
  const control = '["guest:1","' + target.workspace + '",9007199254740993,"' + nonce + '"]\n' +
    '["project","' + project + '","workspace","1.0"]\n' +
    '["artifact","document","bagyt-project","1.0",1,"' + hash(text) + '"]\n'
  assert.equal(body.digest, hash(control))
  assert.equal(body.projects[0].artifacts[0].payload, raw)
  assert.equal(parsePage(page, target, start, 4).changes[0].text, text)
})

test('a tool document is never mislabelled as a v1 spatial project', async () => {
  const text=encodeProject(newToolProject('Жол',{'bagyt-work-kind-v1':'guide'},'guide'))
  const body=await manifest(target,crypto.randomUUID(),[{id:project,text}])
  const item={...change,...body.projects[0]!.artifacts[0]!}
  assert.equal(item.schemaVersion,2)
  assert.equal(mutation(target.generation,{base:'1',operation:crypto.randomUUID(),text}).schemaVersion,2)
  assert.equal(parsePage({...page,changes:[item]},target,start,4).changes[0]!.text,text)
  assert.throws(()=>parsePage({...page,changes:[{...item,schemaVersion:1}]},target,start,4))
  const later = { ...page, head: '9007199254740994', after: '9007199254740994' }
  const badTail = { ...item, change: later.after, schemaVersion: 3 }
  assert.throws(() => parsePage({ ...later, changes: [change, badTail] }, target, start, 4))
  const mixed = parsePage({ ...later, changes: [change, { ...item, change: later.after }] }, target, start, 4)
  assert.equal(mixed.next, later.after)
  assert.deepEqual(mixed.changes.map(entry => entry.text), [encodeProject(newProject('Жоба · план', 'doc')), text])
})

test('invalid cursor, wrong workspace and unsupported versions cannot advance the feed', () => {
  for (const invalid of ['+1', '01', '-1', '9223372036854775808', '1.0', 1, 0, null]) {
    assert.throws(() => counter(invalid))
  }
  for (const invalid of [{ workspace: crypto.randomUUID() }, { generation: '1' }, { after: start },
      { changes: [] }, { changes: [change, change] }, { head: '9007199254740999' }]) {
    assert.throws(() => parsePage({ ...page, ...invalid }, target, start, 4))
  }
  for (const bad of [{ schemaVersion: 2 }, { toolVersion: '2.0' }, { artifact: 'other' },
      { revision: '0' }, { change: '1' }, { payload: 'AA==' }, { payload: '//8=' }]) {
    assert.throws(() => parsePage({ ...page, changes: [{ ...change, ...bad }] }, target, start, 4))
  }
})
