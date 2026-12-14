import {useRef,useState} from 'react'
import {KNOWLEDGE_VERSION,article,contextTopic,ids,isTopic,searchKnowledge,topicTitle,
  type KnowledgeContext,type KnowledgeId,type Depth,type Language} from './space-knowledge-graph.ts'
import {bookmark,circularExample,clipFor,demoRange,practiceSteps,
  type KnowledgeBookmark,type KnowledgeDestination} from './space-knowledge-practice.ts'
import {challenge,checkAnswer,subjectList,subjects,variantCount,type Subject,type AnswerStatus} from './space-challenges.ts'
import './space-knowledge.css'

export type {KnowledgeId} from './space-knowledge-graph.ts'
export type {KnowledgeBookmark,KnowledgeDestination} from './space-knowledge-practice.ts'
type Props = KnowledgeContext & {
  lang:Language;depth?:Depth;expanded?:boolean;platform?:'web'|'desktop'|'mobile'
  onExplore?:(dest:KnowledgeDestination,bookmark:KnowledgeBookmark)=>void
  resume?:KnowledgeBookmark|null;hasAttempts?:boolean;journalAvailable?:boolean
}
const words={
  ru:{name:'BAĞYT Guide',scope:'Поиск по материалам Мастерской · работает без сети',search:'Найти тему',example:'Например, орбита',
    out:'В справочнике Мастерской нет такого ответа. Попробуй название детали, явления или профессии.',
    choose:'Все темы',basic:'Что это?',study:'Почему?',expert:'Как считать?',check:'Проверь сам',next:'Исследовать дальше',
    learn:'Что пригодится',job:'В профессии',source:'Как проверить объяснение?',model:'Границы модели',back:'К исходной теме',
    build:'Конструктор',flight:'Симуляция',analysis:'Анализ',external:'Первоисточник на английском, для открытия нужна сеть.',
    go:{build:'К конструктору',flight:'К симуляции',analysis:'К анализу',journal:'Открыть журнал'},
    first:'Для анализа нужна запись. Сначала проведи опыт и заверши запись в симуляции.',
    note:'Пример из справочника, а не результат твоего полёта.'},
  kk:{name:'BAĞYT Guide',scope:'Шеберхана материалдарынан іздеу · желісіз жұмыс істейді',search:'Тақырыпты іздеу',example:'Мысалы, орбита',
    out:'Шеберхана анықтамалығында мұндай жауап жоқ. Бөлшек, құбылыс немесе мамандық атауын іздеп көр.',
    choose:'Барлық тақырып',basic:'Бұл не?',study:'Неге?',expert:'Қалай есептеу керек?',check:'Өзің тексер',next:'Әрі қарай зерттеу',
    learn:'Қандай білім керек',job:'Мамандықта',source:'Түсіндірмені қалай тексеруге болады?',model:'Модель шектеулері',back:'Бастапқы тақырыпқа',
    build:'Құрастырғыш',flight:'Симуляция',analysis:'Талдау',external:'Түпнұсқа ағылшын тілінде. Ашу үшін интернет қажет.',
    go:{build:'Құрастырғышқа өту',flight:'Симуляцияға өту',analysis:'Талдауға өту',journal:'Журналды ашу'},
    first:'Талдауға ұшу жазбасы қажет. Алдымен симуляцияда тәжірибе жасап, жазбаны аяқта.',
    note:'Бұл сенің ұшу нәтижең емес, анықтамалықтағы мысал.'},
} as const
const depths:Depth[]=['basic','study','expert']

export function SpaceKnowledge(props:Props){
  const start=contextTopic(props), {lang,depth,expanded}=props
  const [visited,setVisited]=useState(false)
  const saved=props.resume
  const resume=saved&&bookmark(saved.topic,saved.depth,saved.orbitKm)
  const panel=(expanded||visited)&&<Panel key={[start,depth,resume?.topic,resume?.depth,resume?.orbitKm].join(':')} {...props} start={start} resume={resume}/>
  return expanded?<section className="sk-guide" data-space-knowledge={KNOWLEDGE_VERSION} aria-label={words[lang].name}>{panel}</section>:
    <details className="sk-guide" data-space-knowledge={KNOWLEDGE_VERSION}
      onToggle={e=>{if(e.currentTarget.open)setVisited(true)}}>
      <summary>{words[lang].name} · {topicTitle(start,lang)}</summary>{panel}
    </details>
}
function Panel({lang,start,depth='basic',platform,expanded,section,resume,onExplore,hasAttempts,journalAvailable}:Props&{start:KnowledgeId}){
  const t=words[lang]
  const [current,setCurrent]=useState(resume?.topic??start)
  const [level,setLevel]=useState(resume?.depth??depth)
  const [orbitKm,setOrbitKm]=useState(resume?.orbitKm)
  const [query,setQuery]=useState('')
  const heading=useRef<HTMLHeadingElement>(null)
  const item=article(current,lang)
  const steps=practiceSteps(item.route,hasAttempts,journalAvailable,expanded?undefined:section)
  const explore=(dest:KnowledgeDestination)=>{
    const mark=bookmark(current,level,orbitKm)
    if(mark&&steps.includes(dest))onExplore?.(dest,mark)
  }
  const matches=query.trim()?searchKnowledge(query,lang):[]
  const open=(id:KnowledgeId)=>{
    setCurrent(id)
    setQuery('')
    heading.current?.focus()
  }
  return <div className="sk-inner">
    <small>{t.scope}</small>
    <div className="sk-search">
      <input type="search" data-knowledge-search aria-label={t.search} placeholder={t.example} value={query} maxLength={100}
        onChange={e=>setQuery(e.currentTarget.value)} onKeyDown={e=>{
          if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();if(matches[0])open(matches[0])}
        }}/>
      <select aria-label={t.choose} value="" onChange={e=>{if(isTopic(e.target.value))open(e.target.value)}}>
        <option value="">{t.choose}</option>
        {ids.map(id=><option key={id} value={id}>{topicTitle(id,lang)}</option>)}
      </select>
    </div>
    {query.trim()&&(matches.length?<div className="sk-row">
      {matches.map(id=><button type="button" data-knowledge-hit={id} key={id} onClick={()=>open(id)}>{topicTitle(id,lang)}</button>)}
    </div>:<p role="status" data-knowledge-empty>{t.out}</p>)}
    {expanded&&<Practice lang={lang} read={open}/>}
    <article data-knowledge-topic={current}>
      <h3 tabIndex={-1} ref={heading}>{item.title}</h3>
      <div className="sk-row" role="group" aria-label={item.title}>
        {depths.map(d=><button type="button" key={d} data-knowledge-depth={d} aria-pressed={level===d} onClick={()=>setLevel(d)}>{t[d]}</button>)}
      </div>
      <p>{item.what}</p>
      {level!=='basic'&&<p>{item.why}</p>}
      {level==='expert'&&<>
        <strong data-knowledge-formula>{item.formula}</strong>
        <p>{item.meaning}</p>
        <small>{t.note}</small>
        <p><b>{t.model}.</b> {item.limit}</p>
      </>}
      {current==='orbit'&&<OrbitDemo lang={lang} level={level} km={orbitKm} setKm={setOrbitKm}/>}
      <div className="sk-check" data-knowledge-try><b>{t.check} · {t[item.route]}</b>
        <p>{item.check}</p>
        {item.route==='analysis'&&hasAttempts===false&&<small>{t.first}</small>}
        {onExplore&&steps.length>0&&<div className="sk-row">{steps.map(dest=>
          <button type="button" key={dest} data-knowledge-go={dest} onClick={()=>explore(dest)}>{t.go[dest]} →</button>)}</div>}
      </div>
      <details><summary>{t.job} · {item.role.title}</summary>
        <p>{item.role.detail}</p>
        <p><b>{t.learn}:</b> {item.prerequisite}</p>
      </details>
      <Clip id={current} lang={lang} web={platform==='web'}/>
      <details data-knowledge-source><summary>{t.source}</summary>
        <p>{t.external}</p>
        {platform==='web'?<a href={item.source[1]} target="_blank" rel="noreferrer noopener" hrefLang="en">{item.source[0]} ↗</a>:
          <p>{item.source[0]} · <bdi dir="ltr">{item.source[1]}</bdi></p>}
      </details>
      <div className="sk-row"><b>{t.next}</b>
        {item.links.map(id=><button key={id} type="button" data-knowledge-link={id} onClick={()=>open(id)}>{topicTitle(id,lang)}</button>)}
        {start!==current&&<button type="button" onClick={()=>open(start)}>{t.back}</button>}
      </div>
    </article>
  </div>
}

// Only on the full research tab. Keep this short self-check separate from
// both the project record and the contextual search in the small inspector.
function Practice({lang,read}:{lang:Language;read:(id:KnowledgeId)=>void}){
  const ru=lang==='ru'
  const [subject,pick]=useState<Subject>('maths')
  const [variant,change]=useState(0)
  const [raw,write]=useState('')
  const [checked,setChecked]=useState<AnswerStatus|null>(null)
  const [hint,showHint]=useState(false)
  const field=useRef<HTMLInputElement>(null)
  const prompt=useRef<HTMLParagraphElement>(null)
  const item=challenge(subject,variant,lang)
  const count=subjectList.length
  const t=ru?{
    heading:'Космические задачи',subject:'Что потренировать?',why:'Зачем это уметь',try:'Проверить',
    caption:'Учебные данные, не показания твоего аппарата. Можно выбрать любую тему.',
    answer:'Ответ',hint:'Подсказка',hide:'Скрыть подсказку',
    invalid:'Введи число без единиц. Дробную часть можно отделить запятой или точкой.',
    retry:'Пока не сходится. Проверь ход рассуждения и единицы.',
    correct:'Верно!',variant:'Изменить условия',next:'Следующая тема',study:'К объяснению',
    chart:'Номер снимка и число видимых звёзд',
  }:{
    heading:'Ғарыш есептері',subject:'Нені үйренгің келеді?',why:'Бұл не үшін қажет',try:'Тексеру',
    caption:'Бұл сенің аппаратыңның көрсеткіштері емес, оқу деректері. Кез келген тақырыпты таңда.',
    answer:'Жауап',hint:'Көмек',hide:'Көмекті жасыру',
    invalid:'Өлшем бірлігінсіз сан енгіз. Бөлшек бөлігін үтірмен немесе нүктемен ажыратуға болады.',
    retry:'Әзірге сәйкес келмейді. Шешу жолы мен өлшем бірліктерін тексер.',
    correct:'Дұрыс!',variant:'Шартын өзгерту',next:'Келесі тақырып',study:'Түсіндірмеге өту',
    chart:'Сурет нөмірі және көрінетін жұлдыздар саны',
  }
  function reset(id:Subject,n:number,focus=false){
    pick(id);change(n);write('');setChecked(null);showHint(false)
    if(focus)requestAnimationFrame(()=>prompt.current?.focus())
  }
  const observations=item.observations
  return <details className="sk-practice" data-space-challenges>
    <summary>{t.heading} · {count}</summary>
    <div className="sk-practice-body">
      <small>{t.caption}</small>
      <label>{t.subject}
        <select data-challenge-subject value={subject} onChange={e=>{
          const id=subjectList.find(id=>id===e.currentTarget.value)
          if(id)reset(id,0)
        }}>
          {subjectList.map(id=><option key={id} value={id}>{subjects[id][ru?0:1]}</option>)}
        </select>
      </label>
      <p ref={prompt} tabIndex={-1} data-challenge-question={subject}>{item.question}</p>
      {observations&&<figure>
        <figcaption>{t.chart}</figcaption>
        {observations.map((count,index)=><div className="sk-observation" key={index}>
          <span>№ {index+1}</span><span aria-hidden="true"><i style={{width:100*count/Math.max(...observations)+'%'}}/></span>
          <b>{count}</b>
        </div>)}
      </figure>}
      <form className="sk-row" onSubmit={event=>{
        event.preventDefault()
        const status=checkAnswer(raw,item.answer)
        setChecked(status)
        if(status==='retry')showHint(true)
        if(status!=='correct')field.current?.focus()
      }}>
        <label>{t.answer} · {item.unit}
          <input ref={field} data-challenge-answer autoComplete="off" maxLength={16} inputMode="decimal"
            value={raw} aria-invalid={checked==='invalid'||checked==='retry'}
            onChange={e=>{write(e.currentTarget.value);setChecked(null)}}/>
        </label>
        <button type="submit" data-challenge-check>{t.try}</button>
        <button type="button" aria-expanded={hint} onClick={()=>showHint(!hint)}>{hint?t.hide:t.hint}</button>
      </form>
      <p role="status" data-challenge-feedback={checked??'waiting'}>{checked&&
        (checked==='correct'?<><strong>{t.correct}</strong> {item.equation}</>:t[checked])}</p>
      {hint&&<p className="sk-check" data-challenge-hint>{item.hint}</p>}
      <p><b>{t.why}.</b> {item.why}</p>
      <div className="sk-row">
        <button type="button" data-challenge-variant onClick={()=>reset(subject,(variant+1)%variantCount,true)}>{t.variant}</button>
        <button type="button" data-challenge-next onClick={()=>reset(subjectList[(subjectList.indexOf(subject)+1)%count]!,0,true)}>{t.next} →</button>
        <button type="button" data-challenge-read onClick={()=>read(item.topic)}>{t.study} · {topicTitle(item.topic,lang)}</button>
      </div>
    </div>
  </details>
}

// Render the circular comparison only under its own disclosure. Height and
// distance from the centre share the same scale. No flight inputs or telemetry.
function OrbitDemo({lang,level,km,setKm}:{lang:Language;level:Depth;km?:number;setKm:(value:number)=>void}){
  const ru=lang==='ru', h=km??demoRange.min
  const {earthKm,radiusKm,speed,period}=circularExample(h)
  const r=40*radiusKm/earthKm, x=86+r, y=85-speed/170
  // Some WebViews fall back to English separators if KK data are missing.
  // Keep orbital distances unambiguous even on such runtimes.
  const fmt=new Intl.NumberFormat([lang,'ru'],{maximumFractionDigits:1,useGrouping:false})
  const hint=ru?'Две круговые орбиты: где спутник медленнее?':'Екі шеңбер орбитаның қайсысында жерсерік баяу қозғалады?'
  return <details data-knowledge-demo="orbit" open={km!==undefined||undefined}>
    <summary>{hint}</summary>
    <div className="sk-orbit">
      <p>{ru?'Сравни высоты 400 и 6 400 км. Сначала предположи, как изменится время одного оборота.':
        '400 және 6 400 км биіктіктерді салыстыр. Алдымен бір айналымға кететін уақыт қалай өзгеретінін болжа.'}</p>
      <svg viewBox="0 0 200 170" aria-hidden="true" focusable="false">
        <circle cx="86" cy="85" r="40" fill="#175a81" stroke="#71bfde"/>
        <circle cx="86" cy="85" r={r} fill="none" stroke="#85eddc" strokeWidth="1.5"/>
        <path d="M86 85H126" stroke="white" strokeDasharray="3 2"/>
        <path d={'M126 85H'+x} stroke="#ffd68b" strokeWidth="3"/>
        <path d={'M'+x+' 85V'+y+'m-4 6 4 -6 4 6'} stroke="#85eddc" strokeWidth="2" fill="none"/>
        <circle cx="86" cy="85" r="2.5" fill="white"/><circle cx={x} cy="85" r="3.7" fill="#ffd68b"/>
        <g fill="#fff" fontSize="12"><text x="100" y="79">R</text>
          <text x={(126+x)/2} y="101" fill="#ffd68b">h</text><text x={x+7} y={y+7}>v</text></g>
      </svg>
      <label>{ru?'Высота':'Биіктік'} h · {fmt.format(h)} км
        <input type="range" data-knowledge-altitude min={demoRange.min} max={demoRange.max} step={demoRange.step} value={h}
          aria-valuetext={fmt.format(h)+' км'} onChange={e=>setKm(e.currentTarget.valueAsNumber)}/>
      </label>
      <output data-knowledge-orbit>
        {ru?'От центра':'Центрден'}: {fmt.format(radiusKm)} км · {ru?'Скорость':'Жылдамдық'}: {fmt.format(Math.round(speed))} м/с
        <br/>{ru?'Один оборот':'Бір айналым'}: {fmt.format(period/60)} мин
      </output>
      <small>{ru?'Радиус Земли R и высота h вместе дают расстояние от центра. Стрелка показывает скорость v. Только земное притяжение, без воздуха. Это сравнение двух кругов, а не переход между ними.':
        'Жер радиусы R мен h биіктігін қоссақ, центрден қашықтықты табамыз. Көрсеткі v жылдамдығын көрсетеді. Тек Жердің тартылысы ескеріледі, ауа жоқ. Екі орбитаны салыстырамыз, бірінен екіншісіне өтуді емес.'}</small>
      {level==='expert'&&<small>{ru?'Период T = 2πr/v: длину окружности в метрах делим на скорость в м/с. Получим секунды, для минут делим на 60.':
        'Период T = 2πr/v: шеңбер ұзындығын (м) жылдамдыққа (м/с) бөлеміз. Нәтиже секундпен шығады, минутқа айналдыру үшін 60-қа бөлеміз.'}</small>}
    </div>
  </details>
}

function Clip({id,lang,web}:{id:KnowledgeId;lang:Language;web:boolean}){
  const clip=clipFor(id)
  if(!clip)return null
  const ru=lang==='ru'
  return <details data-knowledge-clip={id}>
    <summary>{ru?'Видео NASA · английский':'NASA бейнесі · ағылшынша'} · {clip.time}</summary>
    <p>{clip.watch[lang]}</p>
    <p lang="en">{clip.title}</p>
    <small>NASA Goddard · {clip.producer}</small>
    {web?<div className="sk-row">
      <a href={clip.video} target="_blank" rel="noreferrer noopener" hrefLang="en" data-knowledge-video>
        YouTube · {clip.time} ↗
      </a>
      <a href={clip.evidence} target="_blank" rel="noreferrer noopener" hrefLang="en">{ru?'Таймкоды NASA':'NASA уақыт белгілері'} ↗</a>
    </div>:<p><bdi dir="ltr">{clip.source}</bdi></p>}
    <small>{ru?'Для просмотра нужен интернет.':'Бейнені көру үшін интернет қажет.'}</small>
    <p data-knowledge-offline><b>{ru?'Без видео':'Бейнесіз'}.</b> {clip.offline[lang]}</p>
  </details>
}
