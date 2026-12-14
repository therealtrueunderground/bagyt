import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clamp, kinds, limits, trace, type Kind, type Project, type Step, type Part } from './lab-system-model'
import { buildScene, cargo, type Solid } from './lab-geometry'
import { simulationFrame } from './lab-motion'
import { captions, faces, gpu, initialView, painter, pick, projection, type Camera, type Projection, type Quad, type Renderer } from './lab-render'
import './lab-stage.css'

type Locale='ru'|'kk'
export const LAB_PART_TYPE='application/x-bagyt-kind'
type StageControls = {
  context?:(id:number,x:number,y:number)=>void
  place?:(kind:Kind,col:number,row:number)=>void
  native?:boolean
}
type SurfaceProps = StageControls & {
  project: Project; title:string; steps:readonly Step[]; step:number; locale:Locale
  camera:Camera; setCamera:(camera:Camera)=>void
  interactive:boolean; preview:boolean; grid:boolean; labels:boolean; height?:number
  tool?:'select'|'wire'|'pan'; invalid?:number[]; selected?:number|undefined
  playing?:boolean; speed?:number; select?:((id:number)=>void)|undefined
  move?:((id:number,col:number,row:number)=>void)|undefined; keys?:((e:KeyboardEvent<HTMLCanvasElement>)=>void)|undefined
}
const noIds:number[]=[]
type Drag={id:number;pointer:number;x:number;y:number;camera:Camera;part?:Part|undefined;op:'orbit'|'move'|'pan'|'choose'}
type Cell={id:number;col:number;row:number}

function Surface({project,title,steps,step,locale,camera,setCamera,interactive,preview,grid,labels,
  height,tool,context,place,native,invalid=noIds,selected,playing=false,speed=300,select,move,keys}:SurfaceProps) {
  const host=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),glCanvas=useRef<HTMLCanvasElement>(null)
  const render=useRef<Renderer|undefined>(undefined), overlay=useRef<CanvasRenderingContext2D|null>(null)
  const hit=useRef<Quad[]>([]),view=useRef<Projection|undefined>(undefined),drag=useRef<Drag|undefined>(undefined)
  const [size,resize]=useState({w:0,h:0,dpr:1})
  const [ghost,setGhost]=useState<Cell|undefined>()
  const [lost,setLost]=useState(false)
  const [ready,setReady]=useState(false)
  const [failed,setFailed]=useState(false)
  const epoch=useRef(0)
  useLayoutEffect(()=>{
    const root=host.current!,front=canvas.current!,back=glCanvas.current!
    const ctx=front.getContext('2d')
    if (!ctx) {setFailed(true);return}
    overlay.current=ctx
    let device:Renderer|undefined
    if(!preview&&!lost) {
      try {device=gpu(back)} catch {device=undefined}
    }
    render.current=device ?? painter(ctx)
    back.hidden=!device
    root.dataset.renderer=render.current.mode
    const measure=()=>{
      const w=root.clientWidth,h=root.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1)
      if(!w||!h)return
      for(const element of [front,back]){
        const width=Math.round(w*dpr),height=Math.round(h*dpr)
        if(element.width!==width)element.width=width
        if(element.height!==height)element.height=height
      }
      resize(old=>old.w===w&&old.h===h&&old.dpr===dpr?old:{w,h,dpr})
    }
    measure()
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure)
    observer?.observe(root);window.addEventListener('resize',measure)
    const fallback=(e:Event)=>{e.preventDefault();setLost(true)}
    const restore=()=>setLost(false)
    back.addEventListener('webglcontextlost',fallback);back.addEventListener('webglcontextrestored',restore)
    setReady(true)
    return ()=>{
      observer?.disconnect();window.removeEventListener('resize',measure)
      back.removeEventListener('webglcontextlost',fallback);back.removeEventListener('webglcontextrestored',restore)
      render.current?.dispose();render.current=undefined;overlay.current=null;hit.current=[]
    }
  },[preview,lost])
  useLayoutEffect(()=>{epoch.current=performance.now()},[playing,step,speed,project])
  useLayoutEffect(()=>{
    const ctx=overlay.current,device=render.current
    if (!ready||!device||!ctx||!size.w||!size.h)return
    const cam=projection(project.parts,camera,size.w,size.h,preview)
    view.current=cam
    const frame=simulationFrame(project,steps,step)
    const model=buildScene(project,frame,{selected,invalid,grid,labels,compact:preview})
    if (ghost) {
      const occupied=ghost.col<0||ghost.row<0||ghost.col>=limits.columns||ghost.row>=limits.rows||
        project.parts.some(n=>n.id!==ghost.id&&n.col===ghost.col&&n.row===ghost.row)
      const marker:Solid={centre:[ghost.col,.037,ghost.row],size:[.96,.023,.96],angle:0,colour:occupied?'#d05643':'#26a290',id:0}
      model.solids.push(marker)
    }
    const polygons=faces(model.solids,cam)
    hit.current=polygons
    const animate=playing&&step>0&&step<steps.length&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let id=0
    const draw=(now:number)=>{
      const fraction=animate?clamp((now-epoch.current)/speed,0,1):0
      const payload=frame.parcel?faces(cargo(fraction?simulationFrame(project,steps,step,fraction):frame),cam):[]
      ctx.setTransform(size.dpr,0,0,size.dpr,0,0);ctx.clearRect(0,0,size.w,size.h)
      device.draw(payload.length?polygons.concat(payload):polygons,size.w,size.h,size.dpr)
      captions(ctx,cam,model.labels,selected)
      if(animate&&fraction<1&&frame.parcel)id=requestAnimationFrame(draw)
    }
    draw(performance.now())
    return ()=>{cancelAnimationFrame(id)}
  },[camera,project,invalid,selected,step,steps,playing,speed,grid,labels,preview,ready,size,lost,ghost])
  useEffect(()=>{
    if(!native)return
    const front=canvas.current!
    const wheel=(e:WheelEvent)=>{
      if(e.ctrlKey||e.metaKey||!e.deltaY)return
      e.preventDefault()
      setCamera({...camera,zoom:clamp(camera.zoom*(e.deltaY>0?.9:1/.9),.42,4)})
    }
    front.addEventListener('wheel',wheel,{passive:false})
    return ()=>front.removeEventListener('wheel',wheel)
  },[native,camera,setCamera])
  const position=(e:{clientX:number;clientY:number;currentTarget:HTMLCanvasElement})=>{
    const bounds=e.currentTarget.getBoundingClientRect()
    return {x:e.clientX-bounds.left,y:e.clientY-bounds.top}
  }
  const dropCell=(e:{clientX:number;clientY:number;currentTarget:HTMLCanvasElement})=>{
    const {x,y}=position(e), cell=view.current?.world(x,y)
    return cell ? {id:0,col:Math.round(cell.col),row:Math.round(cell.row)} : undefined
  }
  const target=(g:Drag,x:number,y:number):Cell|undefined=>{
    if(!g.part||!view.current)return
    const from=view.current.world(g.x,g.y),to=view.current.world(x,y)
    return {id:g.id,col:Math.round(g.part.col+to.col-from.col),row:Math.round(g.part.row+to.row-from.row)}
  }
  const down=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(!interactive||!e.isPrimary||e.button>1)return
    e.currentTarget.focus({preventScroll:true})
    const {x,y}=position(e)
    const id=pick(hit.current,x,y),part=project.parts.find(n=>n.id===id)
    const op=tool==='pan'||e.shiftKey||e.button===1?'pan':preview||!id?'orbit':tool==='wire'||!move?'choose':'move'
    drag.current={x,y,id,part,op,pointer:e.pointerId,camera}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const change=(e:PointerEvent<HTMLCanvasElement>)=>{
    const g=drag.current
    if(!g||g.pointer!==e.pointerId)return
    const {x,y}=position(e),dx=x-g.x,dy=y-g.y
    if(Math.hypot(dx,dy)<4)return
    if(g.op==='move')setGhost(target(g,x,y))
    else if(g.op==='pan')setCamera({...g.camera,panX:g.camera.panX+dx,panY:g.camera.panY+dy})
    else if(g.op==='orbit')setCamera({...g.camera,yaw:g.camera.yaw+dx*.009,tilt:clamp(g.camera.tilt+dy*.006,.22,Math.PI/2)})
  }
  const end=(e:PointerEvent<HTMLCanvasElement>)=>{
    const g=drag.current
    if(!g||g.pointer!==e.pointerId)return
    const {x,y}=position(e)
    drag.current=undefined;setGhost(undefined)
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
    if(e.type==='pointercancel'||!g.id||g.op==='pan'||g.op==='orbit')return
    const cell=target(g,x,y)
    if(g.op==='move'&&cell&&Math.hypot(x-g.x,y-g.y)>=4)move?.(g.id,cell.col,cell.row)
    else select?.(g.id)
  }
  const key=(e:KeyboardEvent<HTMLCanvasElement>)=>{
    if(!interactive)return
    if(e.altKey||preview) {
      if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault()
        const yaw=camera.yaw+(e.key==='ArrowLeft'?-.2:e.key==='ArrowRight'?.2:0)
        const tilt=clamp(camera.tilt+(e.key==='ArrowUp'?.13:e.key==='ArrowDown'?-.13:0),.22,Math.PI/2)
        setCamera({...camera,yaw,tilt});return
      }
    }
    if(!e.ctrlKey&&!e.metaKey&&['+','=','-','0','Home'].includes(e.key)){
      e.preventDefault()
      setCamera(e.key==='0'||e.key==='Home'?initialView():{...camera,zoom:clamp(camera.zoom*(e.key==='-'?.8:1.25),.42,4)})
    }else keys?.(e)
  }
  return <div ref={host} className={'bgl-view'+(interactive?' is-interactive':'')+(preview?' is-preview':'')}
    style={height?{height}:undefined} data-tool={tool} data-testid={preview?undefined:'lab-viewport'}>
    <canvas ref={glCanvas} aria-hidden="true"/>
    <canvas ref={canvas} role="img" aria-label={title} tabIndex={interactive?0:undefined}
      onPointerDown={down} onPointerMove={change} onPointerUp={end} onPointerCancel={end} onKeyDown={key}
      onContextMenu={context&&((e)=>{
        e.preventDefault()
        const {x,y}=position(e)
        const keyboard=!e.clientX&&!e.clientY
        const bounds=e.currentTarget.getBoundingClientRect()
        context(keyboard?selected??0:pick(hit.current,x,y), keyboard?bounds.left+40:e.clientX,keyboard?bounds.top+40:e.clientY)
      })}
      onDoubleClick={!native||tool==='wire'?undefined:e=>{
        const {x,y}=position(e),id=pick(hit.current,x,y)
        const part=project.parts.find(n=>n.id===id)
        if(part)setCamera(focusCamera(camera,part))
      }}
      onDragOver={place&&((e)=>{
        if(!e.dataTransfer.types.includes(LAB_PART_TYPE))return
        e.preventDefault();e.dataTransfer.dropEffect='copy';setGhost(dropCell(e))
      })}
      onDragLeave={()=>setGhost(undefined)}
      onDrop={place&&((e)=>{
        if(!e.dataTransfer.types.includes(LAB_PART_TYPE))return
        e.preventDefault();setGhost(undefined)
        const cell=dropCell(e),kind=e.dataTransfer.getData(LAB_PART_TYPE) as Kind
        if(cell&&kinds.includes(kind))place(kind,cell.col,cell.row)
      })}
      onLostPointerCapture={()=>{drag.current=undefined;setGhost(undefined)}}/>
    {failed&&<p role="alert">{locale==='ru'?'Нет поддержки холста. Используй схему.':'Кенепке қолдау жоқ. Сызбаны пайдалан.'}</p>}
    {!preview&&(!project.parts.length||ghost)&&<div className="bgl-hint">
      {ghost ? 'X '+ghost.col+' · Z '+ghost.row : locale==='ru'?'Выбери компонент в библиотеке, затем перетащи его на сетку.':'Кітапханадан компонентті таңдап, торға сүйреп апар.'}
    </div>}
  </div>
}

export type LabPreviewProps={project:Project;locale:Locale;interactive?:boolean;step?:number;title?:string;height?:number}
export function LabPreview({project,locale,interactive=false,step=0,title,height=210}:LabPreviewProps) {
  const [camera,setCamera]=useState<Camera>(initialView)
  const result=useMemo(()=>trace(project),[project])
  return <Surface project={project} title={title||project.title} steps={result.steps} step={step} locale={locale}
    camera={camera} setCamera={setCamera} interactive={interactive} preview={true} grid={true} labels={interactive} height={height}/>
}

type StageProps=StageControls & Pick<SurfaceProps,'project'|'locale'|'step'|'steps'|'playing'|'speed'|'invalid'|'selected'|'move'|'keys'> & {
  view:ReturnType<typeof useLabView>
  select:(id:number)=>void; connect?:((id:number,other:number)=>void)|undefined; resetNotice?:()=>void
}
const focusCamera=(camera:Camera,node:Part):Camera=>({...camera,focus:[node.col,node.row],zoom:1.85,panX:0,panY:0})
export function useLabView(){
  const [camera,setCamera]=useState<Camera>(initialView)
  const [grid,setGrid]=useState(true),[labels,setLabels]=useState(true)
  const zoom=(factor:number)=>setCamera(v=>({...v,zoom:clamp(v.zoom*factor,.42,4)}))
  const fit=()=>setCamera(initialView())
  const reset=()=>{fit();setGrid(true);setLabels(true)}
  const focus=(node:Part)=>setCamera(v=>focusCamera(v,node))
  return {camera,setCamera,grid,setGrid,labels,setLabels,zoom,fit,focus,reset}
}
export function LabStage(props:StageProps) {
  const t=(ru:string,kk:string)=>props.locale==='ru'?ru:kk
  const {camera,setCamera,grid,setGrid,labels,setLabels,zoom,fit,focus}=props.view
  const [tool,setTool]=useState<'select'|'wire'|'pan'>('select')
  const [origin,setOrigin]=useState<number>()
  const node=props.project.parts.find(n=>n.id===props.selected)
  const select=(id:number)=>{
    if(tool!=='wire'){props.select(id);return}
    if(origin===undefined||!props.project.parts.some(n=>n.id===origin)){
      setOrigin(id);props.select(id);return
    }
    if(origin!==id)props.connect?.(origin,id)
    setOrigin(undefined)
  }
  useEffect(()=>{if(!props.connect&&tool==='wire'){setTool('select');setOrigin(undefined)}},[props.connect,tool])
  useEffect(()=>{if(origin!==undefined&&!props.project.parts.some(n=>n.id===origin))setOrigin(undefined)},[props.project,origin])
  const compact=!!props.native
  const button=(label:string,fn:()=>void,text:string,disabled=false,icon?:string)=>
    <button type="button" aria-label={label} title={label} onClick={fn} disabled={disabled}>
      {compact&&icon?<i className={'bgl-glyph '+icon} aria-hidden="true"/>:text}
    </button>
  const hint=tool==='wire'?(origin!==undefined?t('Из #'+origin+' → выбери приёмник','№'+origin+' → қабылдағышты таңда'):t('Выбери источник связи','Байланыс көзін таңда'))
    :tool==='pan'?t('Перетащи поле для сдвига вида','Көріністі жылжыту үшін өрісті сүйре')
    :node?'#'+node.id+' · X '+node.col+' · Z '+node.row+' · '+t('шаг 1 клетка','қадам 1 тор'):limits.columns+' × '+limits.rows
  return <section className="bgl-stage" data-testid="lab-stage">
    <div className="bgl-stage-tools" role="group" aria-label={t('Инструменты сцены','Көрініс құралдары')}>
      {(['select','wire','pan'] as const).map(mode=>mode==='wire'&&!props.connect?null:
        <button type="button" key={mode} aria-pressed={tool===mode} data-testid={'lab-tool-'+mode}
          title={mode==='select'?t('Выбор и перемещение','Таңдау және жылжыту'):mode==='wire'?t('Соединить два узла','Екі түйінді жалғау'):t('Сдвиг камеры','Камераны жылжыту')}
          aria-label={mode==='select'?t('Выбор','Таңдау'):mode==='wire'?t('Связь','Байланыс'):t('Сдвиг','Жылжыту')}
          onClick={()=>{setTool(mode);setOrigin(undefined);props.resetNotice?.()}}>
          {compact?<i aria-hidden="true" className={'bgl-glyph '+mode}/>:mode==='select'?t('Выбор','Таңдау'):mode==='wire'?t('Связь','Байланыс'):t('Сдвиг','Жылжыту')}
        </button>)}
      <span className="bgl-tool-gap"/>
      {!compact&&button(t('Повернуть вид влево','Көріністі солға бұру'),()=>setCamera({...camera,yaw:camera.yaw-.32}),'↶')}
      {!compact&&button(t('Повернуть вид вправо','Көріністі оңға бұру'),()=>setCamera({...camera,yaw:camera.yaw+.32}),'↷')}
      {button(t('Отдалить','Кішірейту'),()=>zoom(.8),'−')}
      {button(t('Приблизить','Үлкейту'),()=>zoom(1.25),'+')}
      {button(t('Вид сверху','Үстінен көру'),()=>setCamera({...initialView(),yaw:0,tilt:Math.PI/2}),t('Сверху','Үстінен'),false,'top')}
      {button(t('Показать всю сцену','Бүкіл көріністі көрсету'),fit,t('Вся сцена','Барлығы'),false,'fit')}
      {button(t('Фокус на выбранном узле','Таңдалған түйінге назар аудару'),()=>node&&focus(node),t('Фокус','Фокус'),!node,'focus')}
    </div>
    <Surface {...props} title={t('Трёхмерная рабочая сцена. Стрелки: перемещение, R: поворот, Alt и стрелки: камера.',
      'Үш өлшемді жұмыс көрінісі. Көрсеткілер: жылжыту, R: бұру, Alt және көрсеткілер: камера.')}
      camera={camera} setCamera={setCamera} interactive={true} preview={false} grid={grid} labels={labels} select={select} tool={tool}/>
    {compact ? (tool!=='select'&&<span role="status" className="bgl-tool-hint">{hint}</span>) : <div className="bgl-stage-status">
      <span>{hint}</span>
      <label><input type="checkbox" checked={grid} onChange={e=>setGrid(e.target.checked)}/>{t('Сетка','Тор')}</label>
      <label><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/>{t('Метки','Белгілер')}</label>
    </div>}
  </section>
}
