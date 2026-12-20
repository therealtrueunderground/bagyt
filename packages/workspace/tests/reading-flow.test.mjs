import assert from 'node:assert/strict'
import test from 'node:test'
import {readingFlowLimit,readingWindow} from '../src/reading-flow-window.ts'
import {emptyShelf,mergeReadingShelf,readShelf} from '../src/readingCore.ts'

test('continuous reading keeps a small window and includes the exact page at both boundaries',()=>{
  assert.equal(readingFlowLimit,9)
  assert.deepEqual(readingWindow(0,0),{start:0,end:0})
  assert.deepEqual(readingWindow(1,0),{start:0,end:1})
  assert.deepEqual(readingWindow(3,2),{start:0,end:3})
  assert.deepEqual(readingWindow(120,0),{start:0,end:9})
  assert.deepEqual(readingWindow(120,56),{start:53,end:62})
  assert.deepEqual(readingWindow(120,119),{start:111,end:120})
  for(const total of [1,8,9,10,120,18000]){
    for(let page=0;page<total;page++){
      const {start,end}=readingWindow(total,page)
      assert(start>=0&&start<=page&&end>page&&end<=total&&end-start===Math.min(total,readingFlowLimit))
    }
  }
})

test('reading presentation persists independently of exact edition and concurrent annotations',()=>{
  const old={...emptyShelf(),progress:{tolstoy:{index:7,bookmarks:[7],notes:{7:'original'},edition:'pages-sha256:'+'a'.repeat(64)}}}
  const rival={...old,progress:{tolstoy:{...old.progress.tolstoy,index:29,notes:{7:'original',29:'from other tab'}}}}
  assert.equal(readShelf(JSON.stringify(old)).readerView,undefined)
  const flow=mergeReadingShelf(old,{...old,readerView:'continuous'},rival)
  assert.deepEqual(readShelf(JSON.stringify(flow)),flow)
  assert.equal(flow.readerView,'continuous')
  assert.deepEqual(flow.progress,rival.progress)
  const pages=mergeReadingShelf(flow,{...flow,readerView:'pages'},flow)
  assert.equal(pages.readerView,'pages')
  assert.deepEqual(pages.progress,flow.progress)
  assert.deepEqual(readShelf(JSON.stringify({...old,readerView:14})),old)
})


test('a typeface changes only presentation and survives older records and a concurrent note',()=>{
  const original={...emptyShelf(),progress:{tolstoy:{index:6,notes:{6:'old'},bookmarks:[6],edition:'pages-sha256:'+'c'.repeat(64)}}}
  const published={...original,progress:{tolstoy:{...original.progress.tolstoy,notes:{6:'old',15:'another tab'}}}}
  assert.equal(readShelf(JSON.stringify({...original,typeface:'unavailable-family'})).typeface,undefined)
  const altered=mergeReadingShelf(original,{...original,typeface:'sans'},published)
  assert.equal(altered.typeface,'sans')
  assert.deepEqual(altered.progress,published.progress)
  assert.deepEqual(readShelf(JSON.stringify(altered)),altered)
})
