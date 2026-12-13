import {useRef} from 'react'
import {useLocalDraft} from './local-draft'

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
