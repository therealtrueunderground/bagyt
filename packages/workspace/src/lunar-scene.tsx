import { useId, useLayoutEffect, useRef, useState } from 'react'
import { LUNAR_LABELS, type LunarDesign } from './lunar-model'
import { paintLunar, type Cell, type LunarCamera, type LunarView, type Pick } from './lunar-render'
import './lunar-scene.css'

type Props = {
  locale:'ru'|'kk'
  craft:LunarDesign
  selected:string|null
  sockets?:readonly Cell[]
  onSelect:(id:string)=>void
  onCell?:(x:number,y:number)=>void
  onMove?:(id:string,x:number,y:number)=>void
}
const words={
  ru:{
    title:'Трёхмерная модель', solid:'В сборе', open:'Разрез', split:'По частям',
    angle:'Наклон камеры', left:'Повернуть камеру влево', right:'Повернуть камеру вправо',
    reset:'Вернуть исходный вид', more:'Приблизить', less:'Отдалить',
    hint:'Потяни фон, чтобы повернуть модель.',
    add:'Нажми + для установки. Потяни фон для поворота.',
    move:'Перетащи деталь на + или нажми на нужный +.',
    inside:'Под крышкой: заряд, груз и датчик.',
    keys:'Стрелки вращают камеру, + и − меняют масштаб, Home возвращает исходный вид. Выбрать деталь можно и в списке.',
    unavailable:'Сцена недоступна. Можно продолжить сборку по списку.',
  },
  kk:{
    title:'Үш өлшемді үлгі', solid:'Тұтас', open:'Қима', split:'Бөлшектеп',
    angle:'Камераның көлбеуі', left:'Камераны солға бұру', right:'Камераны оңға бұру',
    reset:'Бастапқы көрініске оралу', more:'Жақындату', less:'Алыстату',
    hint:'Үлгіні бұру үшін бос жерді сүйре.',
    add:'Орнату үшін + бас. Үлгіні бұру үшін бос жерді сүйре.',
    move:'Бөлшекті + белгісіне сүйре немесе қажетті + белгісін бас.',
    inside:'Қақпақ астында қуат, жүк пен датчик бар.',
    keys:'Көрсеткілер камераны бұрады, + және − масштабты өзгертеді. Home бастапқы көріністі қайтарады. Бөлшекті тізімнен де таңдауға болады.',
    unavailable:'Көрініс қолжетімсіз. Құрастыруды тізім арқылы жалғастыра аласың.',
  },
}
const home:LunarCamera={yaw:-29,pitch:43,zoom:1}
const modes=['solid','open','split'] as const
const actions=['left','right','angle','less','reset','more'] as const
type Action=typeof actions[number]
const keys:Record<string,Action|undefined>={ArrowLeft:'left',ArrowRight:'right','-':'less','_':'less','+':'more','=':'more',Home:'reset','0':'reset'}
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
const distance=(a:Cell,b:Cell)=>Math.hypot(a.x-b.x,a.y-b.y)

// Gestures and camera changes never edit the design. A release may hand the
// editor one explicit command, provided the same revision is still on screen.
function mount(node:HTMLCanvasElement,initial:Props,report:(percent:number)=>void,failed:(value:boolean)=>void) {
  let props=initial, view:LunarView='solid', camera=home
  let pick:ReturnType<typeof paintLunar>=()=>null
  let hover:Pick=null, frame=0
  const points=new Map<number,Cell>()
  let press:{origin:Cell;hit:Pick;start:LunarCamera;moved:boolean}|undefined
  let pinch:{gap:number;zoom:number}|undefined
  const moving=()=>!!press && !!props.onMove && !!props.sockets?.length &&
    typeof press.hit==='string' && press.hit===props.selected
  function draw(){
    frame=0
    const w=node.clientWidth,h=node.clientHeight
    if(!w||!h||document.hidden)return
    const dpr=Math.min(window.devicePixelRatio||1,2,4096/w,4096/h,Math.sqrt(3000000/(w*h)))
    const width=Math.max(1,Math.round(w*dpr)),height=Math.max(1,Math.round(h*dpr))
    if(node.width!==width)node.width=width
    if(node.height!==height)node.height=height
    const ctx=node.getContext('2d')
    if(!ctx||ctx.isContextLost?.()){failed(true);return}
    ctx.setTransform(width/w,0,0,height/h,0,0)
    ctx.clearRect(0,0,w,h)
    pick=paintLunar(ctx,w,h,props.craft,camera,view,{
      selected:props.selected,sockets:props.sockets??[],hover,dragging:moving()&&!!press?.moved,
    })
    node.dataset.yaw=camera.yaw.toFixed(1)
    node.dataset.pitch=camera.pitch.toFixed(1)
    node.dataset.zoom=camera.zoom.toFixed(3)
    report(Math.round(camera.zoom*100))
    failed(false)
  }
  function redraw(){if(!frame)frame=requestAnimationFrame(draw)}
  function cancel(){
    press=undefined;pinch=undefined;hover=null
    const ids=[...points.keys()]
    points.clear()
    for(const id of ids)if(node.hasPointerCapture(id))node.releasePointerCapture(id)
    node.style.cursor='grab'
    redraw()
  }
  function adjust(next:Partial<LunarCamera>) {
    const {yaw,pitch,zoom}={...camera,...next}
    camera={yaw:((yaw%360)+540)%360-180,pitch:clamp(pitch,26,90),zoom:clamp(zoom,.55,2.65)}
    redraw()
  }
  function action(key:Action){
    cancel()
    if(key==='left'||key==='right')adjust({yaw:camera.yaw+(key==='left'?-15:15)})
    else if(key==='angle')adjust({pitch:camera.pitch<40?43:camera.pitch<80?90:28})
    else if(key==='reset')adjust(home)
    else adjust({zoom:camera.zoom+(key==='more' ? .15 : -.15)})
  }
  function relative(e:PointerEvent):Cell{
    const box=node.getBoundingClientRect()
    return {x:e.clientX-box.left,y:e.clientY-box.top}
  }
  function gap(){
    const [a,b]=points.values()
    return Math.max(5,distance(a!,b!))
  }
  function down(e:PointerEvent){
    if(e.button!==0||points.size>=2||pinch)return
    if(frame){cancelAnimationFrame(frame);draw()}
    node.focus({preventScroll:true})
    const p=relative(e)
    points.set(e.pointerId,p)
    node.setPointerCapture(e.pointerId)
    if(points.size===2){
      pinch={gap:gap(),zoom:camera.zoom}
      press=undefined
    }else{
      press={origin:p,hit:pick(p.x,p.y,e.pointerType==='touch'),start:camera,moved:false}
    }
    node.style.cursor='grabbing'
    hover=null
    redraw()
  }
  function move(e:PointerEvent){
    const p=relative(e)
    if(!points.has(e.pointerId)){
      if(points.size||e.pointerType==='touch')return
      const hit=pick(p.x,p.y)
      if(hit!==hover){
        hover=hit;node.style.cursor=hit ? 'pointer' : 'grab';redraw()
      }
      return
    }
    points.set(e.pointerId,p)
    if(pinch){
      if(points.size===2)adjust({zoom:pinch.zoom*gap()/pinch.gap})
      return
    }
    if(!press||(!press.moved&&distance(p,press.origin)<5))return
    press.moved=true
    if(moving()){
      const hit=pick(p.x,p.y,e.pointerType==='touch')
      hover=typeof hit==='string'?null:hit
      redraw()
    }else{
      adjust({yaw:press.start.yaw+(p.x-press.origin.x)*.5,
        pitch:press.start.pitch-(p.y-press.origin.y)*.36})
    }
  }
  function up(e:PointerEvent){
    if(!points.delete(e.pointerId))return
    if(!press){if(!points.size)cancel();return}
    const {origin,hit,moved}=press, drag=moving()
    const p=relative(e), target=pick(p.x,p.y,e.pointerType==='touch')
    cancel()
    if(p.x<0||p.x>node.clientWidth||p.y<0||p.y>node.clientHeight)return
    if(moved||distance(origin,p)>=5){
      if(drag&&typeof hit==='string'&&target&&typeof target!=='string')props.onMove?.(hit,target.x,target.y)
    }else if(typeof hit==='string'&&hit===target)props.onSelect(hit)
    else if(hit&&typeof hit==='object'&&target&&typeof target==='object'&&hit.x===target.x&&hit.y===target.y)
      props.onCell?.(hit.x,hit.y)
  }
  const controller=new AbortController(), options={signal:controller.signal}
  const resize=new ResizeObserver(cancel)
  resize.observe(node)
  node.addEventListener('pointerdown',down,options)
  node.addEventListener('pointermove',move,options)
  node.addEventListener('pointerup',up,options)
  node.addEventListener('pointerleave',()=>{if(!points.size)cancel()},options)
  for(const type of ['pointercancel','lostpointercapture'] as const)
    node.addEventListener(type,e=>{if(points.has(e.pointerId))cancel()},options)
  node.addEventListener('keydown',e=>{
    const history=(e.ctrlKey||e.metaKey)&&(e.code==='KeyZ'||e.code==='KeyY'||['z','y'].includes(e.key.toLowerCase()))
    if(points.size&&(e.key==='Escape'||e.key==='Delete'||history)){
      e.stopPropagation();e.preventDefault();cancel();return
    }
    if(e.ctrlKey||e.metaKey||e.altKey)return
    const key=keys[e.key]
    if(key)action(key)
    else if(e.key==='ArrowUp'||e.key==='ArrowDown'){cancel();adjust({pitch:camera.pitch+(e.key==='ArrowUp'?8:-8)})}
    else return
    e.preventDefault();e.stopPropagation()
  },options)
  node.addEventListener('wheel',e=>{
    if(document.activeElement!==node||e.ctrlKey||e.metaKey||points.size||!e.deltaY)return
    e.preventDefault()
    adjust({zoom:camera.zoom*Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-100,100)*.002)})
  },{...options,passive:false})
  node.addEventListener('contextlost',()=>{cancel();failed(true)},options)
  node.addEventListener('contextrestored',cancel,options)
  node.addEventListener('blur',cancel,options)
  document.addEventListener('visibilitychange',cancel,options)
  window.addEventListener('blur',cancel,options)
  window.addEventListener('resize',cancel,options)
  draw()
  return {
    action,
    update(next:Props,mode:LunarView){
      if(props.craft!==next.craft||props.selected!==next.selected||props.locale!==next.locale||
        props.sockets!==next.sockets||view!==mode)cancel()
      if(mode==='split'&&mode!==view&&camera.pitch>38)adjust({pitch:34})
      props=next;view=mode
    },
    dispose(){controller.abort();resize.disconnect();cancel();cancelAnimationFrame(frame)},
  }
}

export function LunarScene(props:Props) {
  const t=words[props.locale], detail=useId(), hint=useId()
  const canvas=useRef<HTMLCanvasElement>(null), stage=useRef<ReturnType<typeof mount>|null>(null)
  const [view,show]=useState<LunarView>('solid')
  const [percent,report]=useState(100), [unavailable,failed]=useState(false)
  const chosen=props.craft.parts.find(p=>p.id===props.selected)
  const label=chosen ? t.title+': '+LUNAR_LABELS[chosen.kind][props.locale] : t.title
  const controls={left:'↶',right:'↷',angle:'↕',less:'−',reset:percent+'%',more:'+'}
  useLayoutEffect(()=>{
    if(!canvas.current)return
    const live=mount(canvas.current,props,report,failed)
    stage.current=live
    return ()=>{live.dispose();stage.current=null}
  },[])
  useLayoutEffect(()=>stage.current?.update(props,view))
  return <section className="lunar-scene" data-view={view} aria-label={t.title}>
    <div className="ls-views" role="group" aria-label={t.title}>
      {modes.map(mode=><button key={mode} type="button" data-set-view={mode}
        aria-pressed={view===mode} disabled={unavailable} onClick={()=>show(mode)}>{t[mode]}</button>)}
    </div>
    <div className="ls-field">
      <canvas ref={canvas} data-lunar-scene="" data-selected={props.selected??''} tabIndex={0}
        role="img" aria-label={label} aria-describedby={hint+' '+detail}>{t.unavailable}</canvas>
      {unavailable&&<span role="status">{t.unavailable}</span>}
    </div>
    <p id={detail} className="ls-hint">{view!=='solid'?t.inside:props.sockets?.length?chosen?t.move:t.add:t.hint}</p>
    <span className="ls-keys" id={hint}>{t.keys}</span>
    <div className="ls-camera" role="group" aria-label={t.title}>
      {actions.map(key=><button type="button" data-scene-action={key} key={key}
        aria-label={t[key]} title={t[key]} onClick={()=>stage.current?.action(key)}
        disabled={unavailable||(key==='less'&&percent<=55)||(key==='more'&&percent>=265)}>{controls[key]}</button>)}
    </div>
  </section>
}
