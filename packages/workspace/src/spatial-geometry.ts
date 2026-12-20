import {Box3,Euler,Matrix3,Matrix4,Quaternion,Vector3,MathUtils} from 'three'
import {newSpatialNode,validSpatialNodes,MAX_SPATIAL_OBJECTS,type SpatialKind,type SpatialNode,type SpatialScene,type Quat,type Vec} from './spatial-envelope.ts'
import type {PhysicsObject} from './spatial-physics.ts'

const unit=new Vector3(1,1,1)
const asRotation=(r:Vec)=>new Quaternion().setFromEuler(new Euler(...r.map(MathUtils.degToRad) as Vec,'XYZ'))
const vec=(v:Vector3):Vec=>v.toArray().map(x=>Math.round(x*1e6)/1e6) as Vec
const degrees=(q:Quaternion):Vec=>vec(new Vector3().fromArray(new Euler().setFromQuaternion(q,'XYZ').toArray().slice(0,3).map(v=>MathUtils.radToDeg(v as number))))
export function transforms(nodes:readonly SpatialNode[]){
 const local=new Map(nodes.map(n=>[n.id,n]))
 const cache=new Map<string,Matrix4>()
 function find(id:string):Matrix4 {
  const existing=cache.get(id)
  if(existing)return existing
  const n=local.get(id)
  if(!n)return new Matrix4()
  const result=new Matrix4().compose(new Vector3(...n.position),asRotation(n.rotation),new Vector3(...n.scale))
  if(n.parent)result.premultiply(find(n.parent))
  cache.set(id,result)
  return result
 }
 for(const n of nodes)find(n.id)
 return cache
}
/** Euclidean distance between two authored pivots, including all parent
 * transforms. This is not surface clearance or a simulated contact. */
export function sceneDistance(nodes:readonly SpatialNode[],a:string,b:string){
 if(a===b)return null
 const world=transforms(nodes),first=world.get(a),second=world.get(b)
 if(!first||!second)return null
 const offset=new Vector3().setFromMatrixPosition(second).sub(new Vector3().setFromMatrixPosition(first))
 return {distance:offset.length(),delta:vec(offset)}
}
export function pose(m:Matrix4){
 const point=new Vector3(),orientation=new Quaternion(),scale=new Vector3()
 m.decompose(point,orientation,scale)
 orientation.normalize()
 return {point,orientation,scale}
}
export function shapeMatrix(n:SpatialNode,m:Matrix4){
 return m.clone().multiply(new Matrix4().makeTranslation(-n.pivot[0],-n.pivot[1],-n.pivot[2]))
}
function decomposeNode(n:SpatialNode,m:Matrix4){
 const {point,orientation,scale}=pose(m)
 const tested=new Matrix4().compose(point,orientation,scale)
 if(tested.elements.some((x,i)=>Math.abs(x-m.elements[i]!)>1e-5))throw new Error('shear')
 return {...n,position:vec(point),rotation:degrees(orientation),scale:vec(scale)}
}
export function geometryBounds(n:SpatialNode,world:Matrix4){
 const half=new Vector3(...n.size).multiplyScalar(.5)
 return new Box3(half.clone().negate(),half).applyMatrix4(shapeMatrix(n,world))
}
function projectedRadius(n:SpatialNode,m:Matrix4,axis:Vector3){
 const e=m.elements,{x,y,z}=axis
 const a=(x*e[0]!+y*e[1]!+z*e[2]!)*n.size[0]*.5
 const b=(x*e[4]!+y*e[5]!+z*e[6]!)*n.size[1]*.5
 const c=(x*e[8]!+y*e[9]!+z*e[10]!)*n.size[2]*.5
 if(n.kind==='sphere')return Math.hypot(a,b,c)
 if(n.kind==='cylinder')return Math.hypot(a,c)+Math.abs(b)
 return Math.abs(a)+Math.abs(b)+Math.abs(c)
}
/** A local face stays perpendicular to world tangents even when its parent
 * applies a non-uniform scale. Treat it as a normal, not as a direction. */
export function sceneSurfaceNormal(local:Vector3,world:Matrix4){
 return local.clone().applyNormalMatrix(new Matrix3().getNormalMatrix(world))
}
/** Signed normal gap between a plane and an authored nominal solid.
 * This is not a simulation, a collision margin or mesh-to-mesh clearance. */
export function sceneSurfaceGap(n:SpatialNode,world:Matrix4,hit:Vector3,normal:Vector3){
 const center=new Vector3().setFromMatrixPosition(shapeMatrix(n,world))
 return center.sub(hit).dot(normal)-projectedRadius(n,world,normal)
}

export function roots(nodes:readonly SpatialNode[],chosen:readonly string[]){
 const set=new Set(chosen), map=new Map(nodes.map(n=>[n.id,n]))
 return nodes.filter(n=>{
  if(!set.has(n.id))return false
  for(let p=n.parent;p;p=map.get(p)?.parent??null)if(set.has(p))return false
  return true
 })
}
export function descendants(nodes:readonly SpatialNode[],ids:readonly string[]){
 const set=new Set(ids)
 for(let pass=0;pass<nodes.length;pass++){
  let grew=false
  for(const n of nodes)if(n.parent&&set.has(n.parent)&&!set.has(n.id)){set.add(n.id);grew=true}
  if(!grew)break
 }
 return set
}
// A mesh can contribute multiple triangle hits; cycle objects, not faces.
export function nextOverlap(hits:readonly string[],selected:readonly string[]){
 const ids=[...new Set(hits)]
 return ids[(ids.indexOf(selected.at(-1)??'')+1)%ids.length]??null
}
export function translateSelection(nodes:SpatialNode[],ids:readonly string[],axis:number,value:number){
 const delta=new Vector3().setComponent(axis,value)
 const next=editWithMatrix(nodes,ids,new Matrix4().makeTranslation(delta.x,delta.y,delta.z))
 if(!validSpatialNodes(next))throw new Error('transform')
 return next
}
export function changeParent(nodes:SpatialNode[],ids:string[],parent:string|null){
 const main=roots(nodes,ids)
 if(parent&&(!nodes.some(n=>n.id===parent)||descendants(nodes,main.map(n=>n.id)).has(parent)))throw new Error('hierarchy')
 const world=transforms(nodes),chosen=new Set(main.map(n=>n.id))
 const fromParent=parent?world.get(parent)!.clone().invert():new Matrix4()
 return nodes.map(n=>chosen.has(n.id)?decomposeNode({...n,parent},fromParent.clone().multiply(world.get(n.id)!)):n)
}
export function groupNodes(nodes:SpatialNode[],ids:string[],lang:'ru'|'kk'){
 const root=roots(nodes,ids),world=transforms(nodes)
 if(!root.length||nodes.length===MAX_SPATIAL_OBJECTS)throw new Error('limit')
 const group=newSpatialNode('group',lang)
 group.position=vec(root.reduce((sum,n)=>sum.add(new Vector3().setFromMatrixPosition(world.get(n.id)!)),new Vector3()).divideScalar(root.length))
 return {nodes:changeParent([...nodes,group],ids,group.id),id:group.id}
}
export function copyNodes(nodes:SpatialNode[],ids:string[]){
 const main=roots(nodes,ids).map(n=>n.id)
 const copy=changeParent(nodes,main,null), selected=descendants(nodes,main)
 return copy.filter(n=>selected.has(n.id)).map(n=>n.mate?.target&&!selected.has(n.mate.target)?{...n,mate:{...n.mate,target:null}}:n)
}
export function pasteNodes(nodes:SpatialNode[],paste:readonly SpatialNode[],offset:Vec=[.45,.1,.45]){
 if(!paste.length)return {nodes,ids:[]}
 const ids=new Map(paste.map(n=>[n.id,crypto.randomUUID()]))
 const inputs=new Set(nodes.map(n=>n.input).filter(Boolean))
 const result=paste.map(n=>{
  const base=n.input
  let input=base
  for(let i=2;input&&inputs.has(input);i++)input=base.slice(0,19)+'_'+i
  if(input)inputs.add(input)
  return {...n,id:ids.get(n.id)!,input,parent:n.parent?ids.get(n.parent)!:null,
   position:n.parent?n.position:vec(new Vector3(...n.position).add(new Vector3(...offset))),
   ...n.mate&&{mate:{...n.mate,target:n.mate.target?ids.get(n.mate.target)??null:null}} }
 })
 const next=[...nodes,...result]
 if(!validSpatialNodes(next))throw new Error('limit')
 return {nodes:next,ids:result.filter(n=>n.parent===null).map(n=>n.id)}
}
export function alterPivot(n:SpatialNode,next:Vec,nodes:SpatialNode[]){
 const movement=new Vector3(...next).sub(new Vector3(...n.pivot))
 const shifted=movement.clone().multiply(new Vector3(...n.scale)).applyQuaternion(asRotation(n.rotation))
 return nodes.map(o=>o.id===n.id?{...n,pivot:next,position:vec(new Vector3(...n.position).add(shifted))}:
      o.parent===n.id?{...o,position:vec(new Vector3(...o.position).sub(movement))}:o)
}
export function editWithMatrix(nodes:SpatialNode[],selected:readonly string[],delta:Matrix4){
 const chosen=new Set(roots(nodes,selected).map(n=>n.id)),world=transforms(nodes)
 return nodes.map(n=>{
  if(!chosen.has(n.id))return n
  const toParent=n.parent?world.get(n.parent)!.clone().invert():new Matrix4()
  return decomposeNode(n,toParent.multiply(delta).multiply(world.get(n.id)!))
 })
}
export function toPhysics(scene:SpatialScene):PhysicsObject[]{
 const transformsById=transforms(scene.nodes)
 return scene.nodes.filter(n=>n.kind!=='group').map(n=>{
  const matrix=shapeMatrix(n,transformsById.get(n.id)!)
  const {point,orientation,scale}=pose(matrix)
  if(new Matrix4().compose(point,orientation,scale).elements.some((x,i)=>Math.abs(x-matrix.elements[i]!)>1e-5)){
   throw new Error('shear')
  }
  const size=new Vector3(...n.size).multiply(scale).toArray()
  if(size.some(x=>x<.025||x>100))throw new Error('dimensions')
  return {id:n.id,kind:n.kind==='mesh'?'box':n.kind,position:point.toArray(),quaternion:orientation.toArray() as Quat,size,
    body:n.body,mass:n.mass,friction:n.friction,restitution:n.restitution,speed:n.speed,acceleration:n.acceleration,
    interval:n.interval,enabled:n.enabled,input:n.input,output:n.output,reverse:n.reverse}
 })
}
export function nextPlacement(kind:SpatialKind,lang:'ru'|'kk',nodes:SpatialNode[],focus:Vec){
 const spec=newSpatialNode(kind,lang,focus)
 // Start near the current focus, with no quantization or cell constraint.
 const turn=nodes.length*.91
 if(nodes.length){spec.position[0]+=Math.sin(turn)*.94;spec.position[2]+=Math.cos(turn)*.94}
 return spec
}


/** Selection order establishes the angle vertex (second pivot). */
export function sceneAngle(nodes:readonly SpatialNode[],chosen:readonly string[]){
 if(chosen.length!==3||new Set(chosen).size!==3)return null
 const world=transforms(nodes),m=chosen.map(id=>world.get(id))
 if(m.some(v=>!v))return null
 const [a,b,c]=m.map(v=>new Vector3().setFromMatrixPosition(v!))
 const u=a!.sub(b!),v=c!.sub(b!)
 if(Math.min(u.lengthSq(),v.lengthSq())<=1e-18)return {kind:'coincident'} as const
 return {kind:'angle',degrees:MathUtils.radToDeg(Math.atan2(u.clone().cross(v).length(),u.dot(v)))} as const
}

/** Exact nominal axis-aligned bounds. Spheres with unequal axis sizes
 * are ellipsoids; cylinder cross-sections can be elliptical. Decorations,
 * tessellation and collision margins are not part of the authored solid. */
export function scenePrimitiveExtents(nodes:readonly SpatialNode[],chosen:readonly string[]){
 if(!chosen.length)return null
 const ids=descendants(nodes,chosen),members=nodes.filter(n=>ids.has(n.id)&&n.kind!=='group')
 if(!members.length)return {kind:'empty'} as const
 if(members.some(n=>n.kind!=='box'&&n.kind!=='sphere'&&n.kind!=='cylinder'))return {kind:'unsupported'} as const
 const world=transforms(nodes),bounds=new Box3()
 for(const n of members){
  const m=world.get(n.id)!
  if(n.kind==='box'){bounds.union(geometryBounds(n,m));continue}
  const center=new Vector3().setFromMatrixPosition(shapeMatrix(n,m))
  const half=new Vector3(projectedRadius(n,m,new Vector3(1,0,0)),
   projectedRadius(n,m,new Vector3(0,1,0)),projectedRadius(n,m,new Vector3(0,0,1)))
  bounds.expandByPoint(center.clone().sub(half));bounds.expandByPoint(center.add(half))
 }
 return {kind:'extents',size:vec(bounds.getSize(new Vector3()))} as const
}
