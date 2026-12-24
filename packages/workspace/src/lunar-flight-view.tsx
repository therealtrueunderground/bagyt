import { useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react'
import day from '../../journeys/src/earth-daymap.webp'
import lunar from '../../journeys/src/media/lunar-lroc.jpg'
import type { FlightState, LunarDesign } from './lunar-model'
import { flightCanvas, flightGPU, type FlightDraw, type Orbit, type Pose } from './lunar-flight-paint'
import './lunar-flight-view.css'

type Lang='ru'|'kk'
type Camera='chase'|'free'
type Backend='webgl2'|'canvas2d'|'missing'
type Props={
  lang:Lang
  design:LunarDesign
  flight:FlightState|null
  active:boolean
  pose?:Pose
  onCameraChange?:(mode:Camera)=>void
}
const text={
  ru:{
    chase:'Сзади',free:'Обзор',camera:'Камера',view:'Игровое пространство от Земли до Луны',
    orbit:'Осмотр вокруг модели: потяни фон или нажимай J, L, I, K. Масштаб: + и −. Home возвращает исходный вид.',
    less:'Отдалить камеру',more:'Приблизить камеру',home:'Вернуть камеру',
    fallback:'WebGL 3D недоступно. Упрощённый вид Canvas.',retry:'Повторить 3D',
    unavailable:'Рисование недоступно. Сборка и проект по-прежнему доступны.',
    credits:'Карты наложены на сферы. Освещение, размеры и расстояния условные.',
  },
  kk:{
    chase:'Артынан',free:'Шолу',camera:'Камера',view:'Жерден Айға дейінгі ойын кеңістігі',
    orbit:'Үлгіні айнала қарау үшін фонды сүйре немесе J, L, I, K пернелерін бас. Масштаб: + және −. Home бастапқы көріністі қайтарады.',
    less:'Камераны алыстату',more:'Камераны жақындату',home:'Камераны бастапқы орынға қайтару',
    fallback:'WebGL 3D қолжетімсіз. Жеңілдетілген Canvas көрінісі.',retry:'3D қайталау',
    unavailable:'Көрініс қолжетімсіз. Құрастыру мен жоба әлі де қолжетімді.',
    credits:'Карталар шарларға түсірілген. Жарық, өлшемдер мен арақашықтық шартты.',
  },
}
const start:Orbit={free:false,yaw:0,pitch:.425,zoom:1}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))

export function FlightCredits({lang,externalCredits=true}:{lang:Lang;externalCredits?:boolean}){
  const cite=(url:string,label:string)=>externalCredits
    ? <a href={url} target="_blank" rel="noreferrer">{label}</a>
    : <span style={{userSelect:'text',overflowWrap:'anywhere'}}>{label}: {url}</span>
  return <p>{text[lang].credits}{' '}
    {cite('https://www.solarsystemscope.com/textures/','Earth Day Map · Solar System Scope / INOVE')}
    {' · '}{cite('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}
    {' · '}{cite('https://svs.gsfc.nasa.gov/4720/','NASA SVS / LROC · Ernie Wright, Noah Petro')}
  </p>
}

// The map images are the same local, credited inputs used by the atlas.
// A failed texture does not reset play. Context loss replaces the canvas:
// a WebGL surface cannot be reused for a Canvas2D context.
function attach(canvas:HTMLCanvasElement,design:LunarDesign,backend:Backend,initial:FlightDraw,
  fail:()=>void){
  const gpu=backend==='webgl2'?canvas.getContext('webgl2',{
    alpha:true,depth:true,antialias:true,preserveDrawingBuffer:true,
  }):null
  const flat=backend==='canvas2d'?canvas.getContext('2d'):null
  const renderer=gpu?flightGPU(gpu,design):flat?flightCanvas(flat,design):null
  if(!renderer){fail();return}
  let current=initial,stopped=false,request=0,textures=0
  let w=canvas.clientWidth,h=canvas.clientHeight
  function draw(){
    request=0
    if(stopped||document.hidden||!w||!h)return
    const density=Math.min(devicePixelRatio||1,1.65,3072/w,3072/h,Math.sqrt(620000/(w*h)))
    const width=Math.max(1,Math.round(w*density)),height=Math.max(1,Math.round(h*density))
    if(canvas.width!==width)canvas.width=width
    if(canvas.height!==height)canvas.height=height
    renderer!.draw(current)
    const {flight:f,orbit:o}=current
    canvas.dataset.flightX=(f?.x??0).toFixed(2)
    canvas.dataset.flightY=(f?.y??0).toFixed(2)
    canvas.dataset.flightZ=(f?.z??0).toFixed(2)
    canvas.dataset.pitch=o.pitch.toFixed(3)
    canvas.dataset.yaw=o.yaw.toFixed(3)
    canvas.dataset.zoom=o.zoom.toFixed(2)
    canvas.dataset.textures=String(textures)
    canvas.dataset.renderer=backend
  }
  function queue(){if(!request&&!stopped)request=requestAnimationFrame(draw)}
  function resize(){w=canvas.clientWidth;h=canvas.clientHeight;queue()}
  function lost(e:Event){e.preventDefault();fail()}
  const size=new ResizeObserver(resize)
  size.observe(canvas)
  window.addEventListener('resize',resize)
  document.addEventListener('visibilitychange',resize)
  canvas.addEventListener('webglcontextlost',lost)
  canvas.addEventListener('contextlost',lost)
  const images=[day,lunar].map((url,i)=>{
    const image=new Image()
    image.onload=()=>{
      if(stopped)return
      try{renderer.image(i,image);textures++;queue()}catch{fail()}
    }
    image.src=url
    return image
  })
  queue()
  return {
    update(next:FlightDraw){current=next;queue()},
    stop(){
      stopped=true
      cancelAnimationFrame(request);size.disconnect()
      images.forEach(image=>image.onload=null)
      window.removeEventListener('resize',resize)
      document.removeEventListener('visibilitychange',resize)
      canvas.removeEventListener('webglcontextlost',lost)
      canvas.removeEventListener('contextlost',lost)
      renderer.dispose()
    },
  }
}

export function LunarFlightView({lang,flight,design,active,pose,onCameraChange}:Props){
  const t=text[lang],hint=useId()
  const canvas=useRef<HTMLCanvasElement>(null)
  const stage=useRef<ReturnType<typeof attach>>(undefined)
  const drag=useRef<{id:number;x:number;y:number;orbit:Orbit}|null>(null)
  const [backend,setBackend]=useState<Backend>('webgl2')
  const [orbit,setOrbit]=useState<Orbit>(start)
  const mode:Camera=orbit.free?'free':'chase'
  useLayoutEffect(()=>{
    const node=canvas.current
    if(!node||backend==='missing')return
    const fail=()=>setBackend(backend==='webgl2'?'canvas2d':'missing')
    try{stage.current=attach(node,design,backend,{flight,orbit,pose},fail)}catch{fail()}
    return ()=>{stage.current?.stop();stage.current=undefined;drag.current=null}
  },[backend,design])
  useLayoutEffect(()=>{
    if(!active)drag.current=null
    stage.current?.update({flight,orbit,pose})
  },[flight,orbit,pose,active])
  function choose(next:Camera){
    drag.current=null
    if(next!==mode)onCameraChange?.(next)
    setOrbit(next==='free'?{...start,free:true,yaw:-.68,pitch:.49}:start)
    canvas.current?.focus({preventScroll:true})
  }
  function shift(yaw:number,pitch:number,zoom=1){
    setOrbit(o=>({...o,yaw:o.yaw+yaw,pitch:clamp(o.pitch+pitch,-1.2,1.35),zoom:clamp(o.zoom*zoom,.4,1.85)}))
  }
  function move(event:ReactPointer<HTMLCanvasElement>){
    const from=drag.current
    if(from?.id!==event.pointerId)return
    const yaw=from.orbit.yaw+(event.clientX-from.x)*.012
    const pitch=clamp(from.orbit.pitch-(event.clientY-from.y)*.009,-1.2,1.35)
    setOrbit({...from.orbit,yaw,pitch})
  }
  return <div className="lunar-flight-view" data-flight-view="">
    <canvas key={backend} ref={canvas} data-flight-canvas="" data-camera={mode}
      data-parts={design.parts.length} tabIndex={0} role="img"
      aria-label={t.view} aria-describedby={orbit.free?hint:undefined}
      onPointerDown={e=>{
        if(!orbit.free||e.button!==0||drag.current)return
        e.stopPropagation();e.currentTarget.focus({preventScroll:true})
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,orbit}
      }}
      onPointerMove={move} onPointerUp={e=>{move(e);if(drag.current?.id===e.pointerId)drag.current=null}}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)drag.current=null}}
      onPointerCancel={()=>{drag.current=null}} onBlur={()=>{drag.current=null}}
      onKeyDown={e=>{
        if(!orbit.free||e.altKey||e.ctrlKey||e.metaKey)return
        switch(e.code){
          case 'KeyJ':shift(-.23,0);break
          case 'KeyL':shift(.23,0);break
          case 'KeyI':shift(0,.14);break
          case 'KeyK':shift(0,-.14);break
          case 'Equal':case 'NumpadAdd':shift(0,0,1.2);break
          case 'Minus':case 'NumpadSubtract':shift(0,0,1/1.2);break
          case 'Home':choose('free');break
          default:return
        }
        e.preventDefault();e.stopPropagation()
      }}>{t.unavailable}</canvas>
    <div className="lfv-switch" role="group" aria-label={t.camera}>
      {(['chase','free'] as const).map(name=><button key={name} type="button" data-flight-camera={name}
        aria-pressed={name===mode} onClick={()=>choose(name)}>{t[name]}</button>)}
    </div>
    {orbit.free&&<div className="lfv-lens">
      <button type="button" aria-label={t.more} title={t.more} onClick={()=>shift(0,0,1.2)}>+</button>
      <button type="button" aria-label={t.home} title={t.home} onClick={()=>choose('free')}>↺</button>
      <button type="button" aria-label={t.less} title={t.less} onClick={()=>shift(0,0,1/1.2)}>−</button>
    </div>}
    <span id={hint} className="lfv-help">{t.orbit}</span>
    {backend!=='webgl2'&&<div className="lfv-status" data-flight-fallback="" role="status">
      <span>{backend==='canvas2d'?t.fallback:t.unavailable}</span>
      <button type="button" onClick={()=>setBackend('webgl2')}>{t.retry}</button>
    </div>}
  </div>
}
