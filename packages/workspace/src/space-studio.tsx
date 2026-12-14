import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent} from 'react'
import {SpaceKnowledge,type KnowledgeBookmark,type KnowledgeDestination} from './space-knowledge'
import {topicTitle} from './space-knowledge-graph'
import {createSpaceDemo,spaceDemoTitle} from './space-demo'
import {ProjectTransfer} from './project-transfer'
import {SpaceJournal} from './space-journal'
import {analyze,PARTS,type Kind} from './space-engineering'
import {defaultLayout,readWorkspace,writeWorkspace} from './space-workspace-settings'
import {isSpaceProject,MAX_DESIGNS,type JournalEntry,type SpaceOrigin,type SpaceProject} from './space-project'
import {MAX_ATTEMPTS,type Attempt} from './space-experiments'
import {SpaceBuilder,type SpaceBuilderLayout,type SpaceBuilderSession} from './space-builder'
import {MissionGoalPanel,SpaceInstruments} from './space-instruments'
import {SpaceFlight,type FlightBridge} from './space-flight'
import {ORBIT_LESSON_TARGET,orbitLessonBuild} from './space-training'
import './space-studio.css'

const Analysis=lazy(()=>import('./space-analysis').then(m=>({default:m.SpaceAnalysis})))
type Props={lang:'ru'|'kk';platform:'web'|'desktop'|'mobile';artifact:unknown;journal?:JournalEntry[]|null
  complexity?:'simple'|'advanced';onComplexity?:(next:'simple'|'advanced')=>void
  demo?:boolean;onCreateDemo?:(value:SpaceProject,journal:JournalEntry[],title:string)=>void
  recover?:(value:SpaceProject,journal?:JournalEntry[])=>string|null
  save:(value:SpaceProject,ack:()=>void,journal?:JournalEntry[])=>boolean;setDirty:(value:boolean)=>void;saving:boolean;onOrigin?:(source:SpaceOrigin)=>void}
const words={
  ru:{title:'Космическая мастерская',build:'Конструктор',flight:'Полёт',analysis:'Анализ',save:'Сохранить проект',shortSave:'Сохранить',saving:'Сохраняем…',loading:'Загружаем анализ…',
    unsaved:'Есть несохранённые изменения',invalid:'Формат проекта не поддерживается. Исходный файл не изменён.',
    scope:'Прообраз учебного космодрома:',site:'Байконур · Казахстан',
    versions:'Версии аппарата',versionName:'Название версии',keep:'Сохранить вариант',restore:'Открыть',limit:'Хранилище вариантов заполнено. Экспортируй проект или создай отдельный.',
    fullscreen:'На весь экран',exit:'Выйти из полноэкранного режима',shortExit:'Выйти',limitError:'Проект не сохранён. Проверь доступное место и размер записи.',
    lesson:'Первый выход на орбиту',stopLesson:'Скрыть подсказки',
    lessonIntro:'Собери аппарат и выведи его на орбиту. Подсказки объясняют измерения и ставят часы на паузу в ключевых местах. Управление остаётся у тебя.',
    keepGoal:'Тренировка использует цель 150 км. Текущую цель и запись не изменяем.',command:'Добавь командный модуль.',
    tank:'Под модулем поставь полный топливный бак.',engine:'Под баком поставь двигатель.',ready:'Учебный аппарат собран. Нажми «К старту».',
    other:'Для этого упражнения нужны командный модуль, один полный бак и один двигатель по центру. Твою сборку не меняем.'},
  kk:{title:'Ғарыш шеберханасы',build:'Құрастырғыш',flight:'Ұшу',analysis:'Талдау',save:'Жобаны сақтау',shortSave:'Сақтау',saving:'Сақталып жатыр…',loading:'Талдау жүктелуде…',
    unsaved:'Сақталмаған өзгерістер бар',invalid:'Жоба пішімі қолдау таппады. Бастапқы файл өзгерген жоқ.',
    scope:'Оқу үлгісіне негіз болған ғарыш айлағы:',site:'Байқоңыр · Қазақстан',
    versions:'Аппарат нұсқалары',versionName:'Нұсқа атауы',keep:'Нұсқаны сақтау',restore:'Ашу',limit:'Нұсқалар саны шегіне жетті. Жобаны экспортта немесе бөлек жоба аш.',
    fullscreen:'Толық экран',exit:'Толық экраннан шығу',shortExit:'Шығу',limitError:'Жоба сақталмады. Бос орынды және жазба көлемін тексер.',
    lesson:'Орбитаға алғашқы шығу',stopLesson:'Кеңестерді жасыру',
    lessonIntro:'Аппаратты құрастыр да, орбитаға шығар. Кеңестер өлшемдерді түсіндіреді және маңызды сәттерде уақытты кідіртеді. Басқару өз қолыңда.',
    keepGoal:'Оқу мақсаты: 150 км. Ағымдағы мақсат пен жазбаны өзгертпейміз.',command:'Командалық модульді қос.',
    tank:'Модульдің астына толық отын багын орнат.',engine:'Бактың астына қозғалтқыш орнат.',ready:'Оқу аппараты дайын. «Стартқа» батырмасын бас.',
    other:'Бұл жаттығуға бір осьтегі командалық модуль, бір толық бак пен бір қозғалтқыш қажет. Құрылымды өзгертпейміз.'},
} as const
const tabs=['build','research','flight','analysis','journal'] as const
type Tab=typeof tabs[number]
type Focus='off'|'browser'|'app'
const controls={
  ru:{
    build:'Конструктор',research:'Исследование',flight:'Симуляция',analysis:'Анализ',journal:'Журнал',
    compact:['Сборка','Изучить','Полёт','Анализ','Журнал'],
    depth:'Глубина работы',basic:'Начальный',study:'Расширенный',expert:'Продвинутый',
    info:{basic:'Подсказки и объяснение простыми словами.',study:'Измерения, связи и проверка гипотез.',expert:'Численные параметры и границы модели.'},
    view:'Вид',settings:'Рабочее пространство',catalog:'Детали',inspector:'Инспектор',canvasOnly:'Только 3D',
    reset:'Вернуть панели',app:'Фокус в приложении',local:'Вид и глубина сохраняются на этом устройстве, не в проекте.',
    blocked:'Настройки действуют до закрытия: локальное хранилище недоступно.',
    keys:'Alt + 1…5: разделы · Alt + 0: только 3D · Alt + Enter: весь экран · Ctrl / ⌘ + S: сохранить',
    context:'Что изучить',part:'Деталь',whole:'Вся сборка',numbers:'Измерения аппарата',
    guide:'Выбери деталь, чтобы увидеть, что она меняет. Во вкладке «Изучить» можно разобраться почему.',
    sample:'Создать демопроект',sampleInfo:'Собери свой аппарат или открой отдельную копию с двумя опытами и графиками.',
    sampleWait:'Сначала сохрани изменения. Демопроект откроется отдельно.',
    sampleError:'Не получилось создать пример. Текущий проект не изменён.',
    demo:'Демопроект · Исходные записи помечены «Демо». Новые опыты будут твоими.',
    charts:'Сравнить графики',trial:'Что изменится, если заполнить бак на 75 %? Дай прогноз и повтори команды в анализе.',
    guideBack:'Вернуться к теме',recover:'Копия черновика JSON',recovery:'Проект не сохранён. Можно скопировать текущий черновик отдельно.',
    noCopy:'Не удалось получить копию. Проверь размер записи и оставь проект открытым.',
    count:'Деталей',mass:'Масса',thrust:'Тяга',kg:'кг',newton:'Н',close:'Готово',
  },
  kk:{
    build:'Құрастырғыш',research:'Зерттеу',flight:'Симуляция',analysis:'Талдау',journal:'Журнал',
    compact:['Құру','Зерттеу','Ұшу','Талдау','Журнал'],
    depth:'Жұмыс тереңдігі',basic:'Бастапқы',study:'Кеңейтілген',expert:'Тереңдетілген',
    info:{basic:'Кеңестер мен қарапайым түсініктемелер.',study:'Өлшеулер, байланыстар және болжамды тексеру.',expert:'Сандық шамалар мен үлгінің шектеулері.'},
    view:'Көрініс',settings:'Жұмыс кеңістігі',catalog:'Бөлшектер',inspector:'Инспектор',canvasOnly:'Тек 3D',
    reset:'Панельдерді қайтару',app:'Қолданбадағы фокус',local:'Көрініс пен тереңдік жобада емес, осы құрылғыда сақталады.',
    blocked:'Жергілікті сақтау қолжетімсіз. Параметрлер терезе жабылғанша сақталады.',
    keys:'Alt + 1…5: бөлімдер · Alt + 0: тек 3D · Alt + Enter: толық экран · Ctrl / ⌘ + S: сақтау',
    context:'Нені зерттеу керек?',part:'Бөлшек',whole:'Бүкіл құрастырылым',numbers:'Аппарат өлшемдері',
    guide:'Бөлшектің нені өзгертетінін көру үшін оны таңда. Себебін «Зерттеу» бөлімінен біл.',
    sample:'Деможоба жасау',sampleInfo:'Өз аппаратыңды құрастыр немесе екі тәжірибесі мен графиктері бар жеке көшірмені аш.',
    sampleWait:'Алдымен өзгерістерді сақта. Деможоба бөлек ашылады.',
    sampleError:'Үлгіні жасау мүмкін болмады. Ағымдағы жоба өзгерген жоқ.',
    demo:'Деможоба · Бастапқы жазбаларда «Демо» белгісі бар. Жаңа тәжірибелер өзіңдікі.',
    charts:'Графиктерді салыстыру',trial:'Бакты 75 % толтырса, не өзгереді? Болжам жасап, талдауда пәрмендерді қайтала.',
    guideBack:'Тақырыпқа оралу',recover:'Нобайдың JSON көшірмесі',recovery:'Жоба сақталмады. Қазіргі нобайды бөлек көшіріп алуға болады.',
    noCopy:'Көшірмені алу мүмкін болмады. Жазба көлемін тексеріп, жобаны ашық қалдыр.',
    count:'Бөлшек саны',mass:'Масса',thrust:'Тарту күші',kg:'кг',newton:'Н',close:'Дайын',
  },
} as const

// An embedded WebView may expose requestFullscreen but reject it. Preserve
// the mounted lab and suspend only its surroundings until the user exits.
function isolate(shell:HTMLElement){
  const hidden:HTMLElement[]=[]
  for(let node:HTMLElement|null=shell;node&&node!==document.body;node=node.parentElement){
    for(const sibling of node.parentElement?.children??[]){
      if(sibling!==node&&sibling instanceof HTMLElement&&!sibling.inert){
        sibling.inert=true;hidden.push(sibling)
      }
    }
  }
  const prior=document.body.style.overflow
  document.body.style.overflow='hidden'
  return ()=>{for(const el of hidden)el.inert=false;document.body.style.overflow=prior}
}

export function SpaceStudio(props:Props){
  if(!isSpaceProject(props.artifact))return <p role="alert">{words[props.lang].invalid}</p>
  return <Studio {...props} artifact={props.artifact}/>
}
function Studio({lang,platform,artifact,journal:initialJournal,saving,save,setDirty,onOrigin,demo,onCreateDemo,recover,complexity,onComplexity}:Props&{artifact:SpaceProject}){
  const t=words[lang]
  const [project,setProject]=useState(artifact)
  const [saved,setSaved]=useState(artifact)
  // A separate extension keeps old flight readers compatible. null denotes
  // an unrecognised extension: preserve it even when the flight is edited.
  const [journal,setJournal]=useState<JournalEntry[]>(()=>initialJournal??[])
  const [savedJournal,setSavedJournal]=useState(journal)
  const journalDirty=initialJournal!==null&&journal!==savedJournal
  const [live,markLive]=useState(false)
  const [tab,choose]=useState<(typeof tabs)[number]>(artifact.current?'flight':'build')
  const [name,setName]=useState('')
  const u=controls[lang]
  const [focus,setFocus]=useState<Focus>('off')
  const full=focus!=='off'
  const [settings,storeSettings]=useState(()=>readWorkspace())
  const {layout}=settings
  const depth=complexity==='advanced'?'expert':complexity==='simple'?'basic':settings.depth==='expert'?'expert':'basic' 
  const [custom,showCustom]=useState(false),[temporary,warn]=useState(false)
  const [kind,pick]=useState<Kind|null>(null)
  const [topic,study]=useState<'build'|'flight'|'analysis'>('build')
  const [bookmark,remember]=useState<KnowledgeBookmark|null>(null)
  const [recovery,setRecovery]=useState<string|null>(null)
  const [copyFailed,failCopy]=useState(false)
  const [demoFailed,failDemo]=useState(false)
  const [initialAttemptId,selectAttempt]=useState<string>()
  const picture=tab==='build'&&layout.canvasOnly
  const report=useMemo(()=>analyze(project.design),[project.design])
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:1})
  const chosen=project.design.parts.some(p=>p.kind===kind)?kind:null
  const focusButton=useRef<HTMLButtonElement>(null)
  const viewButton=useRef<HTMLButtonElement>(null)
  function setView(layout:SpaceBuilderLayout){storeSettings(prev=>({...prev,layout}))}
  function panel(key:'catalog'|'inspector'|'canvasOnly'){
    if(key==='canvasOnly')setView({...layout,canvasOnly:!layout.canvasOnly})
    else setView({...layout,canvasOnly:false,[key]:layout.canvasOnly||!layout[key]})
  }
  function closeCustom(){
    showCustom(false)
    viewButton.current?.focus({preventScroll:true})
  }
  async function fullscreen(local=false){
    showCustom(false)
    const node=shell.current
    if(!node)return
    if(document.fullscreenElement===node){
      try{await document.exitFullscreen()}catch{/* The browser may have already exited. */}
      return
    }
    if(focus==='app'){setFocus('off');focusButton.current?.focus();return}
    if(!local&&document.fullscreenEnabled){
      try{await node.requestFullscreen();return}catch{/* Embedded or restricted browser. */}
    }
    if(node.isConnected)setFocus('app')
  }
  function shortcut(e:KeyboardEvent<HTMLElement>){
    const el=e.target
    if(recovery!==null||e.defaultPrevented||e.repeat||e.nativeEvent.isComposing||
      el instanceof HTMLElement&&el.closest('input,select,textarea,[contenteditable]'))return
    if((e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&e.code==='KeyS'){
      e.preventDefault()
      if(dirty&&!saving)commit()
    }else if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
      const destination=tabs[Number(e.code.slice(5))-1]
      if(e.code==='Enter')void fullscreen()
      else if(tab==='build'&&e.code==='Digit0'){
        // The focused palette or inspector control is about to disappear.
        shell.current?.querySelector<HTMLButtonElement>('[data-studio-canvas]')?.focus({preventScroll:true})
        panel('canvasOnly')
      }
      else if(e.code.startsWith('Digit')&&destination)open(destination)
      else return
      e.preventDefault()
    }else if(e.key==='Escape'&&(custom||focus==='app')){
      e.preventDefault()
      if(custom)closeCustom()
      else void fullscreen()
    }
  }
  const [error,setError]=useState(false)
  const shell=useRef<HTMLElement>(null)
  const builderSession=useRef<SpaceBuilderSession|null>(null)
  const bridge=useRef<FlightBridge|null>(null)
  const dirty=project!==saved||live||journalDirty
  const lesson=project.training==='orbit'
  const sampleOffer=!demo&&!!onCreateDemo&&!lesson&&!project.origin&&!project.design.parts.length&&!project.current&&!project.attempts.length&&!project.designs.length
  const compareSample=demo&&!lesson&&project.attempts.length>=2
  const lessonReady=!project.current&&(!project.goal||project.goal.kind==='orbit'&&project.goal.altitude===ORBIT_LESSON_TARGET)
  useEffect(()=>{setDirty(dirty)},[dirty,setDirty])
  useEffect(()=>()=>setDirty(false),[setDirty])
  useEffect(()=>{
    const change=()=>setFocus(current=>document.fullscreenElement===shell.current?'browser':current==='browser'?'off':current)
    document.addEventListener('fullscreenchange',change)
    return ()=>document.removeEventListener('fullscreenchange',change)
  },[])

  useLayoutEffect(()=>{
    if(focus!=='app'||!shell.current)return
    const cleanup=isolate(shell.current)
    focusButton.current?.focus({preventScroll:true})
    return cleanup
  },[focus])
  useEffect(()=>{warn(!writeWorkspace(settings))},[settings])

  function snapshot():SpaceProject {
    const current=bridge.current?.pauseAndSnapshot()
    if(current===undefined||!live)return project
    const next={...project,current}
    setProject(next)
    markLive(false)
    return next
  }
  function open(next:Tab,id?:string){
    if(next===tab)return
    if(tab==='flight')snapshot()
    if(next==='research'&&!bookmark&&tab!=='journal'&&tab!=='research')study(tab)
    selectAttempt(id)
    showCustom(false)
    // A shortcut may unmount its own target (e.g. the canvas). Keep the
    // next keypress in Studio without registering a page-wide listener.
    shell.current?.querySelector<HTMLButtonElement>('[data-space-tab="'+next+'"]')?.focus({preventScroll:true})
    if(full&&shell.current)shell.current.scrollTop=0
    choose(next)
  }
  function followGuide(next:KnowledgeDestination,b:KnowledgeBookmark){
    remember(b)
    if(tab==='build'||tab==='flight')study(tab)
    open(next)
    // Inline cards may be deep inside the inspector or instrument strip.
    requestAnimationFrame(()=>{
      const back=shell.current?.querySelector<HTMLButtonElement>('[data-space-guide-back]')
      back?.focus({preventScroll:true})
      back?.scrollIntoView({block:'center'})
    })
  }
  const guide={onExplore:followGuide,journalAvailable:initialJournal!==null,hasAttempts:project.attempts.length>0}
  function createDemo(){
    if(!onCreateDemo||!sampleOffer||dirty||saving)return
    try{
      const copy=createSpaceDemo(lang)
      onCreateDemo(copy.project,copy.journal,spaceDemoTitle(lang))
    }catch{failDemo(true)}
  }
  function commit(){
    const next=snapshot()
    const ack=()=>{setSaved(next);if(journalDirty)setSavedJournal(journal)}
    setError(!(journalDirty?save(next,ack,journal):save(next,ack)))
  }
  function retain(){
    const title=name.trim()
    if(!title||!project.design.parts.length||project.designs.length>=MAX_DESIGNS||/[\uD800-\uDFFF]/u.test(title))return
    setProject(p=>({...p,designs:[...p.designs,{name:title,design:p.design}]}));setName('')
  }
  function resume(attempt:Attempt){
    if(project.current||project.attempts.length>=MAX_ATTEMPTS)return
    setProject(p=>({...p,current:attempt}))
    choose('flight')
  }
  function toggleLesson(){
    setProject(p=>{
      if(p.training){const {training:_omit,...kept}=p;return kept}
      if(!lessonReady)return p
      // An unnamed preset follows the UI language. Never rewrite a saved goal name.
      return {...p,training:'orbit',goal:p.goal??{name:'',kind:'orbit',altitude:ORBIT_LESSON_TARGET,reserve:300,maxLoad:null}}
    })
  }

  return <section ref={shell} className="space-studio" data-lunar-workshop data-space-studio aria-label={t.title}
    data-space-focus={focus} data-workspace-depth={depth} data-canvas-max={picture} onKeyDown={shortcut}>
    <header className="space-top">
      <h1>{t.title}</h1>
      <nav aria-label={t.title}>{tabs.map((key,i)=><button type="button" key={key} data-space-tab={key}
        aria-pressed={tab===key} aria-label={u[key]} title={u[key]+' · Alt+'+(i+1)} aria-keyshortcuts={'Alt+'+(i+1)}
        onClick={()=>open(key)}><span className="sw-long">{u[key]}</span><span className="sw-short">{u.compact[i]}</span></button>)}</nav>
      <div className="sw-options">
        <select aria-label={u.depth} title={u.info[depth]} value={depth} data-space-depth
          onChange={e=>{
            if(tab==='research')remember(null)
            const next=e.target.value==='expert'?'expert':'basic'
            if(onComplexity)onComplexity(next==='expert'?'advanced':'simple')
            else storeSettings({...settings,depth:next})
          }}>
          <option value="basic">{lang==='ru'?'Упрощённый':'Жеңілдетілген'}</option>
          <option value="expert">{lang==='ru'?'Продвинутый':'Кеңейтілген'}</option>
        </select>
        <button type="button" data-space-layout ref={viewButton} aria-expanded={custom} onClick={()=>{
          showCustom(!custom)
          if(full&&shell.current)shell.current.scrollTop=0
        }}>{u.view}</button>
      </div>
      <div className="space-top-actions">
        <button type="button" ref={focusButton} aria-label={full?t.exit:t.fullscreen} title={full?t.exit:t.fullscreen}
          aria-keyshortcuts="Alt+Enter" onClick={()=>void fullscreen()}>{full?t.shortExit:'⛶'}</button>
        <button type="button" data-lunar-save data-space-save disabled={!dirty||saving} onClick={commit}
          aria-keyshortcuts="Control+s Meta+s" aria-label={saving?t.saving:t.save}>
          <span className="space-save-long">{saving?t.saving:t.save}</span><span className="space-save-short">{saving?'…':t.shortSave}</span>
        </button>
      </div>
    </header>
    {recover&&<div className="space-links">
      <p role="alert">{copyFailed?u.noCopy:u.recovery}</p>
      <button type="button" data-space-recover onClick={()=>{
        const text=recover(snapshot(),journalDirty?journal:undefined)
        failCopy(text===null);setRecovery(text)
      }}>{u.recover}</button>
    </div>}
    {recovery!==null&&<ProjectTransfer lang={lang} document={recovery} close={()=>setRecovery(null)} onImport={()=>{}}/>}
    {custom&&<section className="sw-layout" aria-label={u.settings}>
      <div>
        {(['catalog','inspector','canvasOnly'] as const).map(key=><button key={key} type="button" data-space-panel={key}
          aria-pressed={key==='canvasOnly'?layout.canvasOnly:!layout.canvasOnly&&layout[key]}
          onClick={()=>panel(key)}>{u[key]}</button>)}
        <button type="button" data-space-layout-reset onClick={()=>setView({...defaultLayout})}>{u.reset}</button>
        {focus!=='browser'&&<button type="button" data-space-focus-only aria-pressed={focus==='app'}
          onClick={()=>void fullscreen(true)}>{u.app}</button>}
        <button type="button" onClick={closeCustom}>{u.close}</button>
      </div>
      <p><strong>{u[depth]}</strong> · {u.info[depth]} {temporary?u.blocked:u.local}</p>
      <p>{u.keys}</p>
    </section>}
    {(!picture||recover||bookmark)&&<p className="space-scope">
      {!picture&&(!demo||tab==='flight')&&<span>{t.scope} <strong data-space-launch-site="baikonur">{t.site}</strong></span>}
      {demo&&!picture&&<strong data-space-demo>{u.demo}</strong>}
      {bookmark&&tab!=='research'&&<button type="button" data-space-guide-back onClick={()=>open('research')}>
        {u.guideBack}: {topicTitle(bookmark.topic,lang)}
      </button>}
      {dirty&&<span role="status">{t.unsaved}</span>}
    </p>}
    {!picture&&project.origin&&<div className="space-lesson-banner" data-space-origin={project.origin}>
      <p>{lang==='ru'?'Что станет видно выше: как изменятся горизонт и небо?':'Жоғары көтерілгенде көкжиек пен аспан қалай өзгереді?'}</p>
      {onOrigin&&<button type="button" onClick={()=>project.origin&&onOrigin(project.origin)}>
        {lang==='ru'?(project.origin==='earth'?'Вернуться к Земле в Атласе':'Вернуться в Обсерваторию'):
          (project.origin==='earth'?'Атластағы Жерге оралу':'Обсерваторияға оралу')}
      </button>}
    </div>}
    {error&&<p role="alert">{t.limitError}</p>}
    {tab==='build'&&<>
      <div className="space-lesson-banner">
        {sampleOffer&&<button type="button" data-space-create-demo disabled={dirty||saving} onClick={createDemo}>{u.sample}</button>}
        {compareSample&&<button type="button" data-space-demo-analysis onClick={()=>open('analysis')}>{u.charts}</button>}
        {depth==='basic'&&!lesson&&!sampleOffer&&!compareSample&&<p className="sw-guide">{u.guide}</p>}
        <button type="button" data-space-training-toggle aria-pressed={lesson} disabled={!lesson&&!lessonReady}
          onClick={toggleLesson}>{lesson?t.stopLesson:t.lesson}</button>
        {sampleOffer?<p>{demoFailed?u.sampleError:dirty?u.sampleWait:u.sampleInfo}</p>:
          compareSample?<p>{u.trial}</p>:depth==='expert'&&!lesson?
          <p className="sw-metrics">{u.count}: {project.design.parts.length} · {u.mass}: {fmt.format(report.mass)} {u.kg} · {u.thrust}: {fmt.format(report.thrust)} {u.newton}</p>:
          (depth!=='basic'||lesson)&&<p>{lesson?<>{t[orbitLessonBuild(project.design)]} {t.lessonIntro}</>:lessonReady?t.lessonIntro:t.keepGoal}</p>}
      </div>
      <MissionGoalPanel lang={lang} design={project.design} goal={project.goal??null} predictedFuel={project.predictedFuel??null}
        onGoalChange={goal=>setProject(p=>{
          if(goal.kind==='orbit'&&goal.altitude===ORBIT_LESSON_TARGET)return {...p,goal}
          const {training:_omit,...kept}=p
          return {...kept,goal}
        })}
        onPredictedFuelChange={predictedFuel=>setProject(p=>({...p,predictedFuel}))}/>
      <SpaceBuilder lang={lang} design={project.design} layout={layout} onLayoutChange={setView}
        depth={depth} onSelectKind={pick} session={builderSession}
        knowledge={<SpaceKnowledge section="build" lang={lang} platform={platform} kind={chosen} depth={depth} {...guide}/>}
        onChange={design=>setProject(p=>p.design===design?p:{...p,design})} onBegin={()=>open('flight')}>
        <SpaceInstruments lang={lang} design={project.design} versions={project.designs}/>
      </SpaceBuilder>
      {!!(project.design.parts.length||project.designs.length)&&<details className="space-versions">
        <summary>{t.versions} · {project.designs.length}</summary>
        <form onSubmit={e=>{e.preventDefault();retain()}}>
          <input aria-label={t.versionName} placeholder={t.versionName} maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
          <button type="submit" disabled={!name.trim()||!project.design.parts.length||project.designs.length>=MAX_DESIGNS}>{t.keep}</button>
        </form>
        {project.designs.length===MAX_DESIGNS&&<p>{t.limit}</p>}
        <ul>{project.designs.map((item,i)=><li key={i}><span>{item.name}</span> <button type="button" onClick={()=>setProject(p=>({...p,design:item.design}))}>{t.restore}</button></li>)}</ul>
      </details>}
    </>}
    {tab==='research'&&<section className="sw-research" data-space-research>
      <div className="sw-context">
        <label>{u.context}
          <select data-research-context value={topic} onChange={e=>{remember(null);study(e.target.value as typeof topic)}}>
            {(['build','flight','analysis'] as const).map(s=><option key={s} value={s}>{u[s]}</option>)}
          </select>
        </label>
        {topic==='build'&&project.design.parts.length>0&&<label>{u.part}
          <select data-research-part value={chosen??''} onChange={e=>{remember(null);pick((e.target.value||null) as Kind|null)}}>
            <option value="">{u.whole}</option>
            {[...new Set(project.design.parts.map(p=>p.kind))].map(k=><option key={k} value={k}>{PARTS[k][lang]}</option>)}
          </select>
        </label>}
      </div>
      <SpaceKnowledge lang={lang} platform={platform} section={topic} kind={topic==='build'?chosen:null} depth={depth} expanded {...guide} resume={bookmark}/>
      {!!project.design.parts.length&&<details key={depth} open={depth==='expert'||undefined}>
        <summary>{u.numbers}</summary>
        <SpaceInstruments lang={lang} design={project.design} versions={project.designs}/>
      </details>}
    </section>}
    {tab==='journal'&&(initialJournal===null?
      <p role="status" data-journal-unsupported>{lang==='ru'?'Этот формат журнала не поддерживается. При сохранении проекта записи останутся без изменений.':
        'Журналдың бұл пішіміне қолдау жоқ. Жобаны сақтағанда жазбалар өзгермейді.'}</p>:
      <SpaceJournal lang={lang} project={project} journal={journal} onChange={setJournal} depth={depth}
        onBuild={()=>open('build')} onAnalysis={(id:string)=>open('analysis',id)} onFlight={()=>open('flight')}/> )}
    {tab==='flight'&&<SpaceFlight lang={lang} platform={platform} project={project} bridge={bridge} depth={depth} onLive={()=>markLive(true)}
      onGuideExplore={followGuide} journalAvailable={initialJournal!==null}
      onChange={next=>{setProject(next);markLive(false)}} onBuild={()=>open('build')} onAnalysis={()=>open('analysis')}/>}
    {tab==='analysis'&&<Suspense fallback={<p role="status">{t.loading}</p>}><Analysis lang={lang} initialAttemptId={initialAttemptId} attempts={project.attempts} design={project.design}
      onChange={attempts=>setProject(p=>({...p,attempts}))} forecast={project.forecast} hypothesis={project.hypothesis}
      limit={project.current?MAX_ATTEMPTS-1:MAX_ATTEMPTS}
      onResume={!project.current&&project.attempts.length<MAX_ATTEMPTS?resume:undefined}/></Suspense>}
  </section>
}
