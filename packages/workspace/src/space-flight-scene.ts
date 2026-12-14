import {EARTH_RADIUS,MOON_RADIUS,forecast as coastForecast,moonPosition,telemetry,type Flight,type Vehicle} from './space-physics'
import {flightEnvironment,horizonProfile} from './space-environment'
import {paintTerrain} from './space-terrain'

export type Camera='near'|'map'|'transfer'
export type HistoryPoint={time:number;position:Flight['position']}
// An illustrative fixed sky, not a catalog or sky-position prediction.
const stars=Array.from({length:95},(_,i)=>[(i*.61803398875+.23)%1,(i*.31830988618+.37)%1,.25+(i*.41421356237%1)*.75] as const)
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))

export function resizeCanvas(canvas:HTMLCanvasElement) {
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const scale=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1_100_000/(w*h)))
  const dw=Math.max(1,Math.round(w*scale)),dh=Math.max(1,Math.round(h*scale))
  if(canvas.width!==dw)canvas.width=dw
  if(canvas.height!==dh)canvas.height=dh
}
const spheres=new WeakMap<HTMLImageElement,HTMLCanvasElement>()
function sphere(image:HTMLImageElement|null){
  if(!image?.naturalWidth)return null
  const cached=spheres.get(image)
  if(cached)return cached
  const source=document.createElement('canvas'), output=document.createElement('canvas')
  source.width=512;source.height=256;output.width=output.height=384
  const a=source.getContext('2d'),b=output.getContext('2d')
  if(!a||!b)return null
  a.drawImage(image,0,0,512,256)
  const tex=a.getImageData(0,0,512,256).data,d=b.createImageData(384,384)
  for(let j=0;j<384;j++)for(let i=0;i<384;i++){
    const x=(i+.5)/192-1,y=1-(j+.5)/192,r=x*x+y*y
    if(r>1)continue
    const z=Math.sqrt(1-r),u=Math.floor(512*(.5+Math.atan2(x,z)/(2*Math.PI)))%512
    const v=clamp(Math.floor(256*(.5-Math.asin(y)/Math.PI)),0,255)
    const k=(j*384+i)*4,t=(v*512+u)*4,l=.48+.52*Math.max(0,.2*x+.4*y+.894*z)
    for(let c=0;c<3;c++)d.data[k+c]=tex[t+c]!*l
    d.data[k+3]=255
  }
  b.putImageData(d,0,0);spheres.set(image,output)
  return output
}
export function paintFlightScene(canvas:HTMLCanvasElement,frame:Flight|null,camera:Camera,track:HistoryPoint[],
  textures:{earth:HTMLImageElement|null;moon:HTMLImageElement|null},vehicle:Vehicle){
  resizeCanvas(canvas)
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const {width:w,height:h}=canvas
  const isMoon=frame?.body==='moon', local=camera==='map'&&isMoon
  const zero={x:0,y:0,z:0},time=frame?.time??0
  const p=frame?.position??{x:0,y:EARTH_RADIUS,z:0}
  const moon=moonPosition(time)
  const subtract=(a:Flight['position'],b:Flight['position'])=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
  const origin=(t:number)=>local?moonPosition(t):zero
  const backdrop=ctx.createLinearGradient(0,0,0,h)
  backdrop.addColorStop(0,'#060e1b');backdrop.addColorStop(1,'#131c32')
  ctx.fillStyle=backdrop;ctx.fillRect(0,0,w,h)
  if(camera==='near'){
    const env=flightEnvironment({position:p,body:frame?.body??'earth',time})
    const shape=horizonProfile(env,w,h)
    const sky=ctx.createLinearGradient(0,0,0,Math.max(1,shape.horizonY))
    sky.addColorStop(0,env.skyTop);sky.addColorStop(.55,env.skyMiddle);sky.addColorStop(1,env.skyHorizon)
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h)
    if(env.stars>.005){
      ctx.save()
      for(const [x,y,b] of stars){
        const px=x*w,py=y*h
        if(py>=shape.limbY(px)-shape.airBand*.75)continue
        ctx.globalAlpha=env.stars*b
        ctx.fillStyle=b>.7?'#f3f4fb':'#c5d6f5'
        const size=b>.72?Math.max(1,w/600):1
        ctx.fillRect(px,py,size,size)
      }
      ctx.restore()
    }
    paintTerrain(ctx,{
      body:env.body,altitude:env.altitude,latitude:env.latitude,longitude:env.longitude,
      horizonY:shape.horizonY,curvature:shape.curvature,sunLight:env.sunLight,
      hazeOpacity:env.body==='earth'?env.air:0,
      texture:env.body==='moon'?textures.moon:textures.earth,
      onPad:env.body==='earth'&&(!frame||frame.status==='pad'||(frame.status==='flight'&&frame.stage===0&&
        env.altitude<90&&frame.velocity.x*p.x+frame.velocity.y*p.y+frame.velocity.z*p.z>0)),
    })
    if(env.limbOpacity>.005&&shape.airBand>.5){
      // A continuous translucent gradient follows the visible limb: avoid
      // quantized bands in the broad haze during ascent.
      const y=shape.horizonY, r=shape.limbRadius, b=shape.airBand
      const layer=r!==null&&shape.curvature>=.25
        ?ctx.createRadialGradient(w/2,y+r,r,w/2,y+r,r+b)
        :ctx.createLinearGradient(0,y,0,y-b)
      layer.addColorStop(0,env.limbColor+'bf')
      layer.addColorStop(.27,env.limbOuterColor+'60')
      layer.addColorStop(.65,env.limbOuterColor+'17')
      layer.addColorStop(1,env.limbOuterColor+'00')
      ctx.save()
      ctx.globalAlpha=env.limbOpacity
      ctx.fillStyle=layer;ctx.beginPath();ctx.moveTo(0,Math.max(0,y-b))
      ctx.lineTo(w,Math.max(0,y-b))
      for(let i=32;i>=0;i--){const x=w*i/32;ctx.lineTo(x,shape.limbY(x))}
      ctx.closePath();ctx.fill()
      ctx.restore()
    }
    canvas.dataset.spaceCelestialBody=env.body
    canvas.dataset.spaceCelestialAltitude=String(env.altitude)
    canvas.dataset.spaceCelestialDensity=String(env.density)
    canvas.dataset.spaceCelestialStars=String(env.stars)
    canvas.dataset.spaceCelestialHorizon=String(shape.horizonY/h)
    return
  }
  delete canvas.dataset.spaceCelestialBody
  delete canvas.dataset.spaceCelestialAltitude
  delete canvas.dataset.spaceCelestialDensity
  delete canvas.dataset.spaceCelestialStars
  delete canvas.dataset.spaceCelestialHorizon
  const transfer=camera==='transfer'
  const seconds=transfer?345600:local?10800:7200, count=transfer?192:128
  const projection=frame?.status==='flight'?coastForecast(vehicle,frame,seconds,count):[]
  const rel=(q:Flight['position'],t:number)=>subtract(q,origin(t))
  const mag=(q:Flight['position'])=>Math.hypot(q.x,q.y)
  const r0=local?MOON_RADIUS:EARTH_RADIUS
  const target=transfer?mag(moon)*1.07:r0*1.10
  const pathExtent=projection.reduce((m,q,i)=>Math.max(m,mag(rel(q,time+i*seconds/count))),0)
  const extent=Math.max(target,Math.min(1.07*pathExtent,transfer?mag(moon)*2:mag(rel(p,time))*4),mag(rel(p,time))*1.08)
  // Leave an unobstructed margin for the camera tabs and flight-status strip.
  const scale=Math.min(w,h)*.40/extent,cx=w/2,cy=h/2
  const xy=(v:Flight['position'],t=time)=>{const q=rel(v,t);return {x:cx+q.x*scale,y:cy-q.y*scale}}
  function body(q:{x:number;y:number}, radius:number, image:HTMLImageElement|null, isEarth:boolean){
    if(q.x+radius<0||q.x-radius>w||q.y+radius<0||q.y-radius>h)return
    ctx!.save();ctx!.beginPath();ctx!.arc(q.x,q.y,radius,0,2*Math.PI);ctx!.clip()
    ctx!.fillStyle=isEarth?'#203e68':'#8e939e'
    ctx!.fillRect(q.x-radius,q.y-radius,2*radius,2*radius)
    const surface=radius>12?sphere(image):null
    if(surface)ctx!.drawImage(surface,q.x-radius,q.y-radius,2*radius,2*radius)
    ctx!.restore()
    ctx!.strokeStyle=isEarth?'#649cc0':'#bcc4d1';ctx!.lineWidth=1.4
    ctx!.beginPath();ctx!.arc(q.x,q.y,radius,0,2*Math.PI);ctx!.stroke()
  }
  body(xy(zero),Math.max(2,EARTH_RADIUS*scale),textures.earth,true)
  body(xy(moon),Math.max(2,MOON_RADIUS*scale),textures.moon,false)
  if(track.length){
    ctx.strokeStyle='#68d6db';ctx.beginPath()
    track.forEach(({position,time},i)=>{const q=xy(position,time);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y)})
    const tail=xy(p);ctx.lineTo(tail.x,tail.y);ctx.stroke()
  }
  if(projection.length){
    ctx.save();ctx.strokeStyle='#c4d6f8';ctx.setLineDash([5,6]);ctx.beginPath()
    projection.forEach((v,i)=>{const q=xy(v,time+i*seconds/count);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y)})
    ctx.stroke();ctx.restore()
  }
  if(frame?.orbiter&&!frame.orbiter.lost){
    const o=xy(frame.orbiter.position)
    ctx.fillStyle='#8ee5ff';ctx.fillRect(o.x-3,o.y-3,6,6)
  }
  const q=xy(p)
  const arrow=(v:Flight['position'],color:string)=>{
    const m=Math.hypot(v.x,v.y,v.z)
    if(m<1e-9)return
    const k=Math.min(w,h)*.10/m, dx=v.x*k,dy=-v.y*k,a=Math.atan2(dy,dx)
    ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(q.x+dx,q.y+dy)
    ctx.lineTo(q.x+dx-7*Math.cos(a-.5),q.y+dy-7*Math.sin(a-.5))
    ctx.moveTo(q.x+dx,q.y+dy);ctx.lineTo(q.x+dx-7*Math.cos(a+.5),q.y+dy-7*Math.sin(a+.5));ctx.stroke()
  }
  if(frame){arrow(frame.nose,'#fbbf69');arrow(local?telemetry(vehicle,frame).velocity:frame.velocity,'#75e7ee')}
  ctx.fillStyle='#fff0bc';ctx.beginPath();ctx.arc(q.x,q.y,4,0,7);ctx.fill()
}
