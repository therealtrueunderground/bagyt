import {labCareerFor,labCareers,labPlaces} from './knowledge-lab-careers-data'
import {LabCareerMap,LabCareerWork} from './knowledge-lab-careers'
import {careerFor} from './knowledge-careers-data'
import {CareerPractice} from './knowledge-careers'
import {inquiryFor} from './knowledge-inquiries-data'
import {KnowledgeInquiry} from './knowledge-inquiries'
import {useRef,useState} from 'react'
import {v1Node} from '@bagyt/journeys'
import {getStudyPath,type StudyLang,type StudyStep,type StudyTarget} from './knowledge-core'
import {knowledgeNode,knowledgeNeighbors,knowledgeNodes,type KnowledgeNode,type KnowledgeKind,type KnowledgeArea} from './knowledge-network'
import type {ActivityId} from './knowledge-network'
import './knowledge-path.css'

const labels={
 ru:{index:'Направления',overline:'АТЛАС ЗНАНИЙ',indexTitle:'От вопроса к своей работе',intro:'Выбери вопрос, с которым хочется разобраться. Посмотри явление, проверь объяснение и примени его в собственном проекте.',
  group:{nature:'Естественные науки',technology:'Математика и технологии',culture:'Культура и творчество'},
  stage:{observe:'Наблюдение',theory:'Теория',work:'Своя работа',review:'Профессия'},
  start:'Открыть направление',stageAction:{observe:'Смотреть и сравнить',theory:'К уроку',work:'Начать работу',review:'О профессии'},
  probe:'На что обратить внимание',concept:'Понятие в Атласе',related:'Продолжить исследование',stay:'К маршруту исследования',
  homeTitle:'Разобраться в теме',homeBody:'Возьми один вопрос и пройди путь от первого наблюдения до собственной работы.'},
 kk:{index:'Бағыттар',overline:'БІЛІМ АТЛАСЫ',indexTitle:'Сұрақтан өз жұмысыңа дейін',intro:'Зерттегің келген сұрақты таңда. Құбылысты бақыла, түсіндірмені тексер және оны өз жобаңа қолдан.',
  group:{nature:'Жаратылыстану',technology:'Математика және технология',culture:'Мәдениет және шығармашылық'},
  stage:{observe:'Бақылау',theory:'Теория',work:'Өз жұмысың',review:'Мамандық'},
  start:'Бағытты ашу',stageAction:{observe:'Қарау және салыстыру',theory:'Сабаққа өту',work:'Жұмысты бастау',review:'Мамандық туралы'},
  probe:'Неге назар аудару керек',concept:'Атластағы ұғым',related:'Зерттеуді жалғастыру',stay:'Зерттеу бағытына оралу',
  homeTitle:'Тақырыпты зерделеу',homeBody:'Бір сұрақты таңдап, алғашқы бақылаудан өз жұмысыңа дейінгі жолдан өт.'}
} as const

const kindLabels:Record<KnowledgeKind,readonly [string,string]>={
 subject:['Предмет','Пән'],question:['Вопрос','Сұрақ'],phenomenon:['Явление','Құбылыс'],concept:['Понятие','Ұғым'],
 formula:['Формула','Формула'],profession:['Профессия','Мамандық'],skill:['Навык','Дағды'],lesson:['Урок','Сабақ'],
 book:['Книга','Кітап'],video:['Видео','Бейне'],'work-action':['Рабочее действие','Жұмыс әрекеті'],course:['Серия уроков','Сабақтар топтамасы'],experiment:['Эксперимент','Тәжірибе'],project:['Своя работа','Өз жұмысың'],
}
const areaLabels:Record<KnowledgeArea,readonly [string,string]>={
 nature:['Природа и космос','Табиғат және ғарыш'],technology:['Математика и инженерия','Математика және инженерия'],
 culture:['История и творчество','Тарих және шығармашылық'],society:['Общество и город','Қоғам және қала'],
}
const as=(lang:StudyLang,t:readonly [string,string])=>t[lang==='ru'?0:1]
const href=(id:string)=>'#knowledge/'+id
function nodeAction(n:KnowledgeNode,lang:StudyLang){
 const text=n.kind==='video'?['К учебному видео','Оқу бейнесіне өту']:n.kind==='book'?['Открыть читалку','Кітап оқуға өту']:
 n.kind==='experiment'?['Открыть рабочий инструмент','Жұмыс құралын ашу']:n.action?.kind==='lesson'?['Перейти к уроку','Сабаққа өту']:['Посмотреть в Атласе','Атластан қарау']
 return as(lang,[text[0]!,text[1]!])
}
function KnowledgeLinks({id,lang}:{id:string;lang:StudyLang}){
 const list=knowledgeNeighbors(id)
 if(!list.length)return null
 return <nav className="kp-related" data-related-to={id} aria-label={as(lang,['Смысловые связи','Тақырыптық байланыстар'])}>
  <h2>{as(lang,['Куда дальше','Әрі қарай'])}</h2><ul>{list.map(n=><li key={n.id}><a data-knowledge-link={n.id} href={href(n.id)}><span>{as(lang,kindLabels[n.kind])}</span><strong>{n.title[lang]}</strong></a></li>)}</ul>
 </nav>
}
function KnowledgeIndex({lang}:{lang:StudyLang}){
 const [query,Q]=useState(''),[area,A]=useState<KnowledgeArea|'all'>('all'),[browse,B]=useState(false),[roles,showRoles]=useState(false)
 const search=useRef<HTMLInputElement>(null)
 const topic=(n:KnowledgeNode)=>careerFor(n.id)?.field[lang]??inquiryFor(n.id)?.topic[lang]??as(lang,areaLabels[n.area])
 const terms=query.trim().toLocaleLowerCase(lang).split(/\s+/)
 const matches=(words:readonly string[])=>{
  const text=words.join(' ').toLocaleLowerCase(lang)
  return terms.every(term=>text.includes(term))
 }
 const items=knowledgeNodes.filter(n=>!labCareerFor(n.id)&&(area==='all'||n.area===area)&&
  (roles?n.kind==='profession':browse||query.trim()||n.kind==='project'||n.kind==='question')&&
  matches([n.title[lang],n.summary[lang],topic(n),as(lang,kindLabels[n.kind]),as(lang,areaLabels[n.area])]))
 const assignments=labCareers.filter(r=>(area==='all'||r.area===area)&&matches([r.title[lang],r.role[lang],r.summary[lang],labPlaces[r.place][lang],as(lang,areaLabels[r.area])]))
 const showAssignments=roles||Boolean(query.trim()&&assignments.length)
 const countLabel=roles?as(lang,['Профилей найдено','Табылған мамандық бейіндері']):showAssignments?
  as(lang,['Других материалов','Басқа материалдар']):as(lang,['Найдено','Табылды'])
 return <section className="kp-search-index" aria-labelledby="knowledge-title">
  <div className="kp-filters" role="search" aria-label={as(lang,['Картотека Атласа','Атлас каталогы'])}>
   <label className="kp-find-field"><span>{as(lang,['Поиск по знаниям','Білім бойынша іздеу'])}</span>
    <input ref={search} data-knowledge-search type="search" maxLength={80} value={query} onChange={e=>Q(e.target.value)} placeholder={as(lang,['Например: контраст или маршрут','Мысалы: контраст не маршрут'])}/>
   </label>
   <fieldset><legend>{as(lang,['Области','Бағыттар'])}</legend>
    <button type="button" data-knowledge-area="all" aria-pressed={area==='all'} onClick={()=>A('all')}>{as(lang,['Все','Барлығы'])}</button>
    {(Object.keys(areaLabels) as KnowledgeArea[]).map(v=><button type="button" key={v} data-knowledge-area={v} aria-pressed={area===v} onClick={()=>A(v)}>{as(lang,areaLabels[v])}</button>)}
   </fieldset>
   <button type="button" data-knowledge-professions aria-pressed={roles} onClick={()=>showRoles(!roles)}>{as(lang,['Только профессии','Тек мамандықтар'])}</button>
   {!roles&&<label><input type="checkbox" data-knowledge-browse checked={browse} onChange={e=>B(e.target.checked)}/> {as(lang,['Показывать также понятия, источники и формулы','Ұғымдар, дереккөздер мен формулаларды да көрсету'])}</label>}
  </div>
  {showAssignments&&<LabCareerMap items={assignments} lang={lang}/>}
  <p className="kp-count" role="status" data-knowledge-count>{countLabel}: {items.length}</p>
  {!items.length&&!(showAssignments&&assignments.length>0)&&<div className="kp-empty" data-knowledge-empty>
   <h2>{as(lang,['Ничего не найдено','Нәтиже табылмады'])}</h2>
   <p>{as(lang,['Попробуй другое слово или вернись ко всем направлениям.','Басқа сөзді жаз немесе барлық бағытқа орал.'])}</p>
   <button type="button" className="knowledge-button subtle" data-knowledge-reset onClick={()=>{Q('');A('all');B(false);showRoles(false);search.current?.focus()}}>{as(lang,['Сбросить поиск','Іздеуді тазалау'])}</button>
  </div>}
  <div className="knowledge-index">{items.map(n=><article key={n.id} className="knowledge-slice" data-knowledge-node={n.id} data-study-section={n.kind==='question'?n.id:undefined}>
   <span className="kp-index-badge">{as(lang,kindLabels[n.kind])}</span>
   <div><span className="knowledge-eyebrow">{topic(n)}</span>
    <h2><a data-study-path={n.id} href={href(n.id)}>{n.title[lang]}</a></h2><p>{n.summary[lang]}</p></div>
  </article>)}</div>
 </section>
}
type Open=(target:StudyTarget,origin?:string)=>void
function KnowledgeDetail({item,lang,onOpen,onNotebook}:{item:KnowledgeNode;lang:StudyLang;onOpen:Open;onNotebook?:NotebookOpen}){
 const p=item,inquiry=inquiryFor(p.id),career=careerFor(p.id),labCareer=labCareerFor(p.id)
 const notebook=p.activity&&onNotebook?<button type="button" data-knowledge-jump className="knowledge-button" onClick={()=>onNotebook(p.activity)}>{as(lang,['Открыть рабочую тетрадь','Жұмыс дәптерін ашу'])}</button>:null
 return <section className="knowledge-page kp-detail" data-lab-career-page={labCareer?.id} data-inquiry-page={inquiry?.id} data-career-page={career?.id} data-study-page={p.id} aria-labelledby="knowledge-title">
  <header className="knowledge-hero"><div>
   <nav aria-label={labels[lang].index}><a href="#knowledge">{labels[lang].index}</a> / {as(lang,areaLabels[p.area])}</nav>
   <p className="knowledge-eyebrow">{labCareer?.role[lang]??career?.field[lang]??inquiry?.topic[lang]??as(lang,kindLabels[p.kind])}</p><h1 id="knowledge-title">{p.title[lang]}</h1>
   <p className="knowledge-lede">{p.summary[lang]}</p>
   {!inquiry&&!career&&notebook}
  </div>{p.notation&&<span className="kp-notation">{p.notation}</span>}</header>
  {career&&<>
   <dl className="kc-profile">
    <div><dt>{as(lang,['Инструменты и навыки','Құралдар мен дағдылар'])}</dt><dd>{career.tools[lang]}</dd></div>
    <div><dt>{as(lang,['Условия и ответственность','Шарттар мен жауапкершілік'])}</dt><dd>{career.limit[lang]}</dd></div>
   </dl>
   <CareerPractice key={career.id} id={career.id} lang={lang}/>
  </>}
  {inquiry&&<KnowledgeInquiry id={inquiry.id} lang={lang}/>}
  <div className="kp-explanation">
   <section><h2>{as(lang,['Как и зачем','Қалай және не үшін'])}</h2><p>{p.mechanism[lang]}</p></section>
   <section><h2>{as(lang,['Как проверить','Қалай тексеруге болады'])}</h2><p>{p.check[lang]}</p></section>
  </div>
  {(inquiry||career)&&<div className="kp-inquiry-next">{notebook}
   <p>{notebook?as(lang,['Пробный пример не меняет проект. Введи свои условия, запиши вывод и сохрани тетрадь.','Мысал жобаны өзгертпейді. Өз шартыңды енгізіп, қорытындыңды жаз да, дәптерді сақта.']):
    as(lang,['Для записи вывода нужна версия с рабочей тетрадью.','Қорытынды жазу үшін жұмыс дәптері бар нұсқа қажет.'])}</p>
  </div>}
  {career&&<p className="kc-next">{career.next[lang]}</p>}
  {labCareer&&<LabCareerWork role={labCareer} lang={lang} onOpen={onOpen}/>}
  {!labCareer&&p.action&&<div className="kp-deep-action"><button type="button" className="knowledge-button" data-knowledge-open={p.id} onClick={()=>onOpen(p.action!,p.id)}>{nodeAction(p,lang)}</button></div>}
  {p.source&&<aside className="kp-source"><h2>{as(lang,['Источник и ограничения','Дереккөз және шектеулер'])}</h2><a href={p.source.href} target="_blank" rel="noreferrer">{p.source.label[lang]}</a>
   {career?.method&&<a href={career.method.href[lang]} target="_blank" rel="noreferrer">{career.method.label[lang]}</a>}
   {career&&<p>{as(lang,['Это учебная проба, а не подтверждение квалификации. Условия примера придуманы для BAĞYT.','Бұл оқу тапсырмасы, біліктілікті растамайды. Мысалдың шарттары BAĞYT үшін құрастырылған.'])}</p>}
  </aside>}
  <KnowledgeLinks id={p.id} lang={lang}/>
 </section>
}
export function KnowledgeReturns({lang,paths}:{lang:StudyLang;paths:readonly KnowledgeNode[]}){
 if(!paths.length)return null
 return <nav className="knowledge-context" aria-label={labels[lang].stay}><span>{as(lang,['Связано в Атласе знаний','Білім атласымен байланысты'])}</span>{paths.map(p=><a key={p.id} data-knowledge-back={p.id} href={href(p.id)}>{p.title[lang]}</a>)}</nav>
}
function Motif({id}:{id:string}){
 return <svg className="knowledge-motif" aria-hidden="true" viewBox="0 0 180 104">
  {id==='lunar-light'?<>
   <circle cx="114" cy="54" r="29" stroke="currentColor" fill="none"/>
   <path d="M114 25a29 29 0 0 1 0 58 25 29 0 0 0 0-58Z" fill="currentColor"/>
   <path d="M19 54h47m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" fill="none"/>
  </>:id==='reading-cover'?<>
   <path d="M35 27q30-10 55 7 25-17 55-7v54q-29-10-55 6-26-16-55-6Z M90 34v53" fill="none" stroke="currentColor" strokeWidth="2"/>
   <path d="M45 43q19-2 33 4m-33 8q19-2 33 4m57-17q-19-2-33 4" stroke="currentColor" fill="none"/>
   <circle cx="125" cy="61" r="7" fill="currentColor"/>
  </>:id==='data-samples'?<>
   {[3,6,11,15,10,5].map((v,i)=><rect key={i} x={37+i*18} y={84-v*4} width="12" height={v*4} fill="currentColor" opacity={.36+i*.1}/>)}
   <path d="M33 83h112M93 22v62" stroke="currentColor" strokeDasharray="4 3" fill="none"/>
  </>:<>
   <path d="M29 78h124M34 77V23M37 72l40-20 26 6 46-35" fill="none" stroke="currentColor" strokeWidth="2"/>
   <path d="M136 23h13v13" fill="none" stroke="currentColor" strokeWidth="2"/>
   <circle cx="77" cy="52" r="4" fill="currentColor"/><circle cx="103" cy="58" r="4" fill="currentColor"/>
  </>}
 </svg>
}
export function KnowledgeHome({lang}:{lang:StudyLang}){
 const t=labels[lang]
 return <section className="knowledge-home" aria-labelledby="knowledge-home-title">
  <div><p className="knowledge-eyebrow">{t.overline}</p><h2 id="knowledge-home-title">{t.homeTitle}</h2><p>{t.homeBody}</p></div>
  <div className="knowledge-home-picks">
   {['lunar-light','reading-cover','data-samples'].map(id=>{
    const p=getStudyPath(id)!
    return <a key={id} href={'#knowledge/'+id} data-study-home={id}><span>{p.label[lang]}</span><strong>{p.title[lang]}</strong></a>
   })}
   <a href="#knowledge" className="knowledge-all" data-knowledge-index>{t.index}</a>
  </div>
 </section>
}
export function StudyContext({lang,path}:{lang:StudyLang;path:string}){
 const p=getStudyPath(path)??knowledgeNode(path);if(!p)return null
 return <nav className="knowledge-context" aria-label={labels[lang].stay}>
  <a href={'#knowledge/'+p.id} data-study-back={p.id}>{labels[lang].stay}</a>
  <span>{p.title[lang]}</span>
 </nav>
}
type NotebookOpen=(id?:ActivityId)=>void
function StudySequence({path,lang,onOpen}:{path:NonNullable<ReturnType<typeof getStudyPath>>;lang:StudyLang;onOpen:Open}){
 const headings=useRef<Record<string,HTMLHeadingElement|null>>({})
 const [selected,select]=useState<StudyStep['stage']>()
 const t=labels[lang],noun=v1Node(path.concept,lang)
 const focus=(stage:StudyStep['stage'])=>{
  select(stage)
  const heading=headings.current[stage]
  heading?.focus({preventScroll:true})
  heading?.scrollIntoView({block:'start',behavior:'instant'})
 }
 return <div className="kp-route-body" data-study-sequence>
  <nav className="kp-trace" aria-label={as(lang,['Карта этапов','Кезеңдер картасы'])}>
   <p>{as(lang,['Линия исследования','Зерттеу желісі'])}</p>
   <ol>{path.steps.map((step,i)=><li key={step.stage}>
    <button type="button" data-study-trace={step.stage} aria-controls={'study-stage-'+step.stage}
      aria-current={selected===step.stage?'step':undefined} onClick={()=>focus(step.stage)}>
     <span aria-hidden="true">{String(i+1).padStart(2,'0')}</span>{t.stage[step.stage]}
    </button>
   </li>)}</ol>
  </nav>
  <ol className="knowledge-steps">
   {path.steps.map((step,i)=><li key={step.stage} id={'study-stage-'+step.stage} data-study-stage={step.stage} className={selected===step.stage?'kp-step-targeted':undefined}>
    <div className="knowledge-step-count" aria-hidden="true">{String(i+1).padStart(2,'0')}</div>
    <div className="knowledge-step-copy"><span className="knowledge-eyebrow">{t.stage[step.stage]}</span>
     <h2 tabIndex={-1} ref={heading=>{headings.current[step.stage]=heading}}>{step.title[lang]}</h2>
     <p>{step.instruction[lang]}</p>
     <div className="knowledge-check"><strong>{t.probe}</strong><p>{step.check[lang]}</p></div>
    </div>
    <div className="knowledge-step-action">
     <button type="button" className="knowledge-button" data-study-action={step.stage} onClick={()=>onOpen(step.open,path.id)}>{t.stageAction[step.stage]}</button>
     {step.stage==='theory'&&noun&&<button type="button" className="knowledge-button subtle" data-study-concept onClick={()=>onOpen({kind:'atlas',id:path.concept},path.id)}>{noun.title}<small>{t.concept}</small></button>}
    </div>
   </li>)}
  </ol>
 </div>
}
export function KnowledgeView({lang,path,onOpen,onNotebook}:{lang:StudyLang;path?:string;onOpen:Open;onNotebook?:NotebookOpen}){
 const p=path?getStudyPath(path):undefined,t=labels[lang]
 const n=knowledgeNode(path)
 if(!p&&n)return <KnowledgeDetail item={n} lang={lang} onOpen={onOpen} {...(onNotebook?{onNotebook}:{})}/>
 return <section className={'knowledge-page '+(p?'kp-route-page':'kp-index-page')} data-study-page={p?.id??(path?'missing':'index')} aria-labelledby="knowledge-title">
  <header className="knowledge-hero">
   <div>
    <nav aria-label={t.index}><a href="#knowledge">{t.index}</a>{p&&<> <span aria-hidden="true">/</span> <span>{p.label[lang]}</span></>}</nav>
    <p className="knowledge-eyebrow">{p?t.group[p.group]:t.overline}</p>
    <h1 id="knowledge-title">{p?p.title[lang]:path?as(lang,['Этот материал не найден','Бұл материал табылмады']):t.indexTitle}</h1>
    <p className="knowledge-lede">{p?p.summary[lang]:path?as(lang,['Ссылка могла устареть. Вернись к знакомым направлениям или найди тему в поиске ниже.','Сілтеме ескірген болуы мүмкін. Таныс бағытқа орал не төмендегі іздеуді қолдан.']):t.intro}</p>
   </div>
   {p&&<Motif id={p.id}/>}
  </header>
  {!p&&onNotebook&&<button type="button" className="knowledge-button" data-knowledge-notebook onClick={()=>onNotebook()}>{as(lang,['Открыть рабочую тетрадь','Жұмыс дәптерін ашу'])}</button>}
  {!p?<KnowledgeIndex lang={lang}/>:<>
   <StudySequence key={p.id} path={p} lang={lang} onOpen={onOpen}/>
   <KnowledgeLinks id={p.id} lang={lang}/>
   <footer className="knowledge-next"><p>{t.related}</p><a href={'#knowledge/'+p.next}>{getStudyPath(p.next)?.title[lang]}</a></footer>
  </>}
 </section>
}
