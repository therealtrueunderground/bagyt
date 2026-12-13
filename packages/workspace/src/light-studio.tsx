import {useLayoutEffect,useRef,useState} from 'react'
import {useDraftSteps,useLocalDraft} from './local-draft'
import {FirstAction} from './first-action'
import {lightDraft} from './light-model'
import type {PointerEvent} from 'react'
import {extent,firstLight,limits,palettes,place,project,screen,shapes,validateLightArtifact} from './light-model'
import type {Cutout,LightArtifact,Point,Scene,Shape} from './light-model'
import {drawRays,drawStage,pick} from './light-canvas'
import {copy} from './light-copy'
import './light.css'

type Props={
  lang:keyof typeof copy
  mode:'guided'|'compare'|'studio'
  mobile?:boolean
  artifact:unknown
  draftSlot:string
  save:(value:unknown,ack?:()=>void)=>boolean
  setDirty:(dirty:boolean)=>void
}
type Words=typeof copy[keyof typeof copy]
const number=(value:number)=>String(Math.round(value*100)/100).replace('.',',')
const label=(t:Words,piece:Cutout,index:number)=>String(index+1)+' · '+t[piece.shape]

type Sheet='scene'|'pieces'|'lamp'|'notes'
const phone={
  ru:{scene:'Сцена',notes:'Запись',apply:'В проект',step:'Шаг в 1 см',compare:'Сравнить',shadow:'Тень'},
  kk:{scene:'Сахна',notes:'Жазба',apply:'Енгізу',step:'Қадам 1 см',compare:'Салыстыру',shadow:'Көлеңке'}
}

function Slider({name,value,min=0,max,change,depth,stepLabel}:{
  name:string;value:number;min?:number;max:number;change:(n:number)=>void;depth?:boolean;stepLabel?:string
}) {
  const control=<label className="ls-range">
    <span>{name}</span><b>{value} см</b>
    <input type="range" data-light-depth={depth} aria-label={name} aria-valuetext={value+' см'}
      min={min} max={max} value={value} onChange={e=>change(e.target.valueAsNumber)}/>
  </label>
  if(!stepLabel)return control
  return <div className="ls-step" role="group" aria-label={name+' · '+stepLabel}>
    <button type="button" aria-label={name+' −1 см'} disabled={value<=min} onClick={()=>change(value-1)}>−</button>
    {control}
    <button type="button" aria-label={name+' +1 см'} disabled={value>=max} onClick={()=>change(value+1)}>+</button>
  </div>
}

function Stage({t,scene,selected=-1,select,move}:{
  t:Words; scene:Scene; selected?:number; select?:(i:number)=>void; move?:(i:number,pos:Point)=>void
}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const drag=useRef<{pointer:number;index:number;offset:Point}|null>(null)
  const [unavailable,setUnavailable]=useState(false)
  useLayoutEffect(()=>{
    const c=canvas.current?.getContext('2d')
    if(c) drawStage(c,scene,selected)
    else setUnavailable(true)
  },[scene,selected])
  function pointer(e:PointerEvent<HTMLCanvasElement>):Point {
    const r=e.currentTarget.getBoundingClientRect()
    return {x:(e.clientX-r.left)*screen.width/r.width,y:(e.clientY-r.top)*screen.height/r.height}
  }
  function start(e:PointerEvent<HTMLCanvasElement>) {
    if(!select || e.button!==0 || !e.isPrimary || drag.current) return
    const c=e.currentTarget.getContext('2d')
    if(!c)return
    const at=pointer(e), index=pick(c,scene,at,selected)
    const piece=scene.pieces[index]
    if(!piece) return
    const p=project(scene.lamp,piece)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={pointer:e.pointerId,index,offset:{x:p.x-at.x,y:p.y-at.y}}
    select(index)
  }
  function update(e:PointerEvent<HTMLCanvasElement>) {
    const d=drag.current
    if(!d || d.pointer!==e.pointerId || !move)return
    const piece=scene.pieces[d.index]
    if(!piece)return
    const at=pointer(e)
    move(d.index,place(scene.lamp,piece.z,{x:at.x+d.offset.x,y:at.y+d.offset.y}))
  }
  function stop(e:PointerEvent<HTMLCanvasElement>) {
    if(drag.current?.pointer===e.pointerId)drag.current=null
  }
  const description=scene.pieces.map((piece,i)=>{
    const p=project(scene.lamp,piece)
    return label(t,piece,i)+' ('+number(p.x)+'; '+number(p.y)+'), '+t.shade+': '+number(p.width)+' см'
  }).join('. ')
  if(unavailable)return <p role="alert">{t.unavailable} {description}</p>
  return <canvas data-light-canvas={move?'live':'before'} ref={canvas} role="img" width="1280" height="720"
    aria-label={(move?t.current:t.before)+'. '+(description||t.blank)}
    onPointerDown={start} onPointerMove={update} onPointerCancel={stop} onPointerUp={stop} onLostPointerCapture={stop}/>
}

function Diagram({t,lamp,piece}:{t:Words;lamp:Point;piece:Cutout}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const c=canvas.current?.getContext('2d')
    if(c)drawRays(c,lamp,piece)
  },[lamp,piece])
  return <figure className="ls-rays"><strong>{t.rays}</strong>
    <canvas ref={canvas} width="528" height="392" role="img" aria-label={t.legend}/>
    <figcaption>{t.legend}</figcaption>
  </figure>
}

// Keep only a distance in the disclosure, never a second scene or a saved
// comparison. Both readings come from the live projection, before cropping.
function ShadowLesson({lang,lamp,piece,change}:{
  lang:Props['lang'];lamp:Point;piece:Cutout;change:(z:number)=>void
}) {
  const [start]=useState(piece.z)
  const ru=lang==='ru', changed=piece.z!==start
  const target=changed?start:start>=60?40:80
  const width=(z:number)=>number(project(lamp,{...piece,z}).width)
  return <>
    <p role="status" data-light-reading>{changed?<>
      <strong>{width(start)} → {width(piece.z)} см.</strong>{' '}
      {ru?'Лучи расходятся веером. Ближе к лампе фигура закрывает более широкий угол, и тень растёт.':'Сәулелер жан-жаққа таралады. Шамға жақын пішін сәулелердің кеңірек шоғын бөгейді де, көлеңке үлкейеді.'}
    </>:ru?
      'Сейчас ширина тени '+width(start)+' см. При расстоянии '+target+' см она вырастет или уменьшится?':
      'Қазір көлеңкенің ені '+width(start)+' см. Арақашықтық '+target+' см болса, көлеңке кеңейе ме, тарыла ма?'}
    </p>
    <button type="button" data-light-try onClick={()=>change(target)}>
      {changed?(ru?'Вернуть ':'Қайтару: '):(ru?'Поставить на ':'Жылжыту: ')}{target} см
    </button>
    <p>{ru?'Сдвинь ползунок пальцем или стрелками ← →. Сравни 80 и 40 см. Как удвоить тень без новой декорации?':
      'Жүгірткіні саусағыңмен не ← → пернелерімен жылжыт. 80 және 40 см-ді салыстыр. Пішінді ауыстырмай, көлеңкені қалай екі есе үлкейтесің?'}</p>
  </>
}

export function LightStudio({lang,mode,save,setDirty,artifact,mobile=false,draftSlot}:Props) {
  const t=copy[lang], simple=mode==='guided'
  const [starter]=useState(firstLight)
  const stored=artifact===undefined?starter:validateLightArtifact(artifact)?artifact:null
  const journal=useLocalDraft(draftSlot,'light',stored,lightDraft)
  const {draft,conflict}=journal
  const work=draft?.value??stored
  const [index,select]=useState((work?.scene.pieces.length??0)-1)
  const [shape,setShape]=useState<Shape>('star')
  const [failed,setFailed]=useState(false)
  const [sheet,setSheet]=useState<Sheet>('scene')
  const focusAfterAdd=useRef(false)
  const shapeMenu=useRef<HTMLSelectElement>(null)
  const steps=useDraftSteps(lang,work,index,journal.pending||conflict,
    value=>{setDirty(journal.edit(value));setFailed(false)},select)
  if(!work)return <p data-light-unknown role="alert">{t.unknown}</p>
  const {scene,before}=work
  const {pieces,lamp}=scene
  const selected=Math.min(Math.max(0,index),pieces.length-1)
  const piece=pieces[selected]
  const image=piece&&project(lamp,piece)
  const clipped=image&&extent(image)!=='inside'
  function edit(changes:Partial<LightArtifact>) {
    steps.edit({...work!,...changes})
  }
  function change(fields:Partial<Scene>) {edit({scene:{...scene,...fields}})}
  function patch(values:Partial<Cutout>,index=selected) {
    change({pieces:pieces.map((piece,i)=>i===index?{...piece,...values}:piece)})
  }
  function move(index:number,at:Point) {
    const p=pieces[index]
    if(p && (p.x!==at.x||p.y!==at.y))patch(at,index)
  }
  function add(piece:Cutout) {
    if(pieces.length>=limits.count)return
    change({pieces:[...pieces,piece]});select(pieces.length)
  }
  function drop() {
    if(!piece)return
    change({pieces:pieces.filter((_,i)=>i!==selected)})
    select(Math.min(selected,pieces.length-2))
  }
  function duplicate() {
    if (!piece||!image)return
    // Offset on the projection screen, then invert the same rays as a drag.
    const margin=Math.min(image.width/2,screen.width/4)
    const x=image.x<screen.width/2?Math.min(screen.width-margin,Math.max(margin,image.x+image.width+4)):
      Math.max(margin,Math.min(screen.width-margin,image.x-image.width-4))
    const y=extent(image)==='outside'?screen.height/2:image.y
    add({...piece,...place(lamp,piece.z,{x,y})})
  }
  function submit() {
    if(conflict||!draft)return
    if(!validateLightArtifact(work) || !journal.submit(ack=>save(work,ack))){setFailed(true);return}
    // Workspace alone owns the durable commit indicator.
    steps.close();setDirty(false);setFailed(false)
  }
  // Same draft, scene and commit boundary on every platform. Only the controls
  // in the lower deck change on a phone. The live stage retains pointer capture.
  const m=phone[lang], stepLabel=mobile&&mode==='studio'?m.step:undefined
  const discard=<button className="btn plain" type="button" disabled={!draft} onClick={()=>{
    if(window.confirm(t.reset) && journal.discard()){
      steps.reset();setDirty(false);setFailed(false);select((stored?.scene.pieces.length??0)-1)
    }
  }}>{t.discard}</button>
  const apply=<button className="btn solid" type="button" disabled={conflict||!draft} data-light-save
    title={t.save} onClick={submit}>{mobile?m.apply:t.save}</button>
  const notices=<>
    {conflict&&<p role="alert">{t.conflict}</p>}
    {failed&&<p role="alert">{t.failed}</p>}
  </>
  const stage=<div className="ls-board">
    <Stage t={t} scene={scene} selected={selected} select={select} move={move}/>
    {piece&&image&&<div className="ls-foot">
      {mobile?
        <select aria-label={t.shapes} value={selected} onChange={e=>select(Number(e.target.value))}>
          {pieces.map((p,i)=><option key={i} value={i}>{label(t,p,i)}</option>)}
        </select>:<strong>{label(t,piece,selected)}</strong>}
      <span>{clipped?(lang==='ru'?'Без обрезки':'Толық ені'):t.shade} <b data-light-width>{number(image.width)} см</b></span>
      {clipped&&<div className="ls-crop">
        {extent(image)==='outside'?t.hidden:t.off}
        <button type="button" data-light-recenter onClick={()=>patch(place(lamp,piece.z,{x:80,y:45}))}>{t.center}</button>
      </div>}
    </div>}
  </div>
  const depth=piece&&image&&<>
    <Slider stepLabel={stepLabel} depth name={t.depth} min={limits.near} max={limits.far} value={piece.z} change={z=>patch({z})}/>
    {simple?<div className="ls-row">
      <button className="btn secondary" disabled={piece.z===limits.near} onClick={()=>patch({z:Math.max(limits.near,piece.z-10)})}>{t.light}</button>
      <button className="btn secondary" disabled={piece.z===limits.far} onClick={()=>patch({z:Math.min(limits.far,piece.z+10)})}>{t.wall}</button>
    </div>:null}
    <p className="ls-prompt">{t[mode]}</p>
    {simple?<p>{t.enlarge}</p>:<p>{t.scale}: <strong>×{number(image.scale)}</strong> · {t.image}: <strong data-light-centre>({number(image.x)}; {number(image.y)}) см</strong></p>}
  </>
  const palette=<label className="ls-select"><span>{t.colour}</span><select value={scene.palette} onChange={e=>change({palette:e.target.value as Scene['palette']})}>
    {palettes.map(s=><option value={s} key={s}>{t[s]}</option>)}
  </select></label>
  const addShape=<>
    <div className="ls-row ls-add">
      <label className="ls-select"><span>{t.addShape}</span><select ref={shapeMenu} value={shape} onChange={e=>setShape(e.target.value as Shape)}>
        {shapes.map(s=><option value={s} key={s}>{t[s]}</option>)}
      </select></label>
      <button type="button" className="btn solid" data-light-add disabled={pieces.length>=limits.count}
        onClick={event=>{
          // On the first insertion the empty-state button is replaced by
          // the depth control. Preserve keyboard focus without hijacking a tap.
          const pointer='pointerType' in event.nativeEvent&&event.nativeEvent.pointerType
          focusAfterAdd.current=!piece&&sheet==='scene'&&event.detail===0&&!pointer
          add({shape,z:80,width:18,...place(lamp,80,{x:80,y:45})})
        }}>+ {t.plus}</button>
      {!mobile&&palette}
    </div>
    {pieces.length===limits.count&&<p>{t.limit}</p>}
  </>
  const focus=<div className="ls-first" ref={node=>{
    if(!node||!focusAfterAdd.current)return
    focusAfterAdd.current=false
    node.querySelector<HTMLInputElement>('[data-light-depth]')?.focus({preventScroll:true})
  }}>
    {piece?depth:addShape}
    <FirstAction lang={lang} dark={mobile} question={lang==='ru'?'Как изменить тень?':'Көлеңкені қалай өзгертемін?'}>
      {piece?<ShadowLesson key={[pieces.length,selected,piece.shape,piece.width].join(':')}
        lang={lang} lamp={lamp} piece={piece} change={z=>patch({z})}/>:<>
        <p>{lang==='ru'?'Выбери фигуру и нажми «+ Добавить». Её тень появится в центре экрана.':
          'Пішінді таңдап, «+ Қосу» түймесін бас. Оның көлеңкесі экранның ортасында пайда болады.'}</p>
        <button type="button" data-light-choose onClick={()=>shapeMenu.current?.focus()}>
          {lang==='ru'?'Выбрать фигуру':'Пішінді таңдау'}
        </button>
      </>}
    </FirstAction>
  </div>
  const comparison=!simple&&before&&<div className="ls-pair">
    <figure><Stage t={t} scene={before}/><figcaption>{t.before}</figcaption></figure>
    <div><button className="btn secondary" data-light-swap onClick={()=>{edit({scene:before,before:scene});select(before.pieces.length-1)}}>{t.swap}</button></div>
  </div>
  const pin=!simple&&<div className="ls-row">
    <button type="button" data-light-pin className="btn secondary" onClick={()=>{
      if(!before || window.confirm(t.confirm))edit({before:scene})
    }}>{before?t.replace:t.pin}</button>
  </div>
  const comparePanel=!simple&&<div className="ls-compare" role="group" aria-label={m.compare}>{pin}{comparison}</div>
  const lampControls=<>
    <Slider stepLabel={stepLabel} name={t.lamp+' · '+t.x} value={lamp.x} max={screen.width} change={x=>change({lamp:{...lamp,x}})}/>
    <Slider stepLabel={stepLabel} name={t.lamp+' · '+t.y} value={lamp.y} max={screen.height} change={y=>change({lamp:{...lamp,y}})}/>
  </>
  const controls=<>
    {piece&&<>
      <details open={!simple} key={mode}>
        <summary>{t.controls}</summary>
        <Slider stepLabel={stepLabel} name={t.x} value={piece.x} max={screen.width} change={x=>patch({x})}/>
        <Slider stepLabel={stepLabel} name={t.y} value={piece.y} max={screen.height} change={y=>patch({y})}/>
        <Slider stepLabel={stepLabel} name={t.size} value={piece.width} min={limits.minWidth} max={limits.maxWidth} change={width=>patch({width})}/>
      </details>
      <div className="ls-row">
        <button className="btn secondary" onClick={()=>patch(place(lamp,piece.z,{x:80,y:45}))}>{t.center}</button>
        <button type="button" className="btn secondary" data-light-copy disabled={pieces.length>=limits.count}
          onClick={duplicate}>{lang==='ru'?'Копия':'Көшірме'}</button>
        <button className="btn plain" data-light-remove onClick={drop}>{t.drop}</button>
      </div>
    </>}
  </>
  const rays=mode==='studio'&&piece&&<Diagram t={t} lamp={lamp} piece={piece}/>
  const log=<div className="ls-log">
    <label>{t.note}<textarea data-light-note maxLength={limits.note} rows={3} value={work.note} placeholder={t.hint}
      onChange={e=>edit({note:e.target.value})}/></label>
    <p>{t.role}</p>
    {mode==='studio'&&<p>{t.theory}</p>}
    <p>{t.model}</p><p><strong>{t.outside}</strong></p>
  </div>

  const recovery=journal.notice(lang,value=>{
    select(value.scene.pieces.length-1)
    if(mobile && value.note!==stored?.note)setSheet('notes')
    setDirty(true)
  })
  if(mobile) {
    const panels:Record<Sheet,string>={scene:simple?m.shadow:m.scene,pieces:t.shapes,lamp:t.lamp,notes:m.notes}
    return <>{recovery}<section {...steps.bindings} inert={journal.pending} className="light-studio ls-phone" data-light-studio={mode} aria-labelledby="light-head">
      <header className="ls-head"><h1 id="light-head">{t.title}</h1>{steps.buttons}{apply}</header>
      {notices}
      <div className="ls-pinned">
        {stage}
        <div className="ls-switch" role="group" aria-label={t.title}>
          {(Object.keys(panels) as Sheet[]).map(id=><button type="button" key={id}
            data-light-panel={id} aria-pressed={sheet===id} aria-controls="light-sheet"
            onClick={()=>setSheet(id)}>{panels[id]}</button>)}
        </div>
      </div>
      <section className="ls-sheet" key={sheet} id="light-sheet" aria-label={panels[sheet]}>
        {sheet==='scene'&&<>
          {focus}
          {comparePanel}
          {rays}
        </>}
        {sheet==='pieces'&&<>
          {addShape}
          {piece&&<p>{t.move}</p>}
          {controls}
        </>}
        {sheet==='lamp'&&<>
          {lampControls}
          {comparePanel}
          {palette}
        </>}
        {sheet==='notes'&&<>{log}{discard}</>}
      </section>
    </section></>
  }
  return <>{recovery}<section {...steps.bindings} inert={journal.pending} className="light-studio" data-light-studio={mode} aria-labelledby="light-head">
    <header className="ls-head">
      <div><p className="kicker">{t.kicker}</p><h1 id="light-head">{t.title}</h1></div>
      <div className="ls-row">{steps.buttons}{apply}</div>
    </header>
    {notices}
    <div className="ls-grid">
      {stage}
      <aside className="ls-inspector">
        {focus}{piece&&addShape}
        <details key={mode} open={!simple}>
          <summary>{t.lamp}</summary>
          {pin}{lampControls}
        </details>
        <section>
          <h2>{t.shapes} · {pieces.length}</h2>
          <p>{pieces.length?t.move:t.blank}</p>
          <div className="ls-row" role="group" aria-label={t.shapes}>
            {pieces.map((p,i)=><button className="btn secondary" aria-pressed={i===selected} key={i}
              onClick={()=>select(i)}>{label(t,p,i)}</button>)}
          </div>
          {controls}
        </section>
        {rays}
      </aside>
      <div className="ls-work">{comparison}{log}{draft&&discard}</div>
    </div>
  </section></>
}
