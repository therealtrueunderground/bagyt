import {useRef} from 'react'
import {floorIntersection, planObjects, type Command, type PlanObject, type PlanProject} from '@bagyt/project-domain'
import {FirstAction} from './first-action'
import {useLocalDraft} from './local-draft'

type Lang = 'ru'|'kk'

export function PlanStart({lang,empty,addTable}:{lang:Lang; empty:boolean; addTable:()=>void}) {
  const ru=lang==='ru'
  return <FirstAction lang={lang} question={ru?'Как оставить место для прохода?':'Өтуге қалай орын қалдыруға болады?'}>
    <p>{ru
      ? 'Подвинь стол к правой стене. Как меняется свободное место? Попробуй оставить 120 см, затем проверь, можно ли пройти от A до B.'
      : 'Үстелді оң жақ қабырғаға жақындат. Бос орын қалай өзгерді? 120 см қалдырып көр. Сосын A нүктесінен B нүктесіне өтуге бола ма, тексер.'}</p>
    <p>{ru
      ? 'Мебель может касаться краями. Крест отмечает пересечение. Положи ковёр под стол: почему ширина прохода не меняется?'
      : 'Жиһаздың шеттері түйісуі мүмкін. Айқыш қабаттасқан жерді көрсетеді. Үстелдің астына кілем төсеп көр. Өтетін жолдың ені неге өзгермейді?'}</p>
    {empty&&<button type="button" data-plan-first-table onClick={addTable}>{ru?'Поставить стол':'Үстел қою'}</button>}
  </FirstAction>
}

export function PlanConflict({lang,plan,pair}:{lang:Lang; plan:PlanProject; pair:[string,string]}) {
  const [a,b]=pair.map(id=>plan.items.find(item=>item.id===id))
  if (!a || !b) return null
  const box=floorIntersection(a,b)
  if (!box) return null
  const name=(item:typeof a)=><bdi>{item.label}{a.label===b.label?' №'+(plan.items.indexOf(item)+1):''}</bdi>
  return <p className="collision-note" role="status">
    {name(a)} {lang==='ru'?'и':'және'} {name(b)}: {lang==='ru'?'общий участок пола':'қабаттасқан жер'}
    {' '}<strong>{box.width} × {box.depth} см</strong>.{' '}
    {lang==='ru'?'Раздвинь предметы до касания краёв.':'Заттарды шеттері түйіскенше ажырат.'}
  </p>
}

/** Explain a rejected edit without changing the geometry or its history. */
export function planRejection(plan:PlanProject, command:Command, lang:Lang, fallback:string) {
  const ru=lang==='ru'
  if (command.type==='room') {
    const objects=planObjects(plan)
    const w=Math.max(0,...objects.map(o=>o.x+o.width)), d=Math.max(0,...objects.map(o=>o.y+o.depth))
    if (command.width<w || command.depth<d) return ru
      ? 'Для этой расстановки нужно не меньше '+w+' × '+d+' см. Сначала передвинь предметы.'
      : 'Заттар осылай тұрса, кемінде '+w+' × '+d+' см қажет. Алдымен заттарды жылжыт.'
  }
  if (command.type!=='move' && command.type!=='rotate' && command.type!=='resize') return fallback
  const o=planObjects(plan).find(i=>i.id===command.id)
  if (!o) return fallback
  if(command.type==='resize') {
    const w=plan.room.width-o.x, d=plan.room.depth-o.y
    return ru?'Размер в целых сантиметрах: ширина 1–'+w+', глубина 1–'+d+'. Для большего размера отодвинь от стены.':
      'Өлшемді бүтін сантиметрмен бер: ені 1–'+w+', тереңдігі 1–'+d+'. Үлкейту үшін қабырғадан алыстат.'
  }
  const turn=command.type==='rotate'
  const x=plan.room.width-(turn?o.depth:o.width), y=plan.room.depth-(turn?o.width:o.depth)
  if (x<0 || y<0) return ru?'После поворота на 90° предмет не поместится даже у стены. Увеличь зал.'
    :'90° бұрсаң, зат бөлмеге сыймайды. Бөлмені үлкейт.'
  if (turn && o.x<=x && o.y<=y) return fallback
  const lead=turn?(ru?'Для поворота на 90° сначала передвинь предмет. ':'90° бұру үшін алдымен затты жылжыт. '):''
  return lead+(ru?'Целые сантиметры: слева 0–'+x+', сверху 0–'+y+'.':'Бүтін сантиметрмен: сол жақтан 0–'+x+', жоғарыдан 0–'+y+'.')
}

/** Commit a single change on blur/Enter, not every half-typed number. Both
 * position and size keep the upper-left anchor. Escape abandons the input. */
export function PlanGeometry({lang,plan,item,edit}:{
  lang:Lang; plan:PlanProject; item:PlanObject; edit:(command:Command)=>boolean
}) {
  const ru=lang==='ru', room=plan.room
  const labels=ru?{x:'Слева',y:'Сверху',width:'Ширина',depth:'Глубина'}:
    {x:'Сол жақтан',y:'Жоғарыдан',width:'Ені',depth:'Тереңдігі'}
  const max={x:room.width-item.width,y:room.depth-item.depth,width:room.width-item.x,depth:room.depth-item.y}
  const area=(item.width*item.depth/10000).toLocaleString(ru?'ru-RU':'kk-KZ',{maximumFractionDigits:4})
  return <>
    <div className="coordinate" key={item.id}>{(['x','y','width','depth'] as const).map(k=>{
      const position=k==='x'||k==='y'
      return <label key={k}>{labels[k]} (см)
        <input data-coordinate={position?k:undefined} data-size={position?undefined:k} type="number" inputMode="numeric"
          min={position?0:1} max={max[k]} step="1" key={item[k]} defaultValue={item[k]}
          onBlur={event=>{
            const input=event.currentTarget, n=input.valueAsNumber
            if (n===item[k]) {input.value=String(item[k]);return}
            const ok=edit(position?{type:'move',id:item.id,x:k==='x'?n:item.x,y:k==='y'?n:item.y}:
              {type:'resize',id:item.id,width:k==='width'?n:item.width,depth:k==='depth'?n:item.depth})
            input.value=String(ok?n:item[k])
          }}
          onKeyDown={event=>{
            if(event.nativeEvent.isComposing)return
            if(event.key==='Escape')event.currentTarget.value=String(item[k])
            if(event.key==='Escape'||event.key==='Enter')event.currentTarget.blur()
          }}/>
      </label>
    })}</div>
    <div className="plan-area">
      <span>{ru?'Площадь на плане':'Жоспардағы аудан'}</span>
      <b data-plan-area>{area} м²</b>
    </div>
  </>
}

type Fields = {width:string; depth:string}
export function roomFields(value:unknown):value is Fields {
  if (!value || typeof value!=='object' || Array.isArray(value) ||
      Object.keys(value).length!==2 || !('width' in value) || !('depth' in value)) return false
  return [value.width,value.depth].every(x=>typeof x==='string' && x.length<=64 &&
    (x==='' || /^-?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/i.test(x)))
}

type Props = {
  lang:'ru'|'kk'
  width:number
  depth:number
  draftSlot:string
  setDirty:(dirty:boolean)=>void
  onApply:(w:number,d:number,ack:()=>void)=>boolean
}

export function PlanRoom({lang,width,depth,draftSlot,setDirty,onApply}:Props) {
  const ru=lang==='ru'
  const details=useRef<HTMLDetailsElement>(null)
  const clean={width:String(width),depth:String(depth)}
  const journal=useLocalDraft(draftSlot,'plan-room',clean,roomFields)
  const dimensions=journal.draft?.value ?? clean
  const edit=(next:Fields)=>setDirty(journal.edit(next))
  const discard=()=>{if(journal.discard())setDirty(false)}
  return <>
    {journal.notice(lang,()=>{setDirty(true);if(details.current)details.current.open=true})}
    <details ref={details} className="v1-plan-room" inert={journal.pending}>
      <summary>{ru?'Изменить размер помещения':'Бөлме өлшемін өзгерту'}</summary>
      <form onSubmit={event=>{
        event.preventDefault()
        if (!journal.draft || journal.conflict) return
        const w=Number(dimensions.width), d=Number(dimensions.depth)
        if (w===width && d===depth) discard()
        else if (journal.submit(ack=>onApply(w,d,ack))) setDirty(false)
      }}>
        <label>{ru?'Ширина, см':'Ені, см'}<input type="number" data-plan-room-width name="width" min={60} max={10000} step={1}
          value={dimensions.width} onChange={e=>edit({...dimensions,width:e.target.value})} required/></label>
        <label>{ru?'Глубина, см':'Тереңдігі, см'}<input type="number" data-plan-room-depth name="depth" min={60} max={10000} step={1}
          value={dimensions.depth} onChange={e=>edit({...dimensions,depth:e.target.value})} required/></label>
        <button type="submit" data-plan-room-apply className="btn secondary" disabled={!journal.draft||journal.conflict}>
          {ru?'Задать размер':'Өлшемді орнату'}
        </button>
        {journal.draft && <button type="button" className="btn plain" data-plan-room-discard onClick={discard}>
          {ru?'Отменить правки':'Өзгерістерді болдырмау'}
        </button>}
      </form>
      {journal.conflict && <p role="alert">{ru?'Размеры изменились. Скопируй нужные значения перед отменой правок.':'Өлшемдер өзгерді. Өзгерістерді қайтармас бұрын керекті мәндерді көшіріп ал.'}</p>}
      <p>{ru?'Если предмет не помещается, план не меняется. Сначала передвинь предмет или задай больший размер.':'Нысан сыймаса, жоспар өзгермейді. Алдымен оны жылжыт немесе өлшемді үлкейт.'}</p>
    </details>
  </>
}
