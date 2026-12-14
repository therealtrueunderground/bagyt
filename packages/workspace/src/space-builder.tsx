import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent,type ReactNode,type RefObject} from 'react'
import {PARTS,KINDS,PART_LIMIT,analyze,isDesign,massOf,positions,removeParts,type Design,type Part,type Kind,type Slot} from './space-engineering'
import {axis,duplicate,insert,movePart,placements,replacePart} from './space-edit'
import {paintPartIcon,type AssemblyView} from './space-mesh'
import {SpaceViewport,type ViewportHandle} from './space-viewport'
import './space-builder.css'

export type SpaceBuilderLayout={catalog:boolean;inspector:boolean;canvasOnly:boolean;catalogWidth?:number;inspectorWidth?:number}
type Props={lang:'ru'|'kk';design:Design;onChange:(next:Design)=>void;onBegin:()=>void;children?:ReactNode
  layout?:SpaceBuilderLayout;onLayoutChange?:(layout:SpaceBuilderLayout)=>void;onSelectKind?:(kind:Kind|null)=>void
  knowledge?:ReactNode;depth?:'basic'|'study'|'expert';session?:RefObject<SpaceBuilderSession|null>}
const defaultLayout:SpaceBuilderLayout={catalog:true,inspector:true,canvasOnly:false}
type Snapshot={design:Design;ids:string[]}
type History={head:Design;past:Snapshot[];future:Snapshot[];field?:string}
export type SpaceBuilderSession={history:History;selected:string[]}
const words={
  ru:{title:'Конструктор аппарата',library:'Детали',inspector:'Инспектор',solid:'В сборе',cut:'Разрез',split:'По частям',
    drag:'Нажми, чтобы добавить, или перетащи деталь на стык.',multi:'Мультивыбор',undo:'Отменить',redo:'Повторить',add:'Добавить',
    begin:'К старту',mass:'Масса',fuel:'Топливо',thrust:'Тяга',ready:'Соединения проверены.',outline:'Состав и ступени',
    stage:'Ступень',sequence:'Порядок отделения задают разделители. Чтобы изменить его, перемести разделитель.',
    selected:'Выбрано',rotate:'Повернуть',rotation:'Поворот, °',remove:'Снять',duplicate:'Копия',replace:'Заменить',
    move:'Переместить',where:'Выбери стык',above:'Перед',below:'Под последней секцией',no:'Нет подходящего стыка. Проверь место и симметрию.',
    kg:'кг',newton:'Н',on:'на',fill:'Заполнение, %',payload:'Груз, кг',symmetry:'Симметрия',side:'Боковые узлы',adjust:'Изменить ширину',
    choose:'Выбери деталь на модели или в списке.',miss:'Перетащи деталь ближе к знаку +.',limit:'Все места заняты.',
    child:'С этой секцией снимаются и её боковые детали.',actions:'Размещение и замена',height:'Высота',keys:'Ctrl+Z / Ctrl+Y: история. R: повернуть. D: копия. Del: снять.',
    maximize:'Развернуть холст',minimize:'Вернуть панели',partActions:'Действия с деталью',close:'Закрыть',distance:'Между центрами деталей',dimensions:'Координаты центра (м)'},
  kk:{title:'Аппарат құрастырғышы',library:'Бөлшектер',inspector:'Инспектор',solid:'Тұтас',cut:'Қима',split:'Бөлшектеп',
    drag:'Қосу үшін бас немесе бөлшекті түйінге сүйре.',multi:'Бірнешеуін таңдау',undo:'Болдырмау',redo:'Қайталау',add:'Қосу',
    begin:'Стартқа',mass:'Масса',fuel:'Отын',thrust:'Тарту күші',ready:'Қосылыстар тексерілді.',outline:'Құрамы мен сатылары',
    stage:'Саты',sequence:'Ажырату реті ажыратқыштарға байланысты. Ретін өзгерту үшін ажыратқышты жылжыт.',
    selected:'Таңдалды',rotate:'Бұру',rotation:'Бұрылыс, °',remove:'Алу',duplicate:'Көшірме',replace:'Ауыстыру',
    move:'Жылжыту',where:'Түйінді таңда',above:'Алдында',below:'Соңғы бөліктің астында',no:'Сәйкес түйін жоқ. Орын мен симметрияны тексер.',
    kg:'кг',newton:'Н',on:'→',fill:'Толтыру, %',payload:'Жүк, кг',symmetry:'Симметрия',side:'Бүйірлік түйіндер',adjust:'Енін өзгерту',
    choose:'Үлгіден немесе тізімнен бөлшек таңда.',miss:'Бөлшекті + белгісіне жақынырақ сүйре.',limit:'Барлық орын толды.',
    child:'Бұл бөлікпен бірге бүйірдегі бөлшектері де алынады.',actions:'Орналастыру және ауыстыру',height:'Биіктік',keys:'Ctrl+Z / Ctrl+Y: тарих. R: бұру. D: көшірме. Del: алып тастау.',
    maximize:'Көріністі үлкейту',minimize:'Панельдерді қайтару',partActions:'Бөлшек әрекеттері',close:'Жабу',distance:'Бөлшек центрлерінің арасы',dimensions:'Центр координаттары (м)'},
}

const PartIcon=memo(function PartIcon({kind}:{kind:Kind}){
  const icon=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{if(icon.current)paintPartIcon(icon.current,kind)},[kind])
  return <canvas ref={icon} width="80" height="90" aria-hidden="true"/>
})

function Numeric({name,value,onChange,max,attr}:{name:string;value:number;onChange:(x:number)=>void;max:number;attr:string}){
  const [typing,setTyping]=useState<string|null>(null)
  return <label>{name}
    <input type="number" {...{['data-inspector-'+attr]:''}} aria-label={name} min={0} max={max} step="any"
      value={typing??Number(value.toFixed(4))} onBlur={()=>setTyping(null)}
      onChange={e=>{
        setTyping(e.target.value)
        if(e.target.value!==''&&e.target.validity.valid)onChange(e.target.valueAsNumber)
      }}/>
    <input type="range" aria-label={name} min={0} max={max} value={value} step={1}
      onChange={e=>onChange(e.target.valueAsNumber)}/>
  </label>
}

export function SpaceBuilder({lang,design,onChange,onBegin,children,layout,onLayoutChange,onSelectKind,knowledge,depth='study',session}:Props){
  const t=words[lang]
  const [history,setHistory]=useState<History>(()=>session?.current?.history.head===design?session.current.history:{head:design,past:[],future:[]})
  const [picked,setPicked]=useState<string[]>(()=>session?.current?.history.head===design?session.current.selected:[])
  useLayoutEffect(()=>{if(session)session.current={history,selected:picked}},[session,history,picked])
  const [multi,setMulti]=useState(false),[symmetry,setSymmetry]=useState(1)
  const [mode,setMode]=useState<AssemblyView>('solid')
  const [notice,setNotice]=useState('')
  const [standalone,setStandalone]=useState(defaultLayout)
  const [actions,setActions]=useState(false)
  const menu=useRef<HTMLDivElement>(null)
  const actionTrigger=useRef<HTMLElement|null>(null)
  const viewLayout=layout??standalone
  const {canvasOnly}=viewLayout
  const left=canvasOnly||!viewLayout.catalog,right=canvasOnly||!viewLayout.inspector
  const widths=[viewLayout.catalogWidth??170,viewLayout.inspectorWidth??276]
  const toggleLayout=(next:Partial<SpaceBuilderLayout>)=>{
    const value={...viewLayout,...next}
    if(!layout)setStandalone(value)
    onLayoutChange?.(value)
  }
  const grip=useRef<{x:number;size:number}|null>(null)
  const viewport=useRef<ViewportHandle>(null)
  const skipClick=useRef(false)
  const stats=useMemo(()=>analyze(design),[design])
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:1})
  const {parts}=design
  const ids=history.head===design?picked.filter(id=>parts.some(p=>p.id===id)):[]
  const selected=parts.find(p=>p.id===ids.at(-1))
  const single=ids.length===1?selected:undefined
  const points=useMemo(()=>positions(design),[design])
  const pickedPoints=ids.map(id=>points.find(p=>p.id===id))
  const [pointA,pointB]=pickedPoints
  const distance=ids.length===2&&pointA&&pointB?Math.hypot(pointA.x-pointB.x,pointA.y-pointB.y,pointA.z-pointB.z):null
  useEffect(()=>{onSelectKind?.(selected?.kind??null)},[onSelectKind,selected?.kind])
  useLayoutEffect(()=>{if(actions)menu.current?.querySelector('button')?.focus({preventScroll:true})},[actions])
  const {past,future}=history.head===design?history:{past:[],future:[]}
  const prior=past.at(-1)?.design
  const previous=useMemo(()=>prior?analyze(prior).stages[0]:undefined,[prior])
  const current={design,ids}
  const stack=parts.filter(axis).sort((a,b)=>a.y-b.y)
  const choices=useMemo(()=>single?placements(design,single.kind,1,single):[],[design,single])
  const label=(k:Kind)=>PARTS[k][lang]
  const unit=(n:number)=>fmt.format(n)+' '+t.kg
  const issue=stats.issues.find(x=>x.blocking)??stats.issues[0]
  const removed=removeParts(design,ids)
  function select(id:string|null,more:boolean){
    setActions(false)
    setPicked(!id?[]:more?ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]:[id])
    setNotice('')
    if(history.head!==design)setHistory({head:design,past:[],future:[]})
    else if(history.field)setHistory({...history,field:undefined})
  }
  function change(next:Design,pick=ids,field?:string){
    if(next===design||!isDesign(next)){setNotice(parts.length>=PART_LIMIT?t.limit:t.no);return}
    setHistory({head:next,past:field&&field===history.field?past:[...past.slice(-79),current],future:[],field})
    setPicked(pick);setNotice('');onChange(next)
  }
  function undo(redo=false){
    const step=redo?future.at(-1):past.at(-1)
    if(!step)return
    setHistory({head:step.design,past:redo?[...past,current]:past.slice(0,-1),future:redo?future.slice(0,-1):[...future,current]})
    setPicked(step.ids);setNotice('');onChange(step.design)
  }
  function append(next:Design){
    change(next,next.parts.filter(p=>!parts.some(o=>o.id===p.id)).map(p=>p.id))
  }
  function place(kind:Kind,slot:Slot,move?:Part){
    if(move)change(movePart(design,move,slot),[move.id])
    else append(insert(design,kind,slot,symmetry))
  }
  function quick(kind:Kind){
    const options=placements(design,kind,symmetry)
    const slot=symmetry>1?options.find(p=>!axis(p.slot))??options[0]:options[0]
    if(slot)place(kind,slot.slot)
    else setNotice(parts.length>=PART_LIMIT?t.limit:t.no)
  }
  function edit(fn:(p:Part)=>Part,field?:string){
    change({parts:parts.map(p=>ids.includes(p.id)?fn(p):p)},ids,field)
  }
  const rotate=()=>edit(p=>({...p,rotation:(p.rotation+45)%360}))
  const copy=()=>append(duplicate(design,ids))
  const remove=()=>change(removed,[])
  function closeMenu(){
    const scene=menu.current?.closest('.sb-view')?.querySelector<HTMLCanvasElement>('[data-space-viewport]')
    const trigger=actionTrigger.current
    setActions(false)
    requestAnimationFrame(()=>(trigger?.isConnected?trigger:scene)?.focus({preventScroll:true}))
  }
  function openActions(id:string,trigger:HTMLElement){
    select(id,false)
    actionTrigger.current=trigger
    setActions(true)
  }
  function keys(e:KeyboardEvent<HTMLElement>){
    if((e.target as HTMLElement).closest('input,select,textarea,[contenteditable],[data-space-knowledge]')||e.altKey)return
    const mod=e.ctrlKey||e.metaKey
    if(e.key==='Escape'){
      if(actions)closeMenu()
      else if(canvasOnly)toggleLayout({canvasOnly:false})
      else if(!viewport.current?.cancel()){
        if(!ids.length)return
        select(null,false)
      }
    }else if(mod&&e.code==='KeyZ')undo(e.shiftKey)
    else if(mod&&e.code==='KeyY')undo(true)
    else if(e.code==='KeyD'&&!mod&&ids.length)copy()
    else if(e.code==='KeyR'&&!mod&&ids.length)rotate()
    else if(e.key==='Delete'&&ids.length)remove()
    else return
    e.stopPropagation();e.preventDefault()
  }
  function sizeBar(index:number){
    const set=(width:number)=>toggleLayout({[index?'inspectorWidth':'catalogWidth']:Math.round(Math.max(index?224:125,Math.min(index?380:230,width)))})
    return <div role="separator" className="sb-resize" data-right={!!index} tabIndex={0} aria-orientation="vertical"
      aria-label={t.adjust+' · '+(index?t.inspector:t.library)} aria-valuenow={widths[index]} aria-valuemin={index?224:125}
      aria-valuemax={index?380:230}
      onPointerDown={e=>{grip.current={x:e.clientX,size:widths[index]!};e.currentTarget.setPointerCapture(e.pointerId)}}
      onLostPointerCapture={()=>grip.current=null}
      onPointerMove={e=>{if(grip.current&&e.currentTarget.hasPointerCapture(e.pointerId))set(grip.current.size+(index?-1:1)*(e.clientX-grip.current.x))}}
      onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();set(widths[index]!+(e.key==='ArrowRight'?12:-12)*(index?-1:1))}}}/>
  }
  return <section className="sb" data-space-builder data-space-count={parts.length} aria-label={t.title} onKeyDown={keys}>
    <div className="sb-tools sb-top">
      <div className="sb-tools sb-rail">
      <button type="button" className="sb-collapse" data-studio-catalog aria-pressed={!left} disabled={canvasOnly} onClick={()=>toggleLayout({catalog:!viewLayout.catalog})}>{t.library}</button>
      <button type="button" data-studio-canvas aria-pressed={canvasOnly} onClick={()=>toggleLayout({canvasOnly:!canvasOnly})}>{canvasOnly?t.minimize:t.maximize}</button>
      <button type="button" title={t.undo+' · Ctrl+Z'} aria-label={t.undo} data-undo disabled={!past.length} onClick={()=>undo()}>↶</button>
      <button type="button" title={t.redo+' · Ctrl+Y'} aria-label={t.redo} data-redo disabled={!future.length} onClick={()=>undo(true)}>↷</button>
      {(['solid','cut','split'] as const).map(v=><button type="button" key={v} data-space-view={v} aria-pressed={mode===v} onClick={()=>setMode(v)}>{t[v]}</button>)}
      <button type="button" data-multiselect aria-pressed={multi} onClick={()=>setMulti(!multi)}>{t.multi}</button>
      <select data-symmetry title={t.side} aria-label={t.symmetry} value={symmetry} onChange={e=>setSymmetry(Number(e.target.value))}>
        {[1,2,4].map(n=><option key={n} value={n}>{t.symmetry} ×{n}</option>)}
      </select>
      <button className="sb-collapse" type="button" data-studio-inspector aria-pressed={!right} disabled={canvasOnly} onClick={()=>toggleLayout({inspector:!viewLayout.inspector})}>{t.inspector}</button>
      </div>
      <button type="button" data-space-begin className="sb-launch" disabled={!stats.canLaunch} onClick={onBegin}>{t.begin} →</button>
    </div>
    <div className="sb-body" data-compact-left={left} data-compact-right={right} data-canvas-only={canvasOnly}
      style={{'--sb-left':widths[0]+'px','--sb-right':widths[1]+'px'} as CSSProperties}>
      <div className="sb-side sb-library" role="group" aria-label={t.library}>
        <div className="sb-title">{t.library} <small>{parts.length} / {PART_LIMIT}</small></div>
        <p className="sb-contact">{t.drag}</p>
        <div className="sb-parts">
          {KINDS.map(kind=><button key={kind} type="button" data-add-part={kind} title={t.add+' · '+label(kind)+' · '+unit(PARTS[kind].dryMass)}
            disabled={parts.length>=PART_LIMIT} onPointerDown={e=>{
              if(e.button!==0)return
              skipClick.current=false
              // Mouse drags already follow window pointer events. Don't retarget
              // native clicks from a button's child to its parent in WebKit.
              if(e.pointerType!=='mouse')e.currentTarget.setPointerCapture(e.pointerId)
              viewport.current?.start(e.nativeEvent,kind)
            }}
            onClick={e=>{if(!skipClick.current||!e.detail)quick(kind);skipClick.current=false}}>
              <PartIcon kind={kind}/><span>{label(kind)}</span>
            </button>)}
        </div>
      </div>
      {sizeBar(0)}
      <SpaceViewport ref={viewport} design={design} selected={ids} mode={mode} lang={lang} multi={multi} symmetry={symmetry}
        center={stats.center} height={stats.height} stage={stats.stages[0]} previous={previous} onPick={select}
        onContext={openActions} tools={selected&&<button type="button" data-part-actions aria-expanded={actions}
          onClick={e=>{if(actions)closeMenu();else{actionTrigger.current=e.currentTarget;setActions(true)}}}>{t.partActions}</button>}
        context={actions&&selected&&<div className="sb-tools sb-context" role="group" aria-label={t.partActions} ref={menu}>
          <strong>{label(selected.kind)} · {selected.id}</strong>
          <button type="button" onClick={()=>{rotate();closeMenu()}}>{t.rotate} 45°</button>
          <button type="button" onClick={()=>{copy();closeMenu()}}>{t.duplicate}</button>
          <button type="button" onClick={()=>{remove();closeMenu()}}>{t.remove}</button>
          <button type="button" onClick={closeMenu}>{t.close}</button>
        </div>}
        onDrop={(kind,where,p)=>{skipClick.current=true;place(kind,where,p)}}
        onMiss={()=>{skipClick.current=true;setNotice(t.miss)}}/>
      {sizeBar(1)}
      <aside className="sb-side sb-details">
        <div className="sb-title">
          {ids.length>1?t.selected+': '+ids.length:selected?label(selected.kind):t.inspector}
          {selected&&<span className="sb-part-id">{selected.id}</span>}
        </div>
        {!selected&&<p className="sb-contact">{t.choose}</p>}
        {selected&&<div className="sb-inspect">
          <small>{unit(parts.filter(p=>ids.includes(p.id)).reduce((a,p)=>a+massOf(p).mass,0))}
            {single&&' · '+t.height+' '+fmt.format(PARTS[single.kind].height)+' м · '+single.rotation+'°'}</small>
          {distance!==null&&<output data-studio-distance={distance}>{t.distance}: {fmt.format(distance)} м</output>}
          {depth==='expert'&&single&&pointA&&<small>{t.dimensions}: X {fmt.format(pointA.x)} · Y {fmt.format(pointA.y)} · Z {fmt.format(pointA.z)}</small>}
          {single?.kind==='tank'&&<Numeric key={single.id} attr="fill" max={100} value={(single.fill??1)*100} name={t.fill}
            onChange={n=>edit(p=>({...p,fill:n/100}),'fill:'+single.id)}/>}
          {single?.kind==='payload'&&<Numeric key={single.id} attr="payload" max={5000} value={single.payload??500} name={t.payload}
            onChange={n=>edit(p=>({...p,payload:n}),'payload:'+single.id)}/>}
          <div className="sb-tools">
            <button type="button" data-rotate onClick={rotate} title={t.rotate+' · R'}>↻ 45°</button>
            <button type="button" data-duplicate onClick={copy} title="D">{t.duplicate}</button>
            <button type="button" data-remove onClick={remove} title="Del">{t.remove}</button>
          </div>
          {parts.length-removed.parts.length>ids.length&&<small className="sb-warning">{t.child}</small>}
          {single&&<details>
            <summary>{t.actions}</summary>
            <div className="sb-inspect">
              <Numeric key={single.id} attr="rotation" max={359} value={single.rotation} name={t.rotation}
                onChange={n=>edit(p=>({...p,rotation:n}),'rotation:'+single.id)}/>
              <label>{t.move}
                <select data-move-to value="" disabled={!choices.length} onChange={e=>{
                  const c=choices[Number(e.target.value)]
                  if(c)place(single.kind,c.slot,single)
                }}>
                  <option value="" disabled>{t.where}</option>
                  {choices.map(({slot,row},i)=><option key={i} value={i}>
                    {axis(slot)?stack[row]?t.above+' '+stack[row]!.id:t.below:
                      (slot.x?slot.x>0?'+X':'−X':slot.z>0?'+Z':'−Z')+' '+t.on+' '+stack[row]?.id}
                  </option>)}
                </select>
              </label>
              <label>{t.replace}
                <select data-replace-part value={single.kind} onChange={e=>change(replacePart(design,single,e.target.value as Kind))}>
                  {KINDS.map(k=><option key={k} value={k} disabled={k!==single.kind&&replacePart(design,single,k)===design}>{label(k)}</option>)}
                </select>
              </label>
            </div>
          </details>}
        </div>}
        {knowledge}
        {!!parts.length&&<details>
          <summary>{t.outline} · {parts.length}</summary>
          <p className="sb-contact">{t.sequence}</p>
          <div className="sb-list">
            {stats.stages.map((stage,i)=><div className="sb-list" key={i}>
              <strong>{t.stage} {i+1}</strong>
              {parts.filter(p=>stage.partIds.includes(p.id)).sort((a,b)=>a.y-b.y||Number(axis(b))-Number(axis(a))).map(p=>
                <button type="button" data-part-select={p.id} key={p.id} data-side={!axis(p)} aria-pressed={ids.includes(p.id)}
                  onContextMenu={e=>{e.preventDefault();openActions(p.id,e.currentTarget)}}
                  onClick={e=>select(p.id,multi||e.ctrlKey||e.metaKey||e.shiftKey)}>
                  <span className="sb-part-id">{p.id}</span>{label(p.kind)}
                </button>)}
            </div>)}
          </div>
          <small>{t.keys}</small>
        </details>}
        {children}
      </aside>
    </div>
    <div className="sb-readouts">
      <span><small>{t.mass}</small>{unit(stats.mass)}</span>
      <span><small>{t.fuel}</small>{unit(stats.fuel)}</span>
      <span><small>{t.thrust}</small>{fmt.format(stats.thrust)} {t.newton}</span>
      <p role="status" className={notice||issue?'sb-warning':''}>{notice||issue?.[lang]||t.ready}</p>
    </div>
  </section>
}
