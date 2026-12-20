import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readingShelfItems,readingChapterItems} from '../packages/workspace/src/reading-catalog.ts'

const sample=[
 {id:'classic',title:'Тихий шёпот',author:'Автор',language:'ru',track:'parasat'},
 {id:'kk',title:'Өрнек және кітап',author:'Қаламгер',language:'kk',track:'personal'},
 {id:'private',title:'Моя полка',author:'BAĞYT',language:'ru',track:'personal'}
]
test('literal bilingual shelf search retains published and local identities, and recent order only among matches',()=>{
 assert.deepEqual(readingShelfItems(sample,'all','шепот автор','ru','kk').map(x=>x.id),['classic'])
 assert.deepEqual(readingShelfItems(sample,'personal','жеке Өрнек','kk','private').map(x=>x.id),['kk'])
 assert.deepEqual(readingShelfItems(sample,'all','   ','kk','kk').map(x=>x.id),['kk','classic','private'])
 assert.deepEqual(readingShelfItems(sample,'school','Моя','ru','private'),[])
 assert.deepEqual(readingShelfItems(sample,'all','.*','ru','classic'),[])
 assert.deepEqual(sample.map(x=>x.id),['classic','kk','private'])
})
test('chapter finder keeps exact page anchors, distinguishes Roman numerals, and caps public results',()=>{
 const chapters=[{index:0,heading:'Том I · Часть I · Глава I'},{index:5,heading:'Том II · Часть I'},{index:10,heading:'Том III · Часть I'}]
 assert.deepEqual(readingChapterItems(chapters,8,'том II').entries,[{index:5,heading:'Том II · Часть I',ordinal:2,current:true}])
 assert.equal(readingChapterItems(chapters,8,'03').entries[0].index,10)
 assert.deepEqual(readingChapterItems(chapters,8,'9999').entries,[])
 const long=Array.from({length:3000},(_,i)=>({index:i*3,heading:'Оқу тарауы '+(i+1)}))
 const near=readingChapterItems(long,3000,'').entries
 assert.equal(near.length,5)
 assert.equal(near[2].index,3000)
 assert.equal(near[2].current,true)
 const hits=readingChapterItems(long,3000,'оқу')
 assert.equal(hits.matches,3000)
 assert.equal(hits.entries.length,24)
 assert.deepEqual(readingChapterItems([],0,'').entries,[])
})
