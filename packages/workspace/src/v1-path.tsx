import {useRef,useState,type ReactNode} from 'react';
import type {ShelfEntry} from '@bagyt/project-store';
import {V1Thumb} from './v1-thumb';
import {projectRows} from './v1-projects-model';
import './v1-projects.css';

import {useLocalDraft} from './local-draft'
import {isPathNote,pathNote,readPath,type PathEntry,type PathNote,type PathState} from './v1-path-model'
import {PathReflection} from './v1-path-reflection'
export {readPath,writePath,changePathNote,changePathEntry,observePath,type PathState} from './v1-path-model'

type Lang='ru'|'kk';
// kk_review_pending
const words = {
  ru:{
    title:'Мой путь', mark:'Личная тетрадь', write:'Сделать запись', body:'Только то, что ты выбрал. Здесь нет оценок или истории действий.',
    work:'Мои открытия', none:'Открой любимую работу и добавь её в «Мой путь». Потом сможешь вернуться к ней отсюда.',
    held:'На снимке видно, как выглядела работа, когда ты её добавил. Откроется сам проект.',
    note:'Моя заметка', apply:'Сохранить заметку', saved:'Заметка сохранена.',
    failed:'Заметка не сохранена. Текст остался в поле.',
    changed:'Сохранённая заметка изменилась. Её не заменили. Скопируй нужный текст из черновика перед его удалением.',
    compareSaved:'Показать сохранённую заметку', empty:'Заметка пуста.', discard:'Удалить черновик',
    draftPrivacy:'Черновики хранятся только в этом профиле устройства. Их нет в аккаунте или семейном снимке.',
    projects:'Все проекты', family:'Открыть снимок по коду',
    familyTitle:'Для семьи', privacy:'Выбери снимок в редакторе и покажи код близким. Он действует здесь, на этом устройстве. Заметка в снимок не входит.',
    unreadable:'Личный путь недоступен. Записи не изменены.', loading:'Открываю работы…',
    missing:'Некоторые работы не удалось открыть. Выбор сохранён.',
    export:'Скачать мой путь', exportHint:'В файл попадут только сохранённые здесь записи и названия закреплённых доступных работ.',
    guided:'Что тебя удивило? Кому хочется об этом рассказать?',
    compare:'Что получилось не так, как ты ожидал? Что ещё можно попробовать без экрана?',
    studio:'Какая идея изменилась по ходу работы? Как проверишь её за пределами мастерской?'
  },
  kk:{
    title:'Менің жолым', mark:'Жеке дәптер', write:'Ойды жазу', body:'Мұнда өзің таңдаған дүниелер ғана бар. Баға да, әрекеттер тарихы да жоқ.',
    work:'Менің жаңалықтарым', none:'Ұнаған жұмысыңды ашып, «Менің жолыма» қос. Кейін оны осы жерден жалғастыра аласың.',
    held:'Суретте жұмысты қосқан кездегі нұсқасы көрінеді. Бассаң, жобаның өзі ашылады.',
    note:'Менің жазбам', apply:'Жазбаны сақтау', saved:'Жазба сақталды.',
    failed:'Жазба сақталмады. Мәтін осы жерде қалды.',
    changed:'Сақталған жазба өзгерген. Оның үстінен жазылған жоқ. Нобайды өшірмес бұрын одан қажет мәтінді көшіріп ал.',
    compareSaved:'Сақталған жазбаны көрсету', empty:'Жазба бос.', discard:'Нобайды өшіру',
    draftPrivacy:'Нобайлар тек осы құрылғыдағы профильде сақталады. Олар аккаунтқа да, отбасылық суретке де қосылмайды.',
    projects:'Барлық жобалар', family:'Суретті кодпен ашу',
    familyTitle:'Отбасыма', privacy:'Редактордан суретті таңдап, кодты жақындарыңа көрсет. Код тек осы құрылғыда жұмыс істейді. Жазбаң суретке кірмейді.',
    unreadable:'Жеке жол ашылмады. Жазбалар өзгертілген жоқ.', loading:'Жұмыстар ашылып жатыр…',
    missing:'Кейбір жұмыстар ашылмады. Таңдауың сақталды.',
    export:'Менің жолымды жүктеп алу', exportHint:'Файлға осы жерде сақталған жазбалар мен қолжетімді бекітілген жұмыстарыңның атауы ғана кіреді.',
    guided:'Сені не таңғалдырды? Ол туралы кімге айтқың келеді?',
    compare:'Қандай нәтиже сен күткендей болмады? Экраннан тыс тағы не істеп көруге болады?',
    studio:'Жұмыс барысында қай ойың өзгерді? Оны шеберханадан тыс жерде қалай тексересің?'
  }
}
type Props = {
  lang:Lang
  mode?:'guided'|'compare'|'studio'
  state:PathState|null
  entries:readonly ShelfEntry[]|null
  failed?:boolean
  jump?:'question'|'interest'
  saveNote:(value:string,base:PathNote)=>boolean
  saveEntry:(base:PathEntry|null,value:PathEntry|null)=>boolean
  setDirty:(value:boolean)=>void
  open:(slot:string)=>void
  projects:()=>void
  family:()=>void
  orientation:ReactNode
}

export function V1Path({lang,mode='compare',state,entries,failed,jump,saveNote,saveEntry,setDirty,open,projects,family,orientation}:Props) {
  const t = words[lang]
  const noteField=useRef<HTMLTextAreaElement>(null), reflectionField=useRef<HTMLTextAreaElement>(null)
  const [entryDirty,setEntryDirty] = useState(false)
  const [newer,setNewer] = useState<PathNote|null>(null)
  const clean = state ? newer??pathNote(state) : null
  const journal = useLocalDraft('my-path','path-note',clean,isPathNote)
  const note = journal.draft?.value.text??clean?.text??''
  const conflict = journal.conflict || journal.draft?.value.revision!==journal.draft?.base.revision
  const [status,setStatus] = useState<''|'saved'|'failed'|'changed'>('')
  if (!state||!clean) return <section className="vp-space"><h1>{t.title}</h1><p role="alert">{t.unreadable}</p></section>

  const shown = projectRows(entries??[],state.pins).filter(row=>row.pin!==undefined)
    .sort((a,b)=>Number(b.pin)-Number(a.pin))
  const reflections=state.journal??[]
  function exportPath(){
    if(!state)return
    const titles=new Map(shown.map(row=>[row.slot,row.label]))
    const record={format:'bagyt-my-path',version:1,note:state.note,works:shown.map(row=>row.label),
      records:reflections.map(({kind,text,work})=>({kind,text,...(work&&titles.has(work)?{work:titles.get(work)}:{})}))}
    const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json'}))
    const link=document.createElement('a');link.href=url;link.download='bagyt-my-path.json'
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  function focusField(field:HTMLTextAreaElement|null){
    field?.focus({preventScroll:true})
    field?.scrollIntoView({block:'center',behavior:'instant'})
  }
  return <section className="vp-space vp-path" data-v1-path="" aria-labelledby="v1-path-title">
    <header className="vp-mast vp-path-mast">
      <p className="vp-path-mark">{t.mark}</p>
      <h1 id="v1-path-title">{t.title}</h1>
      <div className="vp-path-shortcuts">
        <button type="button" className="v1-btn v1-primary" data-path-jump="reflection"
          onClick={()=>focusField(reflectionField.current)}>{t.write}</button>
        <button type="button" className="v1-btn" data-path-jump="note"
          onClick={()=>focusField(noteField.current)}>{t.note}</button>
      </div>
      <p>{t.body}</p>
    </header>
    <div className="vp-journal">
      <section aria-labelledby="v1-path-portfolio">
        <div className="vp-heading">
          <h2 id="v1-path-portfolio">{t.work}</h2>
          <button className="vp-go" type="button" onClick={projects}>{t.projects} <span aria-hidden="true">→</span></button>
        </div>
        {shown.length>0 && <>
          <ul className="vp-pins">
            {shown.map(({slot,label})=><li key={slot}>
              <button type="button" data-v1-path-project={slot} onClick={()=>open(slot)}>
                <V1Thumb slot={slot} lang={lang}/><strong><bdi>{label}</bdi></strong>
              </button>
            </li>)}
          </ul>
          <p className="vp-caption">{t.held}</p>
        </>}
        {state.pins.length===0 ? <><p className="vp-empty">{t.none}</p>{!failed&&orientation}</>
          :failed || (entries && shown.length<state.pins.length) ? <p role="alert">{t.missing}</p>
          :!entries && <p role="status">{t.loading}</p>}
        <PathReflection textControl={reflectionField} lang={lang} rows={reflections} jump={jump} works={shown} open={open} update={saveEntry}
          setDirty={value=>{setEntryDirty(value);setDirty(value||!!journal.draft)}}/>
      </section>
      <div className="vp-paper">
        {journal.notice(lang,()=>{setDirty(true);setStatus('')})}
        <form onSubmit={event=>{
          event.preventDefault()
          if (!journal.draft||conflict||note===clean.text) return
          const base=journal.draft.base
          const stored=readPath()
          if (!stored) {setStatus('failed');return}
          if (stored.note!==base.text||(stored.noteRevision??0)!==base.revision) {
            setNewer(pathNote(stored));setStatus('changed');return
          }
          const saved=journal.submit(ack=>{
            if (!saveNote(note,base)) return false
            ack()
            return true
          })
          setStatus(saved?'saved':'failed')
          if (saved) {setDirty(entryDirty);setNewer(null)}
        }}>
          <div className="vp-heading">
            <label htmlFor="v1-path-note">{t.note}</label>
          </div>
          <p id="vp-prompt">{t[mode]}</p>
          <textarea id="v1-path-note" ref={noteField} value={note} readOnly={journal.pending} maxLength={800} rows={5}
            aria-describedby="vp-prompt" autoComplete="off" spellCheck={false}
            onChange={event=>{
              setDirty(journal.edit({text:event.currentTarget.value,revision:journal.draft?.base.revision??clean.revision})||entryDirty)
              setStatus('')
            }}/>
          <div className="vp-heading">
            <button className="v1-btn v1-primary" data-path-save disabled={journal.pending||conflict||!journal.draft||note===clean.text} type="submit">{t.apply}</button>
            <small>{note.length} / 800</small>
          </div>
          {conflict ? <>
            <p role="alert" data-path-conflict>{t.changed}</p>
            <details><summary>{t.compareSaved}</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{clean.text||t.empty}</p></details>
          </> : status && <p role={status==='saved'?'status':'alert'}>{t[status]}</p>}
        </form>
        {journal.draft && <div className="vp-caption" data-i18n-status={lang==='kk'?'kk_review_pending':undefined}>
          <p>{t.draftPrivacy}</p>
          <button type="button" className="v1-btn" data-path-discard onClick={()=>{
            if(journal.discard()){setStatus('');setDirty(entryDirty)}
          }}>{t.discard}</button>
        </div>}
        <section className="vp-local-backup"><p id="vp-path-export">{t.exportHint}</p>
          <button type="button" className="v1-btn" data-path-export aria-describedby="vp-path-export"
            disabled={!state.note&&!reflections.length&&!shown.length} onClick={exportPath}>{t.export}</button>
        </section>
        <section className="vp-local-family" aria-labelledby="vp-family">
          <h2 id="vp-family">{t.familyTitle}</h2>
          <p>{t.privacy}</p><button className="v1-btn" type="button" onClick={family}>{t.family}</button>
        </section>
      </div>
    </div>
  </section>
}
