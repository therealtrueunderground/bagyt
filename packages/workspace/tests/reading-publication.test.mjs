import assert from 'node:assert/strict'
import test from 'node:test'
import {readingPublication,readingRightsSources,matchesReadingPublication} from '../src/reading-publication.ts'
import {loadWarAndPeace} from '../src/reading-classic.ts'
import {classics,featured} from '../src/readingBooks.ts'
import {makeBook} from '../src/readingCore.ts'
import {readingEdition} from '../src/reading-edition.ts'

test('the bundled full text and the excerpt cite their own source revisions',()=>{
 const full=readingPublication({id:'tolstoy'}),excerpt=readingPublication({id:'tolstoy-scene'})
 assert.equal(full.extent,'complete')
 assert.equal(excerpt.extent,'excerpt')
 assert.equal(full.kind,'wikisource')
 assert.equal(excerpt.kind,'wikisource')
 assert.equal(full.references.length,5)
 assert.deepEqual(full.references.map(r=>new URL(r.url).searchParams.get('oldid')),['5138219','5138221','5138220','5138218','5138217'])
 assert.deepEqual(excerpt.references.map(r=>r.id),[5138219])
 assert.equal(full.references.every(r=>new URL(r.url).hostname==='ru.wikisource.org'),true)
 assert.notEqual(new URL(readingRightsSources.kzRu).hostname,new URL(readingRightsSources.licence).hostname)
})

test('local title and editor claims cannot inherit a curated publication or rights',()=>{
 assert.deepEqual(readingPublication({id:'local-synthetic',title:'Война и мир',author:'Л. Н. Толстой',licence:'CC BY-SA 4.0'}),
  {kind:'local',extent:'unknown'})
 assert.deepEqual(readingPublication({id:'future-edition'}),{kind:'unknown',extent:'unknown'})
 for(const id of ['letter-ru','letter-kk']){
  const work=readingPublication({id})
  assert.equal(work.kind,'bagyt');assert.equal(work.extent,'complete');assert.equal(work.release,'1')
 }
})


test('passports bind to exact complete and excerpt contents, not matching names or IDs',async()=>{
 const full=makeBook(await loadWarAndPeace(),featured.id,featured.track)
 for(const book of [full,...classics]){
  assert.equal(matchesReadingPublication(book,await readingEdition(book)),true)
  const changed={...book,pages:[{...book.pages[0],text:'Другой экземпляр. '+book.pages[0].text},...book.pages.slice(1)]}
  assert.equal(matchesReadingPublication(book,await readingEdition(changed)),false)
 }
 const excerpt=classics.find(x=>x.id==='tolstoy-scene')
 assert.equal(matchesReadingPublication(full,await readingEdition(excerpt)),false)
 assert.equal(matchesReadingPublication(excerpt,await readingEdition(full)),false)
 assert.equal(matchesReadingPublication({id:'local-example'},await readingEdition(full)),true)
})
