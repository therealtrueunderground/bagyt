import {test} from 'node:test';
import assert from 'node:assert/strict';

test('reading marks bind to the actual pages and editions never merge across a changed or stale source',async()=>{
 const {emptyShelf,makeBook,mergeReadingShelf,readShelf,readingProgressBackup}=await import('../src/readingCore.ts');
 const {readingEdition}=await import('../src/reading-edition.ts');
 const pkg={format:'bagyt.reading/1',title:'Synthetic book',language:'ru',chapters:[{title:'A',text:'An original test line.'}]};
 const a=await readingEdition(makeBook(pkg,'local-first'));
 const b=await readingEdition(makeBook({...pkg,chapters:[{title:'A',text:'A different test line.'}]},'local-first'));
 assert.notEqual(a,b);
 assert.equal(await readingEdition(makeBook(pkg,'local-another-copy')),a);
 const shelf={...emptyShelf(),progress:{tolstoy:{index:1,bookmarks:[1],notes:{1:'My old note'}}}};
 const link={...shelf,progress:{tolstoy:{...shelf.progress.tolstoy,edition:a}}};
 const linked=mergeReadingShelf(shelf,link,readShelf(JSON.stringify(shelf)));
 assert.equal(linked.progress.tolstoy.edition,a);
 assert.equal(readingProgressBackup(linked,linked,null).saved.progress.tolstoy.edition,a);
 const different={...shelf,progress:{tolstoy:{...shelf.progress.tolstoy,edition:b}}};
 assert.throws(()=>mergeReadingShelf(shelf,link,different),/edition-conflict/);
 assert.throws(()=>mergeReadingShelf(link,different,link),/edition-conflict/);
 const otherTab={...shelf,progress:{tolstoy:{...shelf.progress.tolstoy,notes:{1:'New text from the other tab'}}}};
 assert.throws(()=>mergeReadingShelf(shelf,link,otherTab),/edition-conflict/);
 assert.throws(()=>readShelf(JSON.stringify({...shelf,progress:{tolstoy:{...shelf.progress.tolstoy,edition:'unknown'}}})),/edition-format/);
});
