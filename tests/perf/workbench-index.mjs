import {createCourseIndex} from '../../packages/workspace/src/learning-course-schema.mjs'
import {matchingProjects,projectRows} from '../../packages/workspace/src/v1-projects-model.ts'
import {writeFileSync} from 'node:fs'
function sample(fn, count=25){
 const values=Array.from({length:count},()=>{const t=performance.now();fn();return performance.now()-t}).sort((a,b)=>a-b)
 return {p50Ms:values[Math.floor(count*.5)],p95Ms:values[Math.ceil(count*.95)-1]}
}
const catalog=[1000,10000,50000].map(n=>{
 const lessons=Array.from({length:n},(_,i)=>({title:{ru:'Измерение '+i,kk:'Өлшем '+i}}))
 const courses=[{title:{ru:'Данные',kk:'Деректер'},modules:[{name:{ru:'Практика',kk:'Тәжірибе'},lessons}]}]
 let idx
 const build=sample(()=>{idx=createCourseIndex(courses)},5)
 const query=sample(()=>idx('өлшем '+(n-1),0,8))
 return {n,build,query,resultCount:idx('өлшем '+(n-1)).total}
})
const library=[100,1000,5000].map(n=>{
 const entries=Array.from({length:n},(_,i)=>({slot:'slot-'+i,title:'Станция '+i,revision:1}))
 let rows
 const build=sample(()=>{rows=projectRows(entries,[])})
 const query=sample(()=>matchingProjects(rows,'ru','станция',false,'asc'))
 return {n,build,query}
})
const json=JSON.stringify({node:process.version,scope:'pure production functions; no DOM or storage',catalog,library},null,2)
if(process.env.BAGYT_INDEX_RESULT)writeFileSync(process.env.BAGYT_INDEX_RESULT,json+'\n')
console.log(json)
