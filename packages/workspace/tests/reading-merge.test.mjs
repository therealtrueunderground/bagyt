import assert from 'node:assert/strict'
import test from 'node:test'
import {emptyShelf,mergeReadingShelf,readShelf} from '../src/readingCore.ts'

const doc = (notes,bookmarks=[],index=0) => ({
  ...emptyShelf(), progress:{tolstoy:{notes,bookmarks,index}},
})

test('independent local reading edits merge against the committed latest version',()=>{
  const before=doc({1:'A'},[1])
  const current=doc({1:'A',2:'B'},[1,2],5)
  const after=doc({1:'A',3:'C'},[3])
  after.fontSize=24
  const result=mergeReadingShelf(before,after,current)
  assert.deepEqual(result.progress.tolstoy,{notes:{1:'A',2:'B',3:'C'},bookmarks:[2,3],index:5})
  assert.equal(result.fontSize,24)
  assert.deepEqual(readShelf(JSON.stringify(result)),result)
  assert.deepEqual(current.progress.tolstoy.bookmarks,[1,2])
})
test('conflicting edits or deletion do not overwrite the committed note',()=>{
  const before=doc({1:'A'})
  for(const incompatible of [doc({1:'B'}),doc({})]){
    const current=doc({1:'C'})
    assert.throws(()=>mergeReadingShelf(before,incompatible,current),/reading-note-conflict/)
    assert.equal(current.progress.tolstoy.notes[1],'C')
  }
  const compatible=doc({1:'B'})
  assert.deepEqual(mergeReadingShelf(before,compatible,compatible),compatible)
})
