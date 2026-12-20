import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSpatialPhysics, physicsStep} from '../src/spatial-physics.ts'

const object=(id,kind,position,extra={})=>({id,kind,position,quaternion:[0,0,0,1],size:[.4,.4,.4],
  body:kind==='box'?'dynamic':'static',mass:1,friction:.8,restitution:.15,
  speed:0,acceleration:2,interval:1,enabled:false,input:'',output:'',reverse:'',...extra})
const item=(f,id)=>f.objects.find(o=>o.id===id)
const advance=(p,n,out={},manual={})=>{let f=p.snapshot();while(n--)f=p.step(out,manual);return f}
const deck=(id,x,output='RUN')=>object(id,'conveyor',[x,1,0],{size:[2,.2,1],speed:1,output,reverse:'REV'})
const parcel=(id,x,y=1.55,z=0)=>object(id,'box',[x,y,z])

test('gravity, stable support, dynamic-on-dynamic contact and settling',()=>{
  const model=[parcel('lower',0,.4),parcel('upper',0,2)]
  const sim=createSpatialPhysics(model)
  const first=advance(sim,12)
  assert.ok(item(first,'upper').velocity[1]<-1)
  const landed=advance(sim,90)
  assert.ok(Math.abs(item(landed,'lower').position[1]-.2)<.02)
  assert.ok(Math.abs(item(landed,'upper').position[1]-.6)<.03)
  assert.ok(landed.contacts>=2)
  assert.ok(item(landed,'upper').velocity.every(v=>Math.abs(v)<.03))
  assert.deepEqual(landed,advance(createSpatialPhysics(model),102))
  assert.equal(landed.time,102*physicsStep)
  sim.dispose()
  assert.throws(()=>sim.step({}),/disposed/)
})

test('belt contact accelerates continuously, reverses and brakes; sensor is non-solid',()=>{
  const sim=createSpatialPhysics([deck('belt',0),parcel('box',-.66),
    object('eye','sensor',[-.21,1.38,0],{size:[.13,.53,.7],body:'none',input:'PRESENT'}),
    object('start','switch',[0,0,0],{body:'none',input:'MANUAL'})])
  const start=advance(sim,12,{RUN:true},{start:true})
  assert.ok(Math.abs(start.mechanisms.belt.speed-.4)<1e-9)
  assert.equal(start.inputs.MANUAL,true)
  let entered=false,left=false
  for(let i=0;i<70;i++){
    const f=sim.step({RUN:true})
    if(f.inputs.PRESENT)entered=true
    else if(entered)left=true
    if(left)break
  }
  assert.ok(entered&&left)
  assert.ok(item(sim.snapshot(),'box').position[0]>.05)
  const turn=advance(sim,15,{RUN:true,REV:true})
  assert.ok(turn.mechanisms.belt.speed>.45&&turn.mechanisms.belt.speed<.55)
  const reverse=advance(sim,38,{RUN:true,REV:true})
  assert.ok(reverse.mechanisms.belt.speed<-.7)
  assert.ok(item(reverse,'box').velocity[0]<-.55)
  const halt=advance(sim,90,{})
  assert.equal(halt.mechanisms.belt.speed,0)
  assert.ok(Math.abs(item(halt,'box').velocity[0])<.03)
})

test('two separate boxes collide, transfer between belts, and fall off the last edge',()=>{
  const scene=[deck('a',-1.002),deck('b',1.002,'NEXT'),parcel('rear',-1.68),parcel('front',-.74)]
  const sim=createSpatialPhysics(scene)
  advance(sim,25,{})
  const base=sim.snapshot()
  assert.ok(item(base,'front').position[0]-item(base,'rear').position[0]>.8)
  let reached=false, fell=false
  for(let t=0;t<440;t++){
    const f=sim.step({RUN:true,NEXT:t>=90})
    reached ||= item(f,'front').position[0]>.35 && item(f,'front').position[1]>1.1
    fell ||= item(f,'front').position[0]>1.8 && item(f,'front').position[1]<.8
  }
  assert.ok(reached&&fell)
  // An obstruction makes the front parcel stop; the rear eventually contacts it instead of traversing it.
  const stop=object('stop','obstacle',[-.33,1.36,0],{size:[.18,.52,1]})
  const jam=createSpatialPhysics([deck('a',-1),parcel('rear',-1.65),parcel('front',-.77),stop])
  const initial=advance(jam,25)
  const packed=advance(jam,180,{RUN:true})
  const separation=(f)=>item(f,'front').position[0]-item(f,'rear').position[0]
  assert.ok(separation(initial)>.8)
  assert.ok(separation(packed)>.35&&separation(packed)<.46,`actual separation ${separation(packed)}`)
  const x=item(packed,'rear').position[0]
  const later=advance(jam,60,{RUN:true})
  assert.ok(Math.abs(item(later,'rear').position[0]-x)<.11)
  assert.ok(item(later,'front').position[0]<-.55)
})

test('off-center kinematic push rotates a dynamic box; stationary obstacle retains its transform',()=>{
  const sim=createSpatialPhysics([
    object('slide','pusher',[-.6,.2,.17],{body:'kinematic',size:[.3,.3,.12],output:'EXTEND'}),
    parcel('box',0,.2),object('stop','obstacle',[3,.2,0]),
  ])
  const f=advance(sim,60,{EXTEND:true})
  assert.ok(item(f,'slide').position[0]>-.35)
  assert.ok(item(f,'box').position[0]>.01)
  assert.ok(item(f,'box').quaternion.slice(0,3).some(x=>Math.abs(x)>.006))
  assert.deepEqual(item(f,'stop').position,[3,.2,0])
})

test('source creates physical parcels with project-local stable ids; diagnostic shape sizes reflect the solver',()=>{
  const sim=createSpatialPhysics([
    object('spring','source',[0,1,0],{size:[.4,.2,.4],output:'FEED'}),
    object('ball','sphere',[1,1,0],{body:'dynamic',size:[.4,.8,.6]}),
  ])
  const f=sim.step({FEED:true})
  assert.ok(f.events.includes('spawn:spring'))
  assert.ok(item(f,'@source-box:1').velocity[1]<0)
  assert.deepEqual(f.colliders.find(r=>r.id==='ball').size,[.4,.4,.4])
  const final=advance(sim,60)
  assert.ok(item(final,'@source-box:1').position[1]<1.3)
})

test('material restitution changes rebound on a stationary platform',()=>{
  function rebound(restitution){
    const p=createSpatialPhysics([
      object('rubber','support',[0,.5,0],{size:[3,.2,3],restitution:1}),
      object('ball','sphere',[0,2,0],{body:'dynamic',size:[.4,.4,.4],restitution}),
    ])
    let max=0
    for(let i=0;i<70;i++)max=Math.max(item(p.step({}),'ball').velocity[1],max)
    return max
  }
  assert.ok(rebound(.85)>rebound(0)+1)
})

test('PLC operates a virtual sorter as a bounded angular gate, not as object teleportation',()=>{
  const p=createSpatialPhysics([object('gate','sorter',[0,1,0],{size:[1,.3,.15],output:'SORT'})])
  const open=advance(p,36,{SORT:true})
  assert.ok(item(open,'gate').quaternion[1]>.48)
  assert.ok(open.mechanisms.gate.phase>1.04)
  assert.deepEqual(item(open,'gate').position,[0,1,0])
  const closed=advance(p,36,{SORT:false})
  assert.ok(Math.abs(item(closed,'gate').quaternion[1])<.001)
})

test('ghost source does not collide; a hollow bin physically catches and counts the released box',()=>{
  const p=createSpatialPhysics([
    object('feed','source',[0,2,0],{body:'none',size:[.75,.3,.75],output:'FEED'}),
    object('bin','bin',[0,.45,0],{input:'CAUGHT',size:[1,.66,1]}),
    object('roll','roller',[3,1,0],{size:[.28,.28,1.06]}),
  ])
  const f=p.step({FEED:true})
  assert.ok(!f.colliders.some(o=>o.id==='feed'))
  assert.ok(item(f,'@source-box:1').position[1]<1.65)
  assert.equal(f.colliders.filter(o=>o.id==='bin').length,5)
  assert.deepEqual(f.colliders.find(o=>o.id==='roll').size,[.28,.28,1.06])
  const stopped=advance(p,70)
  assert.equal(stopped.inputs.CAUGHT,true)
  assert.equal(stopped.mechanisms.bin.value,1)
  assert.ok(Math.abs(item(stopped,'@source-box:1').position[1]-.4)<.025)
})

test('simulation keeps valid extended world coordinates and acceleration, without silent clamping',()=>{
  const sim=createSpatialPhysics([object('b','conveyor',[351,1,-401],{speed:2,acceleration:30,enabled:true})])
  assert.deepEqual(item(sim.snapshot(),'b').position,[351,1,-401])
  assert.equal(sim.step({}).mechanisms.b.speed,.5)
  assert.throws(()=>createSpatialPhysics([parcel('far',2001)]),/world-position/)
})
