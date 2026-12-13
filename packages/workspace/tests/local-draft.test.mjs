import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changePathNote,isPathNote,pathNote,readPath,writePath} from '../src/v1-path-model.ts'
import {emptyGuide, isGuideDraft, isGuide} from '../src/guide-model.ts'
import {isTitleField, titleSlot, readDrafts, writeDraft, removeExact, stillCurrent} from '../src/local-draft-store.ts'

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

test('restore rotations, duplicate windows, stale receipt, project and tool isolation', t=>{
  const {write,read}=fixture(t)
  const first=write('Бірінші')
  const another=write('Басқа терезе')
  const otherProject=write('Басқа жоба',null,'guest:10')
  assert.equal(read().entries.length,2)
  assert.equal(read('guest:10').entries[0].key,otherProject.key)
  assert.deepEqual(readDrafts('guest:1','light',isGuideDraft).entries,[])
  const newer=write('Екінші',first)
  assert.ok(!stillCurrent(first))
  assert.ok(removeExact(first))
  assert.ok(stillCurrent(newer))
  assert.ok(removeExact(another))
  assert.equal(read().entries[0].value.stops[0].kk,'Екінші')
  assert.ok(stillCurrent(otherProject))
})

test('a first title cannot leak across tools; late receipt cannot erase later typing', t=>{
  fixture(t)
  const slot=titleSlot('bagyt-spatial-v1','guide')
  const input={base:'Аудиогид',value:'Дорога'}
  const first=writeDraft(slot,'title',isTitleField,input,null)
  assert.ok(first)
  assert.equal(readDrafts(titleSlot('bagyt-spatial-v1','light'),'title',isTitleField).entries.length,0)
  const next=writeDraft(slot,'title',isTitleField,{base:input.value,value:''},null)
  assert.ok(removeExact(first))
  assert.ok(stillCurrent(next))
  assert.equal(readDrafts(slot,'title',isTitleField).entries[0].value,'')
  for (const value of ['a'.repeat(121),'two\nlines',2,{},null]) {
    assert.equal(writeDraft(slot,'title',isTitleField,{...input,value},next),null)
    assert.ok(stillCurrent(next))
  }
})

test('Atlas trials are private working copies isolated from guide projects and other sources', t=>{
  const {write,read}=fixture(t)
  const project=write('Жоба')
  const trial=write('Шарын',null,'atlas:guide:charyn')
  const other=write('Шаңырақ',null,'atlas:guide:shanyraq')
  assert.deepEqual(read().entries.map(x=>x.key),[project.key])
  assert.deepEqual(read('atlas:guide:charyn').entries.map(x=>x.key),[trial.key])
  assert.ok(removeExact(trial))
  assert.ok(stillCurrent(project))
  assert.ok(stillCurrent(other))
})

test('bad paste remains editable, valid output still requires the clean validator', t=>{
  const {read,write}=fixture(t)
  const bad=write('мәтін\u0000өй')
  assert.ok(!isGuide(bad.value))
  assert.equal(read().entries[0].value.stops[0].kk,bad.value.stops[0].kk)
  assert.equal(write('а'.repeat(1201),bad),null)
  assert.ok(stillCurrent(bad))
})

test('a quota failure leaves the previous recoverable copy untouched', t=>{
  const {read,write,storage}=fixture(t)
  const prior=write('Жұмыс')
  storage.setItem=()=>{throw new DOMException('storage full','QuotaExceededError')}
  assert.equal(write('Жаңа',prior),null)
  assert.equal(read().entries[0].raw,prior.raw)
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('denied','SecurityError')}})
  assert.equal(read().issue,'unavailable')
  assert.ok(!removeExact(prior))
  assert.equal(write('Сөз',prior),null)
})

test('corrupt, unknown or mismatched records are never promoted or overwritten', t=>{
  const {rows,read,write}=fixture(t)
  const prior=write('Мәтін')
  const raw=JSON.parse(prior.raw)
  rows.set(prior.key,JSON.stringify({...raw,nextVersion:true}))
  rows.set(prior.key+'2','{')
  rows.set(prior.key+'3',JSON.stringify({...raw,slot:'guest:10'}))
  rows.set(prior.key+'4',JSON.stringify({...raw,value:{...raw.value,unexpected:true}}))
  assert.deepEqual(read(),{issue:'unsupported',entries:[]})
  assert.ok(!removeExact(prior))
  const saved=write('Қарашы',prior)
  assert.ok(saved)
  assert.equal(read().entries.length,1)
  assert.equal(rows.size,5)
})

test('My Path: private work is separate from committed v1, projects, other windows and older journals', t=>{
  const {rows,write}=fixture(t)
  const key='bagyt-private-path-v1'
  const legacy='{"v":1, "pins":["project:a"], "note":"Жеке жазба"}'
  rows.set(key,legacy)
  const s=readPath()
  assert.deepEqual(pathNote(s),{text:'Жеке жазба',revision:0})
  const unrelated=write('Текст другого проекта')
  rows.set('bagyt:managed:private', 'not-a-guest-key')
  const edit=text=>writeDraft('my-path','path-note',isPathNote,{base:pathNote(s),value:{text,revision:0}},null)
  const a=edit('Проверить\nТексеру'), b=edit('')
  assert.equal(readDrafts('my-path','path-note',isPathNote).entries.length,2)
  assert.deepEqual(readDrafts('project:a','path-note',isPathNote).entries,[])
  assert.ok(removeExact(b))
  assert.equal(rows.get(key),legacy)
  assert.ok(stillCurrent(unrelated)&&stillCurrent(a))
  // Changing a pin from another window does not lose the selection or bump
  // note revision; a stale whole-record write may not undo that pin.
  assert.ok(writePath({...s,pins:['project:a','project:b']},s))
  assert.equal(writePath(changePathNote(s,a.value.text,a.base),s),false)
  const withPins=readPath()
  assert.ok(writePath(changePathNote(withPins,a.value.text,a.base),withPins))
  assert.ok(removeExact(a))
  assert.deepEqual(readPath(),{v:1,pins:['project:a','project:b'],note:'Проверить\nТексеру',noteRevision:1})
  assert.ok(stillCurrent(unrelated))
  assert.equal(rows.get('bagyt:managed:private'),'not-a-guest-key')
})

test('My Path: ABA refuses outdated edits, failed writes preserve old bytes and draft', t=>{
  const {rows,storage}=fixture(t)
  const initial=readPath()
  const apply=text=>{
    const base=readPath()
    return writePath(changePathNote(base,text,pathNote(base)),base)
  }
  assert.ok(apply('Бақылау')&&apply(''))
  assert.equal(changePathNote(readPath(),'другая вкладка',pathNote(initial)),null)
  assert.equal(writePath({...initial,pins:['project:stale']},initial),false)
  const base=pathNote(readPath())
  const receipt=writeDraft('my-path','path-note',isPathNote,{base,value:{...base,text:'Текст'}},null)
  const before=[...rows]
  storage.setItem=()=>{ throw new DOMException('full','QuotaExceededError') }
  assert.equal(apply('Текст'),false)
  assert.deepEqual([...rows],before)
  assert.ok(stillCurrent(receipt))
  assert.equal(writeDraft('my-path','path-note',isPathNote,{base,value:{...base,text:'Правка'}},receipt),null)
  assert.ok(stillCurrent(receipt))
})

test('My Path: future, malformed or oversized records never get normalized over the original', t=>{
  const {rows}=fixture(t)
  const key='bagyt-private-path-v1'
  const s=readPath()
  for(const raw of ['{','x'.repeat(20000),...[
    {...s,v:2},{...s,next:true},{...s,noteRevision:-1},{...s,noteRevision:1.5},
    {...s,pins:['not valid']},{...s,pins:['ok',null]},{...s,note:'ы'.repeat(801)}
  ].map(value=>JSON.stringify(value))]) {
    rows.set(key,raw)
    assert.equal(readPath(),null)
    assert.equal(writePath({...s,pins:['project:a']},s),false)
    assert.equal(rows.get(key),raw)
  }
  assert.ok(isPathNote({text:'ә'.repeat(800),revision:1}))
  for(const field of [null,{},'text',{text:'x',revision:0,extra:1},
    {text:'x',revision:1e24},{text:'x',revision:-1},{text:'ә'.repeat(801),revision:1}]) {
    assert.equal(isPathNote(field),false)
  }
})
