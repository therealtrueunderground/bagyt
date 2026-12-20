import * as T from 'three'
import {components,type SpatialNode} from './spatial-envelope'
export type Feature={root:T.Group; animate?:(phase:number,active:boolean)=>void; cue?:(colour:string|undefined)=>void}
const unitGeometry=new T.BoxGeometry(1,1,1)
const drum=new T.CylinderGeometry(.5,.5,1,22)
const ball=new T.SphereGeometry(.5,28,14)
const material=(color:string|number,roughness=.60,metalness=.14)=>new T.MeshStandardMaterial({color,roughness,metalness})
const tire=material('#282f39',.91,.03),steel=material('#859aa7',.4,.45),black=material('#314450',.7,.12)
const rim=material('#2c3540'),amber=material('#d6a751',.59,.08)
const beam=new T.MeshBasicMaterial({color:'#e6bb58',transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide})
const active=new T.MeshStandardMaterial({color:'#7fd1a5',emissive:'#3dd69e',emissiveIntensity:.63,roughness:.7})
const passive=material('#3f6c62')
const geometryDefaults=new Set([unitGeometry,drum,ball])
const materialsDefaults=new Set([tire,steel,black,rim,amber,beam,active,passive])
const box=(root:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,geometry:T.BufferGeometry=unitGeometry)=>{
 const mesh=new T.Mesh(geometry,m)
 mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=m!==beam;mesh.receiveShadow=true
 root.add(mesh);return mesh
}
export function disposeFeature(root:T.Object3D){
 const materials=new Set<T.Material>(), geometries=new Set<T.BufferGeometry>()
 root.traverse(o=>{if(o instanceof T.Mesh){
  if(!geometryDefaults.has(o.geometry))geometries.add(o.geometry)
  for(const m of Array.isArray(o.material)?o.material:[o.material])if(!materialsDefaults.has(m))materials.add(m)
 }})
 for(const m of materials)m.dispose()
 for(const g of geometries)g.dispose()
}
export function visual(o:SpatialNode):Feature{
 const root=new T.Group()
 const casing=material(o.color,o.roughness,o.metalness)
 const [x,y,z]=o.size
 let animate:Feature['animate']
 switch(o.kind){
 case 'group':casing.dispose();break
 case 'box':
  box(root,casing,0,0,0,x,y,z)
  box(root,material('#e5cda2',.89,0),0,.5*y,0,.19*x,.006,.99*z)
  box(root,material('#eee3c7',.88,0),.16*x,-.06*y,.502*z,.24*x,.26*y,.003)
  break
 case 'sphere':box(root,casing,0,0,0,x,y,z,ball);break
 case 'cylinder':box(root,casing,0,0,0,x,y,z,drum);break
 case 'mesh':{
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(o.mesh??[],3));mesh.computeVertexNormals()
  casing.side=T.DoubleSide
  box(root,casing,0,0,0,x,y,z,mesh);break
 }
 case 'conveyor': {
  const outer=.1*z,rollerRadius=Math.min(y*.23,x*.20), top=.5*y
  const track=x-2*rollerRadius
  box(root,black,0,-.18*y,0,x*.91,y*.39,z*.68)
  for(const side of [-1,1]){
   box(root,casing,0,0,side*(z*.5-outer*.45),x,y*.91,outer)
   box(root,steel,0,.42*y,side*(z*.5-outer*.43),x,.11*y,outer*.58)
   for(const u of [-.35,.35]) {
    const diameter=Math.min(.09,y*.22)
    box(root,rim,u*x,-.01*y,side*(z*.5+.005),diameter,diameter*.34,diameter,drum).rotation.x=Math.PI/2
   }
  }
  const rollers=[-1,1].map(sign=>{
   const at=sign*track*.5, cy=top-rollerRadius
   const shaft=new T.Group();shaft.position.set(at,cy,0);root.add(shaft)
   box(shaft,steel,0,0,0,2*rollerRadius, z-outer*1.5,2*rollerRadius,drum).rotation.x=Math.PI/2
   box(shaft,rim,0,rollerRadius,0,rollerRadius*.36,.008,z-outer*1.4)
   box(shaft,amber,0,rollerRadius*.98,0,rollerRadius*.34,.006,z*.42)
   return shaft
  })
  box(root,tire,0,top-.028*y,0,track,y*.056,z-outer*1.9)
  const n=Math.min(34,Math.max(6,Math.ceil(x/.17))),pitch=track/n
  const slats=Array.from({length:n},(_,i)=>box(root,black,i*pitch-track/2,top+.0007,0,Math.min(.026,pitch*.19),Math.min(.006,y*.05),z-outer*2.02))
  animate=phase=>{
   for(let i=0;i<slats.length;i++)slats[i]!.position.x=((phase+i*pitch)%track+track)%track-track/2
   for(const r of rollers)r.rotation.z=-phase/rollerRadius
  }
  break
 }
 case 'roller':{
  const sh=new T.Group();root.add(sh)
  box(sh,casing,0,0,0,x,z,y,drum).rotation.x=Math.PI/2
  box(sh,black,0,y*.5,0,x*.19,.008,z*.92)
  animate=phase=>{sh.rotation.z=-phase/Math.max(.02,y*.5)}
  break
 }
 case 'sensor':case 'counter':{
  box(root,beam,0,0,0,x,y,z)
  const light=box(root,passive,0,.40*y,z*.52,x*.24,y*.16,z*.108)
  for(const side of [-1,1]){
   box(root,casing,0,-.04*y,side*.52*z,x*.25,y*.83,z*.116)
   box(root,steel,0,-.45*y,side*.52*z,x*.37,y*.08,z*.21)
  }
  box(root,casing,0,.42*y,0,x*.21,y*.15,z*1.125)
  animate=(_,on)=>{light.material=on?active:passive}
  break
 }
 case 'switch':case 'button':case 'indicator':{
  box(root,black,0,-.24*y,0,x,y*.52,z)
  const cap=box(root,casing,0,.22*y,0,x*.66,y*.55,z*.66,drum)
  animate=(_,on)=>{cap.material=on?active:casing;cap.position.y=on?.15*y:.22*y}
  break
 }
 case 'pusher':case 'sorter':
  box(root,casing,0,0,0,x,y,z)
  box(root,steel,0,0,0,x*.82,y*1.04,z*.71)
  box(root,amber,.45*x,.51*y,0,x*.07,.015,z*.8)
  break
 case 'source':
  box(root,casing,0,-.11*y,0,x,y*.78,z)
  box(root,steel,0,.46*y,0,x*.84,y*.085,z*.8)
  break
 case 'bin':
  box(root,casing,0,-y*.42,0,x,y*.16,z)
  box(root,black,0,-y*.32,0,x*.91,y*.04,z*.91)
  for(const side of [-1,1]){
   box(root,casing,0,0,side*z*.46,x,y,z*.08)
   box(root,casing,side*x*.46,0,0,x*.08,y,z*.91)
   box(root,steel,0,y*.49,side*z*.46,x,.035,z*.09)
  }
  break
 case 'support':
  box(root,casing,0,0,0,x*.75,y,z*.75);box(root,steel,0,y*.46,0,x,y*.08,z);box(root,steel,0,-y*.46,0,x,y*.08,z)
  break
 case 'obstacle':
  box(root,casing,0,0,0,x,y,z);box(root,amber,0,y*.32,0,x*1.025,y*.13,z*1.008)
  break
 default:box(root,casing,0,0,0,x,y,z)
 }
 root.traverse(mesh=>{if(mesh instanceof T.Mesh){mesh.userData.id=o.id;if(mesh.material===beam)mesh.userData.passThrough=true}})
 let cueColour:string|undefined
 return {root,animate,...o.behavior&&{cue:(next:string|undefined)=>{
  if(next!==cueColour){casing.color.set(next??o.color);cueColour=next}
 }}}
}
export function visualTransient(id:string,size:[number,number,number]):Feature{
 return visual({id,kind:'box',size,color:components.box.color,roughness:.76,metalness:0} as SpatialNode)
}

