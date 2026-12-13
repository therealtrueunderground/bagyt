import type { LunarDesign, LunarKind, LunarPart } from './lunar-model'

export type LunarCamera = { yaw:number; pitch:number; zoom:number }
export type LunarView = 'solid'|'open'|'split'
export type Cell = { x:number; y:number }
export type Pick = string | Cell | null
type Point = [number, number]
type Paint = string | CanvasGradient
type Overlay = { selected:string|null; sockets:readonly Cell[]; hover:Pick; dragging:boolean }
const top:Record<LunarKind,number> = {shell:.69,dome:.81,panel:.26,box:.61,lamp:.65,lens:.64}
const full = Math.PI * 2
const ink = '#112433', metal = '#afc8d4', pearl = '#f3f6ed', mint = '#71dfd1', gold = '#ffbc69'

// Orthographic, following the optical bench's convention: y toward the viewer
// at yaw zero, z up. Grid spacing changes in the exploded view, part size does not.
// Fit all possible adjacent sockets, not just the current ones: selection must
// not move the object under a finger. Camera and drawing are always in CSS px.
export function lunarProjection(craft:LunarDesign, w:number, h:number, camera:LunarCamera,
  view:LunarView, editor:boolean, selected:string|null) {
  const yaw=camera.yaw*Math.PI/180, pitch=camera.pitch*Math.PI/180
  const u=Math.cos(yaw), v=Math.sin(yaw), s=Math.sin(pitch), c=Math.cos(pitch)
  const spread=view==='split' ? 1.5 : 1
  const depth=(x:number,y:number)=>x*v+y*u
  const raw=(x:number,y:number,z:number):Point=>[x*u-y*v,depth(x,y)*s-z*c]
  let left=Infinity, right=-Infinity, low=Infinity, high=-Infinity
  const include=([x,y]:Point)=>{
    left=Math.min(x,left); right=Math.max(x,right)
    low=Math.min(y,low); high=Math.max(y,high)
  }
  const order=[...craft.parts].sort((a,b)=>depth(a.x,a.y)-depth(b.x,b.y))
  for (const p of order) {
    const x=p.x*spread, y=p.y*spread
    const roof=p.kind==='shell' && view==='split' ? 1.63 : top[p.kind]
    for (const a of [-.48,.48]) for (const b of [-.48,.48]) {
      include(raw(x+a,y+b,-.05)); include(raw(x+a,y+b,roof))
    }
    if (editor) for(const d of [-1,1]) {
      include(raw(x+d*spread,y,.08)); include(raw(x,y+d*spread,.08))
    }
  }
  const margin=editor ? Math.min(24,w*.1,h*.1) : Math.min(w,h)*.05
  const scale=camera.zoom*Math.min((w-2*margin)/(right-left),(h-2*margin)/(high-low))
  const target=order.find(p=>p.id===selected)
  const focus=target ? raw(target.x*spread,target.y*spread,top[target.kind]/2) : [0,0] as Point
  const follow=target ? Math.min(1,Math.max(0,camera.zoom-1)) : 0
  const cx=(left+right)/2*(1-follow)+focus[0]*follow
  const cy=(low+high)/2*(1-follow)+focus[1]*follow
  const at=(x:number,y:number,z=0):Point=>{
    const [a,b]=raw(x*spread,y*spread,z)
    return [w/2+(a-cx)*scale,h/2+(b-cy)*scale]
  }
  const local=(part:LunarPart)=>{
    const a=part.rotation*Math.PI/2
    const r=Math.cos(a)/spread, t=Math.sin(a)/spread
    return (x:number,y:number,z:number)=>at(part.x+x*r-y*t,part.y+x*t+y*r,z)
  }
  return {at,local,order,scale,s,c,spread}
}

// Color stops are derived only from the model's six-digit swatches.
function tint(hex:string,factor:number) {
  return 'rgb('+[1,3,5].map(i=>{
    const channel=parseInt(hex.slice(i,i+2),16)
    return Math.round(factor<1 ? channel*factor : channel+(255-channel)*(factor-1))
  }).join(',')+')'
}

export function paintLunar(ctx:CanvasRenderingContext2D,w:number,h:number,craft:LunarDesign,
  camera:LunarCamera,view:LunarView,ui?:Overlay) {
  const {at,local,order,scale:k,s,c}=lunarProjection(craft,w,h,camera,view,!!ui,ui?.selected??null)
  const shapes:{id:string;path:Path2D}[]=[]
  const markers:{cell:Cell;center:Point;rx:number;ry:number}[]=[]
  ctx.save()
  ctx.lineJoin='round'; ctx.lineCap='round'
  const gradient=(g:CanvasGradient,...colors:string[])=>{
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  const line=(a:Point,b:Point,color:string,width=1)=>{
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b)
    ctx.lineWidth=width; ctx.strokeStyle=color; ctx.stroke()
  }
  let owner:string|null=null
  const fill=(path:Path2D,paint:Paint,edge?:string,width=1)=>{
    ctx.fillStyle=paint; ctx.fill(path)
    if(edge){ctx.lineWidth=width;ctx.strokeStyle=edge;ctx.stroke(path)}
    if(owner) shapes.push({id:owner,path})
  }
  const poly=(points:Point[],paint:Paint,edge?:string,width?:number)=>{
    const path=new Path2D()
    points.forEach(([x,y],i)=>i ? path.lineTo(x,y) : path.moveTo(x,y))
    path.closePath(); fill(path,paint,edge,width)
  }
  const disk=([x,y]:Point,rx:number,ry:number,paint:Paint,edge?:string,width?:number)=>{
    const path=new Path2D()
    path.ellipse(x,y,rx,ry,0,0,full); fill(path,paint,edge,width)
  }
  const glow=([x,y]:Point,r:number,color:string)=>{
    const wash=gradient(ctx.createRadialGradient(x,y,0,x,y,r),color,color.slice(0,7)+'00')
    ctx.fillStyle=wash;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
  if(ui) {
    // Sparse, fixed points on the studio backdrop; no idle animation.
    for(let i=1;i<=Math.min(155,w*h/1800);i++){
      ctx.fillStyle=i%7 ? '#b1dfff65' : '#f4f8ffb0'
      ctx.fillRect(w*(i*.618034%1),h*(i*i*.39348%1),i%7 ? 1 : 1.7,1.4)
    }
    for(let i=-.5;i<9;i++){
      line(at(i,-.5),at(i,8.5),'#89b8d12e')
      line(at(-.5,i),at(8.5,i),'#89b8d12e')
    }
    for(const p of order) disk(at(p.x,p.y,-.09),.62*k,.57*k*s,'#04101b68')
  }
  // Bridges are below each tile. In exploded view a dotted trace replaces them.
  for(const p of order) for(const q of order) {
    if(q.x-p.x===1 && q.y===p.y || q.y-p.y===1 && q.x===p.x){
      const a=at(p.x,p.y,.115), b=at(q.x,q.y,.115)
      if(view==='split'){
        ctx.setLineDash([3,4]);line(a,b,'#96e5ebba',1.5);ctx.setLineDash([])
      }else{
        line(a,b,ink,.23*k); line(a,b,'#70899d',.13*k); line(a,b,metal,.035*k)
      }
    }
  }
  const rim=Math.min(1.3,k*.015)
  for(const p of order) {
    const pos=local(p), paint=p.color
    const selected=ui?.selected===p.id, hot=ui?.hover===p.id
    const profile=(x:number,y:number,z:number,a:number,b:number,d:number):Point[]=>[
      pos(x-a+d,y-b,z),pos(x+a-d,y-b,z),pos(x+a,y-b+d,z),pos(x+a,y+b-d,z),
      pos(x+a-d,y+b,z),pos(x-a+d,y+b,z),pos(x-a,y+b-d,z),pos(x-a,y-b+d,z),
    ]
    // Back faces point away when the edge runs to the right. Individual
    // bevels retain their highlights as the camera or a tile is rotated.
    const block=(x:number,y:number,z:number,a:number,b:number,height:number,color:string,d=.06)=>{
      const cut=Math.min(d,a,b)
      const bottom=profile(x,y,z,a,b,cut), lid=profile(x,y,z+height,a,b,cut)
      for(let i=0;i<8;i++){
        const j=(i+1)%8, from=lid[i]!, to=lid[j]!
        if(to[0]>=from[0])continue
        const slope=(to[1]-from[1])/s
        const light=.61+.23*slope/Math.hypot(to[0]-from[0],slope)
        poly([from,to,bottom[j]!,bottom[i]!],tint(color,light),'#122d4340',rim)
      }
      const [cx,cy]=pos(x,y,z+height), r=k*Math.max(a,b)
      const surface=gradient(ctx.createLinearGradient(cx-r,cy-r,cx+r,cy+r),tint(color,1.36),color,tint(color,.81))
      poly(lid,surface,'#ffffff70',rim)
    }
    const ring=(x:number,y:number,z:number,radius:number,height:number,color:string,lid:Paint)=>{
      const [cx,cy]=pos(x,y,z), r=k*radius, dz=k*height*c
      const path=new Path2D()
      path.ellipse(cx,cy,r,r*s,0,0,Math.PI)
      path.ellipse(cx,cy-dz,r,r*s,0,Math.PI,0,true)
      path.closePath()
      fill(path,gradient(ctx.createLinearGradient(cx-r,cy,cx+r,cy),
        tint(color,.54),tint(color,1.18),tint(color,.76),tint(color,.41),tint(color,.84)))
      disk([cx,cy-dz],r,r*s,lid,'#e2f7ffb8',rim)
    }
    const stripe=(x:number,y:number,z:number,a:number,b:number,color:string)=>{
      poly(profile(x,y,z,a,b,Math.min(.014,a,b)),color)
    }
    const dot=(x:number,y:number,z:number,r:number,color:string)=>disk(pos(x,y,z),k*r,k*r*s,color)
    const accent=selected ? gold : mint
    if(selected||hot){
      glow(pos(0,0,.14),k*.86,accent+'63')
      poly(profile(0,0,.02,.517,.517,.11),accent+'43',accent,2)
    }
    owner=ui ? p.id : null
    block(0,0,0,.46,.46,.115,'#435d77',.11)
    block(0,0,.115,.48,.48,.082,paint,.09)
    // Orientation marks and corner grips are on the base. Taller parts
    // must occlude them, including the far side of a glass dome.
    stripe(0,-.444,.199,.108,.024,ink)
    stripe(0,.444,.199,.058,.024,pearl)
    if(selected||hot) {
      const corners=profile(0,0,.201,.505,.505,.129)
      for(let i=1;i<8;i+=2) line(corners[i]!,corners[(i+1)%8]!,accent,selected?3.4:2)
    }
    if(p.kind==='shell') {
      block(0,0,.197,.469,.469,.2,metal,.12)
      block(0,0,.397,.445,.445,.049,paint,.11)
      if(view!=='solid'){
        // A toy display tray: charge counters, a parcel and a blue sensor.
        stripe(0,0,.446,.39,.39,ink)
        for(const x of [-.22,0,.22]){
          block(x,-.218,.447,.078,.119,.081,'#3adea2',.025)
          stripe(x,-.22,.528,.04,.016,pearl)
        }
        block(-.179,.154,.448,.149,.144,.124,gold,.024)
        stripe(-.179,.154,.572,.031,.14,pearl)
        stripe(-.179,.154,.572,.142,.031,pearl)
        ring(.179,.154,.45,.145,.092,metal,'#3182db')
        dot(.148,.125,.543,.063,'#b5edff')
      }
      if(view!=='open'){
        const z=view==='split' ? 1.38 : .446
        if(view==='split'){
          ctx.setLineDash([3,4])
          for(const x of [-.32,.32]) for(const y of [-.32,.32])
            line(pos(x,y,.44),pos(x,y,z),'#c6e4ed96')
          ctx.setLineDash([])
        }
        block(0,0,z,.444,.444,.121,pearl,.128)
        block(0,0,z+.121,.384,.384,.052,paint,.114)
        ring(0,0,z+.173,.253,.06,metal,ink)
        const star=Array.from({length:8},(_,i)=>{
          const r=i%2 ? .067 : .194
          return pos(Math.cos(i*full/8)*r,Math.sin(i*full/8)*r,z+.233)
        })
        poly(star,pearl)
        stripe(0,.322,z+.173,.126,.024,ink)
      }
    }else if(p.kind==='panel'){
      block(0,0,.197,.417,.406,.055,'#20304c',.035)
      for(let i=0;i<3;i++) for(let j=0;j<4;j++)
        stripe((i-1)*.25,(j-1.5)*.181,.253,.113,.079,['#3759a1','#336fbb','#608ee6'][(i+j)%3]!)
      poly([pos(-.36,-.35,.254),pos(-.12,-.35,.254),pos(.36,.35,.254),pos(.12,.35,.254)],'#bdecff37')
      stripe(-.19,.435,.198,.137,.022,pearl)
    }else if(p.kind==='box'){
      block(0,0,.197,.403,.369,.239,paint,.078)
      block(0,0,.436,.412,.38,.049,ink,.074)
      block(0,0,.485,.416,.384,.09,paint,.073)
      for(const x of [-.239,.239]) block(x,0,.575,.043,.36,.025,pearl,.015)
      stripe(0,0,.578,.133,.067,ink)
      stripe(0,-.004,.579,.097,.02,gold)
    }else{
      const lamp=p.kind==='lamp', dome=p.kind==='dome'
      const radius=dome ? .392 : lamp ? .288 : .351
      const base=dome ? .388 : lamp ? .377 : .527
      ring(0,0,.197,radius+.042,base-.197,paint,metal)
      ring(0,0,base,radius,.048,ink,ink)
      const [x,y]=pos(0,0,base+.048), r=radius*k*.9
      // Orthographic outline of a half ellipsoid: the far rim follows the
      // raised surface; the near rim projects onto the horizontal seat.
      const capY=Math.hypot(r*s,(top[p.kind]-base-.048)*c*k)
      const cap=new Path2D()
      cap.ellipse(x,y,r,capY,0,Math.PI,full)
      cap.ellipse(x,y,r,r*s,0,0,Math.PI)
      cap.closePath()
      const colors=lamp ? ['#ffffff','#fff7b2','#ffb12d','#ad480b']
        : dome ? ['#d2fffc','#5bd5df','#166494','#102b4f']
        : ['#b6efff','#486acd','#242966','#0d1237']
      fill(cap,gradient(ctx.createRadialGradient(x-.34*r,y-.42*capY,0,x,y,r*1.14),...colors))
      disk([x-.36*r,y-.47*capY],r*.196,capY*.088,'#ffffffb8')
      if(lamp) glow([x,y],2.24*r,'#ffd46861')
      if(!dome&&!lamp){
        disk([x,y],r*.51,r*s*.51,'#051429bd','#77bbfa',rim)
        disk([x+.21*r,y+r*.13],r*.108,r*s*.108,'#fffef7')
      }
    }
    owner=null
  }
  if(ui){
    for(const cell of ui.sockets){
      const center=at(cell.x,cell.y,.08), [x,y]=center
      const hot=typeof ui.hover==='object'&&ui.hover?.x===cell.x&&ui.hover.y===cell.y
      const label=k*s>=44 && k>=58
      const rx=label ? 20 : Math.max(6,Math.min(13,k*s*.31)), ry=label ? 11 : rx
      const path=new Path2D()
      path.roundRect(x-rx,y-ry,2*rx,2*ry,ry)
      fill(path,hot?mint:'#0c303d',hot?pearl:mint,hot?2:1.25)
      const tone=hot?ink:'#c1fdf1', a=label?x-10:x, r=Math.min(4,ry*.5)
      line([a-r,y],[a+r,y],tone,1.6);line([a,y-r],[a,y+r],tone,1.6)
      if(label){
        ctx.fillStyle=tone
        ctx.font='600 11px ui-monospace, monospace'
        ctx.textAlign='center';ctx.textBaseline='middle'
        ctx.fillText(String.fromCharCode(65+cell.x)+(cell.y+1),x+6,y+.5)
      }
      markers.push({cell,center,rx,ry})
    }
    if(ui.dragging && typeof ui.hover==='object' && ui.hover){
      const p=order.find(p=>p.id===ui.selected)
      if(p) {
        ctx.setLineDash([3,5])
        line(at(p.x,p.y,top[p.kind]),at(ui.hover.x,ui.hover.y,.08),gold,2)
      }
    }
  }
  ctx.restore()
  // Pick the visible face, not an axis-aligned box. The stroke around a
  // touchscreen target expands only if no other exact hit would be hidden.
  const matrix=ctx.getTransform()
  return (x:number,y:number,touch=false):Pick=>{
    let nearby:Cell|null=null, distance=touch ? 22 : 14
    for(const {cell,center:[a,b],rx,ry} of markers){
      const dx=Math.max(0,Math.abs(a-x)-rx+ry), dy=Math.abs(b-y)
      if(Math.hypot(dx,dy)<=ry+1)return cell
      const d=Math.hypot(a-x,b-y)
      if(d<distance){nearby=cell;distance=d}
    }
    for(let i=shapes.length-1;i>=0;i--){
      const {id,path}=shapes[i]!
      if(ctx.isPointInPath(path,x*matrix.a,y*matrix.d))return id
    }
    return nearby
  }
}

export function lunarMiniature(craft:LunarDesign,size:number){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  if(ctx&&craft.parts.length)paintLunar(ctx,size,size,craft,{yaw:-27,pitch:55,zoom:1},'solid')
  return canvas
}
