import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const dest=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a6/perf/learning'
mkdirSync(dest,{recursive:true})
const cases=(process.env.BAGYT_LESSONS||'1000,10000,50000').split(',').map(Number)
assert.ok(cases.every(n=>[1000,10000,50000].includes(n)))
function guard(){
 assert.match(readFileSync('/proc/pressure/memory','utf8'),/^full avg10=0\.00 /m)
 assert.ok(+readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/)[1]>=4194304)
}
guard()
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0},plugins:[{
 name:'bagyt-synthetic-learning-fixture',
 enforce:'pre',
 configureServer(s){s.middlewares.use((req,res,next)=>{
  if(!req.url.startsWith('/__workbench_learning?'))return next()
  res.setHeader('Content-Type','text/html')
  res.end('<!doctype html><meta charset=utf-8><div id="root"></div><script type="module" src="/@id/workbench-entry"></script>')
 })},
 resolveId(id,owner){
  if(id==='workbench-entry')return id
  if(id==='./learning-catalog.mjs'&&owner?.endsWith('/learning-panel.jsx'))return 'workbench-synthetic-catalog'
 },
 load(id){
  if(id==='workbench-entry')return `
   import React from 'react';
   import {createRoot} from 'react-dom/client';
   import {LearningPanel} from '/packages/workspace/src/learning-panel.jsx';
   const memory=new Map();
   createRoot(document.getElementById('root')).render(React.createElement(LearningPanel,{
     locale:'ru',storage:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}
   }));`
  if(id==='workbench-synthetic-catalog')return `
   import {createCourseIndex} from '/packages/workspace/src/learning-course-schema.mjs';
   const n=Number(new URLSearchParams(location.search).get('n'));
   const text=s=>({ru:s,kk:s});
   const lessons=Array.from({length:n},(_,i)=>({
     id:'wb-'+i,title:text('Synthetic Lesson '+i+(i===n-1?' UniqueNeedle':'')),why:text('Synthetic fixture'),
     theory:[text('Theory')],tasks:[],sources:[]
   }));
   export const courses=[{id:'bench',subject:text('Bench'),title:text('Bench'),modules:[{id:'bench-1',name:text('Bench'),lessons}]}];
   export const searchCourses=createCourseIndex(courses);`
 }
}]})
const rows=[]
let b
try{
 await server.listen()
 const addr=server.httpServer.address()
 b=await chromium.launch({args:['--disable-gpu']})
 for(const n of cases){
  guard()
  const context=await b.newContext({viewport:{width:1280,height:800}})
  try{
   const p=await context.newPage();p.setDefaultTimeout(20000)
   const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
   let t=performance.now()
   await p.goto('http://127.0.0.1:'+addr.port+'/__workbench_learning?n='+n,{waitUntil:'domcontentloaded'})
   await p.locator('.lesson-catalog-search input').waitFor()
   const readyMs=performance.now()-t,initialLinks=await p.locator('.lesson-course a').count()
   assert.equal(initialLinks,n)
   t=performance.now()
   await p.locator('.lesson-catalog-search input').fill('UniqueNeedle')
   const result=p.locator('.lesson-catalog-results a')
   await result.waitFor()
   const searchMs=performance.now()-t
   assert.equal(await result.count(),1)
   await result.click()
   await p.getByRole('heading',{level:1,name:/UniqueNeedle/}).waitFor()
   assert.deepEqual(errors,[])
   rows.push({n,readyMs,initialLinks,searchMs})
  }finally{await context.close();writeFileSync(dest+'/result.json',JSON.stringify({scope:'Vite development harness, unmodified production LearningPanel with isolated synthetic catalogue import',version:b.version(),rows},null,2))}
 }
}finally{await b?.close();await server.close()}
