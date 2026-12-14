import {useImperativeHandle,useLayoutEffect,useRef,useState,type ReactNode,type Ref} from 'react'
import {PARTS,positions,type Design,type Engineering,type Kind,type Part,type Slot} from './space-engineering'
import {createShipRenderer,displayPoint,type AssemblyView} from './space-mesh'
import {placements,type Placement} from './space-edit'

type Stage=Engineering['stages'][number]
type Props={
  design:Design;lang:'ru'|'kk';mode:AssemblyView;symmetry:number;selected:string[]
  center:Slot;height:number;multi:boolean;stage?:Stage;previous?:Stage
  onPick:(id:string|null,more:boolean)=>void
  onContext?:(id:string,trigger:HTMLElement)=>void
  tools?:ReactNode
  context?:ReactNode
  onDrop:(kind:Kind,slot:Slot,move?:Part)=>void
  onMiss:()=>void
  ref:Ref<ViewportHandle>
}
export type ViewportHandle={start:(e:PointerEvent,kind:Kind)=>void;cancel:()=>boolean}
const text={
  ru:{title:'Сцена сборки',orbit:'Потяни фон для обзора, деталь для переноса. Shift + перетаскивание фона: сдвиг.',
    touch:'Потяни фон для обзора. Двумя пальцами меняй масштаб и сдвигай сцену.',
    start:'Начни с командного модуля',empty:'Выбери деталь в библиотеке или перетащи её сюда.',
    fallback:'Нет графического контекста. Сборка доступна по списку.',side:'Спереди',top:'Сверху',
    zoomIn:'Приблизить',zoomOut:'Отдалить',home:'Вернуть общий вид',measure:'Баланс и размеры',mass:'Центр масс',
    force:'Тяга',prior:'Было',arm:'Плечо',cm:'см',torque:'кН·м',zero:'Тяга проходит через центр масс.',
    direction:'Без управления в полёте нос начнёт уходить к',why:'Почему?',noForce:'Для линии тяги нужны двигатель и топливо в первой ступени.',
    model:'Вид сверху. Отсчёт от линии тяги вдоль +Y. Плечо — расстояние до центра масс. Пунктир показывает прошлое смещение.',
    axes:'Тангаж вокруг Z: −F·ΔX. Рыскание вокруг X: F·ΔZ. Вокруг Y тяга не вращает.',
    inertia:'При том же моменте бо́льшая инерция замедляет наклон. Начальное угловое ускорение',
    limits:'Оценка при полной тяге первой ступени без стабилизации. На опоре нет поворота. Плечо и инерция заданы на всю ступень, момент от воздуха не учтён.',
    check:'Тяга смещена: проверить баланс',
    guide:'Выбери две детали, чтобы измерить отрезок и угол к оси Y.',drop:'Отпусти на подсвеченном соединении',length:'м'},
  kk:{title:'Құрастыру көрінісі',orbit:'Шолу үшін фонды, жылжыту үшін бөлшекті сүйре. Shift басып фонды ығыстыр.',
    touch:'Шолу үшін фонды сүйре. Екі саусақпен көріністі жылжыт немесе үлкейт.',
    start:'Басқару модулінен баста',empty:'Кітапханадан бөлшекті таңда немесе осында сүйре.',
    fallback:'Графикалық көрініс жоқ. Тізім арқылы құрастыруға болады.',side:'Алдынан',top:'Жоғарыдан',
    zoomIn:'Жақындату',zoomOut:'Алыстату',home:'Бастапқы көрініс',measure:'Теңгерім мен өлшемдер',mass:'Масса центрі',
    force:'Тарту күші',prior:'Бұрын',arm:'Иін',cm:'см',torque:'кН·м',zero:'Тарту сызығы масса центрінен өтеді.',
    direction:'Ұшуда басқарусыз аппараттың тұмсығы мына бағытқа ауытқиды:',why:'Неліктен?',noForce:'Тарту сызығы үшін бірінші сатыға қозғалтқыш пен отын қажет.',
    model:'Үстінен қарағандағы көрініс. +Y бойындағы тарту сызығынан есептеледі. Иін — масса центріне дейінгі қашықтық. Үзік сызық алдыңғы ығысуды көрсетеді.',
    axes:'Z осіндегі тангаж: −F·ΔX. X осіндегі бұрылу: F·ΔZ. Тарту күші Y осінде айналдырмайды.',
    inertia:'Момент бірдей болса, инерция артқан сайын аппарат баяу еңкейеді. Бастапқы бұрыштық үдеу',
    limits:'Бірінші сатының толық тарту күшімен, тұрақтандырусыз есептеледі. Тіректе бұрылыс жоқ. Иін мен инерция саты бойы тұрақты, ауа күшінің моменті ескерілмейді.',
    check:'Тарту сызығы ығысқан: теңгерімді тексер',
    guide:'Кесінді мен Y осіне қатысты бұрышты өлшеу үшін екі бөлшекті таңда.',drop:'Белгіленген түйінде жібер',length:'м'},
}
type Point={x:number;y:number}
const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
const home={yaw:-.48,pitch:.21,zoom:1,x:0,y:0}
type Action='zoomIn'|'zoomOut'|'side'|'top'|'home'
type Drag={id:number;start:Point;current:Point;from:typeof home;part?:Part;kind?:Kind;more:boolean;pan:boolean;active:boolean;targets:Placement[]}
type Renderer=ReturnType<typeof createShipRenderer>

// Use exactly the active stage's offsets and transverse inertia from the flight model.
function balance(stage?:Stage){
  if(!stage?.thrust||!stage.fuel)return
  const {lateralOffset:x,yawOffset:z,thrust}=stage
  const arm=Math.hypot(x,z),torque=thrust*arm
  return {x,z,arm,torque,tx:thrust*z,tz:-thrust*x,acceleration:torque/stage.inertia*180/Math.PI}
}
type Offset=NonNullable<ReturnType<typeof balance>>
const mint='#86f5dc',orange='#ffc67a',muted='#9eb6cb'

function Balance({now,before,lang}:{now:Offset;before?:Offset;lang:Props['lang']}){
  const t=text[lang]
  const fmt=new Intl.NumberFormat(lang,{maximumSignificantDigits:3})
  const number=(n:number)=>fmt.format(n||0)
  const direction=[now.x>0?'+X':now.x<0?'−X':'',now.z>0?'+Z':now.z<0?'−Z':''].filter(Boolean).join(', ')
  const moved=before&&(before.x!==now.x||before.z!==now.z)
  // This inset is independent of camera angle. Both offsets use a single
  // labelled scale, so a very short arm cannot disappear behind the hull.
  const extent=Math.max(now.arm,before?.arm??0,.0001)
  const unit=10**Math.floor(Math.log10(extent))
  const radius=unit*([1,2,5].find(m=>m*unit>=extent)??10)
  const map=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const g=map.current?.getContext('2d')
    if(!g)return
    const k=29/radius
    g.setTransform(2,0,0,2,96,96);g.clearRect(-48,-48,96,96)
    g.strokeStyle='#46617a';g.lineWidth=1
    g.beginPath();g.arc(0,0,29,0,Math.PI*2);g.stroke()
    g.beginPath();g.moveTo(-35,0);g.lineTo(35,0);g.moveTo(0,-35);g.lineTo(0,35);g.stroke()
    g.fillStyle='#d2e1ec';g.font='11px system-ui';g.fillText('+X',30,-13);g.fillText('+Z',9,44)
    if(before&&moved){
      g.setLineDash([2,2]);g.strokeStyle='#c2d0dd';g.lineWidth=1.5
      g.beginPath();g.arc(before.x*k,before.z*k,8,0,Math.PI*2);g.stroke();g.setLineDash([])
    }
    g.strokeStyle=mint;g.lineWidth=2
    g.beginPath();g.moveTo(0,0);g.lineTo(now.x*k,now.z*k);g.stroke()
    g.fillStyle=orange;g.fillRect(-3,-3,6,6)
    g.beginPath();g.arc(now.x*k,now.z*k,5,0,Math.PI*2);g.stroke()
  },[radius,now.x,now.z,before?.x,before?.z,moved])
  return <div className="sb-balance" data-balance data-x={now.x} data-z={now.z} data-arm={now.arm}
    data-prev-x={before?.x} data-prev-z={before?.z} data-torque={now.torque} data-tx={now.tx} data-tz={now.tz}>
    <div className="sb-offset" aria-hidden="true">
      <canvas ref={map} width="192" height="192"/>
      <span>R {number(radius*100)} {t.cm}</span>
    </div>
    <div aria-live="polite">
      <div className="sb-legend"><span>○ {t.mass}</span><span>▪ {t.force}</span>{moved&&<span>◌ {t.prior}</span>}</div>
      <strong>{t.arm} {number(now.arm*100)} {t.cm} · {number(now.torque/1000)} {t.torque}</strong>
      <div>{direction?t.direction+' '+direction:t.zero}</div>
    </div>
    <details data-balance-why>
      <summary>{t.why}</summary>
      <p>{t.model}</p>
      <p>ΔX = {number(now.x*100)} {t.cm}, ΔZ = {number(now.z*100)} {t.cm}.
        {before&&moved&&' '+t.prior+': '+number(before.x*100)+' / '+number(before.z*100)+' '+t.cm+'.'}</p>
      <p>{t.axes} τZ = {number(now.tz/1000)} {t.torque}, τX = {number(now.tx/1000)} {t.torque}.</p>
      <p>{t.inertia}: {before&&before.acceleration!==now.acceleration&&number(before.acceleration)+' → '}{number(now.acceleration)} °/с².</p>
      <p>{t.limits}</p>
      <p>{t.guide}</p>
    </details>
  </div>
}

function attach(node:HTMLCanvasElement,hud:HTMLCanvasElement,initial:Props,report:(n:number)=>void,dragging:(n:boolean)=>void){
  const overlay=hud.getContext('2d')
  if(!overlay)throw Error('Canvas')
  const ctx=overlay
  const scene=createShipRenderer(node,initial.design,initial.mode)
  const controller=new AbortController(),signal=controller.signal
  const points=new Map<number,Point>()
  let props=initial,measure=false,cam=home,frame=0,drag:Drag|undefined,pinch:{dist:number;cx:number;cy:number;from:typeof home}|undefined
  let view:ReturnType<Renderer['draw']>|undefined,s=1,w=1,h=1
  let target:Placement|undefined
  const pixel=(p:Point)=>({x:p.x/s,y:p.y/s})
  const client=(e:{clientX:number;clientY:number})=>{
    const rect=node.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  function line(a:Point,b:Point,color:string,width=1){
    ctx.strokeStyle=color;ctx.lineWidth=width
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
  }
  function label(p:Point,str:string,color:string){
    ctx.font='600 11px ui-monospace,monospace'
    const width=ctx.measureText(str).width+10
    const x=clamp(p.x,width/2+2,w-width/2-2),y=clamp(p.y,12,h-12)
    ctx.fillStyle='#071522ed'
    ctx.fillRect(x-width/2,y-9,width,18)
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(str,x,y)
  }
  function render(){
    frame=0
    w=node.clientWidth;h=node.clientHeight
    if(!w||!h||document.hidden)return
    const dpr=Math.min(window.devicePixelRatio||1,scene.accelerated?2:1.2,Math.sqrt((scene.accelerated?2600000:610000)/(w*h)),4096/w,4096/h)
    for(const layer of [node,hud]){
      const width=Math.max(1,Math.round(w*dpr)),height=Math.max(1,Math.round(h*dpr))
      if(layer.width!==width)layer.width=width
      if(layer.height!==height)layer.height=height
    }
    s=node.width/w
    const aiming=drag?.active&&drag.kind
    const camera=scene.draw({...cam,offsetX:cam.x*s,offsetY:cam.y*s,selected:props.selected,perspective:false})
    view=camera
    node.dataset.zoom=cam.zoom.toFixed(2);node.dataset.yaw=cam.yaw.toFixed(3)
    node.dataset.pitch=cam.pitch.toFixed(3)
    report(Math.round(cam.zoom*100))
    ctx.setTransform(s,0,0,s,0,0);ctx.clearRect(0,0,w,h)
    const world=(p:Slot)=>pixel(camera.project(p))
    const t=text[props.lang]
    const axis={x:38,y:h-40}
    for(const i of [0,1,2] as const){
      const b=camera.basis[i],point={x:axis.x+b[0]*21,y:axis.y-b[1]*21}
      const color=['#ff938f',mint,'#77b9ff'][i]!
      line(axis,point,color,1.7)
      if(Math.abs(b[2])<.97)label({x:point.x+9*b[0],y:point.y-9*b[1]},'XYZ'[i]!,color)
    }
    const worldParts=positions(props.design)
    const selected=worldParts.filter(p=>props.selected.includes(p.id))
    const local=(p:Part)=>displayPoint(p,props.design.parts.find(q=>q.id===p.id)!.y,props.mode)
    const measuring=measure&&props.mode!=='split'
    for(const p of selected){
      const middle=world(local(p))
      const radius=PARTS[p.kind].radius*camera.k/s
      const edge={x:middle.x+Math.min(w*.2,radius+20),y:middle.y-12}
      if(!aiming&&!measuring){
        line(middle,edge,orange)
        ctx.fillStyle=orange;ctx.fillRect(middle.x-2,middle.y-2,4,4)
        if(selected.length<=6)label({x:edge.x+10,y:edge.y},p.id,orange)
      }
    }
    if(measuring&&!aiming&&worldParts.length){
      const top=world({x:0,y:props.height,z:0}),base=world({x:0,y:0,z:0})
      const center=world(props.center),force=balance(props.stage)
      const left=Math.min(...worldParts.map(p=>world(p).x-PARTS[p.kind].radius*camera.k/s))
      const x=Math.max(34,left-34)
      if(gap(top,base)>42&&Math.abs(x-center.x)>48){
        ctx.setLineDash([2,4]);line(top,{x,y:top.y},muted);line(base,{x,y:base.y},muted);ctx.setLineDash([])
        line({x,y:top.y},{x,y:base.y},muted)
        label({x,y:(top.y+base.y)*.5},props.height.toFixed(2)+' '+t.length,muted)
      }
      const [a,b]=props.selected.map(id=>selected.find(p=>p.id===id))
      if(a&&b){
        const A=world(a),B=world(b),length=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
        line(A,B,mint,2)
        label({x:w/2,y:12},length.toFixed(2)+' '+t.length+' · '+(Math.acos(clamp((b.y-a.y)/length,-1,1))*180/Math.PI).toFixed(1)+'°',mint)
      }
      // Orthographic projection uses real metres here, including for multiple
      // engines: draw the resultant, not the centre of a convenient nozzle.
      if(force){
        const axisAt=(y:number)=>world({x:props.center.x-force.x,y,z:props.center.z-force.z})
        const foot=axisAt(0),tip=axisAt(props.height),joint=axisAt(props.center.y)
        if(gap(foot,tip)>18){
          ctx.setLineDash([7,4]);line(foot,tip,'#081525',4);line(foot,tip,orange,2);ctx.setLineDash([])
          for(const sign of [-1,1]){
            const wing={x:tip.x+sign*5,y:tip.y+9}
            line(tip,wing,'#081525',4);line(tip,wing,orange,2)
          }
        }
        line(center,joint,'#081525',4);line(center,joint,mint,2)
        ctx.fillStyle='#081525';ctx.fillRect(joint.x-4,joint.y-4,8,8)
        ctx.fillStyle=orange;ctx.fillRect(joint.x-3,joint.y-3,6,6)
      }
      for(const [color,width] of [['#081525',4],[mint,2]] as const){
        ctx.beginPath();ctx.arc(center.x,center.y,7,0,2*Math.PI)
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
        for(const n of [-1,1]){
          line({x:center.x+7*n,y:center.y},{x:center.x+12*n,y:center.y},color,width)
          line({x:center.x,y:center.y+7*n},{x:center.x,y:center.y+12*n},color,width)
        }
      }
    }
    target=undefined
    if(drag&&aiming){
      const from=drag.part&&worldParts.find(p=>p.id===drag?.part?.id)
      const point=drag.current
      const markers=drag.targets.map(item=>({item,p:world(displayPoint(item.point,item.row,props.mode))}))
      let dist=36
      for(const {item,p} of markers){
        const d=gap(point,p)
        if(d<dist){dist=d;target=item}
      }
      for(const {item,p} of markers){
        const hot=item===target
        ctx.beginPath();ctx.arc(p.x,p.y,hot?13:9,0,Math.PI*2)
        ctx.fillStyle=hot?mint:'#0a2e3d';ctx.fill()
        ctx.strokeStyle=mint;ctx.lineWidth=1.5;ctx.stroke()
        const ink=hot?'#102439':mint
        line({x:p.x-4,y:p.y},{x:p.x+4,y:p.y},ink,1.5)
        line({x:p.x,y:p.y-4},{x:p.x,y:p.y+4},ink,1.5)
      }
      const dest=target?world(displayPoint(target.point,target.row,props.mode)):point
      if(from){ctx.setLineDash([5,4]);line(world(local(from)),dest,mint,1.5);ctx.setLineDash([])}
      label({x:dest.x,y:dest.y-27},PARTS[aiming][props.lang],target?mint:muted)
    }
  }
  function request(){if(!frame)frame=requestAnimationFrame(render)}
  function flush(){cancelAnimationFrame(frame);render()}
  function cancel(){
    const had=!!drag||!!pinch
    drag=undefined;pinch=undefined;target=undefined
    for(const id of points.keys())if(node.hasPointerCapture(id))node.releasePointerCapture(id)
    points.clear();node.style.cursor='grab';dragging(false);request()
    return had
  }
  function start(e:PointerEvent,kind?:Kind){
    if(e.button!==0&&e.button!==1||points.size>=2||pinch)return
    const p=client(e)
    if(!kind){
      node.focus({preventScroll:true})
      node.setPointerCapture(e.pointerId)
    }
    points.set(e.pointerId,p)
    if(points.size===2){
      const [a,b]=Array.from(points.values()) as [Point,Point]
      drag=undefined;dragging(false)
      pinch={dist:Math.max(5,gap(a,b)),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,from:cam};request()
      return
    }
    if(frame)flush()
    const hit=kind?null:view?.pick(p.x*s,p.y*s)
    const part=props.design.parts.find(x=>x.id===hit)
    drag={id:e.pointerId,start:p,current:p,from:cam,part,kind:kind??part?.kind,
      more:props.multi||e.ctrlKey||e.metaKey||e.shiftKey,pan:e.button===1||e.shiftKey,active:false,targets:[]}
    node.style.cursor='grabbing'
  }
  function move(e:PointerEvent){
    if(!points.has(e.pointerId))return
    const p=client(e);points.set(e.pointerId,p)
    if(pinch){
      if(points.size!==2)return
      const [a,b]=Array.from(points.values()) as [Point,Point]
      const {from,cx,cy,dist}=pinch
      cam={...from,x:from.x+(a.x+b.x)/2-cx,y:from.y+(a.y+b.y)/2-cy,zoom:clamp(from.zoom*gap(a,b)/dist,.25,8)}
      request();return
    }
    if(!drag||(!drag.active&&gap(p,drag.start)<5))return
    const {from,start,kind}=drag,dx=p.x-start.x,dy=p.y-start.y
    if(kind&&!drag.active){
      drag.targets=placements(props.design,kind,props.symmetry,drag.part)
      dragging(true)
    }
    drag.active=true;drag.current=p
    if(!kind)cam=drag.pan?{...from,x:from.x+dx,y:from.y+dy}:{...from,yaw:from.yaw+dx*.009,pitch:clamp(from.pitch+dy*.008,-Math.PI/2,Math.PI/2)}
    request()
  }
  function up(e:PointerEvent){
    if(!points.has(e.pointerId))return
    move(e)
    points.delete(e.pointerId)
    if(pinch){if(!points.size)cancel();return}
    if(!drag)return
    const {active,kind,part,more}=drag,p=client(e)
    if(active&&kind)flush()
    const choice=target
    cancel()
    if(active&&kind){
      if(choice&&p.x>=0&&p.x<w&&p.y>=0&&p.y<h)props.onDrop(kind,choice.slot,part)
      else props.onMiss()
    }else if(!active&&(!kind||part))props.onPick(part?.id??null,more)
  }
  function zoom(factor:number,x=w/2,y=h/2){
    const z=clamp(cam.zoom*factor,.25,8),delta=z/cam.zoom-1
    cam={...cam,zoom:z,x:cam.x+(cam.x+w/2-x)*delta,y:cam.y+(cam.y+h/2-y)*delta}
    request()
  }
  function action(key:Action){
    cancel()
    if(key==='zoomIn'||key==='zoomOut'){zoom(key==='zoomIn'?1.24:1/1.24);return}
    cam=key==='home'?home:{...home,yaw:0,pitch:key==='top'?Math.PI/2:0}
    request()
  }
  const keys:Record<string,Action>={'+':'zoomIn','=':'zoomIn','-':'zoomOut',Home:'home','0':'home','1':'side','7':'top'}
  node.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='Escape'&&cancel()){e.stopPropagation();e.preventDefault();return}
    const key=keys[e.key]
    if(key)action(key)
    else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')
      const y=Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown')
      cam={...cam,yaw:cam.yaw+x*.2,pitch:clamp(cam.pitch+y*.2,-Math.PI/2,Math.PI/2)}
      request()
    }else return
    e.preventDefault();e.stopPropagation()
  },{signal})
  node.addEventListener('wheel',e=>{
    if(document.activeElement!==node||e.ctrlKey||e.metaKey||points.size)return
    e.preventDefault()
    const p=client(e)
    zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?18:1),-150,150)*.0025),p.x,p.y)
  },{passive:false,signal})
  node.addEventListener('pointerdown',e=>start(e),{signal})
  node.addEventListener('contextmenu',e=>{
    if(!props.onContext||drag||pinch)return
    if(frame)flush()
    const p=client(e)
    const id=e.button===2?view?.pick(p.x*s,p.y*s):props.selected.at(-1)
    if(!id)return
    e.preventDefault()
    props.onContext(id,node)
  },{signal})
  window.addEventListener('pointermove',move,{signal})
  window.addEventListener('pointerup',up,{signal})
  window.addEventListener('pointercancel',e=>{if(points.has(e.pointerId))cancel()},{signal})
  window.addEventListener('blur',cancel,{signal})
  document.addEventListener('visibilitychange',cancel,{signal})
  const observer=new ResizeObserver(cancel)
  observer.observe(node)
  render()
  return {
    start,cancel,action,
    update(next:Props,dimensions:boolean){
      const change=props.design!==next.design||props.mode!==next.mode
      if(change){
        cancel()
        if(props.mode!==next.mode&&next.mode==='cut')cam=home
        scene.update(next.design,next.mode)
      }
      props=next;measure=dimensions;request()
    },
    dispose(){
      controller.abort();observer.disconnect();cancelAnimationFrame(frame)
      scene.dispose()
    },
  }
}

export function SpaceViewport(props:Props){
  const canvas=useRef<HTMLCanvasElement>(null),hud=useRef<HTMLCanvasElement>(null)
  const manager=useRef<ReturnType<typeof attach>|null>(null)
  const [percent,report]=useState(100),[measure,setMeasure]=useState(false)
  const [failed,fail]=useState(false),[drag,dragging]=useState(false)
  const t=text[props.lang]
  useLayoutEffect(()=>{
    try{manager.current=attach(canvas.current!,hud.current!,props,report,dragging)}
    catch{fail(true)}
    return ()=>{manager.current?.dispose();manager.current=null}
  },[])
  useLayoutEffect(()=>manager.current?.update(props,measure))
  useImperativeHandle(props.ref,()=>({
    start:(e:PointerEvent,k:Kind)=>manager.current?.start(e,k),
    cancel:()=>manager.current?.cancel()??false,
  }),[])
  const buttons:Action[]=['side','top','zoomOut','home','zoomIn']
  const measuring=measure&&props.mode!=='split',force=balance(props.stage)
  return <div className="sb-view">
    <div className="sb-tools sb-camera">
      <button type="button" aria-pressed={measuring} data-measure disabled={failed||props.mode==='split'}
        title={t.guide} onClick={()=>setMeasure(!measure)}>{t.measure}</button>
      {buttons.map(key=><button type="button" key={key} data-camera={key} disabled={failed}
        title={t[key]} aria-label={t[key]} onClick={()=>manager.current?.action(key)}>
        {key==='zoomIn'?'+':key==='zoomOut'?'−':key==='home'?percent+'%':t[key]}</button>)}
      {props.tools}
    </div>
    <div className="sb-surface">
      <canvas tabIndex={0} data-space-viewport ref={canvas} aria-label={t.title} role="img">{t.fallback}</canvas>
      <canvas ref={hud} aria-hidden="true"/>
      {props.context}
      {drag&&<span className="sb-drop">{t.drop}</span>}
      {!props.design.parts.length&&!drag&&!failed&&<div className="sb-start"><strong>{t.start}</strong><span>{t.empty}</span></div>}
      {failed&&<div className="sb-start" role="status">{t.fallback}</div>}
    </div>
    {measuring&&force?<Balance now={force} before={balance(props.previous)} lang={props.lang}/>:
      <p className="sb-hint">{measuring&&props.stage?'○ '+t.mass+'. '+t.noForce:
        force?.arm&&props.mode!=='split'&&!failed?<button type="button" onClick={()=>setMeasure(true)}>{t.check}</button>:
        <><span className="sb-desktop-hint">{t.orbit}</span><span className="sb-touch-hint">{t.touch}</span></>}</p>}
  </div>
}
