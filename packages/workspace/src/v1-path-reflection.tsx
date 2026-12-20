import {useEffect,useRef,useState,type RefObject} from 'react'
import {pathEntryLength,pathEntryLimit,pathKinds,type PathEntry,type PathKind} from './v1-path-model'

type Lang='ru'|'kk'
const copy={
 ru:{heading:'Вопросы и наблюдения',intro:'Записывай то, к чему хочешь вернуться. Записи хранятся в этом профиле и не попадают в семейные снимки.',
  kind:'Вид записи',text:'Текст записи',work:'Связать с работой',noWork:'Без работы',unavailable:'Выбранная работа недоступна или больше не закреплена.',
  empty:'Пока нет записей. Начни с вопроса, результата или того, что хочется попробовать.',
  add:'Добавить запись',apply:'Сохранить изменение',edit:'Изменить',remove:'Удалить',cancel:'Отмена',confirm:'Удалить эту запись?',
  saved:'Запись сохранена.',removed:'Запись удалена.',failed:'Не удалось сохранить. Данные могли измениться в другой вкладке. Текст в поле не потерян.',
  noQuestion:'Сохранённых вопросов пока нет.',noInterest:'Сохранённых интересов пока нет.',
  limit:'Места для новых записей нет. Можно изменить или удалить существующую.',
  kinds:{question:'Мой вопрос',interest:'Мой интерес',result:'Моё наблюдение или результат',next:'Мой следующий шаг'}},
 kk:{heading:'Сұрақтар мен байқаулар',intro:'Кейін қайта оралғың келетін ойды жаз. Жазбалар осы профильде қалады, отбасыға арналған суретке кірмейді.',
  kind:'Жазба түрі',text:'Жазба мәтіні',work:'Жұмыспен байланыстыру',noWork:'Жұмыссыз',unavailable:'Таңдалған жұмыс қолжетімсіз немесе бекітуден алынған.',
  empty:'Әзірге жазба жоқ. Сұрағыңды, нәтижеңді не келесі қадамыңды жазып баста.',
  add:'Жазба қосу',apply:'Өзгерісті сақтау',edit:'Өзгерту',remove:'Өшіру',cancel:'Бас тарту',confirm:'Осы жазбаны өшіресің бе?',
  saved:'Жазба сақталды.',removed:'Жазба өшірілді.',failed:'Сақтау мүмкін болмады. Дерек басқа қойындыда өзгерген болуы мүмкін. Өрістегі мәтін жоғалған жоқ.',
  noQuestion:'Әзірге сақталған сұрақ жоқ.',noInterest:'Әзірге сақталған қызығушылық жоқ.',
  limit:'Жаңа жазбаға орын жоқ. Бар жазбаны өзгертуге немесе өшіруге болады.',
  kinds:{question:'Менің сұрағым',interest:'Менің қызығушылығым',result:'Менің байқауым не нәтижем',next:'Келесі қадамым'}}
}
const blank={kind:'question' as PathKind,text:'',work:''}
type Props={lang:Lang;textControl:RefObject<HTMLTextAreaElement|null>;rows:readonly PathEntry[];jump?:'question'|'interest';works:readonly {slot:string;label:string}[];open:(slot:string)=>void;
  update:(before:PathEntry|null,after:PathEntry|null)=>boolean;setDirty:(dirty:boolean)=>void}
export function PathReflection({lang,textControl,rows,jump,works,open,update,setDirty}:Props){
  const t=copy[lang]
  const heading=useRef<HTMLHeadingElement>(null),resume=useRef<HTMLLIElement>(null)
  const last=jump?rows.reduce<PathEntry|undefined>((latest,entry)=>entry.kind===jump?entry:latest,undefined):undefined
  useEffect(()=>{
    if(!jump)return
    // The shell first focuses main on route entry. Move to the requested
    // record after that, not when an unrelated edit changes the list.
    const frame=requestAnimationFrame(()=>(resume.current??heading.current)?.focus())
    return ()=>cancelAnimationFrame(frame)
  },[jump])
  const [draft,setDraft]=useState(blank),[base,setBase]=useState<PathEntry|null>(null),[remove,setRemove]=useState<PathEntry|null>(null)
  const [status,setStatus]=useState<'saved'|'removed'|'failed'>()
  const workBySlot=new Map(works.map(w=>[w.slot,w.label]))
  const atLimit=rows.length>=pathEntryLimit
  const revise=(value:typeof draft)=>{
    setDraft(value);setStatus(undefined)
    setDirty(base?value.kind!==base.kind||value.text!==base.text||value.work!==(base.work??''):!!value.text.trim())
  }
  const clear=()=>{setBase(null);setDraft(blank);setDirty(false)}
  const showDraft=(entry:PathEntry)=>{
    setBase(entry);setDraft({kind:entry.kind,text:entry.text,work:entry.work??''});setStatus(undefined);textControl.current?.focus()
  }
  return <section className="vp-reflection" data-path-reflection aria-labelledby="vp-reflection">
    <h2 id="vp-reflection" tabIndex={-1} ref={heading}>{t.heading}</h2><p>{t.intro}</p>
    {jump&&!last&&<p role="status" data-path-resume-empty>{jump==='question'?t.noQuestion:t.noInterest}</p>}
    <form onSubmit={e=>{
      e.preventDefault()
      if(!draft.text.trim()||(!base&&atLimit))return
      const entry:PathEntry={id:base?.id??crypto.randomUUID(),kind:draft.kind,text:draft.text,...(draft.work?{work:draft.work}:{})}
      if(update(base,entry)){clear();setStatus('saved')}else setStatus('failed')
    }}>
      <div><label htmlFor="vp-reflection-kind">{t.kind}</label>
      <select id="vp-reflection-kind" data-path-entry-kind value={draft.kind} onChange={e=>revise({...draft,kind:e.currentTarget.value as PathKind})}>
        {pathKinds.map(k=><option key={k} value={k}>{t.kinds[k]}</option>)}
      </select></div>
      <div><label htmlFor="vp-reflection-text">{t.text}</label>
      <textarea id="vp-reflection-text" ref={textControl} data-path-entry-text value={draft.text} maxLength={pathEntryLength} rows={3}
        onChange={e=>revise({...draft,text:e.currentTarget.value})}/></div>
      <div><label htmlFor="vp-reflection-work">{t.work}</label>
      <select id="vp-reflection-work" data-path-entry-work value={draft.work} onChange={e=>revise({...draft,work:e.currentTarget.value})}>
        <option value="">{t.noWork}</option>
        {works.map(w=><option key={w.slot} value={w.slot}>{w.label}</option>)}
        {draft.work&&!workBySlot.has(draft.work)&&<option value={draft.work}>{t.unavailable}</option>}
      </select></div>
      <div className="vp-heading">
        <button type="submit" data-path-entry-save className="v1-btn v1-primary" disabled={!draft.text.trim()||(!base&&atLimit)}>{base?t.apply:t.add}</button>
        {(base||draft.text)&&<button type="button" className="v1-btn" data-path-entry-cancel onClick={()=>{clear();setStatus(undefined);textControl.current?.focus()}}>{t.cancel}</button>}
      </div>
      {!base&&atLimit&&<p>{t.limit}</p>}
    </form>
    {status&&<p role={status==='failed'?'alert':'status'} data-path-entry-status={status}>{t[status]}</p>}
    {rows.length===0?<p className="vp-caption">{t.empty}</p>:<ul className="vp-reflections">
      {rows.map(entry=><li key={entry.id} data-path-entry={entry.kind} ref={entry===last?resume:undefined}
        data-path-resume-target={entry===last||undefined} tabIndex={entry===last?-1:undefined}>
        <strong>{t.kinds[entry.kind]}</strong><p dir="auto">{entry.text}</p>
        {entry.work&&(workBySlot.has(entry.work)?<button type="button" className="vp-go" data-path-entry-open
          onClick={()=>open(entry.work!)}>{workBySlot.get(entry.work)} <span aria-hidden="true">→</span></button>:<small>{t.unavailable}</small>)}
        {remove?.id===entry.id?<div className="vp-reflection-actions">
          <span>{t.confirm}</span>
          <button type="button" className="v1-btn vp-delete" data-path-entry-confirm onClick={()=>{
            if(update(remove,null)){if(base?.id===remove.id)clear();setStatus('removed')}else setStatus('failed')
            setRemove(null);textControl.current?.focus()
          }}>{t.remove}</button>
          <button type="button" className="v1-btn" data-path-entry-keep onClick={()=>setRemove(null)}>{t.cancel}</button>
        </div>:<div className="vp-reflection-actions">
          <button type="button" className="v1-btn" data-path-entry-edit disabled={!!base||!!draft.text}
            aria-label={t.edit+': '+entry.text} onClick={()=>showDraft(entry)}>{t.edit}</button>
          <button type="button" className="v1-btn vp-delete" data-path-entry-remove
            aria-label={t.remove+': '+entry.text} onClick={()=>setRemove(entry)}>{t.remove}</button>
        </div>}
      </li>)}
    </ul>}
  </section>
}
