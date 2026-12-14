import {useMemo, useRef, useState, type KeyboardEvent} from 'react'
import {
  GRID_SIZE, LUNAR_COLORS, LUNAR_KINDS, LUNAR_LABELS, PART_LIMIT,
  addPart, emptyDesign, inspectDesign, movePart, paintPart, removePart, replaceDesign, rotatePart, starterDesign,
  type LunarDesign, type LunarKind, type LunarPart, type LunarProject,
} from './lunar-model'
import {LunarScene} from './lunar-scene'
import './lunar-editor.css'

type Props = {
  lang:'ru'|'kk'
  project:LunarProject
  onChange:(next:LunarProject)=>void
  onBegin:()=>void
}
type Cell = {x:number; y:number}
type Frame = {project:LunarProject; selected:string}
type History = {head:LunarProject; past:Frame[]; future:Frame[]}
const library = LUNAR_KINDS.filter(kind=>kind!=='shell')
const address = ({x,y}:Cell)=>String.fromCharCode(65+x)+(y+1)

const copy = {
  ru:{
    editor:'Конструктор', library:'Детали', add:'Добавить', selected:'На модели',
    undo:'Отменить', redo:'Повторить', cancel:'Отмена', rotate:'Повернуть', remove:'Снять',
    paint:'Цвет', colors:['Ледяной','Бирюзовый','Янтарный','Коралловый','Сиреневый','Синий'],
    example:'Собрать по образцу', reset:'Начать с нуля', begin:'К миссии', resume:'Вернуться к миссии',
    ready:'Можно играть', need:'Добавь для игры', charge:'Запас заряда', bonus:'Бонус за сферу',
    full:'Мест больше нет. Чтобы сменить деталь, сначала сними одну.',
    fixed:'Корпус всегда в центре. Выбери новую деталь, затем нажми на любой «+».',
    attach:'Присоединить', move:'Переместить', where:'Нажми «+» на модели или выбери ячейку ниже.',
    bridge:'Снять нельзя: деталь соединяет другие.',
    blocked:'Эта деталь соединяет другие. Сначала переставь соседние детали.',
    invalid:'Здесь нет соединения. Выбери ячейку со знаком «+».',
    moveHint:'Перетащи выбранную деталь на «+» или просто нажми на него.',
    effects:{dome:'Нужен для игры.',panel:'Нужна для игры. Даёт заряд.',lamp:'Добавляет очки за каждую сферу.',
      lens:'Добавляет очки за каждую сферу.',box:'Увеличивает запас заряда.'},
    confirm:'Изменить сборку?', warning:'Незавершённые попытки и прогнозы сбросятся. Вернуть их и сборку можно кнопкой «Отменить».',
    apply:'Изменить сборку', restored:'Правка отменена', repeated:'Правка повторена', removed:'Деталь снята',
  },
  kk:{
    editor:'Құрастырғыш', library:'Бөлшектер', add:'Қосу', selected:'Үлгіде',
    undo:'Болдырмау', redo:'Қайталау', cancel:'Бас тарту', rotate:'Бұру', remove:'Алып тастау',
    paint:'Түс', colors:['Мұз түсті','Көгілдір','Сары','Маржан түсті','Күлгін','Көк'],
    example:'Үлгі бойынша құрастыру', reset:'Басынан бастау', begin:'Миссияға өту', resume:'Миссияға оралу',
    ready:'Ойнауға болады', need:'Ойынға қажет', charge:'Қуат қоры', bonus:'Әр шарға қосымша ұпай',
    full:'Бос орын жоқ. Басқа бөлшек қосу үшін біреуін алып таста.',
    fixed:'Корпус үнемі ортада тұрады. Жаңа бөлшекті таңда да, кез келген «+» таңбасын бас.',
    attach:'Жалғау', move:'Жылжыту', where:'Үлгідегі «+» таңбасын бас немесе төмендегі ұяшықты таңда.',
    bridge:'Бұл бөлшек басқаларын жалғап тұр, оны алып тастауға болмайды.',
    blocked:'Бұл бөлшек басқаларын жалғап тұр. Алдымен көрші бөлшектерді жылжыт.',
    invalid:'Мұнда жалғау мүмкін емес. «+» таңбасы бар ұяшықты таңда.',
    moveHint:'Таңдалған бөлшекті «+» таңбасына сүйреп апар немесе сол таңбаны бас.',
    effects:{dome:'Ойынға қажет.',panel:'Ойынға қажет. Қуат береді.',lamp:'Әр шар үшін қосымша ұпай береді.',
      lens:'Әр шар үшін қосымша ұпай береді.',box:'Қуат қорын көбейтеді.'},
    confirm:'Құрастырылымды өзгертесің бе?', warning:'Аяқталмаған талпыныстар мен болжамдар өшеді. Оларды да, құрастырылымды да «Болдырмау» түймесімен қайтара аласың.',
    apply:'Құрастырылымды өзгерту', restored:'Өзгеріс болдырылмады', repeated:'Өзгеріс қайталанды', removed:'Бөлшек алынды',
  },
}

// Ask the same commands that handle a drop: a tile may touch another and
// still leave a disconnected group behind. Nothing speculative enters history.
function socketsFor(design:LunarDesign, part:LunarPart, adding:LunarKind|null) {
  const cells:Cell[]=[]
  if (!adding && part.kind==='shell') return cells
  for (let y=0;y<GRID_SIZE;y++) for (let x=0;x<GRID_SIZE;x++) {
    const next=adding ? addPart(design,adding,x,y) : movePart(design,part.id,x,y)
    if (next!==design) cells.push({x,y})
  }
  return cells
}

export function LunarEditor({lang,project,onChange,onBegin}:Props) {
  const t=copy[lang], {design,flight,run}=project, {parts}=design
  const name=(kind:LunarKind)=>LUNAR_LABELS[kind][lang]
  const [id,setId]=useState('shell')
  const [adding,setAdding]=useState<typeof library[number]|null>(null)
  const [notice,setNotice]=useState<'invalid'|'removed'|'restored'|'repeated'|null>(null)
  const [history,setHistory]=useState<History>({head:project,past:[],future:[]})
  const [pending,setPending]=useState<{from:LunarProject; next:Frame}|null>(null)
  const confirm=useRef<HTMLDialogElement>(null)
  const selector=useRef<HTMLSelectElement>(null)
  const selection=parts.find(p=>p.id===id) ?? parts[0]!
  const {kind,rotation,color}=selection
  const sockets=useMemo(()=>socketsFor(design,selection,adding),[design,selection,adding])
  const {ready,missing,charge,bonus}=inspectDesign(design)
  const removable=removePart(design,selection.id)
  const full=parts.length>=PART_LIMIT
  // Mission progress is not an edit. Never restore an older attempt via
  // a stale undo stack when returning to the editor.
  const {past,future}=history.head===project ? history : {past:[],future:[]}
  const current={project,selected:selection.id}

  function select(nextId:string) {
    setId(nextId)
    setAdding(null)
    setNotice(null)
  }

  function commit(next:Frame) {
    setHistory({head:next.project,past:[...past.slice(-79),current],future:[]})
    select(next.selected)
    if (next.project.design.parts.length<parts.length) setNotice('removed')
    onChange(next.project)
  }

  function edit(nextDesign:LunarDesign, selected=selection.id) {
    if (nextDesign===design) return
    const next={project:replaceDesign(project,nextDesign),selected}
    if ((flight?.status==='playing' && flight.elapsed>0) || (run?.status==='playing' && run.ticks>0)) {
      setPending({from:project,next})
      confirm.current?.showModal()
    } else commit(next)
  }

  function step(redo:boolean) {
    const frame=(redo?future:past).at(-1)
    if (!frame) return
    setHistory({head:frame.project, past:redo?[...past,current]:past.slice(0,-1),
      future:redo?future.slice(0,-1):[...future,current]})
    select(frame.selected)
    setNotice(redo?'repeated':'restored')
    onChange(frame.project)
  }

  function place(x:number,y:number) {
    const next=adding ? addPart(design,adding,x,y) : movePart(design,selection.id,x,y)
    if (next===design) {
      if (adding || kind!=='shell') setNotice('invalid')
      return
    }
    edit(next,adding?next.parts.at(-1)!.id:selection.id)
  }

  function keys(e:KeyboardEvent<HTMLElement>) {
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.altKey || confirm.current?.open) return
    if (e.key==='Escape' && adding) {
      e.preventDefault()
      e.stopPropagation()
      select(selection.id)
      return
    }
    if ((e.metaKey||e.ctrlKey) && (e.code==='KeyZ'||e.code==='KeyY')) {
      e.preventDefault()
      e.stopPropagation()
      step(e.shiftKey||e.code==='KeyY')
    } else if (e.key==='Delete' && !e.repeat && !adding && removable!==design) {
      e.preventDefault()
      edit(removable,'shell')
    }
  }

  const instruction=adding ? t.where : kind==='shell' ? (full?'':t.fixed)
    : !sockets.length ? t.blocked : removable===design ? t.bridge : t.moveHint
  const action=adding?t.attach:t.move
  const selectedName=name(kind)+' · '+address(selection)

  return <section className="lbe" aria-label={t.editor} data-lunar-editor data-lunar-count={parts.length}
    data-lunar-ready={ready} data-lunar-editor-flight={flight?.status} onKeyDown={keys}>
    <div className="lbe-body">
      <div className="lbe-library" role="group" aria-label={t.library}>
        <div className="lbe-heading"><strong>{t.library}</strong><span>{parts.length} / {PART_LIMIT}</span></div>
        <div className="lbe-parts">
          {library.map(item=><button key={item} type="button" data-lunar-add={item} aria-pressed={adding===item}
            aria-label={t.add+': '+name(item)} disabled={full} title={name(item)+'. '+t.effects[item]}
            onClick={()=>{setAdding(adding===item?null:item);setNotice(null)}}>
            <span className="lbe-mini" aria-hidden="true"/><span>{name(item)}</span>
          </button>)}
        </div>
      </div>

      <div className="lbe-stage">
        <LunarScene locale={lang} craft={design} selected={adding?null:selection.id} sockets={sockets}
          onSelect={select} onCell={place} onMove={(partId,x,y)=>{if (!adding&&partId===selection.id) place(x,y)}}/>
      </div>

      <div className="lbe-inspector" role="group" aria-label={t.selected}>
        <div className="lbe-heading">
          <strong>{adding?t.add:t.selected}</strong>
          <div className="lbe-history">
            <button type="button" data-lunar-undo disabled={!past.length} title={t.undo+' · Ctrl+Z'}
              aria-keyshortcuts="Control+z Meta+z" onClick={()=>step(false)}>{t.undo}</button>
            <button type="button" data-lunar-redo disabled={!future.length} title={t.redo+' · Ctrl+Shift+Z'}
              aria-keyshortcuts="Control+Shift+z Meta+Shift+z Control+y" onClick={()=>step(true)}>{t.redo}</button>
          </div>
        </div>
        <select ref={selector} aria-label={t.selected} data-lunar-selected value={adding?'':selection.id}
          onChange={e=>select(e.target.value)}>
          {adding&&<option disabled value="">{t.add}: {name(adding)}</option>}
          {parts.map(p=><option key={p.id} value={p.id}>{name(p.kind)} · {address(p)}</option>)}
        </select>
        {adding ? <div className="lbe-preview"><p>{t.effects[adding]}</p>
          <button type="button" onClick={()=>select(selection.id)}>{t.cancel}</button>
        </div> : <>
          <div className="lbe-tools">
            <button type="button" data-lunar-rotate onClick={()=>edit(rotatePart(design,selection.id))}>
              {t.rotate} <b aria-hidden="true">↻</b>
            </button>
            <output data-lunar-rotation={rotation*90}>{rotation*90}°</output>
            {kind!=='shell'&&<button type="button" data-lunar-remove disabled={removable===design}
              aria-keyshortcuts="Delete" onClick={()=>{selector.current?.focus();edit(removable,'shell')}}>{t.remove}</button>}
          </div>
          <div className="lbe-paint" role="group" aria-label={t.paint}>
            {LUNAR_COLORS.map((shade,i)=><button type="button" key={shade} data-lunar-color={shade}
              aria-label={t.paint+': '+t.colors[i]} title={t.colors[i]} aria-pressed={shade===color}
              onClick={()=>edit(paintPart(design,selection.id,shade))}>
              <span style={{backgroundColor:shade}} aria-hidden="true">{shade===color?'✓':''}</span>
            </button>)}
          </div>
        </>}
        <div className="lbe-instruction" role="status" aria-atomic="true" data-lunar-instruction>
          {notice && <strong>{t[notice]} </strong>}
          {notice!=='invalid'&&instruction}
          {full&&<p>{t.full}</p>}
        </div>
        {sockets.length>0&&<div className="lbe-locations">
          <strong>{action}</strong>
          <div className="lbe-sockets" role="group" aria-label={action+': '+(adding?name(adding):selectedName)}>
            {sockets.map(cell=>{
              const key=cell.x+','+cell.y
              return <button key={key} type="button" data-lunar-attach={adding?key:undefined} data-lunar-move={adding?undefined:key}
                aria-label={action+': '+address(cell)} onClick={()=>{selector.current?.focus({preventScroll:true});place(cell.x,cell.y)}}>
                {address(cell)}
              </button>
            })}
          </div>
        </div>}
        {!adding && (parts.length===1
          ? <button type="button" className="lbe-template" data-lunar-example onClick={()=>edit(starterDesign(),'shell')}>{t.example}</button>
          : <button type="button" className="lbe-template" data-lunar-reset onClick={()=>edit(emptyDesign(),'shell')}>{t.reset}</button>)}
      </div>
    </div>
    <div className="lbe-summary">
      <div><span>{t.charge}</span><strong data-lunar-charge={charge}>{charge}</strong></div>
      <div><span>{t.bonus}</span><strong data-lunar-bonus={bonus}>+{bonus}</strong></div>
      <p>{ready?t.ready:t.need+': '+missing.map(name).join(', ')}</p>
      <button type="button" data-lunar-begin disabled={!ready} onClick={onBegin}>
        {flight||run?t.resume:t.begin} <span aria-hidden="true">→</span>
      </button>
    </div>
    <dialog className="lbe-confirm" ref={confirm} aria-label={t.confirm} onClose={()=>setPending(null)}>
      <strong>{t.confirm}</strong><p>{t.warning}</p>
      <button type="button" onClick={()=>confirm.current?.close()}>{t.cancel}</button>
      <button type="button" data-lunar-replace onClick={()=>{
        confirm.current?.close()
        if (pending?.from===project) commit(pending.next)
      }}>{t.apply}</button>
    </dialog>
  </section>
}
