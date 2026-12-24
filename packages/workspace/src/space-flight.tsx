import {useEffect,useLayoutEffect,useMemo,useRef,useState,type MutableRefObject} from 'react'
import {SpaceAttitude,SpaceSteering,SpaceTimer,type TimedPress} from './space-piloting'
import {SpaceLunarOps} from './space-lunar-ops'
import {SpaceSkyReadout,SpaceSkyCredits} from './space-sky-readout'
import {SpaceKnowledge,type KnowledgeBookmark,type KnowledgeDestination} from './space-knowledge'
import {flightEnvironment,horizonProfile} from './space-environment'
import {terrainContactY} from './space-terrain'
import {activeDesignAtStage,analyze} from './space-engineering'
import {createShipRenderer} from './space-mesh'
import {DT,EARTH_GRAVITY,EARTH_RADIUS,launch,moonPosition,step,telemetry,type Controls,type Flight} from './space-physics'
import {paintFlightScene,resizeCanvas,type Camera,type HistoryPoint} from './space-flight-scene'
import {lessonCheckpoint,orbitLessonBuild,orbitLessonHeading,orbitLessonStep,ORBIT_LESSON_HEADING,ORBIT_LESSON_TARGET,ORBIT_LESSON_TURN} from './space-training'
import {MAX_ATTEMPTS,isTerminal,lastControls,recordTick,restoreAttempt,startAttempt,type Attempt} from './space-experiments'
import type {SpaceProject} from './space-project'
import daymap from '../../journeys/src/earth-daymap.webp'
import moonmap from '../../journeys/src/media/lunar-lroc.jpg'

export type FlightBridge={pauseAndSnapshot():Attempt|null}
type Lang='ru'|'kk'
type MissionProps={lang:Lang;platform:'web'|'desktop'|'mobile';project:SpaceProject;bridge:MutableRefObject<FlightBridge|null>;depth?:'basic'|'study'|'expert'
  journalAvailable?:boolean;onGuideExplore?:(destination:KnowledgeDestination,bookmark:KnowledgeBookmark)=>void
  onLive:()=>void;onChange:(project:SpaceProject)=>void;onBuild:()=>void;onAnalysis:()=>void}
const words={
  ru:{console:'Управление полётом',abort:'Завершить запись',start:'Начать опыт на космодроме',ignite:'Включить двигатель',shutdown:'Выключить двигатель',
    run:'Продолжить',pause:'Пауза',throttle:'Тяга, %',warp:'Скорость времени',stage:'Отделить ступень',chute:'Раскрыть парашют',stabilize:'Гасить вращение',
    nextPower:'Команда тяги новой ступени',noPower:'без тяги',
    altitude:'Высота',speed:'Скорость',horizontalSpeed:'Горизонтальная скорость',verticalSpeed:'Вертикальная скорость',mass:'Масса',fuel:'Топливо',
    flow:'Расход',acceleration:'Ускорение',periapsis:'Перицентр',apoapsis:'Апоцентр',temperature:'Температура',load:'Перегрузка',energy:'Энергия',
    time:'Время полёта',pitch:'Наклон от вертикали',camera:'Камера',near:'Аппарат',map:'Орбитальная карта',back:'В конструктор',review:'К анализу',
    noCraft:'Для старта нужна связная конструкция с командным модулем, баком и двигателем.',
    max:'Лимит сохранённых опытов. В анализе освободи место; записи не удаляются автоматически.',
    full:'Запись достигла предела. Полёт приостановлен; заверши опыт, чтобы сохранить запись.',
    forecast:'Прогноз максимальной высоты над Землёй, м',hypothesis:'Что ожидаешь и почему?',help:'W/S: тангаж, A/D: рыскание, Q/E: крен. Пробел: пауза. Управление действует, пока клавиша удерживается.',
    touch:'Стик: тангаж и рыскание',negative:'Крен влево',positive:'Крен вправо',pad:'На старте',flight:'В полёте',landed:'На поверхности',
    crashed:'Авария',orbital:'Расчётная орбита',earth:'Земля',guide:'Карта: проекция XY. Голубая линия — пройденный путь, пунктир — прогноз без тяги и сопротивления, жёлтая стрелка — нос, бирюзовая — скорость.',
    original:'В этом опыте используется сохранённая на старте конструкция.',invalid:'Не удалось восстановить точную последовательность управления.',
    preserve:'Оставить исходную запись в журнале и начать новый опыт',
    recovering:'Восстанавливаем полёт по записи…',manual:'После открытия записи двигатель выключен. Регулятор показывает настройку, а не фактическую тягу.',details:'Все приборы',
    mapCredit:'Текстура Земли: Solar System Scope / INOVE, CC BY 4.0',
    warpLimit:'При тяге или рулении ускорение ограничено ×50.',systems:'Системы',solar:'Солнечные панели',
    burnTime:'До исчерпания бака при текущем расходе',watts:'Электропотребление',generation:'Выработка панелей',moonRange:'До поверхности Луны',
    transfer:'Земля и Луна',moon:'Луна',moonOrbit:'Расчётная лунная орбита',moonSurface:'На Луне',localGuide:'Масштаб относительно указанного тела отсчёта. Прогноз не учитывает будущие манёвры.',
    transferGuide:'Земная система отсчёта. Пунктир — прогноз на четыре учебных дня без тяги и сопротивления. Точка Луны показывает её текущее положение.',
    separate:'Отделить посадочный модуль',dock:'Стыковаться',science:'Включить прибор исследований',samples:'Время замеров на Луне',
    range:'До орбитального модуля',relative:'Относительная скорость',lost:'Орбитальный модуль потерян',docked:'Стыковка выполнена',
    mission:'Цель опыта',reach:'Высота над Землёй',minPeriapsis:'Нижняя точка земной орбиты',prediction:'Твой прогноз расхода',
    burned:'Израсходовано двигателем',reserve:'Остаток к завершению',noPrediction:'не задан',goalEmpty:'Свободная проба. Цель и расчёт можно задать в конструкторе.',
    beginHelp:'На площадке выставь тягу, включи двигатель и запусти время. Наблюдай за скоростью, высотой и остатком топлива; момент отсечки выбираешь ты.',
    orbitHelp:'На орбите аппарат продолжает падать, но набирает достаточно горизонтальной скорости, чтобы не войти в атмосферу. Смотри на горизонтальную скорость и нижнюю точку траектории, а не только на высоту.',
    altitudeHelp:'На подъёме следи за вертикальной скоростью. После выключения двигателя высота ещё может расти, пока вертикальная скорость положительна.',
    current:'Сейчас',thrustActual:'Тяга',weightApprox:'Вес на площадке ≈',fuelNote:'Отделение ступени меняет остаток, но не считается сгоранием.',
    impact:'Удар о поверхность',heat:'Предельный нагрев',loadFailure:'Превышен предел нагрузки',weak:'Доступная тяга не превышает вес на стартовой площадке.',altUnit:'км',massUnit:'кг',speedUnit:'м/с',accelUnit:'м/с²',flowUnit:'кг/с',timeUnit:'с',energyUnit:'Вт·ч'},
  kk:{console:'Ұшуды басқару',abort:'Жазуды аяқтау',start:'Сынақты ғарыш айлағында бастау',ignite:'Қозғалтқышты қосу',shutdown:'Қозғалтқышты өшіру',
    run:'Жалғастыру',pause:'Кідірту',throttle:'Тарту күші, %',warp:'Уақыт жылдамдығы',stage:'Сатыны ажырату',chute:'Парашютті ашу',stabilize:'Айналуды бәсеңдету',
    nextPower:'Жаңа сатының тарту пәрмені',noPower:'тартусыз',
    altitude:'Биіктік',speed:'Жылдамдық',horizontalSpeed:'Көлденең жылдамдық',verticalSpeed:'Тік жылдамдық',mass:'Масса',fuel:'Отын',
    flow:'Шығын',acceleration:'Үдеу',periapsis:'Перицентр',apoapsis:'Апоцентр',temperature:'Температура',load:'Артық жүктеме',energy:'Энергия',
    time:'Ұшу уақыты',pitch:'Тік бағыттан ауытқу',camera:'Камера',near:'Аппарат',map:'Орбита картасы',back:'Құрастырғышқа',review:'Талдауға',
    noCraft:'Ұшу үшін командалық модулі, багы және қозғалтқышы бар жалғанған құрылым қажет.',
    max:'Сақталған сынақтар шегіне жетті. Талдау бөлімінде орын босат; жазбалар өздігінен өшірілмейді.',
    full:'Жазба шегіне жетті. Ұшу кідіртілді; жазбаны сақтау үшін сынақты аяқта.',
    forecast:'Жерден ең жоғары биіктік болжамы, м',hypothesis:'Не күтесің және неге?',help:'W/S: тангаж, A/D: бағыт, Q/E: крен. Бос орын: кідірту. Пернені басып тұрғанда басқару іске асады.',
    touch:'Тұтқа: тангаж және бағыт',negative:'Солға қисаю',positive:'Оңға қисаю',pad:'Ұшу алаңында',flight:'Ұшуда',landed:'Бетінде',
    crashed:'Апат',orbital:'Есептік орбита',earth:'Жер',guide:'Карта: XY проекциясы. Көгілдір сызық — өткен жол, үзік сызық — тарту мен кедергісіз болжам, сары жебе — аппарат тұмсығы, көгілдір жебе — жылдамдық.',
    original:'Бұл сынақта ұшар алдында сақталған құрылым қолданылады.',invalid:'Басқару кезегін дәл қалпына келтіру мүмкін болмады.',
    preserve:'Бастапқы жазбаны журналда қалдырып, жаңа сынақты бастау',
    recovering:'Ұшу жазбасы қалпына келтірілуде…',manual:'Жазба ашылғанда қозғалтқыш өшірулі. Реттегіш нақты тарту күшін емес, бапталған мәнді көрсетеді.',
    details:'Барлық аспаптар',mapCredit:'Жер текстурасы: Solar System Scope / INOVE, CC BY 4.0',
    warpLimit:'Тарту не басқару кезінде үдету ×50-мен шектеледі.',systems:'Жүйелер',solar:'Күн панельдері',
    burnTime:'Осы шығынмен бактың босауына дейін',watts:'Қуат тұтыну',generation:'Панельдер қуаты',moonRange:'Ай бетіне дейін',
    transfer:'Жер мен Ай',moon:'Ай',moonOrbit:'Айдың есептік орбитасы',moonSurface:'Ай бетінде',localGuide:'Масштаб көрсетілген санақ денесіне қатысты. Болжам кейінгі маневрлерді ескермейді.',
    transferGuide:'Жерлік санақ жүйесі. Үзік сызық — тарту мен кедергісіз төрт оқу күнінің болжамы. Ай нүктесі оның қазіргі орнын білдіреді.',
    separate:'Қону модулін ажырату',dock:'Түйістіру',science:'Зерттеу аспабын қосу',samples:'Айдағы өлшеу уақыты',
    range:'Орбиталық модульге дейін',relative:'Салыстырмалы жылдамдық',lost:'Орбиталық модуль жоғалды',docked:'Түйістіру орындалды',
    mission:'Сынақ мақсаты',reach:'Жерден биіктік',minPeriapsis:'Жер орбитасының ең төменгі нүктесі',prediction:'Отын шығыны бойынша болжамың',
    burned:'Қозғалтқыш жұмсаған отын',reserve:'Аяқтағандағы қалдық',noPrediction:'берілмеген',goalEmpty:'Еркін сынақ. Мақсат пен есепті құрастырғышта белгілеуге болады.',
    beginHelp:'Алаңда тарту күшін орнат, қозғалтқышты қосып, уақытты іске қос. Жылдамдықты, биіктікті, отын қалдығын бақыла; өшіру сәтін өзің таңда.',
    orbitHelp:'Орбитада аппарат құлай береді, бірақ көлденең жылдамдық атмосфераға түспеуге жетеді. Биіктікпен қатар көлденең жылдамдықты және жолдың ең төменгі нүктесін бақыла.',
    altitudeHelp:'Көтерілгенде тік жылдамдықты бақыла. Қозғалтқыш өшкеннен кейін де тік жылдамдық оң болса, биіктік өсе алады.',
    current:'Қазір',thrustActual:'Тарту күші',weightApprox:'Алаңдағы салмақ ≈',fuelNote:'Сатыны ажырату қалдықты өзгертеді, бірақ отын жағуға жатпайды.',
    impact:'Бетке соғылу',heat:'Шекті қызу',loadFailure:'Артық жүктеме шегі асты',weak:'Ұшу алаңында қолжетімді тарту күші салмақтан аспайды.',altUnit:'км',massUnit:'кг',speedUnit:'м/с',accelUnit:'м/с²',flowUnit:'кг/с',timeUnit:'с',energyUnit:'Вт·сағ'},
} as const
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
const keys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','Space','KeyP'])
const stable=(f:Flight|null)=>!!f&&isTerminal(f)
const restoreWords={
  ru:{pause:'Приостановить восстановление',resume:'Продолжить восстановление',paused:'Восстановление приостановлено. Запись сохранена.',throttle:'Регулятор тяги, %',below:'расчёт пересекает поверхность',last:'Разобрать последнюю запись'},
  kk:{pause:'Қалпына келтіруді кідірту',resume:'Қалпына келтіруді жалғастыру',paused:'Қалпына келтіру кідіртілді. Жазба сақталды.',throttle:'Тарту реттегіші, %',below:'есептік жол бетпен қиылысады',last:'Соңғы жазбаны талдау'},
} as const
const lessonCopy={
  ru:{
    ready:['Подготовь старт','Выставь 100% тяги, включи двигатель и запусти время. Пока аппарат разгоняется вверх, не поворачивай.'],
    climb:['Набери высоту','Поднимись к отметке поворота. Вверх — ещё не на орбиту: пока аппарат почти не движется вдоль поверхности.'],
    turn:['Поверни аппарат вправо','Запусти время на ×1 и удерживай W или кнопку тангажа вперёд до целевого угла. Время остановится у отметки. Отпусти управление.'],
    accelerate:['Набери скорость вдоль поверхности','Оставь двигатель на полной тяге, больше не поворачивай и возобнови время. Следи за горизонтальной скоростью и нижней точкой пути.'],
    cut:['Выключи двигатель','Нижняя точка орбиты уже выше цели. Что будет с аппаратом без тяги? Выключи двигатель и запусти время, чтобы проверить.'],
    coast:['Проверь орбиту по карте','Аппарат движется без тяги, а нижняя точка остаётся над целью. Открой орбитальную карту, затем заверши запись и сравни прогноз с результатом.'],
    retry:['Объясни результат и попробуй ещё','Открой анализ: сравни высоту, горизонтальную скорость и остаток топлива. Возьми новую запись, меняя одно решение.'],
    paused:'На паузе приборы показывают последний рассчитанный такт.',
    direction:'Угол носа от стартовой вертикали',height:'Высота',side:'Горизонтальная скорость',peri:'Нижняя точка',
  },
  kk:{
    ready:['Ұшуға дайындал','Тарту күшін 100%-ға қой, қозғалтқышты қосып, уақытты іске қос. Аппарат жоғары үдегенше бұрылма.'],
    climb:['Биіктік ал','Бұрылу белгісіне дейін көтеріл. Жоғары ұшу орбитаға шығу емес: аппарат әзірше бет бойымен қозғала қойған жоқ.'],
    turn:['Аппаратты оңға бұр','Уақытты ×1-де іске қосып, W пернесін не тангаж батырмасын нысана бұрышына дейін басып тұр. Белгіде уақыт кідіреді. Басқаруды босат.'],
    accelerate:['Бет бойымен жылдамдық жина','Толық тарту күшін қалдыр, бұрылмай уақытты жалғастыр. Көлденең жылдамдық пен жолдың ең төменгі нүктесін бақыла.'],
    cut:['Қозғалтқышты өшір','Орбитаның ең төменгі нүктесі мақсаттан жоғары. Тартусыз аппарат не істейді? Өшіріп, уақытты жалғастыр да тексер.'],
    coast:['Орбитаны картадан тексер','Аппарат тартусыз қозғалады, ал ең төменгі нүкте мақсаттан жоғары. Картаны аш, жазбаны аяқта да, болжамды нәтижемен салыстыр.'],
    retry:['Нәтижені түсіндір де, қайталап көр','Талдауды аш: биіктікті, көлденең жылдамдықты және отын қалдығын салыстыр. Жаңа жазбада бір шешімді өзгерт.'],
    paused:'Кідірісте аспаптар соңғы есептелген тактіні көрсетеді.',
    direction:'Бастапқы тік бағыттан ауытқу',height:'Биіктік',side:'Көлденең жылдамдық',peri:'Ең төменгі нүкте',
  },
} as const
type Pulse={stage?:boolean;parachute?:boolean;separate?:boolean;dock?:boolean}
const explain:Record<string,readonly [string,string]>={
  altitude:['Расстояние от центра текущего тела минус его радиус. Высота не означает, что аппарат вышел на орбиту.',
    'Ағымдағы дененің орталығына дейінгі қашықтықтан радиусы алынады. Биіктік орбитаға шығуды білдірмейді.'],
  speed:['Модуль вектора скорости относительно текущего тела. Нос может быть направлен иначе.',
    'Ағымдағы денеге қатысты жылдамдық векторының модулі. Аппарат тұмсығының бағыты басқа болуы мүмкін.'],
  mass:['Масса оставшихся деталей и всего топлива. Расход топлива и отделение меняют её.',
    'Қалған бөлшектер мен барлық отынның массасы. Отын шығыны мен сатыларды ажырату оны өзгертеді.'],
  fuel:['Сумма топлива всех прикреплённых ступеней; двигатель использует топливо активной ступени.',
    'Жалғанған сатылардағы отынның қосындысы; қозғалтқыш белсенді сатының отынын жұмсайды.'],
  flow:['Расход в активной ступени: сколько килограммов топлива ушло за секунду при текущей тяге.',
    'Белсенді сатының шығыны: осы тарту күшінде секундына жұмсалатын отын, кг.'],
  verticalSpeed:['Проекция скорости вдоль местной вертикали. Отрицательное число означает снижение.',
    'Жылдамдықтың жергілікті тік бағыттағы проекциясы. Теріс мән төмендеуді көрсетеді.'],
  periapsis:['Нижняя точка мгновенной расчётной орбиты. Отрицательное значение означает пересечение поверхности в двухтельном приближении.',
    'Лездік есептік орбитаның ең төменгі нүктесі. Теріс мән екі денелік жуықтауда бетпен қиылысуды білдіреді.'],
  apoapsis:['Верхняя точка мгновенной расчётной орбиты. У незамкнутой траектории её нет.',
    'Лездік есептік орбитаның ең жоғарғы нүктесі. Тұйықталмаған траекторияда бұл нүкте жоқ.'],
  load:['Негравитационное ускорение в долях стандартного g; на опоре учитывается реакция поверхности.',
    'Гравитациядан өзге үдеу стандартты g үлесімен беріледі; тіректе беттің реакциясы ескеріледі.'],
}

export function SpaceFlight({lang,platform,project,bridge,depth,journalAvailable,onGuideExplore,onLive,onChange,onBuild,onAnalysis}:MissionProps){
  const t=words[lang]
  const rw=restoreWords[lang]
  const [initial]=useState(()=>project.current?structuredClone(project.current):null)
  const recording=useRef<Attempt|null>(initial)
  const actual=useRef<Flight|null>(null)
  const [frame,screen]=useState<Flight|null>(null)
  const [recovering,setRecovering]=useState(!!initial)
  const [restoreTicks,setRestoreTicks]=useState(0)
  const [restorePaused,setRestorePaused]=useState(false)
  const restorer=useRef<ReturnType<typeof restoreAttempt>|null>(null)
  const [running,setRunning]=useState(false)
  const play=useRef(false)
  const [engine,setEngine]=useState(false)
  const [throttle,setThrottle]=useState(initial?Math.round(lastControls(initial).throttle*100):0)
  const [warp,setWarp]=useState(1)
  const [stabilize,setStabilize]=useState(initial&&initial.ticks>0?lastControls(initial).stabilize!==false:true)
  const [solar,setSolar]=useState(initial?lastControls(initial).solar!==false:true)
  const [science,setScience]=useState(initial?lastControls(initial).science===true:false)
  const [camera,setCamera]=useState<Camera>('near')
  const [instrument,setInstrument]=useState('')
  const [error,setError]=useState(false)
  const [overflow,setOverflow]=useState(false)
  const [forecastText,setForecastText]=useState(project.forecast===null?'':String(project.forecast))
  const [hypothesis,setHypothesis]=useState(project.hypothesis)
  const down=useRef(new Set<string>())
  const touch=useRef({pitch:0,yaw:0,roll:0,id:null as number|null})
  const pulse=useRef<Pulse>({})
  const timer=useRef<TimedPress|null>(null)
  const moonSeen=useRef(false)
  const dirty=useRef(false)
  const activeDesign=recording.current?.design??project.design
  const launchDesign=useMemo(()=>analyze(activeDesign),[activeDesign])
  const vehicle=launchDesign.vehicle
  const power=engine?throttle/100:0
  const training=project.training==='orbit'&&orbitLessonBuild(activeDesign)==='ready'
  const options=useRef({power,warp,stabilize,solar,science,onLive,training,armed:engine,overflow})
  options.current={power,warp,stabilize,solar,science,onLive,training,armed:engine,overflow}
  const readout=frame?telemetry(vehicle,frame):null
  const lesson=training&&frame&&readout?orbitLessonStep(frame,readout,engine):null
  const instruction=lesson&&lessonCopy[lang][lesson]
  const attachedStages=frame?vehicle.stages.slice(frame.stage,frame.orbiter?frame.stage+1:undefined):[]
  const hasSolar=attachedStages.some(s=>s.solar>0),hasScience=attachedStages.some(s=>s.science)
  const canRecord=!recording.current&&launchDesign.canLaunch&&!error&&project.attempts.length<MAX_ATTEMPTS
  const pos=useRef<HistoryPoint[]>([])
  const holder=useRef<HTMLDivElement>(null)
  const globe=useRef<HTMLCanvasElement>(null)
  const craft=useRef<HTMLCanvasElement>(null)
  const textures=useRef<{earth:HTMLImageElement|null;moon:HTMLImageElement|null}>({earth:null,moon:null})
  const painter=useRef<ReturnType<typeof createShipRenderer>|null>(null)

  useEffect(()=>{
    if(!initial)return
    let active=true
    const job=restoreAttempt(initial,tick=>{if(active)setRestoreTicks(tick)})
    restorer.current=job
    void job.result.then(result=>{
      if(!active)return
      actual.current=result.flight
      moonSeen.current=result.moonSeen
      pos.current=result.track
      screen(result.flight);setRecovering(false)
    }).catch(()=>{
      if(active){setError(true);setRecovering(false)}
    })
    return ()=>{active=false;job.cancel();if(restorer.current===job)restorer.current=null}
  },[initial])

  function toggleRestore(){
    const job=restorer.current
    if(!job)return
    if(restorePaused)job.resume()
    else job.pause()
    setRestorePaused(!restorePaused)
  }

  function playing(next:boolean){
    play.current=next
    setRunning(next)
    if(!next){
      timer.current=null
      if(actual.current)screen(actual.current)
      down.current.clear();touch.current={pitch:0,yaw:0,roll:0,id:null};pulse.current={}
    }
  }
  useLayoutEffect(()=>{
    bridge.current={pauseAndSnapshot(){
      playing(false)
      if(actual.current)screen(actual.current)
      dirty.current=false
      return recording.current?structuredClone(recording.current):null
    }}
    return ()=>{bridge.current=null;play.current=false}
  },[bridge])
  useEffect(()=>{
    const clear=()=>{down.current.clear();touch.current={pitch:0,yaw:0,roll:0,id:null}}
    const halt=()=>playing(false)
    const onHide=()=>{if(document.hidden)halt()}
    window.addEventListener('blur',halt)
    document.addEventListener('visibilitychange',onHide)
    const input=(e:KeyboardEvent)=>{
      if(!keys.has(e.code)||e.altKey||e.ctrlKey||e.metaKey)return
      const target=e.target instanceof HTMLElement?e.target:null
      if(target?.closest('input:not([type=range],[type=checkbox]),select,textarea,[contenteditable],[data-space-knowledge]')||
        e.code==='Space'&&target?.closest('button,a,input,select,summary'))return
      if(!recording.current||!actual.current||options.current.overflow)return
      e.preventDefault()
      if(e.code==='Space'||e.code==='KeyP'){
        if(!e.repeat&&!stable(actual.current))playing(!play.current)
      }else if(play.current&&!timer.current)down.current.add(e.code)
    }
    const up=(e:KeyboardEvent)=>down.current.delete(e.code)
    window.addEventListener('keydown',input);window.addEventListener('keyup',up)
    return ()=>{clear();window.removeEventListener('blur',halt);document.removeEventListener('visibilitychange',onHide);window.removeEventListener('keydown',input);window.removeEventListener('keyup',up)}
  },[])
  useEffect(()=>{
    if(!running)return
    let raf=0,last=0,budget=0,lastPaint=0
    function animate(ts:number){
      if(!play.current)return
      const f=actual.current,a=recording.current
      if(!f||!a)return
      const {power,warp,stabilize,solar,science,onLive,training,armed}=options.current
      let lesson=training?orbitLessonStep(f,telemetry(vehicle,f),armed):undefined
      const u=timer.current??touch.current
      const active=power>0||down.current.size>0||!!(u.pitch||u.yaw||u.roll||Object.keys(pulse.current).length)
      const rate=lesson==='turn'?1:active?Math.min(warp,50):warp, started=performance.now()
      budget+=last?Math.min((ts-last)/1000,.10)*rate:0;last=ts
      let next=f,steps=0
      while(budget>=DT&&steps<2000&&!stable(next)){
        const held=down.current, axes=u
        const control:Controls={throttle:power,stabilize,solar,science,
          pitch:clamp(Number(held.has('KeyW'))-Number(held.has('KeyS'))+axes.pitch,-1,1),
          yaw:clamp(Number(held.has('KeyD'))-Number(held.has('KeyA'))+axes.yaw,-1,1),
          roll:clamp(Number(held.has('KeyE'))-Number(held.has('KeyQ'))+axes.roll,-1,1),...pulse.current}
        const result=step(vehicle,next,control)
        try{recordTick(a,control,result)}catch{setOverflow(true);playing(false);break}
        pulse.current={}
        next=result;actual.current=next
        if(next.body==='moon')moonSeen.current=true
        const stride=rate>=250?Math.floor(rate/10)*20:20
        if(next.tick%stride===0){pos.current.push({time:next.time,position:next.position});if(pos.current.length>720)pos.current.shift()}
        if(!dirty.current){dirty.current=true;onLive()}
        budget-=DT;steps++
        if(timer.current&&next.tick>=timer.current.end){playing(false);break}
        if(training){
          const nextLesson=orbitLessonStep(next,telemetry(vehicle,next),armed)
          if(lessonCheckpoint(lesson,nextLesson)){
            if(nextLesson==='turn')setWarp(1)
            playing(false);break
          }
          lesson=nextLesson
        }
        if(steps%64===0&&performance.now()-started>6){budget=Math.min(budget,DT);break}
      }
      if(steps===2000)budget=Math.min(budget,DT)
      if(stable(next)&&play.current)playing(false)
      if(ts-lastPaint>=100||!play.current){screen(next);lastPaint=ts}
      if(play.current)raf=requestAnimationFrame(animate)
    }
    raf=requestAnimationFrame(animate)
    return ()=>cancelAnimationFrame(raf)
  },[running,vehicle])

  useEffect(()=>{
    const images=(['earth','moon'] as const).map((id,i)=>{
      if(textures.current[id])return null
      const img=new Image()
      img.onload=()=>{textures.current[id]=img;paint()}
      img.src=i?moonmap:daymap
      return img
    })
    function paint(){if(globe.current)paintFlightScene(globe.current,actual.current,camera,pos.current,textures.current,vehicle)}
    const resize=new ResizeObserver(paint)
    if(holder.current)resize.observe(holder.current)
    paint()
    return ()=>{resize.disconnect();images.forEach(img=>{if(img)img.onload=null})}
  },[camera,vehicle])
  useEffect(()=>{
    const c=craft.current
    if(!c)return
    try{painter.current=createShipRenderer(c,activeDesignAtStage(activeDesign,frame?.stage??0,!!frame?.orbiter))}catch{painter.current=null}
    return ()=>{painter.current?.dispose();painter.current=null}
  },[activeDesign,frame?.stage,!!frame?.orbiter,camera])
  useEffect(()=>{
    const draw=()=>{
      if(globe.current)paintFlightScene(globe.current,frame,camera,pos.current,textures.current,vehicle)
      const c=craft.current
      if(c&&painter.current&&c.clientWidth&&c.clientHeight){
        resizeCanvas(c)
        // The contact solver is point-like. Place the lowest visible part on
        // the drawn surface without changing the recovered physical pose.
        const view=holder.current
        const contact=frame?.status==='landed'&&view?
          (terrainContactY(horizonProfile(flightEnvironment(frame),view.clientWidth,view.clientHeight).horizonY,view.clientHeight)-c.offsetTop)*c.height/c.clientHeight:
          undefined
        painter.current.draw({...bodyPose(frame),ground:contact,exhaust:running&&(readout?.flow??0)>0?power:0})
      }
    }
    draw()
    const resize=new ResizeObserver(draw)
    if(holder.current)resize.observe(holder.current)
    return ()=>resize.disconnect()
  },[frame,power,running,camera,activeDesign,readout?.flow,vehicle])

  function runFor(press:TimedPress){
    const f=actual.current
    if(overflow||training||play.current||!f||stable(f)||press.end<=f.tick)return
    timer.current=press
    playing(true)
  }

  function action(key:keyof Pulse){
    if(overflow)return
    if(play.current){pulse.current[key]=true;return}
    // The next frame at high warp may be minutes too late. A paused switch
    // uses one normal tick, validated against the actual paused instant.
    const f=actual.current,a=recording.current
    if(training||!a||!f||stable(f))return
    const data=telemetry(vehicle,f)
    if(key==='stage'&&(f.orbiter||f.stage+1>=vehicle.stages.length)||
      key==='dock'&&!data.canDock||key==='separate'&&!data.canSeparate||
      key==='parachute'&&!data.canDeploy)return
    const control:Controls={throttle:key==='stage'?power:0,[key]:true,stabilize,solar,science}
    const next=step(vehicle,f,control)
    if(key==='dock'&&!next.docked||key==='separate'&&!next.orbiter||
      key==='stage'&&next.stage===f.stage||key==='parachute'&&!next.parachute)return
    try{recordTick(a,control,next)}catch{setOverflow(true);return}
    actual.current=next
    if(next.body==='moon')moonSeen.current=true
    if(key!=='stage')setEngine(false)
    screen(next)
    if(!dirty.current){dirty.current=true;onLive()}
  }

  function begin(){
    if(!canRecord)return
    const forecast=forecastText.trim()===''?null:Number(forecastText)
    if(forecast!==null&&(!Number.isFinite(forecast)||forecast<0||forecast>1e10))return
    if(/[\uD800-\uDFFF]/u.test(hypothesis))return
    const plan=project.goal?{goal:project.goal,predictedFuel:project.predictedFuel??null}:undefined
    const a=startAttempt(project.design,forecast,hypothesis,plan)
    recording.current=a
    const f=launch(vehicle)
    actual.current=f;screen(f);pos.current=[];moonSeen.current=false
    setOverflow(false);setEngine(false);setThrottle(0);setSolar(true);setScience(false)
    onChange({...project,current:structuredClone(a),forecast,hypothesis})
  }
  function finish(){
    const a=recording.current
    if(!a||project.attempts.length>=MAX_ATTEMPTS)return
    playing(false)
    onChange({...project,current:null,attempts:a.ticks>0?[...project.attempts,structuredClone(a)]:project.attempts})
    actual.current=null;recording.current=null;dirty.current=false;screen(null);pos.current=[];moonSeen.current=false
    setEngine(false);setThrottle(0);setOverflow(false);setError(false)
  }
  function editForecast(text:string){
    setForecastText(text)
    const forecast=text.trim()===''?null:Number(text)
    if((forecast===null||Number.isFinite(forecast)&&forecast>=0&&forecast<=1e10)&&forecast!==project.forecast)
      onChange({...project,forecast})
  }
  function editHypothesis(text:string){
    setHypothesis(text)
    if(!/[\uD800-\uDFFF]/u.test(text)&&text!==project.hypothesis)onChange({...project,hypothesis:text})
  }
  const fmt=new Intl.NumberFormat(lang==='ru'?'ru':'kk',{maximumFractionDigits:2})
  const value=(n:number,unit='')=>Number.isFinite(n)?fmt.format(n)+(unit?' '+unit:''):'—'
  const plan=recording.current?.plan??(!recording.current&&project.goal?{goal:project.goal,predictedFuel:project.predictedFuel??null}:null)
  const goal=plan?.goal
  const earthHeight=frame?Math.max(0,Math.hypot(frame.position.x,frame.position.y,frame.position.z)-EARTH_RADIUS):null
  const currentProgress=goal?.kind==='orbit'?(frame?.body==='earth'&&readout?.orbit?readout.periapsis:null):earthHeight
  const readings=readout?([
    ['altitude',t.altitude,value(readout.altitude/1000,t.altUnit),readout.altitude],['speed',t.speed,value(readout.speed,t.speedUnit),readout.speed],
    ['mass',t.mass,value(readout.mass,t.massUnit),readout.mass],['fuel',t.fuel,value(readout.fuel,t.massUnit),readout.fuel],
    ['flow',t.flow,value(readout.flow,t.flowUnit),readout.flow],['verticalSpeed',t.verticalSpeed,value(readout.verticalSpeed,t.speedUnit),readout.verticalSpeed],
    ['horizontalSpeed',t.horizontalSpeed,value(readout.horizontalSpeed,t.speedUnit),readout.horizontalSpeed],
    ['acceleration',t.acceleration,value(readout.acceleration,t.accelUnit),readout.acceleration],['pitch',t.pitch,value(readout.pitch,'°'),readout.pitch],
    ['periapsis',t.periapsis,value(readout.periapsis/1000,t.altUnit),readout.periapsis],['apoapsis',t.apoapsis,readout.apoapsis===-1?'—':value(readout.apoapsis/1000,t.altUnit),readout.apoapsis],
    ['temperature',t.temperature,value(readout.temperature,'K'),readout.temperature],['load',t.load,value(readout.load,'g'),readout.load],
    ['energy',t.energy,value(readout.energy/3600,t.energyUnit),readout.energy],
    ['burnTime',t.burnTime,readout.remainingTime===null?'—':value(readout.remainingTime,t.timeUnit),readout.remainingTime??NaN],
    ['distanceToMoon',t.moonRange,value(readout.distanceToMoon/1000,t.altUnit),readout.distanceToMoon],
    ['consumption',t.watts,value(frame?.consumption??0,'W'),frame?.consumption??0],
    ['generation',t.generation,value(frame?.generation??0,'W'),frame?.generation??0],
    ['range',t.range,readout.range===null?'—':value(readout.range,'m'),readout.range??NaN],
    ['relative',t.relative,readout.relativeSpeed===null?'—':value(readout.relativeSpeed,t.speedUnit),readout.relativeSpeed??NaN],
    ['samples',t.samples,value(frame?.samples??0,t.timeUnit),frame?.samples??0],
  ] as const):[]
  const readingElements=(items:readonly (readonly [string,string,string,number])[])=>items.map(([id,key,val,n])=><div key={id}>
    <dt>{explain[id]?<button type="button" className="space-instrument-help" aria-pressed={instrument===id} onClick={()=>setInstrument(x=>x===id?'':id)}>{key} ⓘ</button>:key}</dt>
    <dd data-space-reading={id} data-value={Number.isFinite(n)?n:undefined}>{val}</dd>
  </div>)
  const canAct=!!frame&&!stable(frame)&&!overflow&&(running||!training)
  const reason=frame?.reason==='impact'?t.impact:frame?.reason==='heat'?t.heat:frame?.reason==='load'?t.loadFailure:null
  const weak=frame?.status==='pad'&&readout&&readout.flow>0&&readout.thrust<=readout.mass*EARTH_GRAVITY
  const issue=frame?.reason==='impact'||frame?.reason==='heat'||frame?.reason==='load'?frame.reason:weak?'weak':undefined
  return <div data-space-console className="space-flight" data-platform={platform} aria-label={t.console}>
    <div className="space-screen" ref={holder}>
      <canvas ref={globe} aria-hidden="true"/>
      <canvas className="space-craft" ref={craft} hidden={camera!=='near'||recovering} aria-hidden="true"/>
      {recovering&&<div className="space-screen-restoring" aria-hidden="true">{restorePaused?rw.paused:t.recovering}</div>}
      <div className="space-camera" role="group" aria-label={t.camera}>
        <button type="button" data-space-camera="near" aria-pressed={camera==='near'} onClick={()=>setCamera('near')}>{t.near}</button>
        <button type="button" data-space-camera="map" aria-pressed={camera==='map'} onClick={()=>setCamera('map')}>{t.map}</button>
        <button type="button" data-space-camera="transfer" aria-pressed={camera==='transfer'} onClick={()=>setCamera('transfer')}>{t.transfer}</button>
      </div>
      {camera==='near'&&frame&&readout&&<SpaceAttitude lang={lang} frame={frame} readout={readout}/>}
      {frame&&<div className="space-hud" data-space-flight-status={frame.status} data-space-time={frame.time} data-space-orbit={readout?.orbit?'yes':'no'}>
        <b>{readout?.orbit?(frame.body==='moon'?t.moonOrbit:t.orbital):frame.body==='moon'&&frame.status==='landed'?t.moonSurface:t[frame.status]}</b>
        <span>{frame.body==='moon'?t.moon:t.earth} · {value(frame.time,t.timeUnit)} · {value((readout?.altitude??0)/1000,t.altUnit)}</span>
      </div>}
    </div>
    <div className="space-console">
      {camera==='map'&&<p>{t.guide} {t.localGuide}</p>}
      {camera==='transfer'&&<p>{t.transferGuide}</p>}
      {frame?.orbiter?.lost&&<p role="status">{t.lost}</p>}
      {frame?.docked&&<p role="status">{t.docked}</p>}
      {reason&&<p role="status">{reason}</p>}
      {weak&&readout&&
        <p role="status" data-space-pad-diagnosis>{t.weak} {t.thrustActual}: {value(readout.thrust,'N')}. {t.weightApprox} {value(readout.mass*EARTH_GRAVITY,'N')}.</p>}
      {issue&&<SpaceKnowledge lang={lang} platform={platform} section="flight" depth={depth} issue={issue}
        hasAttempts={project.attempts.length>0} journalAvailable={journalAvailable} onExplore={onGuideExplore}/>}
      {lesson&&instruction&&frame&&readout&&<section className="space-lesson-hint" data-space-training-step={lesson}>
        <div role="status"><strong>{instruction[0]}</strong><p>{instruction[1]}</p></div>
        {lesson==='climb'&&<p>{lessonCopy[lang].height}: {value(readout.altitude/1000,t.altUnit)} / {value(ORBIT_LESSON_TURN/1000,t.altUnit)}</p>}
        {lesson==='turn'&&<p>{lessonCopy[lang].direction}: {value(orbitLessonHeading(frame),'°')} / {ORBIT_LESSON_HEADING}°</p>}
        {(lesson==='accelerate'||lesson==='cut'||lesson==='coast')&&<p>{lessonCopy[lang].side}: {value(readout.horizontalSpeed,t.speedUnit)} · {lessonCopy[lang].peri}: {readout.periapsis<0?rw.below:value(readout.periapsis/1000,t.altUnit)} / {value(ORBIT_LESSON_TARGET/1000,t.altUnit)}</p>}
      </section>}
      {error&&<p role="alert">{t.invalid}</p>}
      {error&&recording.current&&<button type="button" disabled={project.attempts.length>=MAX_ATTEMPTS} onClick={finish}>{t.preserve}</button>}
      {overflow&&<p role="alert">{t.full}</p>}
      {goal?<details className="space-goal-readout" open={!frame||undefined} data-space-goal-summary>
        <summary>{t.mission} · {goal.name||<>
          {goal.kind==='orbit'?t.minPeriapsis:t.reach} · {goal.altitude%1000===0?value(goal.altitude/1000,t.altUnit):value(goal.altitude,'м')}
        </>}</summary>
        <p>{goal.kind==='orbit'?t.minPeriapsis:t.reach}: {value(goal.altitude,'m')}.
          {currentProgress!==null&&currentProgress!==undefined?(' '+t.current+': '+value(currentProgress,'m')+'.'):''}</p>
        <p>{t.reserve}: {value(goal.reserve,t.massUnit)}. {t.prediction}: {plan?.predictedFuel==null?t.noPrediction:value(plan.predictedFuel,t.massUnit)}.
          {frame?(' '+t.burned+': '+value(frame.burned,t.massUnit)+'.'):''}</p>
        <p>{goal.kind==='orbit'?t.orbitHelp:t.altitudeHelp} {t.fuelNote}</p>
      </details>:!frame&&<p>{t.goalEmpty}</p>}
      {!recording.current&&<div className="space-preflight">
        <label>{t.forecast}<input type="number" min="0" max="10000000000" value={forecastText} onChange={e=>editForecast(e.target.value)}/></label>
        <label>{t.hypothesis}<textarea maxLength={500} value={hypothesis} onChange={e=>editHypothesis(e.target.value)}/></label>
        <button type="button" data-space-start onClick={begin} disabled={!canRecord}>{t.start}</button>
        {!launchDesign.canLaunch&&<p>{t.noCraft}</p>}
        {project.attempts.length>=MAX_ATTEMPTS&&<p>{t.max}</p>}
      </div>}
      {recovering&&initial&&<div className="space-restore">
        <p role="status">{restorePaused?rw.paused:t.recovering}</p>
        <progress data-space-restore-ticks={restoreTicks} aria-label={t.recovering} value={restoreTicks} max={Math.max(1,initial.ticks)}/>
        <output>{Math.floor(100*restoreTicks/Math.max(1,initial.ticks))}%</output>
        <button type="button" data-space-restore-toggle aria-pressed={restorePaused} onClick={toggleRestore}>{restorePaused?rw.resume:rw.pause}</button>
      </div>}
      {!!recording.current&&!!frame&&!recovering&&<>
        {initial&&!engine&&!running&&!stable(frame)&&<p>{t.manual}</p>}
        {!running&&frame.tick>0&&<p>{lessonCopy[lang].paused}</p>}
        {JSON.stringify(project.design)!==JSON.stringify(activeDesign)&&<p>{t.original}</p>}
        <div className="space-pilot">
          <button type="button" data-space-play aria-pressed={running} disabled={stable(frame)||overflow} onClick={()=>playing(!play.current)}>{running?t.pause:t.run}</button>
          <button type="button" data-space-ignite aria-pressed={engine} disabled={stable(frame)||overflow} onClick={()=>setEngine(x=>!x)}>{engine?t.shutdown:t.ignite}</button>
          <label>{rw.throttle} <output>{throttle}%</output><input data-space-throttle aria-label={rw.throttle} type="range" min="0" max="100" value={throttle} onChange={e=>setThrottle(+e.target.value)}/></label>
          <label>{t.warp}<select data-space-warp value={warp} onChange={e=>setWarp(Number(e.target.value))}>
            {[1,5,20,50,250,1000,5000].map(r=><option key={r} value={r} disabled={lesson==='turn'&&r!==1}>×{r}</option>)}
          </select></label>
          <button type="button" data-space-stage disabled={!canAct||!!frame.orbiter||frame.stage+1>=vehicle.stages.length} onClick={()=>action('stage')}>
            {t.stage}{!running&&canAct&&!frame.orbiter&&frame.stage+1<vehicle.stages.length&&<> · +{value(DT,t.timeUnit)} · {t.nextPower}: {value(power*100)}%</>}
          </button>
          <button type="button" data-space-deploy disabled={!canAct||!readout?.canDeploy} onClick={()=>action('parachute')}>
            {t.chute}{!running&&canAct&&readout?.canDeploy&&<> · +{value(DT,t.timeUnit)} · {t.noPower}</>}
          </button>
          <label><input type="checkbox" checked={stabilize} onChange={e=>setStabilize(e.target.checked)}/>{t.stabilize}</label>
        </div>
        {frame.status==='pad'&&frame.time===0&&<p>{t.beginHelp}</p>}
        {warp>50&&<p>{t.warpLimit}</p>}
        {canAct&&!training&&<SpaceTimer lang={lang} tick={frame.tick} power={power} running={running} active={timer.current} onStart={runFor}/>}
        <details><summary>{t.systems}</summary>
          <label><input type="checkbox" checked={hasSolar&&solar} disabled={!hasSolar}
            onChange={e=>setSolar(e.target.checked)}/>{t.solar}</label>
          <label><input type="checkbox" checked={hasScience&&science} disabled={!hasScience}
            onChange={e=>setScience(e.target.checked)}/>{t.science}</label>
        </details>
        {readout&&(camera==='transfer'||frame.body==='moon'||moonSeen.current)&&
          <SpaceLunarOps lang={lang} frame={frame} data={readout} visited={moonSeen.current} running={running} science={science}
            hasScience={hasScience} onScience={setScience} onSeparate={canAct?()=>action('separate'):undefined} onDock={canAct?()=>action('dock'):undefined}/>}
        <SpaceSteering lang={lang} running={running&&!timer.current} touch={touch} held={down}/>
        <p className="space-keywords">{t.help}</p>
        <dl className="space-readout">{readingElements(readings.slice(0,6))}</dl>
        <details><summary>{t.details}</summary><dl className="space-readout">{readingElements(readings.slice(6))}</dl></details>
        {readout&&<SpaceSkyReadout lang={lang} frame={frame} readout={readout}/>}
        {readout&&!issue&&<SpaceKnowledge lang={lang} platform={platform} section="flight" depth={depth}
          topic={frame.body==='moon'?'moon':readout.orbit?'orbit':'sky'}
          hasAttempts={project.attempts.length>0} journalAvailable={journalAvailable} onExplore={onGuideExplore}/>}
        {instrument&&<p role="status">{explain[instrument]?.[lang==='ru'?0:1]}</p>}
        <button type="button" data-space-finish onClick={finish}>{t.abort}</button>
      </>}
      <SpaceSkyCredits lang={lang} platform={platform}/>
      <div className="space-links"><button type="button" onClick={onBuild}>{t.back}</button><button type="button" onClick={onAnalysis}>{!recording.current&&project.attempts.length?rw.last:t.review}</button></div>
    </div>
  </div>
}

// Camera axes follow the local surface normal, not the global departure axes.
function bodyPose(f:Flight|null){
  if(!f)return {}
  type V=Flight['position']
  const cross=(a:V,b:V)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
  const norm=(v:V)=>{const k=1/Math.hypot(v.x,v.y,v.z);return {x:v.x*k,y:v.y*k,z:v.z*k}}
  const dot=(a:V,b:V)=>a.x*b.x+a.y*b.y+a.z*b.z
  const c=f.body==='moon'?moonPosition(f.time):{x:0,y:0,z:0}
  const up=norm({x:f.position.x-c.x,y:f.position.y-c.y,z:f.position.z-c.z})
  const right=norm(cross(up,Math.abs(up.z)<.99?{x:0,y:0,z:1}:{x:0,y:1,z:0}))
  const facing=cross(right,up)
  const local=(v:V)=>({x:dot(v,right),y:dot(v,up),z:dot(v,facing)})
  return {nose:local(f.nose),right:local(f.right)}
}
