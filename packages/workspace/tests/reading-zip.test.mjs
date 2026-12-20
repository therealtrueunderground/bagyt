import assert from 'node:assert/strict'
import test from 'node:test'
import {execFileSync} from 'node:child_process'
import {readingZip} from '../src/reading-zip.ts'
import {decodeReadingText,emptyShelf,readingLanguage,readShelf} from '../src/readingCore.ts'
const text=new TextDecoder()
const fixture=()=>new Uint8Array(execFileSync('python3',['-c',`
import io,zipfile,sys
f=io.BytesIO()
with zipfile.ZipFile(f,'w') as z:
 z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
 z.writestr('Book/one.xhtml','Первый нейтральный локальный текст.',compress_type=zipfile.ZIP_DEFLATED)
 z.writestr('Book/two.xhtml','Второй нейтральный локальный текст.',compress_type=zipfile.ZIP_DEFLATED)
sys.stdout.buffer.write(f.getvalue())
`]))
test('bounded EPUB reads only declared entries using stored and deflated local data',async()=>{
 const zip=readingZip(fixture(),2048)
 zip.checkEpubMime()
 assert.equal(text.decode(await zip.extract('mimetype',22)),'application/epub+zip')
 assert.equal(text.decode(await zip.extract('Book/two.xhtml',1024)),'Второй нейтральный локальный текст.')
 assert.equal(zip.has('Book/one.xhtml'),true)
 await assert.rejects(zip.extract('book/one.xhtml',1024),/epub-missing-text/)
})
test('a malformed archive, corrupt entry or exceeding the independent budget is refused',async()=>{
 const source=fixture()
 assert.throws(()=>readingZip(source.subarray(0,source.length-1),2048),/epub-archive/)
 const corrupted=source.slice()
 const needle=new TextEncoder().encode('application/epub+zip')
 const position=corrupted.findIndex((_,i)=>needle.every((byte,n)=>corrupted[i+n]===byte))
 assert(position>=0)
 corrupted[position]=120
 await assert.rejects(readingZip(corrupted,2048).extract('mimetype',22),/epub-archive/)
 const budget=readingZip(source,90)
 await budget.extract('mimetype',22)
 await assert.rejects(budget.extract('Book/one.xhtml',2),/large/)
 await budget.extract('Book/one.xhtml',1024)
 await assert.rejects(budget.extract('Book/two.xhtml',1024),/large/)
})
test('declared languages and conversion warnings persist without modifying old records',()=>{
 assert.equal(readingLanguage('kk-kz'),'kk-KZ')
 assert.equal(readingLanguage('fr-FR'),'fr-FR')
 assert.equal(readingLanguage('<other>'),undefined)
 for(const bytes of [[0xff],[0,0]])assert.throws(()=>decodeReadingText(new Uint8Array(bytes)),/encoding/)
 assert.throws(()=>decodeReadingText(new Uint8Array(3),2),/large/)
 const keep={id:'local-old',title:'Old',author:'',language:'ru',track:'personal'}
 const newer={id:'local-new',title:'Different',author:'',language:'kk-KZ',track:'personal',localFormat:'epub',textlessParts:1}
 const shelf={...emptyShelf(),imports:[keep,newer],recent:keep.id,
  progress:{[keep.id]:{index:1,notes:{1:'This remains.'},bookmarks:[1]}}}
 assert.deepEqual(readShelf(JSON.stringify(shelf)),shelf)
})
