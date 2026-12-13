import {useId, useLayoutEffect, useRef, useState} from 'react'
import type {Language, ReadingMode} from './model'
import type {EarthState} from './earth-model'
import {
  compare, endpoint, evidenceReport, isEarthEvidenceSnapshot, wording,
  type Branch, type EarthEvidenceSnapshot, type Pair, type RecordState, type Run,
} from './earth-evidence-state'
import './earth-evidence.css'

type Props = {
  lang: Language
  depth: ReadingMode
  site?: boolean
  fresh?: boolean
  state: EarthState
  onChange: (state:EarthState) => void
  onEvidence?: (pair:{ru:string;kk:string}, state:EarthState, snapshot:EarthEvidenceSnapshot) => void
  replay?:{snapshot?:EarthEvidenceSnapshot;state:EarthState}
}

// The private working record stores only the two choices, not coordinates,
// inferred interests, scores or purported measurements. Recompute the samples
// with the same versioned Earth model as the globe on each replay.
function load(key:string, branch:Branch, replay:Props['replay']): {raw:string|null; record:RecordState|null; temporary:boolean} {
  if (replay) {
    const {snapshot,state}=replay
    const record=isEarthEvidenceSnapshot(snapshot,state)&&snapshot.branch===branch ?
      {prediction:snapshot.prediction,step:snapshot.step} : null
    return {raw:null,record,temporary:false}
  }
  try {
    const raw=sessionStorage.getItem(key)
    if (raw===null) return {raw, record:null, temporary:false}
    const r=raw.length<128 && JSON.parse(raw)
    if (r && Object.keys(r).length===2 && (r.prediction==='parallel'||r.prediction==='diverge') &&
      ['forecast','first','control','contrast'].includes(r.step)) {
      return {raw, record:r as RecordState, temporary:false}
    }
  } catch { /* Keep unfamiliar, broken or inaccessible entries intact. */ }
  return {raw:null, record:null, temporary:true}
}

export function EarthEvidence(props:Props) {
  // A new Site link is not a replay of the learner's previous prediction.
  // Consume this only on arrival, not when switching layers in the same view.
  const [arrival,setArrival]=useState(!!props.site && !!props.fresh && !props.replay)
  useLayoutEffect(()=>{if (arrival) setArrival(false)},[arrival])
  const mode=props.state.mode
  if (mode!=='motion'&&mode!=='atmosphere') return null
  const replay=props.replay
  const key=replay?mode+':saved:'+JSON.stringify(replay):mode
  return <Experiment {...props} fresh={arrival} branch={mode} key={key}/>
}

function Experiment({state,branch,depth,lang,onChange,onEvidence,replay,site,fresh}:Props&{branch:Branch}) {
  const key='bagyt:earth-evidence:v1:'+(site&&branch==='motion'?'site:':'')+branch
  const [session,setSession]=useState(()=>load(key,branch,replay))
  const incoming=useRef(fresh)
  useLayoutEffect(()=>{
    if (!incoming.current) return
    incoming.current=false
    // Use the same guarded write as a manual reset. A malformed or newer
    // record is never deleted, nor is the separate ordinary Atlas experiment.
    if (session.record) save(null)
  },[])
  const {record,temporary}=session
  const id=useId()
  const air=branch==='atmosphere'
  const {t,forecast,describe,finding,limit,rounding}=wording(lang,branch)
  const first=record && record.step!=='forecast'?compare(state,branch,'first'):null
  const counter=record?.step==='control'||record?.step==='contrast'?record.step:null
  const second=counter?compare(state,branch,counter):null
  const opposite=!!first && !!second && first.delta*second.delta<0
  function save(next:RecordState|null) {
    // Exploring a replay is transient. Never write back to the saved Guide
    // or to the separate in-progress experiment in this tab.
    if (replay) {
      setSession({raw:null,record:next,temporary:false})
      return
    }
    const raw=next?JSON.stringify(next):null
    let local=false
    try {
      if (!temporary && sessionStorage.getItem(key)===session.raw) {
        if (raw===null) sessionStorage.removeItem(key)
        else sessionStorage.setItem(key,raw)
        local=true
      }
    } catch { /* The globe and both comparisons still work without storage. */ }
    setSession({raw,record:next,temporary:!local})
  }
  function run(step:Run) {
    if (!record) return
    save({prediction:record.prediction,step})
    onChange(endpoint(state,branch,step,true))
  }
  function row(pair:Pair, position:'first'|'second') {
    const {label,change,barometer}=describe(pair)
    // Diverging bars share a zero and a fixed scale, never a per-row maximum.
    const extent=50*Math.abs(pair.delta)/(air?40:12)
    return <div className="be-observation" data-evidence-row={position} data-before={pair.before} data-after={pair.after}
      data-delta={pair.delta} data-p-before={pair.pressure?.before} data-p-after={pair.pressure?.after}>
      <strong>{label}</strong>
      {depth==='guided'&&<span>{air?
        (pair.delta<0?t('Стало холоднее','Суыды'):t('Стало теплее','Жылынды')):
        (pair.delta===0?t('День такой же длины','Күн ұзақтығы бірдей'):
          pair.delta<0?t('День стал короче','Күн қысқарды'):t('День стал длиннее','Күн ұзарды'))}</span>}
      <span>{change}</span>
      <span className="be-difference" aria-hidden="true"><i style={{width:extent+'%',marginInlineStart:(pair.delta<0?50-extent:50)+'%'}}/></span>
      {barometer&&<small>{barometer}</small>}
      <button type="button" data-evidence-replay={position} onClick={()=>onChange(pair.end)}>
        {t('Показать на модели','Модельден көрсету')} · {air?pair.end.alt+' км':t('декабрь','желтоқсан')}
      </button>
    </div>
  }
  function send() {
    if (!record || !counter || !onEvidence) return
    const snapshot:EarthEvidenceSnapshot={version:1,branch,prediction:record.prediction,step:counter}
    const {pair,end}=evidenceReport(snapshot,state)
    onEvidence(pair,end,snapshot)
  }

  return <section className="be-evidence" data-earth-evidence={branch} data-evidence-depth={depth}
    data-i18n-status={lang==='kk'?'kk_review_pending':undefined} aria-labelledby={id}>
    <div className="be-evidence-head">
      <span>{t('Проверка идеи · модель','Ойды тексеру · модель')}</span>
      {record&&<button type="button" data-evidence-reset onClick={()=>save(null)}>{t('Начать заново','Қайта бастау')}</button>}
    </div>
    <h3 id={id}>{air?t('Чем выше, тем холоднее. Всегда?','Биіктеген сайын үнемі суыта ма?'):
      t('В декабре день короче везде?','Желтоқсанда күн барлық жерде қысқара ма?')}</h3>
    {!record ? <>
      {depth!=='guided'&&!air&&<p>{t('Может ли одно и то же расстояние до Солнца объяснить разные изменения? В модели расстояние постоянно. Менять будем наклон оси и место наблюдения.',
        'Күнге дейінгі бірдей қашықтық екі қаладағы әртүрлі өзгерісті түсіндіре ала ма? Модельде қашықтық өзгермейді. Осьтің көлбеулігін және бақылау орнын өзгертеміз.')}</p>}
      {depth==='guided'&&air&&<p>{t('Термометр показывает, насколько тепло, а барометр — как сильно давит воздух.',
        'Термометр ауаның қаншалықты жылы екенін, ал барометр ауа қысымын көрсетеді.')}</p>}
      <p>{air?t('Поднимем прибор с 5 до 10 км, потом выберем другой отрезок. Как думаешь, что покажут термометр и барометр?',
        'Аспапты 5 км-ден 10 км-ге дейін көтереміз, сосын басқа аралық таңдаймыз. Термометр мен барометр не көрсетеді деп ойлайсың?'):
        t('Сравним июнь и декабрь в Астане и Кейптауне. Города по разные стороны экватора. Где день станет короче?',
          'Астана мен Кейптаунда маусым мен желтоқсанды салыстырайық. Қалалар экватордың екі жағында орналасқан. Қай қалада күн қысқарады?')}</p>
      <div className="be-evidence-options" role="group" aria-label={t('Моё предположение','Менің болжамым')}>
        {(['parallel','diverge'] as const).map(prediction=><button type="button" data-evidence-predict={prediction} key={prediction}
          onClick={()=>{save({prediction,step:'forecast'});onChange(endpoint(state,branch,'first',false))}}>
          {forecast[prediction]}
        </button>)}
      </div>
    </> : <p data-evidence-forecast={record.prediction}><strong>{t('До расчёта: ','Есепке дейін: ')}</strong>{forecast[record.prediction]}</p>}
    {!first?<button className="be-evidence-primary" type="button" data-evidence-run disabled={!record} onClick={()=>run('first')}>
      {air?t('Сравнить 5 и 10 км','5 және 10 км-ді салыстыру'):t('Астана: сравнить июнь и декабрь','Астана: маусым мен желтоқсанды салыстыру')}
    </button>:<>
      <div className="be-evidence-rows">
        {row(first,'first')}{second&&row(second,'second')}
      </div>
      <small>{air?t('Полосы показывают изменение температуры.','Жолақтар температураның өзгерісін көрсетеді.'):
        t('Полосы показывают изменение длины дня.','Жолақтар күн ұзақтығының өзгерісін көрсетеді.')} {t('Влево от нуля — меньше, вправо — больше.','Нөлден солға қарай кемиді, оңға қарай артады.')} {rounding}</small>
      <p>{second?t('А если изменить второе сравнение?','Екінші салыстыруды өзгертсек ше?'):depth==='guided'?t('Где ещё проверим?','Тағы қай жерде тексереміз?'):
        t('Что поможет различить версии? Выбери второе сравнение.','Болжамдарды қалай ажыратамыз? Екінші салыстыруды таңда.')}</p>
      <div className="be-evidence-options" role="group" aria-label={t('Второе сравнение','Екінші салыстыру')}>
        <button type="button" data-evidence-counter="control" aria-pressed={counter==='control'} onClick={()=>run('control')}>
          {air?t('В том же слое · 2 → 8 км','Сол қабатта · 2 → 8 км'):t('Астана · без наклона оси','Астана · ось тік')}</button>
        <button type="button" data-evidence-counter="contrast" aria-pressed={counter==='contrast'} onClick={()=>run('contrast')}>
          {air?t('В стратосфере · 20 → 35 км','Стратосферада · 20 → 35 км'):t('Кейптаун · с наклоном оси','Кейптаун · ось көлбеу')}</button>
      </div>
      {second && counter && record && <>
        <div className="be-evidence-answer" role="status" aria-atomic="true" data-evidence-result={counter}>
          {opposite && <strong>{record.prediction==='parallel'?
            t('Есть повод пересмотреть предположение.','Болжамды қайта қарауға негіз бар.'):
            t('Модель согласуется с предположением.','Модель болжамға сәйкес келді.')}</strong>}
          <p>{finding(opposite)}</p>
          <p data-evidence-limit>{limit}</p>
        </div>
        {depth==='studio'&&<p>{air?
          t('Сравниваем высоты над уровнем моря в одном стандартном профиле. В стратосфере озон поглощает ультрафиолет. Не путай перепад по высоте с изменением во времени.',
            'Бір стандартты профильдегі теңіз деңгейінен биіктіктерді салыстырамыз. Стратосферада озон ультракүлгін сәулені сіңіреді. Биіктік бойынша айырманы уақыт бойынша өзгеріспен шатастырма.'):
          t('Сравни ещё две точки на 45° северной и южной широты. Так различие широт по модулю не исказит сравнение величин. Время на часах не меняет длину дня.',
            'Солтүстік және оңтүстік ендіктің 45° нүктелерін салыстыр. Ендіктердің абсолют мәні бірдей болса, өзгеріс шамаларын тікелей салыстыруға болады. Сағат күннің ұзақтығын өзгертпейді.')}</p>}
        <details>
          <summary>{t('Что можно проверить по наблюдениям?','Бақылау арқылы нені тексеруге болады?')}</summary>
          <p>{air?t('Радиозонд на воздушном шаре передаёт показания с разных высот. Сравни их с расчётом, записав место и время подъёма.',
            'Шарға ілінген радиозонд әр биіктіктен өлшемдер жібереді. Ұшырылған орны мен уақытын жазып, өлшемдерді есеппен салыстыр.'):
            t('На декабрьском снимке EPIC видна Антарктида, а на июньском виден арктический лёд. Размер диска зависит и от расстояния до камеры. Это не линейка для измерения расстояния до Солнца.',
              'EPIC камерасының желтоқсан суретінде Антарктида, маусым суретінде Арктика мұзы көрінеді. Диск өлшемі камераға дейінгі қашықтыққа да байланысты. Ол Күнге дейінгі қашықтықты өлшейтін сызғыш емес.')}</p>
          <a href={air?'https://www.weather.gov/upperair/factsheet':'https://science.nasa.gov/earth/earth-observatory/an-epic-view-of-the-seasons/'}
            target="_blank" rel="noopener noreferrer">{air?'NOAA · Radiosonde Observation':'NASA · EPIC'}</a>
          <a href={air?'https://ntrs.nasa.gov/citations/19770009539':'https://gml.noaa.gov/grad/solcalc/solareqns.PDF'}
            target="_blank" rel="noopener noreferrer">{air?'NASA / NOAA · USSA 1976':'NOAA · Solar Position (PDF)'}</a>
        </details>
        {!air&&<p data-evidence-application>{t(
          'Задача гида: успеет ли группа пройти маршрут засветло? Оцени запас дневного света, а точное время заката уточни в календаре для места и даты.',
          'Гидтің міндеті: топ жолды жарықта жүріп өте ала ма? Күн жарығы қаншаға жететінін бағала да, сол орын мен күнге арналған күнтізбеден күннің нақты бату уақытын тексер.')}</p>}
        <p data-evidence-outside>{air?t('Вне экрана: сравни два показания одного термометра в тени в разное время. Что менялось, если высота та же?',
          'Экраннан тыс: бір термометрдің көлеңкедегі көрсеткішін екі уақытта салыстыр. Биіктік сол қалпында болса, не өзгерді?'):
          t('Вне экрана: найди в календаре восход и закат в своём городе в июне и декабре. Вычти время восхода. Как изменился день?',
            'Экраннан тыс: күнтізбеден қалаңдағы маусым мен желтоқсандағы күннің шығуы мен бату уақытын тап. Айырмасын есепте. Күн ұзақтығы қалай өзгерді?')}</p>
        {onEvidence&&<button type="button" data-evidence-continue className="be-evidence-primary" onClick={send}>
          {t('Создать новый аудиогид','Жаңа аудиогид жасау')} →</button>}
      </>}
    </>}
    {temporary&&<p role="alert">{t('Не удалось обновить запись в этой вкладке. Новое сравнение останется только на этом экране.',
      'Осы қойындыдағы жазбаны жаңарту мүмкін емес. Жаңа салыстыру тек осы экранда қалады.')}</p>}
  </section>
}
