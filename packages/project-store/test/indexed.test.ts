import { strict as assert } from 'node:assert'
import test from 'node:test'
import { newProject } from '@bagyt/project-domain'
import { createGuestProject, indexedStore, LEGACY_SLOT, listGuestProjects, openGuestProject, setGuestTrash } from '../src/index.ts'

test('invalid keys and revision numbers are not storage requests', async () => {
  assert.throws(() => indexedStore(' '), TypeError)
  assert.throws(() => indexedStore('x'.repeat(201)), TypeError)
  const guest = indexedStore('test')
  for (const bad of [0, -1, 1.1, Infinity, NaN]) await assert.rejects(guest.readRevision(bad), RangeError)
})

test('validation fails before storage or authority changes', async () => {
  const guest = indexedStore('test')
  const p = newProject('Қала', 'city')
  await assert.rejects(guest.save({ ...p, title: '' }), TypeError)
  assert.equal(guest.revision, 0)
})

test('shelf accepts only real legacy keys and canonical local slots, not arbitrary project IDs', () => {
  assert.equal(LEGACY_SLOT, 'bagyt-spatial-v1')
  for (const slot of [LEGACY_SLOT, 'workspace', 'project:3d41d216-e6fe-43f3-8c43-0b24f76ee127']) {
    assert.equal(openGuestProject(slot).revision, 0)
  }
  for (const slot of ['workspace2', 'bagyt-spatial-v10', 'project:city', 'contract:x', 'project:',
    'project:3d41d216-e6fe-43f3-8c43-0b24f76ee127:x', 'project:3d41d216-e6fe-33f3-8c43-0b24f76ee127']) {
    assert.throws(() => openGuestProject(slot), TypeError)
  }
})

test('only a readable stamped shelf row can change its local trash state', async () => {
  const row = {slot:LEGACY_SLOT, title:'Сценарий', revision:1, stamp:'observed', trashed:false}
  for (const bad of [{slot:'project:bad'}, {title:null}, {revision:null}, {stamp:undefined},
    {trashed:undefined}, {trashed:true}]) {
    await assert.rejects(setGuestTrash({...row,...bad}, true), TypeError)
  }
  await assert.rejects(setGuestTrash(row, false), TypeError)
})

test('unavailable storage never pretends a draft was saved or the slot was empty', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined })
  try {
    const guest = indexedStore('test')
    await assert.rejects(guest.load(), { name: 'NotSupportedError' })
    await assert.rejects(guest.save(newProject('Город', 'city')), { name: 'NotSupportedError' })
    await assert.rejects(listGuestProjects(), { name: 'NotSupportedError' })
    await assert.rejects(createGuestProject(newProject('Жоба')), { name: 'NotSupportedError' })
    await assert.rejects(guest.load(), { name: 'NotSupportedError' })
    assert.equal(guest.revision, 0)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous)
    else Reflect.deleteProperty(globalThis, 'indexedDB')
  }
})
