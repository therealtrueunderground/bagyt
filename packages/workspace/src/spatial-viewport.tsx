import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {TransformControls} from 'three/addons/controls/TransformControls.js'
import {defaultCamera,type CameraView,type SpatialCamera,type SpatialScene,type Vec} from './spatial-envelope'
import {descendants,editWithMatrix,geometryBounds,nextOverlap,pose,roots,sceneSurfaceGap,sceneSurfaceNormal,shapeMatrix,transforms} from './spatial-geometry'
import {disposeFeature,visual,visualTransient,type Feature} from './spatial-visuals'
import type {PhysicsFrame} from './spatial-physics'
import {inspectSpatialCue} from './spatial-component-behavior'

export type EditMode='translate'|'rotate'|'scale'
type Props = {
 language:'ru'|'kk'; project:SpatialScene; selected:string[]; tool:EditMode; space:'world'|'local'; frame:PhysicsFrame|null; outputs:Record<string,boolean>
 grid:boolean; colliders:boolean; onSelect:(id:string|null,add:boolean)=>void
 onEdit:(nodes:SpatialScene['nodes'])=>void; onContext:(x:number,y:number)=>void; error:(reason:string)=>void
}
export type SpatialViewportHandle = {
 view:(v:CameraView)=>void; frameSelection:(all?:boolean)=>void; zoom:(n:number)=>void; snapshot:()=>SpatialCamera
}
const directions:Partial<Record<CameraView,Vec>>={
 top:[0,1,0],bottom:[0,-1,0],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],
}
const up=new T.Vector3(0,1,0), minDistance=.3, maxDistance=640, orthoHeight=9
const qCenter=new T.Quaternion(), unit=new T.Vector3(1,1,1)
const runtimeKey=(id:string)=>id.startsWith('@source-box:')

export function SpatialViewport({api,...props}:Props & {api:React.MutableRefObject<SpatialViewportHandle|null>}){
 const mount=useRef<HTMLDivElement>(null), live=useRef(props),sync=useRef<()=>void>(()=>{})
 const [noGL,setNoGL]=useState(false)
 const viewportRelease=useRef<null|(()=>void)>(null)
 // OrbitControls removes its capture listener from canvas.getRootNode().
 // Release while the canvas still belongs to the document; passive
 // unmount cleanup alone sees the detached editor instead.
 useLayoutEffect(()=>()=>viewportRelease.current?.(),[])
 useEffect(()=>{live.current=props;sync.current()},[props])
 useEffect(()=>{
  const node=mount.current
  if(!node)return
  let renderer:T.WebGLRenderer
  try{renderer=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'})}
  catch{setNoGL(true);return}
  const colliderMaterial=new T.LineBasicMaterial({color:'#b4560a',transparent:true,opacity:.78,depthTest:false})
  const triggerMaterial=new T.LineBasicMaterial({color:'#0b6e4f',transparent:true,opacity:.70,depthTest:false})
  const boxSource=new T.BoxGeometry(1,1,1),sphereSource=new T.SphereGeometry(.5,14,8),cylinderSource=new T.CylinderGeometry(.5,.5,1,14)
  const edgeBox=new T.EdgesGeometry(boxSource),edgeSphere=new T.WireframeGeometry(sphereSource),edgeCylinder=new T.EdgesGeometry(cylinderSource)
  for(const source of [boxSource,sphereSource,cylinderSource])source.dispose()
  renderer.setClearColor('#eef3f5')
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.8))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.05
  const canvas=renderer.domElement
  canvas.tabIndex=0
  canvas.setAttribute('role','img')
  node.append(canvas)
  const scene=new T.Scene()
  scene.fog=new T.Fog('#eef3f5',45,130)
  scene.add(new T.HemisphereLight('#e0efff','#54606d',2.32))
  const key=new T.DirectionalLight('#fff0dc',2.7)
  key.position.set(5,12,8);key.castShadow=true
  Object.assign(key.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:.5,far:45})
  key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.023;key.shadow.bias=-.0002
  scene.add(key)
  const fill=new T.DirectionalLight('#c5e1ff',1.55);fill.position.set(-7,3,-6);scene.add(fill)
  const floor=new T.Mesh(new T.PlaneGeometry(1200,1200),new T.MeshStandardMaterial({color:'#e6edf0',roughness:1}))
  floor.rotation.x=-Math.PI/2;floor.position.y=-.004;floor.receiveShadow=true;scene.add(floor)
  const major=new T.GridHelper(140,140,'#a9b8c4','#cfdae1')
  major.position.y=.002
  const minor=new T.GridHelper(20,80,'#b7c5cf','#dbe4e9')
  minor.position.y=.004
  scene.add(major,minor)
  const axis=(color:number,from:Vec,to:Vec)=>{
   const geometry=new T.BufferGeometry().setFromPoints([new T.Vector3(...from),new T.Vector3(...to)])
   const line=new T.Line(geometry,new T.LineBasicMaterial({color,transparent:true,opacity:.72}));scene.add(line);return line
  }
  const xAxis=axis(0xd66f65,[-65,.008,0],[65,.008,0]),zAxis=axis(0x77a6d3,[0,.008,-65],[0,.008,65])
  const drawings=new T.Group(), helpers=new T.Group(), phys=new T.Group()
  scene.add(drawings,helpers,phys)
  const wires=new Map<string,T.LineSegments>()
  const persp=new T.PerspectiveCamera(45,1,.035,1350)
  const ortho=new T.OrthographicCamera(-6,6,4.5,-4.5,.035,1350)
  let camera:T.PerspectiveCamera|T.OrthographicCamera=persp, currentView:CameraView='perspective'
  const lastFree=new T.Vector3(...defaultCamera.position).sub(new T.Vector3(...defaultCamera.target)).normalize()
  const halfFov=Math.tan(T.MathUtils.degToRad(persp.fov*.5))
  const orbit=new OrbitControls(camera,canvas)
  orbit.enableDamping=false;orbit.screenSpacePanning=true;orbit.minDistance=minDistance;orbit.maxDistance=maxDistance
  orbit.minZoom=.025;orbit.maxZoom=60;orbit.zoomSpeed=.9;orbit.panSpeed=.93
  // Primary mouse selects. RMB orbits, MMB pans. One-finger touch orbits.
  orbit.mouseButtons={LEFT:null,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE}
  const target=new T.Object3D();scene.add(target)
  const control=new TransformControls(camera,canvas)
  control.size=.92;scene.add(control)
  const features=new Map<string,{feature:Feature;node:SpatialScene['nodes'][number]|null;matrix:T.Matrix4}>()
  let worlds=new Map<string,T.Matrix4>(), savedNodes:SpatialScene['nodes']|undefined
  let lastSelection:Props['selected']|undefined, lastFrame:PhysicsFrame|null|undefined
  let lastColliders=false
  let animation=0, start:T.Matrix4|null=null,dragOrigin:T.Vector2|null=null,click:T.Vector2|null=null
  let moved=false,hover=new T.Vector2(),pendingReset:SpatialScene['nodes']|undefined
  const ray=new T.Raycaster()
  let disposed=false
  const draw=()=>{
   if(animation||disposed)return
   animation=requestAnimationFrame(()=>{
    animation=0
    if(node.clientWidth&&node.clientHeight)renderer.render(scene,camera)
   })
  }
  orbit.addEventListener('change',draw)
  function resize(){
   const w=node!.clientWidth,h=node!.clientHeight
   if(!w||!h)return
   const a=w/h;persp.aspect=a;persp.updateProjectionMatrix()
   ortho.left=-orthoHeight*a/2;ortho.right=orthoHeight*a/2;ortho.top=orthoHeight/2;ortho.bottom=-orthoHeight/2
   ortho.updateProjectionMatrix()
   renderer.setSize(w,h,false);draw()
  }
  function loadCamera(c:SpatialCamera){
   currentView=c.view
   camera=c.view==='perspective'?persp:ortho
   orbit.object=camera;control.camera=camera
   camera.up.copy(c.view==='top'?new T.Vector3(0,0,-1):c.view==='bottom'?new T.Vector3(0,0,1):up)
   orbit.enableRotate=!directions[c.view]
   camera.position.fromArray(c.position);camera.zoom=c.zoom
   orbit.target.fromArray(c.target)
   if(!directions[c.view])lastFree.copy(camera.position).sub(orbit.target).normalize()
   camera.updateProjectionMatrix();orbit.update();draw()
  }
  function view(v:CameraView){
   if(v===currentView)return
   const offset=camera.position.clone().sub(orbit.target),length=Math.max(minDistance,offset.length())
   if(!directions[currentView])lastFree.copy(offset).normalize()
   // Preserve the actual screen span at the target plane in either
   // projection, including a user's orthographic zoom and finite limits.
   const span=camera===persp?2*length*halfFov/camera.zoom:orthoHeight/camera.zoom
   const distance=v==='perspective'?T.MathUtils.clamp(span/(2*halfFov),minDistance,maxDistance):length
   const zoom=v==='perspective'?1:T.MathUtils.clamp(orthoHeight/span,.025,60)
   offset.copy(directions[v]?new T.Vector3(...directions[v]!):lastFree).multiplyScalar(distance)
   loadCamera({view:v,position:offset.add(orbit.target).toArray(),target:orbit.target.toArray(),zoom})
  }
  function frameSelection(all=false){
   const chosen=all||!live.current.selected.length?live.current.project.nodes.map(n=>n.id):live.current.selected
   const ids=descendants(live.current.project.nodes,chosen),bounds=new T.Box3()
   for(const n of live.current.project.nodes){
    if(n.kind!=='group'&&ids.has(n.id)&&worlds.has(n.id))bounds.union(geometryBounds(n,worlds.get(n.id)!))
   }
   if(bounds.isEmpty()){loadCamera(defaultCamera);return}
   const target=bounds.getCenter(new T.Vector3()), radius=Math.max(.5,bounds.getSize(new T.Vector3()).length()*.55)
   const aspect=node!.clientWidth/Math.max(1,node!.clientHeight)
   const distance=Math.min(maxDistance,Math.max(2,radius/(Math.min(1,aspect)*.34)))
   const delta=camera.position.clone().sub(orbit.target).normalize().multiplyScalar(distance)
   loadCamera({view:currentView,target:target.toArray(),position:target.clone().add(delta).toArray(),
    zoom:camera===ortho?Math.min(60,Math.max(.025,orthoHeight*Math.min(1,aspect)/(radius*2.5))):1})
  }
  api.current={view,frameSelection,zoom(n){
   if(camera===ortho){camera.zoom=T.MathUtils.clamp(camera.zoom*n,.025,60);camera.updateProjectionMatrix()}
   else camera.position.copy(camera.position.clone().sub(orbit.target).setLength(T.MathUtils.clamp(camera.position.distanceTo(orbit.target)/n,minDistance,maxDistance)).add(orbit.target))
   orbit.update();draw()
  },snapshot:()=>({view:currentView,position:camera.position.toArray(),target:orbit.target.toArray(),zoom:camera.zoom})}
  loadCamera(live.current.project.camera)

  function editMatrix(delta?:T.Matrix4){
   for(const entry of features.values()){
    entry.feature.root.matrix.copy(entry.matrix)
    if(delta&&entry.node&&selectedTree.has(entry.node.id))entry.feature.root.matrix.premultiply(delta)
    entry.feature.root.matrixWorldNeedsUpdate=true
   }
  }
  let selectedTree=new Set<string>()
  function selection(){
   const p=live.current, ids=roots(p.project.nodes,p.selected)
   selectedTree=descendants(p.project.nodes,p.selected)
   for(const item of [...helpers.children]){
    helpers.remove(item)
    if(item instanceof T.Box3Helper){item.geometry.dispose();(item.material as T.Material).dispose()}
   }
   const locked=descendants(p.project.nodes,p.project.nodes.filter(n=>n.locked).map(n=>n.id))
   if(!ids.length||p.frame||[...selectedTree].some(id=>locked.has(id))){control.detach();return}
   const point=new T.Vector3()
   let count=0
   for(const n of ids){const m=worlds.get(n.id);if(m){point.add(new T.Vector3().setFromMatrixPosition(m));count++}}
   if(!count)return
   target.position.copy(point.divideScalar(count))
   target.quaternion.copy(p.space==='local'||p.tool==='scale'?pose(worlds.get(ids.at(-1)!.id)!).orientation:qCenter)
   target.scale.copy(unit);target.updateMatrixWorld(true)
   control.attach(target)
   for(const id of selectedTree){
    const n=p.project.nodes.find(n=>n.id===id), m=worlds.get(id)
    if(!m||!n||n.kind==='group'||features.get(id)?.feature.root.visible===false)continue
    const border=new T.Box3Helper(geometryBounds(n,m),new T.Color('#0b57d0'))
    border.renderOrder=3
    helpers.add(border)
   }
  }
  function refresh(){
   const p=live.current
   canvas.setAttribute('aria-label',p.language==='ru'?'Трёхмерная сцена. Точные координаты доступны в инспекторе.':'Үш өлшемді көрініс. Нақты координаттар инспекторда қолжетімді.')
   if(start)return
   const changed=savedNodes!==p.project.nodes
   if(changed){
    savedNodes=p.project.nodes
    worlds=transforms(savedNodes)
    const nodes=new Set(savedNodes.map(n=>n.id))
    const hidden=descendants(savedNodes,savedNodes.filter(n=>n.hidden).map(n=>n.id))
    for(const [id,entry] of features){
     if(!runtimeKey(id)&&!nodes.has(id)){drawings.remove(entry.feature.root);disposeFeature(entry.feature.root);features.delete(id)}
    }
    for(const n of savedNodes){
     const matrix=shapeMatrix(n,worlds.get(n.id)!)
     let entry=features.get(n.id)
     const before=entry?.node
     if(!entry||!before||before.kind!==n.kind||before.color!==n.color||before.size!==n.size||before.mesh!==n.mesh||
          before.roughness!==n.roughness||before.metalness!==n.metalness||!!before.behavior!==!!n.behavior){
      if(entry){drawings.remove(entry.feature.root);disposeFeature(entry.feature.root)}
      const feature=visual(n);feature.root.matrixAutoUpdate=false;drawings.add(feature.root)
      entry={feature,node:n,matrix};features.set(n.id,entry)
     }
     entry.matrix=matrix;entry.node=n;entry.feature.root.visible=!hidden.has(n.id)
    }
   }
   const settings=gridKey(p)
   if(changed||settings!==lastSettings||lastSelection!==p.selected||!!lastFrame!==!!p.frame){
    lastSettings=settings;lastSelection=p.selected
    major.visible=minor.visible=xAxis.visible=zAxis.visible=p.grid
    control.setMode(p.tool);control.setSpace(p.space)
    control.setTranslationSnap(p.project.snap?p.project.grid:null)
    control.setRotationSnap(p.project.snap?Math.PI/12:null);control.setScaleSnap(p.project.snap?.1:null)
    selection()
   }
   if(changed||pendingReset||p.frame!==lastFrame||p.colliders!==lastColliders){
    pendingReset=undefined
    if(p.frame){
     const seen=new Set<string>()
     for(const body of p.frame.objects){
      if(runtimeKey(body.id))seen.add(body.id)
      let entry=features.get(body.id)
      if(runtimeKey(body.id)&&!entry&&body.size){
       const feature=visualTransient(body.id,body.size);feature.root.matrixAutoUpdate=false;drawings.add(feature.root)
       entry={feature,node:null,matrix:new T.Matrix4()};features.set(body.id,entry)
      }
      if(!entry)continue
      const basis=entry.node?pose(entry.matrix).scale:unit
      entry.feature.root.matrix.compose(new T.Vector3(...body.position),new T.Quaternion(...body.quaternion),basis)
      entry.feature.root.matrixWorldNeedsUpdate=true
     }
     for(const [id,e] of features){
      if(runtimeKey(id)&&!seen.has(id)){drawings.remove(e.feature.root);disposeFeature(e.feature.root);features.delete(id)}
      const mechanism=p.frame.mechanisms[id]
      e.feature.animate?.(mechanism?.phase??0,!!mechanism?.active)
      if(e.node?.behavior)e.feature.cue?.(inspectSpatialCue(e.node.behavior,p.frame.tick,p.frame.inputs,p.outputs).colour)
     }
    }else{
     for(const [id,e] of features){
      if(runtimeKey(id)){drawings.remove(e.feature.root);disposeFeature(e.feature.root);features.delete(id)}
      else{e.feature.animate?.(0,false);e.feature.cue?.(undefined)}
     }
     editMatrix()
    }
    phys.visible=!!p.colliders&&!!p.frame
    // Objects and compound parts retain an id for the lifetime of the solve.
    // Reuse line instances instead of freeing and allocating a scene graph
    // at 60 Hz merely to update transforms. Geometry and materials are shared.
    if(!p.frame){phys.clear();wires.clear()}
    else if(p.colliders){
     const liveKeys=new Set<string>()
     for(const c of p.frame.colliders){
      const key=c.id+'/'+(c.part??0)
      liveKeys.add(key)
      const edges=c.sensor?edgeBox:c.kind==='sphere'?edgeSphere:c.kind==='cylinder'?edgeCylinder:edgeBox
      let wire=wires.get(key)
      if(!wire){
       wire=new T.LineSegments(edges,c.sensor?triggerMaterial:colliderMaterial)
       wire.renderOrder=5;wires.set(key,wire);phys.add(wire)
      }
      wire.position.fromArray(c.position);wire.quaternion.fromArray(c.quaternion);wire.scale.fromArray(c.size)
     }
     for(const [key,wire] of wires)if(!liveKeys.has(key)){phys.remove(wire);wires.delete(key)}
    }
    lastFrame=p.frame;lastColliders=p.colliders
   }
   draw()
  }
  const gridKey=(p:Props)=>[p.tool,p.space,p.grid,p.project.grid,p.project.snap].join('/')
  let lastSettings=''
  sync.current=refresh

  function hits(client:T.Vector2,omit=false){
   const rect=canvas.getBoundingClientRect()
   ray.setFromCamera(new T.Vector2((client.x-rect.left)/rect.width*2-1,1-(client.y-rect.top)/rect.height*2),camera)
   return ray.intersectObjects(omit?[drawings,floor]:[drawings],true).filter(hit=>{
    const id=hit.object.userData.id as string|undefined
    return hit.object===floor||!!id&&!runtimeKey(id)&&features.get(id)?.feature.root.visible!==false&&(omit?!hit.object.userData.passThrough&&!selectedTree.has(id):true)
   })
  }
  const pick=(client:T.Vector2,omit=false)=>hits(client,omit)[0]
  function delta(){return target.matrixWorld.clone().multiply(start!.clone().invert())}
  const change=()=>{
   if(start){target.updateMatrixWorld(true);editMatrix(delta());helpers.visible=false}
   draw()
  }
  const startDrag=()=>{
   if(live.current.frame)return
   orbit.enabled=false;target.updateMatrixWorld(true);start=target.matrixWorld.clone();dragOrigin=hover.clone()
   control.updateMatrixWorld(true)
  }
  const endDrag=()=>{
   orbit.enabled=true
   if(!start)return
   target.updateMatrixWorld(true)
   const d=delta();start=null;helpers.visible=true
   const p=live.current
   const changed=d.elements.some((x,i)=>Math.abs(x-(new T.Matrix4().elements[i]!))>1e-7)
   if(changed&&p.tool==='translate'&&dragOrigin&&hover.distanceTo(dragOrigin)>2&&(p.project.surface||p.project.objectSnap)){
    const near=pick(hover,true)
    if(near){
     const bounds=new T.Box3(),offset=new T.Vector3(),tangent=new T.Vector3()
     const normal=p.project.surface?(near.face?sceneSurfaceNormal(near.face.normal,near.object.matrixWorld):up.clone()):null
     if(normal&&normal.dot(ray.ray.direction)>0)normal.negate()
     let gap=Infinity
     for(const id of selectedTree){
      const n=p.project.nodes.find(n=>n.id===id),w=worlds.get(id)
      if(n&&w&&n.kind!=='group'){
       const moved=w.clone().premultiply(d)
       bounds.union(geometryBounds(n,moved))
       if(normal)gap=Math.min(gap,sceneSurfaceGap(n,moved,near.point,normal))
      }
     }
     if(!bounds.isEmpty()){
      if(normal&&Number.isFinite(gap))offset.addScaledVector(normal,.002-gap)
      if(p.project.objectSnap&&near.object!==floor){
       const id=near.object.userData.id as string
       const n=p.project.nodes.find(n=>n.id===id),w=worlds.get(id)
       if(n&&w){
        const other=geometryBounds(n,w),center=other.getCenter(new T.Vector3()),self=bounds.getCenter(new T.Vector3()).add(offset)
        for(const axis of ['x','z'] as const){
         const options=[center[axis]-self[axis],other.min[axis]-bounds.max[axis]-offset[axis],other.max[axis]-bounds.min[axis]-offset[axis]]
         options.sort((a,b)=>Math.abs(a)-Math.abs(b))
         if(Math.abs(options[0]!)<Math.max(.16,p.project.grid*1.8))tangent[axis]=options[0]!
        }
       }
      }
      // A later horizontal alignment must not push a body back into or
      // above a tilted face. Apply it within that face's tangent plane.
      if(normal)tangent.addScaledVector(normal,-tangent.dot(normal))
      offset.add(tangent)
      d.premultiply(new T.Matrix4().makeTranslation(offset.x,offset.y,offset.z))
     }
    }
   }
   pendingReset=p.project.nodes
   if(changed){
    try{p.onEdit(editWithMatrix(p.project.nodes,p.selected,d))}catch(e){p.error(e instanceof Error?e.message:'transform')}
   }
   refresh()
  }
  const down=(e:PointerEvent)=>{
   hover.set(e.clientX,e.clientY)
   if(e.button===0){click=hover.clone();moved=!e.altKey&&!!control.axis;canvas.focus({preventScroll:true})}
   else if(e.button===2){click=hover.clone();moved=false}
  }
  const move=(e:PointerEvent)=>{hover.set(e.clientX,e.clientY);if(click&&click.distanceTo(hover)>5)moved=true}
  const upEvent=(e:PointerEvent)=>{
   if(!click||moved||e.button!==0||control.dragging||live.current.frame){click=null;return}
   click=null
   const point=new T.Vector2(e.clientX,e.clientY)
   if(e.altKey){
    live.current.onSelect(nextOverlap(hits(point).map(hit=>hit.object.userData.id as string),live.current.selected),false)
    return
   }
   const hit=pick(point)
   live.current.onSelect((hit?.object.userData.id as string|undefined)??null,e.shiftKey||e.ctrlKey||e.metaKey)
  }
  const context=(e:MouseEvent)=>{
   e.preventDefault();if(moved||live.current.frame)return
   const hit=pick(new T.Vector2(e.clientX,e.clientY))
   const id=hit?.object.userData.id as string|undefined
   if(id&&!live.current.selected.includes(id))live.current.onSelect(id,false)
   live.current.onContext(e.clientX,e.clientY)
  }
  const lost=(e:Event)=>{e.preventDefault();setNoGL(true)}
  const restore=()=>{setNoGL(false);draw()}
  control.addEventListener('mouseDown',startDrag);control.addEventListener('mouseUp',endDrag)
  control.addEventListener('objectChange',change);control.addEventListener('change',draw)
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move,true)
  canvas.addEventListener('pointerup',upEvent);canvas.addEventListener('contextmenu',context)
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restore)
  const observer=new ResizeObserver(resize);observer.observe(node)
  refresh();resize()
  function dispose(){
   if(disposed)return
   disposed=true
   if(viewportRelease.current===dispose)viewportRelease.current=null
   observer.disconnect();if(animation)cancelAnimationFrame(animation)
   orbit.removeEventListener('change',draw)
   control.removeEventListener('mouseDown',startDrag);control.removeEventListener('mouseUp',endDrag)
   control.removeEventListener('objectChange',change);control.removeEventListener('change',draw)
   orbit.dispose();control.dispose()
   canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move,true);canvas.removeEventListener('pointerup',upEvent)
   canvas.removeEventListener('contextmenu',context);canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restore)
   for(const value of features.values())disposeFeature(value.feature.root)
   for(const item of helpers.children)if(item instanceof T.Box3Helper){item.geometry.dispose();(item.material as T.Material).dispose()}
   for(const item of [major,minor,xAxis,zAxis,floor]){
    item.geometry.dispose();for(const material of Array.isArray(item.material)?item.material:[item.material])material.dispose()
   }
   for(const resource of [edgeBox,edgeSphere,edgeCylinder,colliderMaterial,triggerMaterial])resource.dispose()
   key.shadow.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove()
   sync.current=()=>{};api.current=null
  }
  viewportRelease.current=dispose
  return dispose
 // Editing methods and inputs are supplied via live, not captured with the GPU context.
 },[api])
 return <div ref={mount} className="sp-graphics" data-sp-webgl={noGL?'unavailable':'ready'}>
  {noGL&&<p role="status">{props.language==='ru'?'WebGL недоступен. Дерево, точный ввод, программа и показания симуляции продолжают работать.':'WebGL қолжетімсіз. Ағаш, нақты енгізу, бағдарлама және симуляция көрсеткіштері жұмыс істейді.'}</p>}
 </div>
}

