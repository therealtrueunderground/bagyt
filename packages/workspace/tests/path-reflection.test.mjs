import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changePathEntry,changePathNote,pathNote,readPath,writePath,pathEntryLimit,pathEntryLength} from '../src/v1-path-model.ts'

function fixture(t) {
  const rows = new Map()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = {
    get length() { return rows.size },
    key: i => [...rows.keys()][i] ?? null,
    getItem: key => rows.get(key) ?? null,
    setItem: (key, value) => rows.set(key, value),
    removeItem: key => rows.delete(key),
  }
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  const write = (value, prior=null, slot='guest:1') => {
    const guide=emptyGuide()
    guide.stops[0].kk=value
    return writeDraft(slot,'guide',isGuideDraft,{base:emptyGuide(),value:guide},prior)
  }
  return {storage, rows, write, read: (slot='guest:1')=>readDrafts(slot,'guide',isGuideDraft)}
}

test('My Path journal changes respect note revisions, exact ownership and entry limits',t=>{
  const {rows}=fixture(t),key='bagyt-private-path-v1'
  const legacy='{"v":1, "pins":["local:a"], "note":"Бұрынғы жазба"}'
  rows.set(key,legacy)
  const old=readPath()
  const authored=(kind='question',text='?',work='local:a')=>({id:crypto.randomUUID(),kind,text,work})
  const input=authored()
  const built=changePathEntry(old,null,input)
  assert.ok(built); input.text='Changed outside'
  assert.equal(built.journal[0].text,'?')
  assert.equal(rows.get(key),legacy)
  assert.equal(changePathEntry(old,null,authored('interest','x','foreign:outside')),null)
  assert.equal(changePathEntry(old,null,authored('question','  ')),null)
  assert.equal(changePathEntry(old,null,authored('score','x')),null)
  assert.equal(changePathEntry(old,null,authored('next','ы'.repeat(pathEntryLength+1))),null)
  assert.ok(writePath(built,old))
  const first=built.journal[0],next={...first,kind:'result',text:'Different'}
  const updated=changePathEntry(readPath(),first,next);assert.ok(writePath(updated,built))
  assert.equal(changePathEntry(readPath(),first,null),null)
  assert.equal(changePathEntry(readPath(),first,{...next,text:'Stale replacement'}),null)
  const withNote=changePathNote(readPath(),'Новая личная заметка',pathNote(readPath()))
  assert.ok(writePath(withNote,updated))
  assert.deepEqual(readPath().journal,[next]);assert.equal(readPath().noteRevision,1)
  let last=readPath()
  for(let i=1;i<pathEntryLimit;i++){
    const added=changePathEntry(last,null,authored('next','б'.repeat(pathEntryLength)))
    assert.ok(writePath(added,last));last=added
  }
  assert.equal(last.journal.length,pathEntryLimit)
  assert.equal(changePathEntry(last,null,authored()),null)
  assert.equal(changePathEntry(last,next,null).journal.length,pathEntryLimit-1)
  const corrupt=JSON.stringify({...last,journal:[next,next]})
  rows.set(key,corrupt);assert.equal(readPath(),null);assert.equal(rows.get(key),corrupt)
})
