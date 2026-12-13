import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, analyze, encodeProject, MAX_ITEMS, newProject, planRoute, type Item, type Project, type RoutePoint } from '../src/index.ts'

const block=(x:number,y:number,width:number,depth:number,id='wall'):Item =>
  ({id,kind:'display',label:'Стенд',x,y,width,depth})
function room(width:number,depth:number,items:Item[]=[]):Project {
  return {v:1,id:'exhibit',title:'Көрме',room:{width,depth},items}
}

test('exhibition: changing the visitor square or moving the display has distinct consequences',()=>{
  const p=apply(newProject('Көрме','route'),{ type:'move',id:'display-1',x:470,y:70 })
  const saved=encodeProject(p)
  assert.equal(planRoute(p).status,'blocked-end')
  assert.equal(planRoute(p,60).lengthCm,940)
  const wider=apply(p,{ type:'move',id:'display-1',x:415,y:70 })
  assert.equal(planRoute(wider).lengthCm,820)
  assert.equal(encodeProject(p),saved)
})

test('a clear strip is neither required nor sufficient; touching is legal but tunnelling is not',()=>{
  const exact=room(80,60,[block(37,0,1,47)])
  assert.equal(planRoute(exact,13).status,'found')
  assert.equal(planRoute(exact,14).status,'no-path')
  const separated=room(80,60,[block(37,0,1,60)])
  assert.ok(analyze(separated).rightPassage>=13)
  assert.equal(planRoute(separated,13).status,'no-path')
  const detour=room(80,60,[block(62,32,18,2),block(17,39,4,21,'second')])
  assert.equal(analyze(detour).rightPassage,0)
  const route=planRoute(detour,12)
  assert.equal(route.status,'found')
  assert.ok(route.points.length>=4)
  assert.deepEqual(planRoute({...detour,items:detour.items.toReversed()},12),route)
})

test('blocked endpoints, coincident points, degenerate rooms and untrusted input',()=>{
  const p=room(40,40,[block(0,0,1,1)])
  const bad={x:5,y:5}, free={x:8.5,y:8}, outside={x:50,y:17}
  assert.equal(planRoute(p,10,bad,free).status,'blocked-start')
  assert.equal(planRoute(p,10,free,bad).status,'blocked-end')
  assert.equal(planRoute(p,10,bad,outside).status,'blocked-both')
  assert.deepEqual(planRoute(p,10,free,free).points,[free])
  assert.equal(planRoute(p,41).status,'too-wide')
  assert.equal(planRoute(room(20,30),20).lengthCm,10)
  assert.equal(planRoute(room(30,20),20).lengthCm,10)
  assert.deepEqual(planRoute(room(1,1),1).points,[{x:0.5,y:0.5}])
  for (const width of [0,-1,1.5,NaN,Infinity]) assert.throws(()=>planRoute(p,width))
  for (const x of [NaN,Infinity,0.1]) assert.throws(()=>planRoute(p,10,{x,y:8}))
  assert.throws(()=>planRoute(room(40,40,[block(39,39,2,1)])))
  assert.throws(()=>planRoute(room(40,40,Array(MAX_ITEMS+1).fill(block(0,0,1,1)))))
})

// Independent oracle: place a real k × k tile on an integer pixel floor.
// This does not expand rectangles or use compressed centre coordinates.
function tileOracle(p:Project,k:number){
  const {width:w,depth:d}=p.room
  const floor=new Uint8Array(w*d)
  for(const box of p.items)
    for(let y=box.y;y<box.y+box.depth;y++)
      for(let x=box.x;x<box.x+box.width;x++)floor[y*w+x]=1
  const free=(x:number,y:number)=>{
    if(x<0||x+k>w||y<0||y+k>d)return false
    for(let j=y;j<y+k;j++)
      for(let i=x;i<x+k;i++)if(floor[j*w+i])return false
    return true
  }
  const reach=(a:RoutePoint,b:RoutePoint)=>{
    if(!free(a.x,a.y))return free(b.x,b.y)?'blocked-start':'blocked-both'
    if(!free(b.x,b.y))return 'blocked-end'
    const seen=new Set<number>(),stack=[a]
    while(stack.length){
      const {x,y}=stack.pop()!
      if(x===b.x&&y===b.y)return 'found'
      if(seen.has(y*w+x)||!free(x,y))continue
      seen.add(y*w+x)
      stack.push({x:x-1,y},{x:x+1,y},{x,y:y-1},{x,y:y+1})
    }
    return 'no-path'
  }
  return {free,reach}
}

test('1,200 shuffled plans: compare reachability to an independent 1 cm tile oracle and walk every segment',()=>{
  let seed=197912
  const random=(n:number)=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*n)
  const counts:Record<string,number>={}
  for(let run=0;run<1200;run++){
    const w=6+random(21),d=6+random(21),k=1+random(Math.min(w,d,7))
    const items=Array.from({length:random(13)},(_,i)=>{
      const x=random(w),y=random(d)
      return block(x,y,1+random(Math.min(w-x,7)),1+random(Math.min(d-y,7)),'p'+i)
    })
    const p=room(w,d,items)
    const a=run%2?{x:random(w-k+1),y:random(d-k+1)}:{x:0,y:d-k}
    const b=run%2?{x:random(w-k+1),y:random(d-k+1)}:{x:w-k,y:0}
    const center=(q:RoutePoint)=>({x:q.x+k/2,y:q.y+k/2})
    const expected=tileOracle(p,k)
    const route=planRoute(p,k,center(a),center(b))
    assert.equal(route.status,expected.reach(a,b),'seed iteration '+run)
    counts[route.status]=(counts[route.status]??0)+1
    if(route.status!=='found'){
      assert.deepEqual(route.points,[]);assert.equal(route.lengthCm,0);continue
    }
    assert.deepEqual(route.points[0],center(a))
    assert.deepEqual(route.points.at(-1),center(b))
    let length=0
    for(let i=1;i<route.points.length;i++){
      const u=route.points[i-1]!, v=route.points[i]!
      const dx=Math.sign(v.x-u.x),dy=Math.sign(v.y-u.y)
      assert.equal(Math.abs(dx)+Math.abs(dy),1)
      const span=Math.abs(v.x-u.x)+Math.abs(v.y-u.y)
      for(let j=0;j<=span;j++)assert.ok(expected.free(u.x-k/2+dx*j,u.y-k/2+dy*j))
      length+=span
    }
    assert.equal(length,route.lengthCm)
  }
  assert.deepEqual(Object.keys(counts).sort(),['blocked-both','blocked-end','blocked-start','found','no-path'])
})

test('large sparse plans are bounded by item count, not 100,000² floor size',()=>{
  const items=Array.from({length:MAX_ITEMS},(_,i)=>block(200+i*350,200+i*320,12,15,'p'+i))
  const result=planRoute(room(100000,100000,items),50)
  assert.equal(result.status,'found')
  assert.equal(result.lengthCm,199900)
})
