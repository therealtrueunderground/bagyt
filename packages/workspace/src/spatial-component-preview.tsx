import {memo,useLayoutEffect,useRef,useState} from 'react'
import {BoxGeometry,Color,Matrix4,Mesh,Vector3,type BufferGeometry,type Material} from 'three'
import {descendants,geometryBounds,shapeMatrix,transforms} from './spatial-geometry'
import {visual,disposeFeature} from './spatial-visuals'
import type {SpatialNode} from './spatial-envelope'

const box=new BoxGeometry(1,1,1)
const wc=500,hc=280, budget=9000
const right=new Vector3(.79,0,-.61).normalize()
const front=new Vector3(.49,.53,.64).normalize()
const up=new Vector3().crossVectors(front,right).normalize()
const normal=new Vector3()
type Point=[number,number,number]
type Shade={depth:number; color:string; a:Point;b:Point;c:Point}
type Surface={geometry:BufferGeometry;matrix:Matrix4;color:Color}
type Preview='geometry'|'bounds'|'hidden'|'unavailable'

function draw(ctx:CanvasRenderingContext2D,nodes:readonly SpatialNode[],backdrop:string|null='#14222d',margin=54):Preview{
 const {width:wc,height:hc}=ctx.canvas
 ctx.clearRect(0,0,wc,hc)
 if(backdrop){ctx.fillStyle=backdrop;ctx.fillRect(0,0,wc,hc)}
 if(!nodes.length)return 'hidden'
 const world=transforms(nodes),hidden=descendants(nodes,nodes.filter(n=>n.hidden).map(n=>n.id))
 const visible=nodes.filter(n=>n.kind!=='group'&&!hidden.has(n.id))
 const bound=():Surface[]=>visible.map(n=>{
  const bounds=geometryBounds(n,world.get(n.id)!),position=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3())
  const matrix=new Matrix4().makeScale(size.x,size.y,size.z).setPosition(position)
  return {geometry:box,matrix,color:new Color(n.color)}
 })
 let groups:ReturnType<typeof visual>[]=[]
 let mode:Preview='geometry', surfaces:Surface[]=[]
 try{
  if(!visible.length)return 'hidden'
  // One opened entry only; do not allocate thousands of meshes for a large catalog.
  if(visible.length>18||visible.reduce((n,o)=>n+(o.mesh?.length??0),0)>budget*9){
   mode='bounds';surfaces=bound()
  }else{
   let count=0
   for(const n of visible){
    const feature=visual(n);groups.push(feature)
    feature.root.matrixAutoUpdate=false
    feature.root.matrix.copy(shapeMatrix(n,world.get(n.id)!))
    feature.root.updateMatrixWorld(true)
    feature.root.traverse(o=>{
     if(!(o instanceof Mesh)||o.userData.passThrough||count>budget)return
     const g=o.geometry as BufferGeometry,m=o.material as Material&{color?:Color}
     const positions=g.getAttribute('position')
     if(!positions)return
     count+=(g.index?.count??positions.count)/3
     if(count<=budget)surfaces.push({geometry:g,matrix:o.matrixWorld,color:m.color??new Color(n.color)})
    })
    if(count>budget){mode='bounds';surfaces=bound();break}
   }
  }
  const shades:Shade[]=[], point=new Vector3(),lighting=new Color()
  let left=Infinity,rightmost=-Infinity,bottom=Infinity,top=-Infinity
  for(const {geometry,matrix,color} of surfaces){
   const buffer=geometry.getAttribute('position'),idx=geometry.index
   const projected:Point[]=[]
   for(let i=0;i<buffer.count;i++){
    point.fromBufferAttribute(buffer,i).applyMatrix4(matrix)
    const x=point.dot(right),y=point.dot(up),d=point.dot(front)
    projected.push([x,y,d])
    left=Math.min(left,x);rightmost=Math.max(rightmost,x);bottom=Math.min(bottom,y);top=Math.max(top,y)
   }
   for(let i=0;i+2<(idx?.count??buffer.count);i+=3){
    const a=projected[idx?idx.getX(i):i]!,b=projected[idx?idx.getX(i+1):i+1]!,c=projected[idx?idx.getX(i+2):i+2]!
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
    normal.set(y*w-z*v,z*u-x*w,x*v-y*u)
    if(normal.lengthSq()<1e-24)continue
    normal.normalize()
    const factor=.48+Math.abs(.2*normal.x+.38*normal.y+.45*normal.z)*.51
    shades.push({depth:(a[2]+b[2]+c[2])/3,color:lighting.copy(color).multiplyScalar(factor).getStyle(),a,b,c})
   }
  }
  if(!shades.length)return 'hidden'
  const scale=Math.min((wc-margin)/Math.max(.000001,rightmost-left),(hc-margin*.7)/Math.max(.000001,top-bottom))
  const midX=(left+rightmost)/2,midY=(bottom+top)/2
  const x=(p:Point)=>wc/2+(p[0]-midX)*scale,y=(p:Point)=>hc/2-(p[1]-midY)*scale
  ctx.lineWidth=.5
  for(const {color,a,b,c} of shades.sort((a,b)=>a.depth-b.depth)){
   ctx.beginPath();ctx.moveTo(x(a),y(a));ctx.lineTo(x(b),y(b));ctx.lineTo(x(c),y(c));ctx.closePath()
   ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=color;ctx.stroke()
  }
  return mode
 }finally{groups.forEach(feature=>disposeFeature(feature.root))}
}

/** The part itself next to its name in the library. The name carries the meaning, so the picture is silent. */
export const SpatialPartPicture=memo(function SpatialPartPicture({nodes}:{nodes:readonly SpatialNode[]}){
 const canvas=useRef<HTMLCanvasElement>(null),[quality,setQuality]=useState<Preview>('unavailable')
 useLayoutEffect(()=>{
  const ctx=canvas.current?.getContext('2d')
  if(!ctx)return
  try{setQuality(draw(ctx,nodes,null,8))}catch{setQuality('unavailable')}
 },[nodes])
 return <canvas ref={canvas} width={128} height={88} className="sp-part-picture" aria-hidden="true" data-sp-picture={quality}/>
})

export function SpatialComponentPreview({nodes,title,language}:{
 nodes:readonly SpatialNode[];title:string;language:'ru'|'kk'
}){
 const canvas=useRef<HTMLCanvasElement>(null),[quality,setQuality]=useState<Preview>('unavailable')
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 useLayoutEffect(()=>{
  const ctx=canvas.current?.getContext('2d')
  if(!ctx){setQuality('unavailable');return}
  try{setQuality(draw(ctx,nodes))}catch{ctx.clearRect(0,0,wc,hc);setQuality('unavailable')}
 },[nodes])
 const labels={
  geometry:t('Изометрия исходной формы и положения. Без сигналов и физики.','Бастапқы пішін мен орналасудың изометриясы. Сигналдар мен физикасыз.'),
  bounds:t('Большая сборка: показаны её габариты, а не полная геометрия.','Үлкен құрастырылым: толық геометрия емес, габариттері көрсетілген.'),
  hidden:t('В этой версии видимых тел нет. Состав остаётся доступен.','Бұл нұсқада көрінетін денелер жоқ. Құрамы қолжетімді.'),
  unavailable:t('Предпросмотр недоступен. Проверь состав и размеры перед вставкой.','Алдын ала көрініс қолжетімсіз. Қоспас бұрын құрамы мен өлшемін тексер.'),
 }
 return <figure className="sp-component-preview" data-sp-preview={quality}>
  <canvas ref={canvas} width={wc} height={hc} hidden={quality==='unavailable'||quality==='hidden'} role="img"
   aria-label={t('Предпросмотр: ','Алдын ала көрініс: ')+title}/>
  <figcaption>{labels[quality]}</figcaption>
 </figure>
}
