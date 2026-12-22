import {useId, useMemo, useRef, useState, type ReactNode} from 'react'
import type {ShelfEntry} from '@bagyt/project-store'
import { Bars } from './bars'
import {useSchool} from './school-client.mjs'
import {matchingProjects, projectRows, type ProjectOrder} from './v1-projects-model'
import {V1Thumb} from './v1-thumb'
import {VersionPreview,type Version} from './project-history'
import './v1-projects.css'

type Lang = 'ru'|'kk'
type Props<K extends string> = {
  lang: Lang
  mode?: 'guided'|'compare'|'studio'
  entries: readonly ShelfEntry[] | null
  pins: readonly string[]
  activeSlot?: string
  busy: boolean
  blocked: boolean
  failed: boolean
  tools: readonly {id:K;label:string}[]
  onCreate: (tool:K)=>void
  onOpen: (slot:string)=>void
  onDuplicate: (slot:string,revision?:number)=>void
  onHistory: (slot:string,head:number)=>Promise<Version[]>
  trashed?: readonly ShelfEntry[]
  onMove?: (entry:ShelfEntry,trash:boolean)=>Promise<void>
  onImport: ()=>void
  onPaste?: ()=>void
  onRetry: ()=>void
  orientation: ReactNode
  creation?: ReactNode
  children?: ReactNode
}

const words = {
  ru:{
    title:'Проекты', desk:'Личное пространство', deck:'Работы хранятся на этом устройстве.', create:'Новый проект', bring:'Импорт проекта', open:'Открыть', current:'Сейчас открыт',
    guided:'Нажми на название, чтобы продолжить. Хочешь попробовать иначе? Сделай копию.',
    saved:'Сохранённые работы', all:'Все', pinned:'В моём пути', search:'Найти по названию', sort:'Порядок',
    active:'Сначала открытый', asc:'От А до Я', desc:'От Я до А', copy:'Создать копию', shortCopy:'Копия', version:'Версия',
    found:'Найдено', miss:'Такого названия не нашлось.', reset:'Показать все',
    empty:'Здесь появится твоя первая работа. Выбери инструмент или открой файл проекта.',
    noPins:'Чтобы выбрать работу, открой её и нажми «Добавить в „Мой путь“».',
    reading:'Читаю список работ…', opening:'Работаю с проектом…', retry:'Обновить список',
    failed:'Не удалось открыть данные. Проверь хранилище и попробуй ещё раз.',
    broken:'Не удалось прочитать эту работу. Данные не изменены.',
    privacy:'Где хранятся проекты и кто их видит?',
    remove:'Удалить', trash:'Корзина', move:'В корзину', cancel:'Отмена', restore:'Восстановить',
    ask:'Переместить в корзину?', undo:'Проект и его версии можно вернуть на этом устройстве. Копии и семейные снимки не удаляются.',
    history:'Версии', hint:'Выбери предыдущую версию. Она сохранится отдельной копией, не изменяя оригинал.',
    detail:'Проекты остаются на этом устройстве. Облачной копии нет. Перед очисткой данных скачай важные работы из редактора. Гостевой профиль не защищён паролем. Семейный код открывает только выбранный снимок. Миниатюра показывает проект на момент добавления в «Мой путь».'
  },
  kk:{
    title:'Жобалар', desk:'Жеке кеңістік', deck:'Жобалар осы құрылғыда сақталады.', create:'Жаңа жоба', bring:'Жобаны импорттау', open:'Ашу', current:'Қазір ашық',
    guided:'Жалғастыру үшін жобаның атауын бас. Басқаша жасап көргің келсе, көшірме жаса.',
    saved:'Сақталған жұмыстар', all:'Барлығы', pinned:'Менің жолым', search:'Атауы бойынша іздеу', sort:'Реті',
    active:'Алдымен ашық жоба', asc:'А-дан Я-ға дейін', desc:'Я-дан А-ға дейін', copy:'Көшірме жасау', shortCopy:'Көшірме', version:'Нұсқа',
    found:'Табылды', miss:'Мұндай атау табылмады.', reset:'Барлығын көрсету',
    empty:'Алғашқы жұмысың осында шығады. Құралды таңда немесе жоба файлын аш.',
    noPins:'Жұмысты ашып, «Менің жолыма» қосу түймесін бас.',
    reading:'Жұмыстар тізімі жүктеліп жатыр…', opening:'Жоба өңделіп жатыр…', retry:'Тізімді жаңарту',
    failed:'Деректер ашылмады. Сақтау орнын тексеріп, қайта көр.',
    broken:'Бұл жұмыс ашылмады. Деректер өзгерген жоқ.',
    privacy:'Жобалар қайда сақталады? Оларды кім көре алады?',
    // kk_review_pending
    remove:'Жою', trash:'Себет', move:'Себетке салу', cancel:'Бас тарту', restore:'Қалпына келтіру',
    ask:'Себетке саласың ба?', undo:'Осы құрылғыда жобаны және оның нұсқаларын қалпына келтіре аласың. Көшірмелер мен отбасына көрсеткен суреттер жойылмайды.',
    history:'Нұсқалар', hint:'Бұрынғы нұсқаны таңда. Ол түпнұсқаны өзгертпей, бөлек көшірме болып сақталады.',
    detail:'Жобалар тек осы құрылғыда сақталады. Бұлтта көшірмесі жоқ. Деректерді өшірмес бұрын маңызды жобаларды редактордан жүктеп ал. Қонақ профилі құпиясөзбен қорғалмаған. Отбасылық кодпен тек өзің таңдаған сурет ашылады. Шағын суретте «Менің жолыма» қосқан кездегі жоба көрінеді.'
  }
}

/** What is different for a signed-in person. */
const kept = {
  ru:{deck:'Работы сохраняются на этом устройстве и в аккаунте.',undo:'Проект можно вернуть из корзины. Копии и семейные снимки не удаляются.',
    detail:'Проекты сохраняются на этом устройстве и в аккаунте. Их видишь только ты: учителю они не открываются. Если изменить один проект на двух устройствах, останутся обе версии. Прежние версии каждое устройство хранит само. Все проекты сразу можно скачать на странице аккаунта. Семейный код открывает только выбранный снимок.'},
  kk:{deck:'Жұмыстар осы құрылғыда және аккаунтта сақталады.',undo:'Жобаны себеттен қайтаруға болады. Көшірмелер мен отбасына көрсеткен суреттер жойылмайды.',
    detail:'Жобалар осы құрылғыда және аккаунтта сақталады. Оларды тек өзің көресің: мұғалімге ашылмайды. Бір жобаны екі құрылғыда өзгертсең, екі нұсқасы да қалады. Бұрынғы нұсқаларды әр құрылғы өзі сақтайды. Барлық жобаны аккаунт бетінен бірден жүктеп алуға болады. Отбасылық кодпен тек таңдалған сурет ашылады.'}
} as const

// Primer React ActionList.Item (MIT, github.com/primer/react/tree/main/packages/react/src/ActionList):
// leading visual, labelled item + description, separate trailing action. Native list,
// not a menu or listbox: open and copy have independent keyboard and touch targets.
export function V1Projects<K extends string>({
  lang, mode='compare', entries, pins, activeSlot, busy, blocked, failed, tools,
  onOpen, onCreate, onDuplicate, onHistory, onImport, onPaste, onRetry, onMove, trashed=[], children, orientation, creation
}:Props<K>) {
  const {user} = useSchool()
  const t = user?{...words[lang],...kept[lang]}:words[lang]
  const base = useId()
  const field = useRef<HTMLInputElement>(null)
  const createHeading = useRef<HTMLHeadingElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [confirm,setConfirm] = useState<{entry:ShelfEntry;label:string}|null>(null)
  const [query,setQuery] = useState('')
  const [pinned,setPinned] = useState(false)
  const [page,setPage] = useState(0)
  const [order,setOrder] = useState<ProjectOrder>('active')
  const [past,setPast] = useState<{slot:string;head:number;lang:Lang;items?:Version[]}|null>(null)
  const request = useRef(0)
  async function toggle(slot:string,head:number,hide:boolean){
    const n = ++request.current
    if(hide){setPast(null);return}
    setPast({slot,head,lang})
    let items:Version[]
    try{items=await onHistory(slot,head)}catch{items=[]}
    if(n===request.current)setPast({slot,head,lang,items})
  }
  const rows = useMemo(()=>projectRows(entries??[],pins),[entries,pins])
  const bySlot = useMemo(()=>new Map(entries?.map(entry=>[entry.slot,entry])),[entries])
  const matches = useMemo(()=>matchingProjects(rows,lang,query,pinned,order,activeSlot),[rows,lang,query,pinned,order,activeSlot])
  // Filter the whole validated shelf; mount only one results page. Backing IDB
  // semantics and addresses stay unchanged, independent of rendering budget.
  const pageSize=40, pages=Math.max(1,Math.ceil(matches.length/pageSize))
  const currentPage=Math.min(page,pages-1), from=currentPage*pageSize
  const visible=matches.slice(from,from+pageSize)
  const pinCount = rows.filter(row=>row.pin!==undefined).length
  const disabled = busy || blocked || !entries
  const create = <section className="vp-tools" aria-labelledby="shelf-create">
    <h2 id="shelf-create" tabIndex={-1} ref={createHeading}>{t.create}</h2>
    <div className="vp-launch">
      {creation}
      {tools.map(({id,label})=><button key={id} type="button" data-new-work={id}
        disabled={disabled} onClick={()=>onCreate(id)}><span aria-hidden="true">+</span>{label}</button>)}
    </div>
    <details className="vp-detail vp-import-tools"><summary>{lang==='ru'?'Открыть файл или вставить JSON':'Файл ашу немесе JSON кірістіру'}</summary>
     <div className="vp-launch">
      <button type="button" data-shelf-import disabled={disabled} onClick={onImport}>{t.bring}</button>
      {onPaste&&<button type="button" data-shelf-paste disabled={disabled} onClick={onPaste}>{lang==='ru'?'Вставить JSON':'JSON мәтінін кірістіру'}</button>}
     </div>
    </details>
  </section>

  return <section className="vp-space vp-shelf" aria-labelledby="my-projects" aria-busy={busy}>
    <header className="vp-mast vp-file-mast">
      <div><h1 id="my-projects">{t.title}</h1><p>{t.deck}</p></div>
      {rows.length>0 && <button type="button" className="v1-btn" data-projects-to-create
        onClick={()=>createHeading.current?.focus()}>{t.create}</button>}
    </header>
    {children}
    {failed && <p role="alert">{t.failed} <button type="button" className="v1-btn" disabled={busy} onClick={onRetry}>{t.retry}</button></p>}
    {busy && <p role="status">{t.opening}</p>}
    {!entries && !failed && !busy && <p role="status">{t.reading}</p>}
    <div className="vp-desk" data-empty={rows.length===0||undefined}>
      {rows.length===0 && create}
      <section className="vp-files" aria-labelledby="shelf-open">
        <h2 id="shelf-open">{t.saved}</h2>
        {mode==='guided' && rows.length>0 && <p>{t.guided}</p>}
        {rows.length>0 && <>
          <div className="vp-filters">
            <input ref={field} type="search" maxLength={140} autoComplete="off" spellCheck={false}
              value={query} data-v1-project-search="" aria-label={t.search} placeholder={t.search}
              onChange={event=>{setQuery(event.currentTarget.value);setPage(0)}} />
            <select value={order} data-v1-project-sort="" aria-label={t.sort}
              onChange={event=>{setOrder(event.currentTarget.value as ProjectOrder);setPage(0)}}>
              <option value="active">{t.active}</option>
              <option value="asc">{t.asc}</option>
              <option value="desc">{t.desc}</option>
            </select>
          </div>
          <div className="vp-switch">
            <button type="button" aria-pressed={!pinned} onClick={()=>{setPinned(false);setPage(0)}}>{t.all} <span>{rows.length}</span></button>
            <button type="button" data-v1-project-pinned="" aria-pressed={pinned} onClick={()=>{setPinned(true);setPage(0)}}>{t.pinned} <span>{pinCount}</span></button>
            <span className="visually-hidden" role="status">{t.found}: {matches.length}</span>
          </div>
          {matches.length===0 ?
            <div className="vp-empty">
              <p>{pinned && !pinCount ? t.noPins : t.miss}</p>
              <button type="button" className="v1-btn" onClick={()=>{setQuery('');setPinned(false);setPage(0);field.current?.focus()}}>{t.reset}</button>
            </div> :
            <><ul className="vp-list" aria-labelledby="shelf-open">
              {visible.map(({slot,label,pin,revision},i)=>{
                const entry = bySlot.get(slot)
                const current = slot===activeSlot
                const expanded = past?.slot===slot&&past.head===revision&&past.lang===lang
                const meta = [current && t.current, pin!==undefined && t.pinned,
                  mode==='studio' && revision!==null && t.version+' '+revision].filter(Boolean).join(' · ')
                const id = base+'-entry-'+(from+i)
                return <li key={slot} data-current={current || undefined}>
                  <button type="button" className="vp-open" data-project-slot={slot}
                    aria-labelledby={id+'-action '+id} aria-describedby={meta?id+'-info':undefined}
                    disabled={disabled} onClick={()=>onOpen(slot)}>
                    {pin!==undefined && <V1Thumb slot={slot} lang={lang}/>}
                    <span className="vp-name">
                      <strong id={id}><bdi>{label}</bdi></strong>
                      {meta && <small id={id+'-info'}>{meta}</small>}
                    </span>
                    <span className="vp-go" id={id+'-action'}>{t.open}</span>
                  </button>
                  <div className="vp-actions">
                    <button type="button" className="vp-copy" data-duplicate-project={slot}
                      aria-label={t.copy+': '+label} disabled={disabled} onClick={()=>onDuplicate(slot)}>
                      <span className="vp-copy-full">{t.copy}</span><span className="vp-copy-short">{t.shortCopy}</span>
                    </button>
                    {revision!==null&&revision>1&&<button type="button" className="vp-copy" data-history={slot}
                      aria-label={t.history+': '+label} aria-expanded={expanded} disabled={disabled}
                      onClick={()=>void toggle(slot,revision,expanded)}>{t.history}</button>}
                    {onMove&&entry?.stamp&&revision!==null&&<button type="button" className="vp-copy vp-delete"
                      data-trash-project={slot} aria-label={t.remove+': '+label} disabled={disabled}
                      onClick={()=>{setConfirm({entry,label});dialog.current?.showModal()}}>{t.remove}</button>}
                  </div>
                  {expanded&&<div className="vp-history">
                    {!past.items?<p role="status">{t.reading}</p>:past.items.length===0?<p role="alert">{t.failed}</p>:<>
                      <p>{t.hint}</p>
                      {past.items.map(v=><button key={v.revision} type="button" data-copy-version={v.revision}
                        disabled={disabled} onClick={()=>onDuplicate(slot,v.revision)}>
                        {v.surface&&<VersionPreview surface={v.surface}/>}
                        <strong>{t.version} {v.revision} · <bdi>{v.title}</bdi></strong>
                        {v.detail&&<small>{v.detail}</small>}
                        <span>{t.copy}</span>
                      </button>)}
                    </>}
                  </div>}
                </li>
              })}
            </ul>
            {pages>1&&<nav className="vp-pagination" aria-label={lang==='ru'?'Страницы проектов':'Жоба беттері'}>
              <button type="button" className="v1-btn" data-project-page="prev" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>{lang==='ru'?'Назад':'Артқа'}</button>
              <span role="status" aria-live="polite" data-project-range>{from+1}–{Math.min(from+pageSize,matches.length)} / {matches.length}</span>
              <button type="button" className="v1-btn" data-project-page="next" disabled={currentPage===pages-1} onClick={()=>setPage(currentPage+1)}>{lang==='ru'?'Далее':'Келесі'}</button>
            </nav>}</>}
        </>}
        {entries?.length===0 && trashed.length===0 && !busy && !failed && <p className="vp-empty vp-first"><Bars pose="point" size={112}/><span>{t.empty}</span></p>}
        {entries?.map((entry,i)=>entry.title===null && <p key={entry.slot} className="vp-warning">#{i+1} · {t.broken}</p>)}
        {onMove&&trashed.length>0&&<details className="vp-detail" data-local-trash="">
          <summary>{t.trash} · {trashed.length}</summary>
          <ul className="vp-list">{trashed.map((entry,i)=><li key={entry.slot}>
            {entry.title&&entry.stamp?<><span className="vp-name"><strong><bdi>{entry.title}</bdi></strong>
              <small>#{i+1} · {t.version} {entry.revision}</small></span>
              <button type="button" className="vp-go" data-restore-project={entry.slot} disabled={disabled}
                aria-label={t.restore+': '+entry.title+' · #'+(i+1)} onClick={()=>void onMove(entry,false)}>{t.restore}</button>
            </>:<p className="vp-warning">{t.broken}</p>}
          </li>)}</ul>
        </details>}
      </section>
      {rows.length>0 && create}
    </div>
    {entries?.length===0&&trashed.length===0&&!busy&&!failed&&orientation}
    <details className="vp-detail"><summary>{t.privacy}</summary><p>{t.detail}</p></details>
    {onMove&&<dialog className="modal vp-confirm" ref={dialog} aria-labelledby={base+'-confirm'}
      onClose={()=>{if(!dialog.current?.open)setConfirm(null)}}>
      <h2 id={base+'-confirm'}>{t.ask}</h2>
      {confirm&&<p><strong><bdi>{confirm.label}</bdi></strong> · {t.version} {confirm.entry.revision}</p>}
      <p>{t.undo}</p>
      <div>
        <button type="button" autoFocus data-trash-cancel="" onClick={()=>dialog.current?.close()}>{t.cancel}</button>
        <button type="button" data-trash-confirm="" disabled={disabled||!confirm} onClick={()=>{
          if(!confirm)return
          dialog.current?.close()
          void onMove(confirm.entry,true)
        }}>{t.move}</button>
      </div>
    </dialog>}
  </section>
}
