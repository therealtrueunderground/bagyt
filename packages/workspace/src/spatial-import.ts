import {Box3,BufferAttribute,Mesh,Object3D,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js'
import {MAX_MESH_COORDINATES,type Vec} from './spatial-envelope.ts'
import {meshReceipt,type MeshReceipt} from './spatial-asset-record.ts'

// Allow only self-contained, uncompressed triangle assets. The JSON/GLB
// metadata is checked before the loader can resolve any URI or allocate meshes.
function metadata(raw:ArrayBuffer,glb:boolean){
 const dv=new DataView(raw)
 let text:string
 if(glb){
  if(raw.byteLength<28||dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||
     dv.getUint32(8,true)!==raw.byteLength||dv.getUint32(16,true)!==0x4e4f534a)throw new Error('GLB')
  const count=dv.getUint32(12,true)
  if(count>raw.byteLength-20)throw new Error('GLB')
  text=new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(raw,20,count))
 }else text=new TextDecoder('utf-8',{fatal:true}).decode(raw)
 const data=JSON.parse(text)
 if(!data||data.asset?.version!=='2.0'||['images','textures','skins','animations','cameras','extensionsRequired','extensionsUsed'].some(k=>data[k]?.length||data[k]&&k==='extensionsRequired')||
    !Array.isArray(data.scenes)||data.scenes.length>8||!Array.isArray(data.meshes)||data.meshes.length>48||
    !Array.isArray(data.nodes)||data.nodes.length>96||!Array.isArray(data.accessors)||data.accessors.length>200||
    !Array.isArray(data.buffers)||data.buffers.length>8||
    data.buffers.some((b:{uri?:unknown;byteLength?:unknown})=>typeof b?.byteLength!=='number'||b.byteLength<0||b.byteLength>2_000_000||
       (b.uri!==undefined&&(typeof b.uri!=='string'||!/^data:application\/(?:octet-stream|gltf-buffer);base64,[a-zA-Z0-9+/=]+$/.test(b.uri))))) throw new Error('unsupported')
 const views=data.bufferViews
 if(!Array.isArray(views)||views.length>192||views.some(v=>!v||v.extensions||!Number.isInteger(v.buffer)||
   !data.buffers[v.buffer]||!Number.isInteger(v.byteLength)||v.byteLength<=0||!Number.isInteger(v.byteOffset??0)||
   (v.byteOffset??0)<0||(v.byteOffset??0)+v.byteLength>data.buffers[v.buffer].byteLength))throw new Error('buffer')
 if(data.accessors.some((a:{ sparse?:unknown; extensions?:unknown; bufferView:number; count:number; byteOffset?:number })=>!a||a.sparse||a.extensions||!views[a.bufferView]||!Number.isInteger(a.count)||a.count<1||
   a.count>MAX_MESH_COORDINATES/3||!Number.isInteger(a.byteOffset??0)||(a.byteOffset??0)<0))throw new Error('geometry')
 for(const mesh of data.meshes){
  if(!Array.isArray(mesh?.primitives)||mesh.primitives.length>16||mesh.primitives.some((p:{mode?:number;extensions?:unknown;targets?:unknown})=>(p.mode??4)!==4||p.extensions||p.targets))throw new Error('primitive')
 }
 const active=new Set<number>(), done=new Set<number>(), parents=new Set<number>()
 function visit(id:number,depth:number){
  if(active.has(id)||!data.nodes[id]||depth>20)throw new Error('hierarchy')
  if(done.has(id))return
  active.add(id)
  const children=data.nodes[id].children??[]
  if(!Array.isArray(children)||children.length>96||children.some(x=>!Number.isInteger(x)))throw new Error('hierarchy')
  for(const child of children){
   if(parents.has(child))throw new Error('hierarchy')
   parents.add(child);visit(child,depth+1)
  }
  active.delete(id);done.add(id)
 }
 for(let i=0;i<data.nodes.length;i++)visit(i,0)
 return text
}

export async function importSpatialMesh(file:File):Promise<{ mesh:number[];size:Vec;file:MeshReceipt }>{
 if(!/\.(?:glb|gltf|obj)$/i.test(file.name)||file.size<16||file.size>2_000_000)throw new Error('file')
 const bytes=await file.arrayBuffer()
 const format=/\.obj$/i.test(file.name)?'obj':/\.glb$/i.test(file.name)?'glb':'gltf'
 let root:Object3D
 if(format==='obj'){
  const txt=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(txt.split('\n').length>14_000||txt.split(/^f /m).length>2001)throw new Error('mesh limit')
  root=new OBJLoader().parse(txt)
 }else{
  const glb=format==='glb'
  const txt=metadata(bytes,glb)
  root=(await new GLTFLoader().parseAsync(glb?bytes:txt,'')).scene
 }
 const bounds=new Box3(),coords:number[]=[]
 root.updateMatrixWorld(true)
 try{
  root.traverse(object=>{
   if(!(object instanceof Mesh))return
   const pos=object.geometry.getAttribute('position') as BufferAttribute|undefined
   if(!pos)throw new Error('geometry')
   const index=object.geometry.getIndex(), len=index?.count??pos.count
   if(len%3||coords.length+len*3>MAX_MESH_COORDINATES)throw new Error('mesh limit')
   for(let i=0;i<len;i++){
    const point=new Vector3().fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(object.matrixWorld)
    if(!point.toArray().every(x=>Number.isFinite(x)&&Math.abs(x)<=10_000))throw new Error('coordinate')
    coords.push(point.x,point.y,point.z);bounds.expandByPoint(point)
   }
  })
  if(!coords.length)throw new Error('empty')
  const center=bounds.getCenter(new Vector3()).toArray()
  const size=bounds.getSize(new Vector3()).toArray().map(x=>Math.max(.05,x)) as Vec
  if(size.some(x=>x>100))throw new Error('size')
  return {mesh:coords.map((x,i)=>Math.round((x-center[i%3]!)/size[i%3]!*100_000)/100_000),size,
   file:await meshReceipt(file.name,format,bytes)}
 }finally{
  root.traverse(o=>{if(o instanceof Mesh){
   o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose()
  }})
 }
}

