import {
  Body, Box, ContactEquation, Cylinder, FrictionEquation, GSSolver, Material,
  Plane, Quaternion, SAPBroadphase, Sphere, Vec3 as V3, World,
} from 'cannon-es'

export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]
export type PhysicsObject = {
  id: string
  kind: 'group'|'box'|'sphere'|'cylinder'|'plane'|'conveyor'|'roller'|'sensor'|'switch'|'button'|'indicator'|'counter'|'pusher'|'sorter'|'source'|'bin'|'support'|'obstacle'
  position: Vec3; quaternion: Quat; size: Vec3
  body: 'static'|'dynamic'|'kinematic'|'none'; mass: number; friction: number; restitution: number
  speed: number; acceleration: number; interval: number; enabled: boolean
  input: string; output: string; reverse: string
}
export type PhysicsFrame = {
  time: number; tick: number
  objects: ReadonlyArray<{id: string; position: Vec3; quaternion: Quat; size?: Vec3; kind?: PhysicsObject['kind']; velocity: Vec3}>
  colliders: ReadonlyArray<{id:string; position:Vec3; quaternion:Quat; size:Vec3; kind:PhysicsObject['kind']; sensor:boolean; part?:number}>
  mechanisms: Record<string, {speed: number; phase: number; value?: number; active?: boolean}>
  inputs: Record<string, boolean>
  contacts: number; events?: string[]
}

export const physicsStep = 1 / 60
const maxBodies = 192
const own = (map: Record<string,boolean>, key: string) => Object.prototype.hasOwnProperty.call(map,key)
const limit = (n: number, min: number, max: number, fallback: number) => Number.isFinite(n) ? Math.min(max, Math.max(min,n)) : fallback
const xyz = (v: V3): Vec3 => [v.x,v.y,v.z]
const quat = (v: Quaternion): Quat => [v.x,v.y,v.z,v.w]
const up = new V3(0,1,0)
const axis = new V3(1,0,0)

type Runtime = {
  o:PhysicsObject; body:Body; origin:V3; forward:V3; normal:V3
  top:number; speed:number; phase:number; sensor:boolean; ghost:boolean; baseTop:number; count:number; occupants:Set<number>; nextSpawn:number; extension:number
}
const belt = (kind:PhysicsObject['kind']) => kind==='conveyor'||kind==='roller'
const signal = (kind:PhysicsObject['kind']) => ['sensor','counter','bin','switch','button','indicator'].includes(kind)
const unpackBody = (description: PhysicsObject['body']) => description==='dynamic'?Body.DYNAMIC:description==='kinematic'?Body.KINEMATIC:Body.STATIC

/** Slip targets are applied within the contact solver, not to object transforms. */
class SurfaceSolver extends GSSolver {
  surfaces = new Map<number, Runtime>()
  override solve(dt:number, world:World) {
    const modified: FrictionEquation[] = []
    for(const eq of this.equations){
      if(!(eq instanceof FrictionEquation))continue
      const surfaceA = this.surfaces.get(eq.bi.id), surfaceB = this.surfaces.get(eq.bj.id)
      const slip = (r:Runtime|undefined, arm:V3) =>
        r && Math.abs(r.normal.dot(arm)-r.top)<.025 && Math.abs(r.normal.dot(eq.t))<.08
          ? r.speed*r.forward.dot(eq.t):0
      const target = slip(surfaceA,eq.ri) - slip(surfaceB,eq.rj)
      if(!target) continue
      eq.computeB = h => FrictionEquation.prototype.computeB.call(eq,h) + eq.b * target
      modified.push(eq)
    }
    try { return super.solve(dt,world) }
    finally { for(const eq of modified) Reflect.deleteProperty(eq,'computeB') }
  }
}

export function createSpatialPhysics(objects:readonly PhysicsObject[], options:{gravity?:number}={}) {
  const g = limit(options.gravity ?? 9.81,-30,30,9.81)
  const solver = new SurfaceSolver()
  solver.iterations=20
  const world = new World({gravity:new V3(0,-g,0),solver,allowSleep:false})
  world.broadphase = new SAPBroadphase(world)
  const runtime = new Map<string,Runtime>(), byBody = new Map<number,Runtime>()
  const materials = new Map<string,Material>()
  const floor = new Body({mass:0,material:new Material({friction:.7,restitution:.08})})
  floor.addShape(new Plane())
  floor.quaternion.setFromEuler(-Math.PI/2,0,0)
  world.addBody(floor)
  let tick=0, contacts=0, disposed=false, serial=0
  let events:string[]=[]
  let inputs:Record<string,boolean>=Object.create(null)

  function create(o:PhysicsObject, sensor=false, id=o.id) {
    if (runtime.size>=maxBodies || runtime.has(id) || id.length>125) return
    const [x,y,z] = o.size.map(n=>limit(n,.025,100,1)) as Vec3
    const [px,py,pz]=o.position
    if(o.position.some(n=>!Number.isFinite(n)||Math.abs(n)>2000))throw new Error('world-position')
    const q=new Quaternion(...o.quaternion.map((n,i)=>limit(n,-1,1,i===3?1:0)) as Quat)
    if(!Math.hypot(q.x,q.y,q.z,q.w))q.set(0,0,0,1)
    q.normalize()
    const friction=limit(o.friction,0,1,.55), restitution=limit(o.restitution,0,1,.08)
    const key=friction+'/'+restitution
    let material=materials.get(key)
    if(!material){ material=new Material({friction,restitution});materials.set(key,material) }
    const ghost=!sensor&&o.body==='none'
    const type=sensor?Body.STATIC:(o.kind==='pusher'||o.kind==='sorter')?Body.KINEMATIC:unpackBody(o.body)
    const body=new Body({type,mass:type===Body.DYNAMIC?limit(o.mass,.01,500,1):0,
      position:new V3(px,py,pz),quaternion:q,material,isTrigger:sensor,linearDamping:.005,angularDamping:.01})
    const radius=Math.min(x,z)*.5
    const shape=!sensor&&o.kind==='sphere'?new Sphere(Math.min(x,y,z)*.5)
      : !sensor&&o.kind==='cylinder'?new Cylinder(radius,radius,y,14)
      : new Box(new V3(x*.5,y*.5,z*.5))
    let baseTop=y/2
    if(!ghost&&o.kind==='bin'&&!sensor){
      const wall=Math.min(.10,x*.22,z*.22), base=Math.min(.10,y*.30), upper=(y-base)/2
      const attach=(a:number,b:number,c:number, i:number,j:number,k:number)=>
        body.addShape(new Box(new V3(a/2,b/2,c/2)),new V3(i,j,k))
      attach(x,base,z,0,(base-y)/2,0)
      attach(wall,y-base,z,(wall-x)/2,base/2,0)
      attach(wall,y-base,z,(x-wall)/2,base/2,0)
      attach(x-2*wall,upper*2,wall,0,base/2,(wall-z)/2)
      attach(x-2*wall,upper*2,wall,0,base/2,(z-wall)/2)
      baseTop=base-y/2
    }else if(!ghost) body.addShape(shape)
    const r:Runtime={o:{...o,id,size:[x,y,z]},body,origin:body.position.clone(),
      forward:q.vmult(axis),normal:q.vmult(up),top:y/2,speed:0,phase:0,sensor,ghost,baseTop,count:0,occupants:new Set(),nextSpawn:0,extension:0}
    runtime.set(id,r)
    if(!ghost){
      byBody.set(body.id,r)
      if(!sensor&&belt(o.kind)) solver.surfaces.set(body.id,r)
      world.addBody(body)
    }
    return r
  }
  for(const o of objects){
    if(o.kind==='sensor'||o.kind==='counter')create(o,true)
    else if(o.kind==='source'||(o.kind!=='group'&&o.body!=='none')) create(o)
  }

  const detected=new Map<string,Set<number>>()
  function updateSignals(outputs:Record<string,boolean>,manual:Record<string,boolean>){
    detected.clear()
    contacts=0
    for(const e of world.contacts as readonly ContactEquation[]){
      const a=byBody.get(e.bi.id), b=byBody.get(e.bj.id)
      const sensor=a?.sensor?a:b?.sensor?b:null
      const item=sensor===a?b:a
      if(sensor&&item?.body.type===Body.DYNAMIC){
        let ids=detected.get(sensor.o.id)
        if(!ids) detected.set(sensor.o.id,ids=new Set())
        ids.add(item.body.id)
      }else if(!sensor&&e.enabled) contacts++
    }
    const next:Record<string,boolean>=Object.create(null)
    for(const o of objects){
      if(!signal(o.kind))continue
      const r=runtime.get(o.id)
      let on=false
      if(o.kind==='switch'||o.kind==='button') on=own(manual,o.id)?manual[o.id]===true:o.enabled
      else if(o.kind==='indicator') on=command(o,outputs)
      else if(r&&r.sensor){
        const current=detected.get(o.id)??new Set<number>()
        on=current.size>0
        for(const id of current)if(!r.occupants.has(id)) r.count++
        if(!r.occupants.size&&current.size)events.push('enter:'+o.id)
        if(r.occupants.size&&!current.size)events.push('exit:'+o.id)
        r.occupants=current
      }else if(r&&o.kind==='bin'){
        const current=new Set<number>()
        const inverse=r.body.quaternion.conjugate()
        for(const e of runtime.values()){
          if(e.body.type!==Body.DYNAMIC||e===r)continue
          const p=inverse.vmult(e.body.position.vsub(r.body.position))
          if(Math.abs(p.x)<=r.o.size[0]*.5&&Math.abs(p.z)<=r.o.size[2]*.5&&p.y>=r.baseTop&&p.y<=r.top+.18)current.add(e.body.id)
        }
        for(const id of current)if(!r.occupants.has(id))r.count++
        r.occupants=current
        on=current.size>0
      }
      if(o.input) next[o.input] = !!next[o.input] || on
      values[o.id]=on
    }
    inputs=next
  }
  const values:Record<string,boolean>=Object.create(null)
  function command(o:PhysicsObject, outputs:Record<string,boolean>) {
    return o.output?own(outputs,o.output)&&outputs[o.output]===true:o.enabled
  }
  function snapshot():PhysicsFrame {
    const mechanisms:PhysicsFrame['mechanisms']=Object.create(null)
    const objectsInWorld:PhysicsFrame['objects'][number][]=[]
    const colliders:PhysicsFrame['colliders'][number][]=[]
    for (const r of runtime.values()){
      const {o,body}=r
      const shape={id:o.id,position:xyz(body.position),quaternion:quat(body.quaternion),kind:o.kind,size:[...o.size] as Vec3}
      if(!r.sensor&&!r.ghost)objectsInWorld.push({...shape,velocity:xyz(body.velocity)})
      body.shapes.forEach((edge,i)=>{
        const effective=edge instanceof Sphere?[2*edge.radius,2*edge.radius,2*edge.radius] as Vec3:edge instanceof Cylinder
          ? [2*edge.radiusTop,o.size[1],2*edge.radiusTop] as Vec3:edge instanceof Box
          ? xyz(edge.halfExtents.scale(2)):shape.size
        const offset=body.quaternion.vmult(body.shapeOffsets[i]!)
        const q=body.quaternion.mult(body.shapeOrientations[i]!)
        colliders.push({...shape,position:xyz(body.position.vadd(offset)),quaternion:quat(q),size:effective,
          sensor:r.sensor,...(body.shapes.length>1?{part:i}:{})})
      })
      if(belt(o.kind)||o.kind==='pusher'||o.kind==='sorter')
        mechanisms[o.id]={speed:r.speed,phase:r.phase,active:Math.abs(r.speed)>1e-5}
      if(o.kind==='source') mechanisms[o.id]={speed:0,phase:0,value:r.count,active:!!values[o.id]}
      if(o.kind==='sensor'||o.kind==='counter'||o.kind==='bin')
        mechanisms[o.id]={speed:0,phase:0,value:r.count,active:!!values[o.id]}
    }
    for(const o of objects)if(signal(o.kind)&&!mechanisms[o.id])
      mechanisms[o.id]={speed:0,phase:0,active:!!values[o.id]}
    return {tick,time:tick*physicsStep,objects:objectsInWorld,colliders,mechanisms,contacts,inputs:{...inputs},events:[...events]}
  }
  function step(outputs:Record<string,boolean>,manual:Record<string,boolean>={}):PhysicsFrame{
    if(disposed)throw new Error('physics-disposed')
    events=[]
    const time=tick*physicsStep
    for(const r of runtime.values()){
      const {o,body}=r
      if(belt(o.kind)){
        const target=command(o,outputs)?limit(o.speed,-8,8,0)*(o.reverse&&own(outputs,o.reverse)&&outputs[o.reverse]?-1:1):0
        const delta=limit(o.acceleration,.05,30,1.5)*physicsStep
        r.speed+=Math.max(-delta,Math.min(delta,target-r.speed))
        r.phase+=r.speed*physicsStep
      }else if(o.kind==='pusher'){
        const desired=command(o,outputs)?Math.max(.15,r.o.size[0]):0
        const delta=Math.max(-physicsStep*2,Math.min(physicsStep*2,desired-r.extension))
        r.extension+=delta
        r.speed=delta/physicsStep
        r.phase=r.extension
        body.velocity.copy(r.forward.scale(r.speed))
      }else if(o.kind==='sorter'){
        const desired=command(o,outputs)?Math.PI/3:0
        const delta=Math.max(-physicsStep*2,Math.min(physicsStep*2,desired-r.extension))
        r.extension+=delta
        r.speed=delta/physicsStep
        r.phase=r.extension
        body.angularVelocity.copy(r.normal.scale(r.speed))
      }else if(o.kind==='source'){
        const on=command(o,outputs)
        values[o.id]=on
        if(!on||time<r.nextSpawn||runtime.size>=maxBodies)continue
        r.nextSpawn=time+limit(o.interval,.10,120,2)
        const pos=r.origin.vadd(r.normal.scale((r.top+.23)*(r.ghost?-1:1)))
        if([...runtime.values()].some(other=>other.body.type===Body.DYNAMIC&&other.body.position.distanceSquared(pos)<.19))continue
        let newId:string
        do{newId='@source-box:'+ ++serial}while(runtime.has(newId)||objects.some(item=>item.id===newId))
        create({...o,id:newId,kind:'box',position:xyz(pos),size:[.36,.36,.36],body:'dynamic',mass:1},false)
        r.count++
        events.push('spawn:'+o.id)
      }
    }
    world.step(physicsStep)
    tick++
    updateSignals(outputs,manual)
    for(const [id,r] of runtime){
      if(r.body.type===Body.DYNAMIC&&r.body.position.y< -35){
        runtime.delete(id);byBody.delete(r.body.id);world.removeBody(r.body);events.push('outside:'+id)
      }
    }
    return snapshot()
  }
  function dispose(){
    if(disposed)return
    disposed=true
    for(const b of [...world.bodies])world.removeBody(b)
    runtime.clear();byBody.clear();solver.surfaces.clear();materials.clear()
  }
  // Static signal values exist even before the first physics tick.
  updateSignals({}, {})
  return {snapshot,step,dispose}
}
