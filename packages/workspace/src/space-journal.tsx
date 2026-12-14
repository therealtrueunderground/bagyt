import {useMemo,useState} from 'react'
import {analyze} from './space-engineering'
import {DT} from './space-physics'
import {addJournalEntry,journalText,JOURNAL_LIMIT,JOURNAL_TEXT_LIMIT,type JournalEntry,type SpaceProject} from './space-project'
import './space-journal.css'

const copy={
  ru:{
    title:'Журнал наблюдений',entries:'Мои записи',add:'Новая запись',entry:'Запись',empty:'Что хочется проверить?',
    intro:'Начни с догадки, даже если аппарат ещё не собран. После полёта вернись сюда и сопоставь догадку с показаниями приборов.',
    basic:'Как изменится полёт, если поменять одну деталь?',
    study:'Выбери одно изменение. Что оставишь одинаковым в двух опытах? Сравни показания в один и тот же момент.',
    expert:'Что опровергло бы твою гипотезу? Укажи величину, единицы и условия сравнения. Чем учебная модель отличается от настоящего полёта?',
    limit:'Журнал заполнен. Чтобы добавить запись, освободи место. Существующие записи можно редактировать.',
    save:'Чтобы оставить запись в проекте, нажми «Сохранить». Она войдёт и в экспортируемый файл.',
    invalid:'Текст не изменён. Используй обычные символы и переносы строк.',
    prediction:'Что я ожидаю и почему?',observation:'Что показал опыт?',question:'Какой вопрос я проверю дальше?',
    idea:'Моя догадка',measure:'Число, единицы и что меня удивило',next:'Что я изменю или измерю в следующий раз?',
    attempt:'Связать с опытом',none:'Весь проект',missing:'Опыт недоступен',kept:'Связанный опыт не найден. Текст остался. При желании выбери другой опыт.',
    open:'Открыть анализ',flight:'К полёту',builder:'К конструктору',attempts:'История опытов',designs:'Версии аппарата',
    current:'Текущий полёт',manual:'Опыт',repeat:'Повтор',parts:'Деталей',time:'с',mass:'кг',height:'м',
    original:'При старте',forecast:'Прогноз высоты',notes:'Заметка из анализа',noAttempt:'Здесь появятся записи полётов. Начни с конструктора.',
    noDesign:'В конструкторе можно сохранить вариант аппарата и дать ему имя.',
    remove:'Удалить запись',confirm:'Удалить только эту запись? Сам опыт останется.',yes:'Да, удалить',cancel:'Отмена',
  },
  kk:{
    title:'Бақылау журналы',entries:'Жазбаларым',add:'Жаңа жазба',entry:'Жазба',empty:'Нені тексергің келеді?',
    intro:'Аппаратты әлі құрастырмасаң да, болжамыңды жаз. Ұшудан кейін осында оралып, оны аспаптардың көрсеткіштерімен салыстыр.',
    basic:'Бір бөлшекті өзгертсең, ұшу қалай өзгереді?',
    study:'Бір нәрсені өзгерт. Екі тәжірибеде нені бірдей қалдырасың? Көрсеткіштерді бірдей уақыт мезетінде салыстыр.',
    expert:'Қандай нәтиже болжамыңды теріске шығарар еді? Шаманы, бірліктерді және салыстыру шарттарын көрсет. Оқу үлгісі нақты ұшудан несімен ерекшеленеді?',
    limit:'Журнал толы. Жазба қосу үшін орын босат. Бұрынғы жазбаларды өңдей аласың.',
    save:'Жазбаны жобада қалдыру үшін «Сақтау» түймесін бас. Ол экспортталатын файлға да кіреді.',
    invalid:'Мәтін өзгерген жоқ. Кәдімгі таңбаларды қолданып, қажет болса жаңа жолдан баста.',
    prediction:'Нені күтемін және неліктен?',observation:'Тәжірибе нені көрсетті?',question:'Енді қандай сұрақты зерттеймін?',
    idea:'Менің болжамым',measure:'Сан, өлшем бірлігі және мені таңғалдырған жайт',next:'Келесіде нені өзгертемін немесе өлшеймін?',
    attempt:'Тәжірибемен байланыстыру',none:'Бүкіл жоба',missing:'Тәжірибе қолжетімсіз',kept:'Байланыстырылған тәжірибе табылмады. Мәтін сақталды. Қаласаң, басқа тәжірибені таңда.',
    open:'Талдауды ашу',flight:'Ұшуға өту',builder:'Құрастырғышқа өту',attempts:'Тәжірибелер тарихы',designs:'Аппарат нұсқалары',
    current:'Қазіргі ұшу',manual:'Тәжірибе',repeat:'Қайталау',parts:'Бөлшек саны',time:'с',mass:'кг',height:'м',
    original:'Ұшу басталғанда',forecast:'Биіктік болжамы',notes:'Талдаудағы жазба',noAttempt:'Мұнда ұшу жазбалары пайда болады. Құрастырғыштан баста.',
    noDesign:'Құрастырғышта аппараттың нұсқасына атау беріп, оны сақтай аласың.',
    remove:'Жазбаны жою',confirm:'Тек осы жазбаны жою керек пе? Тәжірибе орнында қалады.',yes:'Иә, жою',cancel:'Бас тарту',
  },
} as const
type Props={
  lang:keyof typeof copy;depth?:'basic'|'study'|'expert';project:SpaceProject
  journal:JournalEntry[];onChange:(next:JournalEntry[])=>void;onBuild:()=>void;onFlight:()=>void;onAnalysis:(id:string)=>void
}
const fields=[['prediction','idea'],['observation','measure'],['question','next']] as const

export function SpaceJournal({lang,depth='study',project,journal:entries,onChange,onBuild,onFlight,onAnalysis}:Props){
  const t=copy[lang],fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:2})
  const {attempts,current,designs}=project
  const [selected,select]=useState<string>()
  const [confirm,prompt]=useState(false)
  const [invalid,warn]=useState(false)
  const entry=entries.find(e=>e.id===selected)??entries.at(-1)
  const flights=current?[...attempts,current]:attempts
  const linked=flights.find(a=>a.id===entry?.attemptId)
  const missing=!!entry?.attemptId&&!linked
  const masses=useMemo(()=>designs.map(d=>analyze(d.design).mass),[designs])
  const caption=(a:typeof attempts[number],i:number)=>
    (a===current?t.current:(a.source?t.repeat:t.manual)+' #'+(i+1))+' · '+fmt.format(a.ticks*DT)+' '+t.time

  function choose(id?:string){select(id);prompt(false);warn(false)}
  function add(){
    const next=addJournalEntry(entries,project)
    if(next===entries)return
    onChange(next);choose(next.at(-1)?.id)
  }
  function change(patch:Partial<Omit<JournalEntry,'id'>>){
    if(!entry)return
    const next={...entry,...patch}
    if(!fields.every(([key])=>journalText(next[key]))){warn(true);return}
    warn(false);prompt(false)
    onChange(entries.map(e=>e===entry?next:e))
  }
  function remove(){
    if(!entry||!confirm)return
    onChange(entries.filter(e=>e!==entry))
    choose()
  }

  return <section className="sj" data-space-journal aria-label={t.title}>
    <div className="sj-head">
      <h2>{t.title} <small>{entries.length}/{JOURNAL_LIMIT}</small></h2>
      <button type="button" data-journal-add disabled={entries.length>=JOURNAL_LIMIT} onClick={add}>+ {t.add}</button>
    </div>
    {entries.length>=JOURNAL_LIMIT&&<p role="status">{t.limit}</p>}
    <div className="sj-grid">
      <aside>
        {!!entries.length&&<div className="sj-list" role="group" aria-label={t.entries}>
          {entries.map((e,i)=><button type="button" key={e.id} data-journal-entry={e.id} aria-pressed={e===entry} onClick={()=>choose(e.id)}>
            <small>{t.entry} {i+1}</small>
            <bdi>{e.prediction.trim()||e.observation.trim()||e.question.trim()||t.empty}</bdi>
          </button>)}
        </div>}
        <details data-journal-history>
          <summary>{t.attempts} · {flights.length}</summary>
          {!flights.length&&<p>{t.noAttempt}</p>}
          {flights.map((a,i)=><div key={a.id} className="sj-row">
            <span>{caption(a,i)}<small>{t.parts}: {a.design.parts.length}</small></span>
            <button type="button" onClick={()=>a===current?onFlight():onAnalysis(a.id)}>{a===current?t.flight:t.open}</button>
          </div>)}
        </details>
        <details data-journal-versions>
          <summary>{t.designs} · {designs.length}</summary>
          {!designs.length&&<p>{t.noDesign}</p>}
          {designs.map((d,i)=><div className="sj-row" key={i}>
            <span><bdi>{d.name}</bdi><small>{t.parts}: {d.design.parts.length} · {fmt.format(masses[i]!)} {t.mass}</small></span>
          </div>)}
          <button type="button" onClick={onBuild}>{t.builder}</button>
        </details>
      </aside>
      {entry?<div className="sj-paper" key={entry.id}>
        <div className="sj-link">
          <label>{t.attempt}
            <select data-journal-attempt value={entry.attemptId??''} onChange={e=>change({attemptId:e.target.value||null})}>
              <option value="">{t.none}</option>
              {missing&&<option disabled value={entry.attemptId!}>{t.missing}</option>}
              {flights.map((a,i)=><option key={a.id} value={a.id}>{caption(a,i)}</option>)}
            </select>
          </label>
          {linked&&<button type="button" data-journal-open onClick={()=>linked===current?onFlight():onAnalysis(linked.id)}>
            {linked===current?t.flight:t.open}
          </button>}
        </div>
        {missing&&<p role="status" data-journal-missing>{t.kept}</p>}
        {linked&&(linked.hypothesis||linked.forecast!==null||linked.notes)&&<details>
          <summary>{t.original}{linked.notes?' · '+t.notes:''}</summary>
          {linked.forecast!==null&&<p>{t.forecast}: {fmt.format(linked.forecast)} {t.height}</p>}
          {linked.hypothesis&&<p><bdi>{linked.hypothesis}</bdi></p>}
          {linked.notes&&<p>{t.notes}: <bdi>{linked.notes}</bdi></p>}
        </details>}
        <p className="sj-hint">{t[depth]}</p>
        {fields.map(([key,hint])=><label key={key}>
          <span>{t[key]} <small>{entry[key].length}/{JOURNAL_TEXT_LIMIT}</small></span>
          <textarea {...{['data-journal-'+key]:''}} dir="auto" value={entry[key]} rows={key==='observation'?3:2}
            maxLength={JOURNAL_TEXT_LIMIT} placeholder={t[hint]} onChange={e=>change({[key]:e.target.value})}/>
        </label>)}
        {invalid&&<p role="alert">{t.invalid}</p>}
        <p>{t.save}</p>
        {confirm?<div className="sj-actions" role="group" aria-label={t.confirm}>
          <b>{t.confirm}</b>
          <button type="button" data-journal-cancel onClick={()=>prompt(false)}>{t.cancel}</button>
          <button type="button" data-journal-confirm onClick={remove}>{t.yes}</button>
        </div>:<div className="sj-actions">
          <button type="button" onClick={onBuild}>{t.builder}</button>
          <button type="button" data-journal-delete onClick={()=>prompt(true)}>{t.remove}</button>
        </div>}
      </div>:<div className="sj-paper">
        <h3>{t.empty}</h3>
        <p>{t.intro}</p>
        <p className="sj-hint">{t[depth]}</p>
        <div><button type="button" onClick={onBuild}>{t.builder}</button></div>
      </div>}
    </div>
  </section>
}
