import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {cpus,totalmem,platform,release} from 'node:os'
import {mkdirSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
const hook=registerHooks({resolve(s,c,n){
 if(/^\.\/spatial-[a-z-]+$/.test(s)&&c.parentURL?.includes('/workspace/src/spatial-'))return n(s+'.ts',c)
 return n(s,c)
}})
const {isSpatial,newSpatialNode,emptySpatial,MAX_SPATIAL_OBJECTS}=await import('../../packages/workspace/src/spatial-envelope.ts')
const {toPhysics}=await import('../../packages/workspace/src/spatial-geometry.ts')
const {createSpatialPhysics}=await import('../../packages/workspace/src/spatial-physics.ts')
const {compileSpatialProgram}=await import('../../packages/workspace/src/spatial-logic.ts')
hook.deregister()
function distribution(t){
 const a=t.toSorted((a,b)=>a-b)
 return {p50:+a[Math.ceil(a.length*.5)-1].toFixed(3),p95:+a[Math.ceil(a.length*.95)-1].toFixed(3),max:+a.at(-1).toFixed(3)}
}
function authored(count){
 return {...emptySpatial(),nodes:Array.from({length:count},(_,i)=>{
  const dynamic=i%2===0
  return {...newSpatialNode(dynamic?'box':'plane','ru'),id:'bench-'+i,position:[i%12*1.15,dynamic?1.2+(i%4)*.4:.10,Math.floor(i/12)*1.13]}
 })}
}
const scenes=[]
for(const n of [50,MAX_SPATIAL_OBJECTS,200,1000]){
 const document=authored(n),serialized=JSON.stringify(document)
 const b=performance.now(),valid=isSpatial(document),validationMs=performance.now()-b
 const row={objects:n,dynamic:Math.ceil(n/2),static:Math.floor(n/2),validationMs:+validationMs.toFixed(3),
   docBytes:Buffer.byteLength(serialized),workspaceAccepted:valid}
 if(valid){
  const t=performance.now(),world=createSpatialPhysics(toPhysics(document),{gravity:9.81})
  row.createWorldMs=+(performance.now()-t).toFixed(3)
  for(let i=0;i<100;i++)world.step({})
  const startRss=process.memoryUsage().rss, tick=[]
  for(let i=0;i<360;i++){const now=performance.now();world.step({});tick.push(performance.now()-now)}
  row.stepMs=distribution(tick);row.rssDeltaBytes=process.memoryUsage().rss-startRss;row.simulatedS=6;row.samples=360
  assert.equal(world.snapshot().objects.length,n)
  world.dispose()
 }else assert.ok(n>MAX_SPATIAL_OBJECTS)
 scenes.push(row)
}
const programs=[]
for(const n of [60,80,100,500,2000]){
 const nodes=Array.from({length:n},(_,i)=>({
  id:'n'+i,kind:i===0?'SWITCH':i+1===n?'OUTPUT':'NOT',x:0,y:0,
  ...(i===0?{value:true}:i+1===n?{name:'MOTOR'}:{})
 }))
 const spec={language:'GATES',text:'',nodes,edges:nodes.slice(1).map((q,i)=>({from:nodes[i].id,to:q.id,port:0}))}
 const t=performance.now(),comp=compileSpatialProgram(spec),compileMs=performance.now()-t
 const row={nodes:n,compileMs:+compileMs.toFixed(3),accepted:comp.diagnostics.length===0}
 if(row.accepted){
  const run=comp.createRuntime(),samples=[]
  for(let i=0;i<300;i++){const c=performance.now();const o=run.step({});samples.push(performance.now()-c);assert.equal(typeof o.MOTOR,'boolean')}
  row.stepMs=distribution(samples)
 }else assert.ok(n>80)
 programs.push(row)
}
const result={kind:'Node CPU only; no renderer, UI or GPU',node:process.version,platform:platform(),kernel:release(),cpu:cpus()[0]?.model,ramBytes:totalmem(),scenes,programs}
const output=process.env.BAGYT_SCALE_RESULT
if(output){mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(result,null,2)+'\n')}
console.log(JSON.stringify(result,null,2))

