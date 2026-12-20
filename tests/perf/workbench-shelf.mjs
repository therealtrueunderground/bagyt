import {createRequire} from 'node:module'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const root=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46373/app/')
assert.equal(root.hostname,'127.0.0.1')
const dest=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/perf/shelf'
mkdirSync(dest,{recursive:true})
const counts=(process.env.BAGYT_SHELF_COUNTS||'100,1000,5000').split(',').map(Number)
const paginated=process.env.BAGYT_SHELF_PAGINATION==='1'
assert.ok(counts.every(n=>[100,1000,5000].includes(n)))
function guard(){
 assert.match(readFileSync('/proc/pressure/memory','utf8'),/^full avg10=0\.00 /m)
 assert.ok(+readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/)[1]>=4194304)
}
guard()
const b=await chromium.launch({args:['--disable-gpu']})
const rows=[]
try{
 for(const n of counts){
  guard()
  const c=await b.newContext({viewport:{width:1280,height:800}})
  try{
   const p=await c.newPage();p.setDefaultTimeout(15000)
   await p.goto(new URL('?lang=ru#projects',root).href)
   await p.locator('[data-new-work]:not([disabled])').first().waitFor()
   const seedMs=await p.evaluate(async n=>{
    const start=performance.now()
    const result=indexedDB.open('bagyt:guest',1)
    const db=await new Promise((yes,no)=>{result.onsuccess=()=>yes(result.result);result.onerror=()=>no(result.error)})
    try{
     await new Promise((yes,no)=>{
      const tx=db.transaction(['heads','snapshots'],'readwrite')
      tx.oncomplete=yes;tx.onerror=()=>no(tx.error)
      const heads=tx.objectStore('heads'),snapshots=tx.objectStore('snapshots')
      const count=heads.count()
      count.onsuccess=()=>{
       if(count.result!==0){tx.abort();return}
       for(let i=0;i<n;i++){
        const id=crypto.randomUUID(),slot='project:'+id
        heads.put({revision:1,stamp:id},slot)
        snapshots.put(JSON.stringify({v:2,id,title:i===n-1?'Synthetic Unique Needle':'Synthetic Item '+i,extensions:{}}),[slot,1])
       }
      }
      tx.onabort=()=>no(tx.error||Error('Seed requires truly empty ephemeral IDB'))
     })
    }finally{db.close()}
    return performance.now()-start
   },n)
   let start=performance.now()
   await p.reload({waitUntil:'domcontentloaded'})
   const search=p.locator('[data-v1-project-search]')
   const records=p.locator('[data-project-slot]')
   const unique=records.filter({hasText:'Synthetic Unique Needle'})
   const count=()=>records.count()
   await search.waitFor()
   const listReadyMs=performance.now()-start
   const initialRows=await count()
   const needleInitiallyMounted=await unique.count()===1
   assert.equal(initialRows,paginated?40:n)
   assert.equal(needleInitiallyMounted,!paginated)
   start=performance.now()
   await search.fill('Synthetic Unique Needle')
   await unique.waitFor()
   const searchUiMs=performance.now()-start
   assert.equal(await count(),1)
   let pagination=null
   if(paginated){
    const range=p.locator('[data-project-range]')
    const prev=p.locator('[data-project-page=prev]'),next=p.locator('[data-project-page=next]')
    const rangeText=()=>range.textContent()
    const first='1–40 / '+n,second='41–80 / '+n
    await search.fill('')
    assert.equal(await rangeText(),first)
    assert.ok(await prev.isDisabled())
    const firstTitle=await records.first().textContent()
    await next.click()
    assert.equal(await rangeText(),second)
    assert.equal(await count(),40)
    assert.notEqual(await records.first().textContent(),firstTitle)
    await prev.click()
    assert.equal(await rangeText(),first)
    assert.equal(await records.first().textContent(),firstTitle)
    await next.click()
    await search.fill('Synthetic Unique Needle')
    await unique.waitFor()
    assert.equal(await count(),1)
    assert.equal(await range.count(),0)
    pagination={first,second,returnedToFirst:true,foundFromSecond:true}
   }
   rows.push({n,seedMs,listReadyMs,searchUiMs,initialRows,needleInitiallyMounted,pagination})
  }finally{await c.close();writeFileSync(dest+'/result.json',JSON.stringify({version:b.version(),root:root.href,rows},null,2))}
 }
}finally{await b.close()}
