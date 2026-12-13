import { earthBasis } from './earth-model'
import type { Language } from './model'
import { solarProjection, solarSizes, type Planet, type SolarOrbit, type SolarPose, type SolarScale, type SolarView } from './flagship-solar-model'

type Frame = {
  view:SolarView; lang:Language; pose:SolarPose; scale:SolarScale
  selected:Planet; pair:Planet; orbits:SolarOrbit[]; moving:boolean
}
type Box = {x:number; y:number; w:number; h:number}
export type SolarHit = Box & {planet:Planet}
type Surface = CanvasRenderingContext2D
const tau = 2*Math.PI

function random(seed:number) {
  return () => ((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
}

// Earth and Mars use geographical textures. These seamless illustrative materials
// identify the other worlds, not landmarks or the current weather.
function material(ctx:Surface, planet:Planet, w:number, image?:HTMLImageElement) {
  const h=w/2, id=planet.id
  if (image) {
    try {
      ctx.drawImage(image,0,0,w,h)
      return ctx.getImageData(0,0,w,h)
    } catch { /* Fall back to the illustrative material when the local image is unavailable. */ }
  }
  const map=ctx.createImageData(w,h), pixels=map.data, rand=random(Math.floor(planet.radius))
  const rgb=parseInt(planet.color.slice(1),16)
  const rock=id==='mars' || id==='mercury'
  for(let y=0;y<h;y++) {
    const lat=(y/h-.5)*Math.PI
    for(let x=0;x<w;x++) {
      const lon=(x/w-.5)*tau
      const ripple=Math.sin(lon*3+Math.cos(lat*11))+Math.sin(lon*13+lat*4)*.38+Math.sin(lon*37-lat*24)*.16
      const bands=lat+Math.cos(lon*2-lat*7)*.012+ripple*.012
      const striae=.4*Math.cos(16*bands)+.24*Math.sin(32*bands)+.12*Math.sin(119*bands)+.1*Math.cos(76*bands)
      const grit=rand()-.5
      let luma=1+grit*.025, ochre=0, frost=0
      if (rock) {
        luma+=.13*Math.sin(lon*4+lat*6+ripple*.4)*Math.sin(lat*8+ripple)+.13*grit+.06*ripple
        luma-=.24*Math.max(0,Math.cos(lon*2-lat+Math.sin(lat*5)+ripple*.2))
        if (id==='mars' && Math.abs(lat)>1.34+ripple*.04) frost=.77
      } else if (id==='jupiter') {
        ochre=.43*Math.cos(14*bands)+.11*Math.sin(48*bands)
        luma+=striae*.37+grit*.06
        const r=Math.hypot((lon+.29)*4.5,(lat-.34)*10)
        if (r<1.2) { ochre=r<.8?-.72:.42; luma+=Math.sin(29*r)*.07 }
      } else if (id==='venus') {
        luma+=.1*Math.sin(13*lat+2*lon+.9*ripple)+.1*striae
      } else if (id!=='earth') {
        luma+=striae*(id==='saturn'?.21:.10)+.07*Math.sin(3*lat)
        if (id==='neptune') luma+=.3*Math.max(0,Math.sin(25*bands)-.88)
      }
      const at=4*(y*w+x)
      pixels[at]=((rgb>>16)*luma+ochre*12)*(1-frost)+frost*250
      pixels[at+1]=(((rgb>>8)&255)*luma+ochre*59)*(1-frost)+frost*242
      pixels[at+2]=((rgb&255)*luma+ochre*80)*(1-frost)+frost*235
      pixels[at+3]=255
    }
  }
  return map
}

/** Sample a sphere under a fixed studio light. Dragging rotates its 3D
 * surface normal before equirectangular sampling, not the finished image. */
function portrait(scratch:Surface, map:ImageData, pose:SolarPose, size:number) {
  const [ex,ey,ez,nx,ny,nz,fx,fy,fz]=earthBasis(pose.pitch,pose.yaw)
  const frame=scratch.createImageData(size,size)
  const source=map.data, result=frame.data
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const x=(2*i+1)/size-1, y=1-(2*j+1)/size
    const r2=x*x+y*y
    if (r2>1) continue
    const z=Math.sqrt(1-r2)
    const u=.5+Math.atan2(ex*x+nx*y+fx*z,ez*x+nz*y+fz*z)/tau
    const v=.5-Math.asin(Math.max(-1,Math.min(1,ey*x+ny*y+fy*z)))/Math.PI
    const src=4*(Math.min(map.height-1,Math.floor(v*map.height))*map.width+Math.floor(u*map.width)%map.width)
    const dest=4*(j*size+i)
    const light=.105+.96*Math.sqrt(Math.max(0,.68*z-.59*x+.44*y))
    const rim=(1-z)**3
    result[dest]=source[src]!*light+rim*24
    result[dest+1]=source[src+1]!*light+rim*48
    result[dest+2]=source[src+2]!*light+rim*70
    result[dest+3]=Math.min(255,(1-r2)*size*65)
  }
  scratch.putImageData(frame,0,0)
}

function disc(ctx:Surface,x:number,y:number,r:number,fill:string | CanvasGradient) {
  ctx.fillStyle=fill
  ctx.beginPath()
  ctx.arc(x,y,r,0,tau)
  ctx.fill()
}

function sun(ctx:Surface,x:number,y:number,r:number) {
  const glow=ctx.createRadialGradient(x,y,r*.3,x,y,r*4.6)
  glow.addColorStop(0,'#fff5ae')
  glow.addColorStop(.18,'#ffae40c9')
  glow.addColorStop(.36,'#ff782237')
  glow.addColorStop(1,'#f9922a00')
  disc(ctx,x,y,r*4.6,glow)
  const core=ctx.createRadialGradient(x,y,0,x,y,r)
  core.addColorStop(0,'#fffef2')
  core.addColorStop(.74,'#fff0ac')
  core.addColorStop(1,'#ffa839')
  disc(ctx,x,y,r,core)
}

function rings(ctx:Surface,r:number,pitch:number,front:boolean) {
  const opening=Math.sin(pitch*Math.PI/180)
  ctx.save()
  ctx.scale(1,Math.max(.01,Math.abs(opening)))
  const start=front===(opening>=0)?0:Math.PI
  for(const [radius,thickness,color] of [[1.39,.24,'#af987782'],[1.69,.35,'#e4cd9fd9'],
    [1.89,.048,'#f4e1be'],[2.07,.19,'#cabda2a8'],[2.21,.04,'#e8d7baab']] as const) {
    ctx.strokeStyle=color
    ctx.lineWidth=thickness*r
    ctx.beginPath()
    ctx.arc(0,0,r*radius,start,start+Math.PI)
    ctx.stroke()
  }
  ctx.restore()
}

function lettering(ctx:Surface, text:string, x:number, y:number, selected:boolean) {
  ctx.lineWidth=4
  ctx.lineJoin='round'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.strokeStyle='#071224'
  ctx.strokeText(text,x,y)
  ctx.fillStyle=selected?'#92f0ff':'#e1ebf8'
  ctx.fillText(text,x,y)
}

function overlaps(a:Box,b:Box) {
  return Math.abs(a.x-b.x)*2<a.w+b.w+3 && Math.abs(a.y-b.y)*2<a.h+b.h+3
}

// The renderer owns at most eight small material maps, one reusable scratch
// surface and a single star field. No canvas readback while stepping time.
export function solarPainter(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')
  const buffer=document.createElement('canvas')
  buffer.width=512
  buffer.height=384
  const scratch=buffer.getContext('2d',{willReadFrequently:true})
  if (!ctx || !scratch) return
  const maps=new Map<string,ImageData>()
  const images=new Map<string,HTMLImageElement>()
  const stars=document.createElement('canvas')
  const sky=stars.getContext('2d')
  if (!sky) return
  const miniatures=new Map<string,HTMLCanvasElement>()

  function world(target:Surface,planet:Planet,x:number,y:number,r:number,pose:SolarPose,size:number,ring:boolean) {
    let map=maps.get(planet.id)
    const width=size<=68?96:512
    if (!map || map.width<width) {
      map=material(scratch!,planet,width,images.get(planet.id))
      maps.set(planet.id,map)
    }
    target.save()
    target.translate(x,y)
    target.rotate(ring?-.27:0)
    if (ring) rings(target,r,pose.pitch,false)
    portrait(scratch!,map,pose,size)
    target.drawImage(buffer,0,0,size,size,-r,-r,2*r,2*r)
    if (ring) rings(target,r,pose.pitch,true)
    target.restore()
  }

  function small(target:Surface,planet:Planet,x:number,y:number,r:number) {
    let sprite=miniatures.get(planet.id)
    if (!sprite) {
      sprite=document.createElement('canvas')
      sprite.width=sprite.height=160
      const layer=sprite.getContext('2d')
      if (!layer) return
      world(layer,planet,80,80,34,{yaw:28,pitch:17,zoom:1},68,planet.id==='saturn')
      miniatures.set(planet.id,sprite)
    }
    const d=r*160/34
    target.drawImage(sprite,x-d/2,y-d/2,d,d)
  }

  function draw(frame:Frame):SolarHit[] {
    const {pose,scale,lang,orbits,view,selected,pair,moving}=frame
    const w=canvas.clientWidth,h=canvas.clientHeight
    if (!w || !h) return []
    const dpr=Math.min(devicePixelRatio || 1,2,Math.sqrt(960000/(w*h)))
    const ww=Math.round(w*dpr),hh=Math.round(h*dpr)
    if(canvas.width!==ww || canvas.height!==hh || stars.width!==ww || stars.height!==hh) {
      canvas.width=stars.width=ww
      canvas.height=stars.height=hh
      sky!.setTransform(ww/w,0,0,hh/h,0,0)
      const mist=sky!.createRadialGradient(.4*w,.37*h,0,.4*w,.37*h,.62*w)
      mist.addColorStop(0,'#132940')
      mist.addColorStop(1,'#050b17')
      sky!.fillStyle=mist
      sky!.fillRect(0,0,w,h)
      const rand=random(724)
      for(let i=0;i<w*h/530;i++) disc(sky!,rand()*w,rand()*h,rand()**3+.25,'rgba(197,220,246,'+(.15+.45*rand())+')')
    }
    const c=ctx!
    c.setTransform(ww/w,0,0,hh/h,0,0)
    c.drawImage(stars,0,0,w,h)
    c.font='600 '+(w<410?12:14)+'px system-ui,sans-serif'
    if(view==='focus') {
      const ring=selected.id==='saturn'
      const r=(ring?Math.min(w*.203,h*.216):Math.min(w,h)*.385)*pose.zoom
      world(c,selected,w/2,h/2,r,pose,Math.min(moving?188:384,Math.ceil(r*2*dpr)),ring)
      return []
    }
    if(view==='compare') {
      const [a,b]=solarSizes(selected,pair,w,h)
      for(const [planet,x,r] of [[selected,w*.25,a],[pair,w*.75,b]] as const) {
        world(c,planet,x,h*.455,r,{yaw:25,pitch:10,zoom:1},Math.min(384,Math.ceil(r*2*dpr)),false)
        lettering(c,planet[lang],x,h*.865,planet===selected)
      }
      return []
    }
    const {project,pxPerAu}=solarProjection(pose,scale,w,h)
    const hits:SolarHit[]=[]
    const compact=scale==='compact'
    const factor=Math.max(.63,Math.min(1,w/590))
    const sunR=(compact?19:Math.min(14,4*pose.zoom))*factor
    const occupied:Box[]=[{x:w/2,y:h/2,w:sunR*2+8,h:sunR*2+8}]
    const points=orbits.map(({planet,point,position})=>{
      const current=planet===selected
      const p=project(position)
      c.beginPath()
      for(let i=0;i<=144;i++) {
        const q=project(point(tau*i/144))
        c.lineTo(q.x,q.y)
      }
      c.strokeStyle=current?'#7be0f3':'#7fa0c856'
      c.lineWidth=current?1.8:1
      c.stroke()
      const r=(compact?1:.65)*factor*(3.5+Math.sqrt(planet.radius/69911)*14)
      return {...p,r,planet,current}
    }).filter(p=>p.x>=0 && p.x<=w && p.y>=0 && p.y<=h)
    sun(c,w/2,h/2,sunR)
    points.sort((a,b)=>Number(a.current)-Number(b.current) || a.depth-b.depth)
    for (const {x,y,r,planet,current} of points) {
      if (current) {
        c.strokeStyle='#9df0ff'
        c.lineWidth=1.6
        c.beginPath()
        c.arc(x,y,r+5,0,tau)
        c.stroke()
      }
      small(c,planet,x,y,r)
      const size=r*2+(current?12:3)
      occupied.push({x,y,w:planet.id==='saturn'?r*4.5:size,h:size})
      hits.unshift({x,y,w:Math.max(32,size),h:Math.max(32,size),planet})
    }
    if (!compact) {
      const unit=[10,5,2,1,.5,.2,.1].find(v=>v*pxPerAu<Math.min(115,w*.34)) ?? .1
      const len=unit*pxPerAu, y=h-13
      c.strokeStyle='#e8f2ff'
      c.lineWidth=1.5
      c.beginPath()
      c.moveTo(16,y-5); c.lineTo(16,y); c.lineTo(16+len,y); c.lineTo(16+len,y-5)
      c.stroke()
      const label=unit.toLocaleString('ru')+(lang==='ru'?' а. е.':' а. б.')
      const width=Math.max(len,c.measureText(label).width)
      lettering(c,label,16+width/2,y-16,false)
      occupied.push({x:16+width/2,y:h-23,w:width+8,h:42})
    }
    // Place the selected label first. Suppress collisions rather than paint
    // names over one another. The native selector always lists all eight.
    for(const {x,y,r,planet,current} of points.reverse()) {
      const label=planet[lang]
      const width=c.measureText(label).width+10
      const near=r+(current?11:5)
      let placement:Box | undefined
      for(const extra of [0,18,38,60]) {
        for(const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]] as const) {
          const box={x:x+dx*(near+width/2+extra),y:y+dy*(near+10+extra),w:width,h:20}
          if(box.x<width/2+2 || box.x>w-width/2-2 || box.y<13 || box.y>h-13 || occupied.some(o=>overlaps(box,o))) continue
          placement=box
          break
        }
        if(placement) break
      }
      if(!placement) continue
      occupied.push(placement)
      hits.push({...placement,h:28,planet})
      const dx=placement.x-x,dy=placement.y-y,d=Math.hypot(dx,dy)
      if(d>r+26) {
        c.strokeStyle=current?'#89e5fa':'#a8c2d7a8'
        c.lineWidth=1
        c.beginPath()
        c.moveTo(x+dx*(r+3)/d,y+dy*(r+3)/d)
        c.lineTo(placement.x,placement.y)
        c.stroke()
      }
      lettering(c,label,placement.x,placement.y,current)
    }
    const name=lang==='ru'?'Солнце':'Күн'
    for(const sign of [1,-1]) {
      const box={x:w/2,y:h/2+sign*(sunR+16),w:c.measureText(name).width+10,h:20}
      if(occupied.some(o=>overlaps(box,o))) continue
      lettering(c,name,box.x,box.y,false)
      break
    }
    return hits
  }
  return {draw,setImage(id:'earth'|'mars',image:HTMLImageElement) {
    images.set(id,image)
    maps.delete(id)
    miniatures.delete(id)
  }}
}
