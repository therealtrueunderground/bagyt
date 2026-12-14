import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Language, ReadingMode } from './model'
import { EarthMedia } from './v1-earth-media'
import { EarthGlobe } from './earth-globe'
import { earthFrame, isEarthFrame, type EarthBookmark } from './earth-view'
import { EarthBookmarks } from './earth-bookmarks'
import { EarthEvidence } from './earth-evidence'
import { useTabView } from './use-tab-view'
import type { EarthEvidenceSnapshot } from './earth-evidence-state'
import {
  airLayer, atmosphereAt, atmosphereLayers, earthClock, earthDaylightIntervals, earthLayers, earthLimits, earthModes,
  earthLandmarks, earthSources, earthText, initialEarth, isEarthState, metreShadow, nearestSolarNoon, places, readEarth,
  type EarthMode, type EarthState,
} from './earth-model'
import './explore-earth.css'

export type { EarthMode } from './earth-model'
type Props = {
  lang: Language
  initial?: EarthMode
  initialState?: EarthState
  onStateChange?: (state: EarthState) => void
  onCutTurn?: (()=>void)|undefined
  compact?: boolean
  videoPlayback?: boolean
  depth?: ReadingMode
  start?: EarthState
  topic?: string
  fresh?: boolean
  replayEvidence?: EarthEvidenceSnapshot
  onCapture?: (state: EarthState) => void
  onEvidence?: (pair: {ru:string; kk:string}, state: EarthState, snapshot: EarthEvidenceSnapshot) => void
}

const seasons = [
  [80,'Март','Наурыз'], [171.25,'Июнь','Маусым'],
  [262.5,'Сентябрь','Қыркүйек'], [353.75,'Декабрь','Желтоқсан'],
] as const

export function ExploreEarth({lang, initial='surface', initialState, onStateChange, onCutTurn, compact=false, videoPlayback, depth, start, topic, fresh, replayEvidence, onCapture, onEvidence}: Props) {
  const id = useId()
  const key=start !== undefined || compact ? undefined : topic
  const [state,setModel,temporary] = useTabView(
    key,
    isEarthState(start) ? start : isEarthState(initialState) ? initialState : initialEarth(initial), isEarthState, fresh)
  useEffect(()=>{
    if (start === undefined) onStateChange?.(state)
  },[state,onStateChange,start])
  const [storedFrame,setFrame,frameTemporary]=useTabView(
    key && !temporary ? 'earth-frame:'+key : undefined, earthFrame(state), isEarthFrame, fresh)
  const frame=earthFrame(state,storedFrame)
  const {camera,actualCrust}=frame
  const setState=(next:EarthState)=>{
    setFrame(earthFrame(next,frame))
    setModel(next)
  }
  const recall=(view:EarthBookmark)=>{
    setFrame(view.frame)
    setModel(view.state)
  }
  const [immersed,setImmersed] = useState(false)
  const [keyHints,setKeyHints] = useState(false)
  const modal = useRef<HTMLDialogElement>(null)
  const expand = useRef<HTMLButtonElement>(null)
  const returnToView = useRef(false)
  useLayoutEffect(()=>{
    if (immersed) {
      returnToView.current = true
      modal.current?.showModal()
    } else if (returnToView.current) {
      returnToView.current = false
      expand.current?.focus({preventScroll:true})
    }
  },[immersed])
  const {mode,day,hour,tilt,interior,air,alt} = state
  const [more,setMore] = useState(false)
  const t = (ru: string, kk: string) => lang === 'ru' ? ru : kk
  if (start !== undefined && !isEarthState(start)) {
    return <p role="alert">{t('Эта версия наблюдения не поддерживается.','Бақылаудың бұл нұсқасына қолдау жоқ.')}</p>
  }
  const update = (change: Partial<EarthState>) => setState({...state,...change})
  const labels = {surface:t('Поверхность','Жер беті'), interior:t('Разрез','Қима'), atmosphere:t('Атмосфера','Атмосфера'), motion:t('Свет и сезоны','Жарық пен маусым')}
  const {sun,observed,place:activeLocation,layer:activeLayer,airReading} = readEarth(state)
  const {number,pressure,coords} = earthText(lang)
  const landmark=earthLandmarks.find(item=>item.place===activeLocation)
  const selectPlace=(p:typeof places[number])=>{
    const next={...state,latitude:p[0],longitude:p[1]}
    const target=earthFrame(next,frame)
    const zoom=mode==='surface' && earthLandmarks.some(item=>item.place===p) ? 3 : camera.zoom
    setFrame({...target,camera:{lat:p[0],lon:p[1],zoom}})
    setModel(next)
  }
  const currentLayers = mode === 'interior' ? earthLayers : atmosphereLayers
  const layer = mode === 'interior' ? interior : air
  const setLayer = (index:number) => {
    if (mode==='interior' && earthLayers[index]) update({interior:index})
    if (mode==='atmosphere') {
      // The last layer has no physical readout. Retain the slider at its upper limit.
      const altitude = [5,25,65,80,80][index]
      if (altitude !== undefined) update({air:index,alt:altitude})
    }
  }
  const headings = {
    surface:t('Что можно узнать по снимку Земли?','Жердің суретінен нені білуге болады?'),
    interior:t('Что находится под земной корой?','Жер қыртысының астында не бар?'),
    atmosphere:t('Как меняется воздух с высотой?','Биіктеген сайын ауа қалай өзгереді?'),
    motion:t('Почему летом день длиннее?','Жазда күн неге ұзағырақ?'),
  }
  const stage = <>
    <header className="be-earth-heading">
      <div className="be-earth-title">
        <h2 id={id+'-title'}>{headings[mode]}</h2>
      </div>
      {!compact && <button type="button" ref={expand} className="be-earth-focus" data-earth-focus
        onClick={()=>setImmersed(v=>!v)} aria-haspopup={immersed ? undefined : 'dialog'}>
        <span aria-hidden="true">{immersed?'×':'⛶'}</span>
        {immersed ? t('Вернуться','Оралу') : t('На весь экран','Толық экран')}
      </button>}
    </header>
    {(temporary || frameTemporary) && <p role="alert">{t('При выходе с этой страницы настройки модели могут сброситься.',
      'Бұл беттен шыққанда модель баптаулары сақталмауы мүмкін.')}</p>}
    {!compact && <div className="be-earth-modes" aria-label={t('Что исследуем','Нені зерттейміз')} role="group">
      {earthModes.map(tab => <button key={tab} type="button" data-earth-mode={tab} aria-pressed={mode===tab} onClick={event=>{
        const panel=event.currentTarget.closest('.be-earth-stage')
        update({mode:tab})
        // Align the controls and the reading together, without moving keyboard focus.
        if(!immersed && panel) requestAnimationFrame(()=>{
          if(panel.isConnected) panel.scrollIntoView({block:'start',behavior:'instant'})
        })
      }}>{labels[tab]}</button>)}
    </div>}
    <div className="be-earth-layout" data-key-hints={keyHints || undefined}
      onFocusCapture={e=>{if(!compact && e.target.matches('[data-earth-canvas]:focus-visible')) setKeyHints(true)}}
      onKeyDownCapture={e=>{if(!compact && e.target instanceof HTMLCanvasElement) setKeyHints(true)}}>
      <EarthGlobe reading={activeLayer ? activeLayer.name[lang]+(mode==='atmosphere' && airReading ?
        (air===3?t(' · у нижней границы',' · төменгі шекарада'):'')+' · '+number(alt)+' км' : mode==='interior' ? ' · '+number(activeLayer.topKm)+'–'+number(activeLayer.bottomKm)+' км' : '') : undefined}
        lang={lang} mode={mode} camera={camera} actualCrust={actualCrust}
        onCamera={next=>{
          if(mode==='interior'&&(Math.abs(next.lat-camera.lat)>0.001||Math.abs(next.lon-camera.lon)>0.001))onCutTurn?.()
          setFrame({...frame,camera:next})
        }} sunlight={mode==='motion'||frame.sunlight}
        sampleKm={airReading ? alt : undefined} onBand={update} latitude={state.latitude} longitude={state.longitude}
        sunLatitude={sun.lat} sunLongitude={sun.lon}
        onPick={(latitude,longitude)=>update({latitude,longitude})}
        layer={mode==='interior'||mode==='atmosphere'?layer:undefined} onLayer={mode==='interior'||mode==='atmosphere'?setLayer:undefined}/>
      <div className="be-earth-control">
        {(mode==='surface'||mode==='motion') && <>
          <label className="be-earth-label">{t('Точка наблюдения','Бақылау нүктесі')}
            <select data-earth-place value={activeLocation ? places.indexOf(activeLocation) : 'map'} onChange={e=>{
              const p=places[Number(e.currentTarget.value)]
              if (p) selectPlace(p)
            }}>
              {!activeLocation && <option value="map">{t('Выбрано на глобусе','Глобустан таңдалды')}</option>}
              {places.map((place,i)=><option value={i} key={place[2]}>{t(place[2],place[3])}</option>)}
            </select>
          </label>
          <small data-earth-point aria-live="polite">{coords(state)}</small>
        </>}
        {mode==='surface' && <>
          {!compact && <div className="be-earth-landmarks" role="group" aria-label={t('Посмотреть ближе','Жақыннан қарау')}>
            {earthLandmarks.map(item=><button type="button" key={item.place[2]} data-earth-landmark={places.indexOf(item.place)}
              aria-pressed={item===landmark} onClick={()=>selectPlace(item.place)}>{t(item.place[2],item.place[3])}</button>)}
          </div>}
          <p>{landmark ? landmark[lang] : activeLocation===places[0] ?
            t('Выбери Каспий. Что его окружает: вода или суша? А Мадагаскар?',
              'Каспийді таңда. Оны не қоршап жатыр: су ма, құрлық па? Ал Мадагаскарды ше?') :
            t('Сравни цвет суши и океана. Где ты ожидаешь увидеть границу дня и ночи?',
              'Құрлық пен мұхиттың түсін салыстыр. Күн мен түннің шекарасы қайда деп ойлайсың?')}</p>
          <small>{t('Это мозаика снимков, а не вид с одного спутника в один момент.',
            'Карта бір мезетте түсірілмеген. Ол бірнеше суреттен құралған.')}</small>
          {!compact && <button type="button" className="be-earth-toggle" data-earth-motion
            onClick={()=>update({mode:'motion'})}>{t('Смоделировать свет в этой точке','Осы нүктеге жарықтың түсуін модельдеу')} →</button>}
        </>}
        {mode==='motion' && <>
          <p>{t('Не меняя место, сравни июнь и декабрь. Что будет, если выпрямить ось Земли?','Орныңды өзгертпей, маусым мен желтоқсанды салыстыр. Жер осін тіктесек, не болады?')}</p>
          <div className="be-earth-picks" role="group" aria-label={t('Месяц модели','Модельдегі ай')}>
            {seasons.filter((_,i)=>!compact||i===1||i===3).map(([d,ru,kk])=><button type="button" data-earth-day={d}
              aria-pressed={d===day} onClick={()=>update({day:d})} key={d}>{t(ru,kk)}</button>)}
          </div>
          {!seasons.some(([d])=>d===day) && <small>{t('Положение на орбите','Орбитадағы орны')} · {number(day)} / 365</small>}
          <div className="be-earth-metric" aria-live="polite" aria-atomic="true">
            <strong data-earth-daylight={observed.daylightHours}>{observed.horizonAllDay?t('Весь день на горизонте','Күні бойы көкжиекте'):
              t(number(observed.daylightHours)+' ч света в сутки','Тәулігіне '+number(observed.daylightHours)+' сағ жарық')}</strong>
            <small data-earth-elevation={observed.elevationDeg}>{Math.abs(observed.elevationDeg)<.005 ?
              t('На горизонте сейчас','Қазір көкжиекте') : number(Math.abs(observed.elevationDeg))+'° '+(observed.elevationDeg < 0 ?
              t('ниже горизонта сейчас','қазір көкжиектен төмен') : t('над горизонтом сейчас','қазір көкжиектен жоғары'))}</small>
          </div>
          <label className="be-earth-label">
            <span>{t('Время модели','Модель уақыты')} · <output>{earthClock(hour)}</output></span>
            {!compact && !observed.horizonAllDay && <span className="be-day-strip" aria-hidden="true">
              {earthDaylightIntervals(state.longitude,observed.daylightHours).map(([a,b])=>
                <span key={a} style={{left:a/24*100+'%',width:(b-a)/24*100+'%'}}/>)}
              <i style={{left:hour/24*100+'%'}}/>
            </span>}
            <input data-earth-hour type="range" min={0} max={23.5} step={0.5} value={hour} aria-valuetext={earthClock(hour)} onChange={e=>update({hour:e.currentTarget.valueAsNumber})}/>
          </label>
          {!compact && !observed.horizonAllDay && <small>{t('Жёлтым отмечен день на выбранной широте. Шкала: 0–24 ч по нулевому меридиану.',
            'Таңдалған ендіктегі күндізгі уақыт сары түспен белгіленген. Шкала: нөлдік меридиан бойынша 0–24 сағ.')}</small>}
          {!compact && <SunShadow lang={lang} state={state} elevation={observed.elevationDeg} onNoon={hour=>update({hour})}/>}
          <button className="be-earth-toggle" type="button" data-earth-tilt aria-pressed={tilt===0} onClick={()=>update({tilt:tilt===0?23.44:0})}>
            {tilt===0 ? t('Вернуть наклон оси','Осьтің көлбеулігін қайтару') : t('Убрать наклон оси','Осьтің көлбеулігін алып тастау')} · {number(tilt)}°
          </button>
        </>}
        {(mode==='interior'||mode==='atmosphere') && <>
          <div className="be-earth-picks" role="group" aria-label={t('Слои','Қабаттар')}>
            {currentLayers.map((item,i)=><button key={item.id} type="button" data-earth-layer={item.id} aria-pressed={layer===i}
              onClick={()=>setLayer(i)}>{item.name[lang]}
              {mode==='interior' && <small>{number(item.topKm)}–{number(item.bottomKm)} км</small>}
            </button>)}
          </div>
          {mode==='interior' && <button type="button" className="be-earth-toggle" data-earth-actual
            aria-pressed={actualCrust} onClick={()=>setFrame({...frame,actualCrust:!actualCrust})}>
            {t('Кора в масштабе планеты','Жер қыртысы ғаламшар масштабында')}
          </button>}
          {mode==='atmosphere' && <button type="button" className="be-earth-toggle" data-earth-ozone
            onClick={()=>update({air:1,alt:25})}>
            <span className="be-ozone-key" aria-hidden="true"/>{t('Где больше озона?','Озон қай жерде көп?')} · 25 км
          </button>}
          {activeLayer && <div className="be-earth-metric" aria-live="polite">
            <strong>{activeLayer.name[lang]}</strong>
            <small>{mode==='interior'?t('Глубина','Тереңдік'):t('Высота','Биіктік')} · {number(Math.min(activeLayer.topKm,activeLayer.bottomKm))}–{number(Math.max(activeLayer.topKm,activeLayer.bottomKm))} км</small>
            {mode==='interior' && <small>{t('Толщина слоя в модели','Модельдегі қабаттың қалыңдығы')} · {number(activeLayer.bottomKm-activeLayer.topKm)} км</small>}
            {mode==='interior' && <><div className="be-earth-ruler" role="img"
              aria-label={t('Толщина всех слоёв в масштабе, от поверхности к центру','Барлық қабаттың қалыңдығы масштабта, жер бетінен ортасына қарай')}>
              {earthLayers.map(item=><span key={item.id} data-active={item.id===activeLayer.id||undefined}
                style={{flexGrow:item.bottomKm-item.topKm}}/>)}
            </div><small className="be-earth-ruler-key">
              <span>{t('Поверхность','Жер беті')}</span>
              <span>{t('Центр Земли','Жердің орталығы')}</span>
            </small></>}
          </div>}
          {mode==='atmosphere' && (airReading ? <div className="be-earth-label">
            {air===3&&<small data-earth-lower-edge>{t('Показания только на границе 80 км. Выше модель не считает.',
              'Көрсеткіштер тек 80 км шекарасында берілген. Одан жоғарыда есеп жүргізілмейді.')}</small>}
            <label className="be-earth-label">
            <span>{t('Расчётная высота (0–80 км)','Есептеу биіктігі (0–80 км)')} · <output>{number(alt)} км</output></span>
            <input data-earth-altitude type="range" min={0} max={80} step={.5} value={alt} onChange={e=>{
              const height = e.currentTarget.valueAsNumber
              update({alt:height,air:airLayer(height)})
            }}/>
            </label>
            <small aria-live="polite" data-earth-pressure={airReading.pressureHpa}>{pressure(airReading.pressureHpa)} гПа · {number(airReading.temperatureC)} °C</small>
            <AirProfile lang={lang} alt={alt}/>
          </div> : <>
            <small>{t('Выше 80 км модель не вычисляет давление.','Модель 80 км-ден жоғарыда қысымды есептемейді.')}</small>
            <button type="button" className="be-earth-toggle" onClick={()=>setLayer(3)}>
              {t('Вернуться к расчёту на высоте 80 км','80 км биіктіктегі есепке оралу')}
            </button>
          </>)}
        </>}
        {activeLayer && <p>{activeLayer.detail[lang]}</p>}
        {mode==='atmosphere' && <small>{t('Стандартная атмосфера до 80 км. Профиль одинаков над всеми точками карты. Это не прогноз погоды.',
          '80 км-ге дейінгі стандартты атмосфера. Картаның барлық нүктесінде бірдей үлгі қолданылады. Бұл ауа райы болжамы емес.')}</small>}
        {!compact && mode!=='motion' && <label className="be-earth-sunlight">
          <input type="checkbox" data-earth-sunlight checked={frame.sunlight}
            onChange={e=>setFrame({...frame,sunlight:e.currentTarget.checked})}/>
          <span>{t('День и ночь','Күн мен түн')} · {earthClock(hour)}<small>{t('Время модели','Модель уақыты')}</small></span>
        </label>}
        {!compact && onCapture && <button type="button" data-earth-capture onClick={()=>onCapture(state)}>
          {t('Добавить наблюдение в аудиогид','Бақылауды аудиогидке қосу')} →
        </button>}
        <button data-earth-depth className="be-earth-toggle" type="button" aria-expanded={more} aria-controls={id+'-more'}
          onClick={()=>setMore(v=>!v)}>{t('Как это устроено','Бұл қалай жұмыс істейді?')}</button>
      </div>
    </div>
    {key && <EarthBookmarks lang={lang} labels={labels} view={{version:1,state,frame}} onOpen={recall}/>}
    <div className="be-earth-more" id={id+'-more'} hidden={!more}>
      {mode==='motion' && !compact && <label className="be-earth-label">
        <span>{t('Положение на условной годовой орбите','Шартты жылдық орбитадағы орны')} · <output>{number(day)} / 365</output></span>
        <input data-earth-year type="range" min={1} max={365} step={0.25} value={day} onChange={e=>update({day:e.currentTarget.valueAsNumber})}/>
      </label>}
      {mode==='surface' && <p>{t('Цвет поверхности показывает, где суша и океан. Это не прямая трансляция и не карта погоды.','Жер бетінің түсі құрлық пен мұхитты ажыратуға көмектеседі. Бұл тікелей түсірілім де, ауа райы картасы да емес.')}</p>}
      {mode==='atmosphere' && <p>{t('Притяжение Земли удерживает воздух. У поверхности на нас давит вес почти всей воздушной толщи. Выше воздух над нами весит меньше.',
        'Жердің тартылыс күші ауаны ұстап тұрады. Жер бетінде үстіміздегі ауа қабаты түгелге жуық қысым түсіреді. Биіктеген сайын үстіміздегі ауаның салмағы азаяды.')}</p>}
      {mode==='interior' && <p>{t('Сейсмографы улавливают волны от землетрясений. Продольные волны проходят через жидкости, а поперечные нет. Сравнив записи с разных сторон Земли, можно судить о состоянии вещества в недрах.',
        'Сейсмографтар жер сілкінісінен тараған толқындарды тіркейді. Бойлық толқындар сұйықтықтан өтеді, көлденең толқындар өтпейді. Жердің әр тұсындағы жазбаларды салыстырып, қойнаудағы заттың күйін анықтауға болады.')}</p>}
      {mode==='surface' && landmark && <a href={landmark.source} target="_blank" rel="noopener noreferrer">NASA · {t(landmark.place[2],landmark.place[3])}</a>}
      {mode==='interior' && <p>{t('Разрез поворачивается вместе с планетой. Отметка на карте задаёт ракурс, а не местную геологию: везде показан один профиль материка.',
        'Қима Жермен бірге айналады. Картадағы нүкте жергілікті геологияны емес, қарау бағытын анықтайды. Барлық жерде бір материктік үлгі берілген.')}</p>}
      {mode!=='motion' && <p>{t('Без режима «День и ночь» поверхность подсвечена со стороны наблюдателя. Тонкая золотая линия показывает границу дня и ночи в модели, а не длительность сумерек.',
        '«Күн мен түн» режимінсіз Жер бетіне бақылаушы жақтан жарық түседі. Жіңішке алтын сызық ымырт ұзақтығын емес, модельдегі күн мен түннің шекарасын көрсетеді.')}</p>}
      {(mode==='atmosphere'||mode==='interior') && <p>{earthLimits[mode][lang]}</p>}
      {(mode==='motion'||frame.sunlight) && <p>{earthLimits.sun[lang]}</p>}
      {mode==='motion' && <p>{t('Когда полушарие наклонено к Солнцу, место дольше проходит по освещённой части своего суточного круга. Долгий день сам по себе не предсказывает местную температуру.',
        'Жарты шар Күнге қарай еңкейгенде, ондағы нүкте тәуліктік шеңберінің жарық бөлігінде ұзағырақ болады. Күннің ұзақтығына қарап жергілікті температураны болжауға болмайды.')}</p>}
      {mode==='motion' && <p>{t('Попробуй ту же дату в Кейптауне. Если дело только в расстоянии до Солнца, почему сезоны в полушариях противоположны? Сравни длительность дня, а не только яркость картинки.',
        'Дәл сол күнді Кейптаунда тексер. Бәрі тек Күнге дейінгі қашықтыққа байланысты болса, екі жарты шарда маусымдар неліктен қарама-қарсы? Сурет жарықтығын ғана емес, күннің ұзақтығын салыстыр.')}</p>}
      {mode==='motion' && !compact && <p>{t('Поставь линейку вертикально на ровную площадку. Сравни её тень утром и около полудня. Смотри на тень, не на Солнце. В модели длина тени равна высоте предмета, делённой на тангенс угла Солнца над горизонтом.',
        'Сызғышты тегіс жерге тігінен қой. Таңертеңгі және тал түстегі көлеңкесін салыстыр. Күнге емес, көлеңкеге қара. Модельде көлеңке ұзындығын табу үшін заттың биіктігін Күннің көкжиектен биіктік бұрышының тангенсіне бөлеміз.')}</p>}
      {!compact && <small>{t('Источники · Модель Земли','Дереккөздер · Жер моделі')} v{state.version}</small>}
      {!compact && <ul>{earthSources.map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul>}
    </div>
    {!compact && <EarthMedia lang={lang} mode={state.mode} videoPlayback={videoPlayback} state={state} onChange={setState}/>}
  </>
  return <section className="be-earth" data-earth-version={state.version} data-i18n-status={lang==='kk'?'kk_review_pending':undefined}
    aria-labelledby={id+'-title'} data-earth={mode} data-compact={compact||undefined}>
    {immersed ? <dialog className="be-earth-stage" ref={modal} aria-labelledby={id+'-title'}
      onCancel={event=>{event.preventDefault();setImmersed(false)}}>
      {stage}
    </dialog> : <div className="be-earth-stage">{stage}</div>}
    {!compact && depth && <EarthEvidence lang={lang} depth={depth} state={state} onChange={setState}
      site={initialState?.mode==='motion'} fresh={fresh}
      onEvidence={onEvidence} replay={start ? {snapshot:replayEvidence,state:start} : undefined}/>}
  </section>
}


// Independent of the camera: the same selected place, time, day and tilt
// feed the horizon, daylight ruler and this side view of the shadow.
function SunShadow({lang,state,elevation,onNoon}:{
  lang:Language;state:EarthState;elevation:number;onNoon:(hour:number)=>void
}) {
  const t=(ru:string,kk:string)=>lang==='ru'?ru:kk
  const length=metreShadow(elevation), noon=nearestSolarNoon(state.longitude)
  const result=length==='dark'?t('Нет прямого света','Тікелей жарық жоқ'):
    length==='low'?t('Ниже 1° тень не считаем','1°-тан төменде көлеңкені есептемейміз'):
      earthText(lang).number(length)+'\u00a0м'
  return <div className="be-sundial">
    <span data-earth-shadow={length}>{t('Тень столбика высотой 1 м','Биіктігі 1 м бағанның көлеңкесі')}: <strong>{result}</strong></span>
    {typeof length==='number' && <div className="be-shadow-plot" aria-hidden="true">
      <i style={{width:length/5*100+'%'}}/>
    </div>}
    {typeof length==='number' && length>4 && <small>{t('На рисунке первые 4 м','Суретте алғашқы 4 м көрсетілген')}</small>}
    {Math.abs(state.latitude)<90 && <button className="be-earth-toggle" type="button" data-earth-noon={noon}
      onClick={()=>onNoon(noon)}>{t('Ближе всего к солнечному полудню','Күн тал түске ең жақын уақыт')} · {earthClock(noon)}</button>}
  </div>
}

// Separate linear scales: hPa and °C must never be read against one axis.
// A linked marker follows the actual altitude, not the exaggerated shell.
const airSamples = Array.from({length:161},(_,i)=>atmosphereAt(i/2))
function AirProfile({lang,alt}:{lang:Language;alt:number}) {
  const plot = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const el=plot.current, ctx=el?.getContext('2d')
    if (!el || !ctx) return
    const w=el.width,h=el.height
    ctx.clearRect(0,0,w,h)
    const x=(km:number)=>8+(w-16)*km/80
    ctx.fillStyle='rgba(195,150,255,.15)'
    ctx.fillRect(x(15),0,x(35)-x(15),h)
    ctx.strokeStyle='#e4ebf6'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.moveTo(x(alt),0)
    ctx.lineTo(x(alt),h)
    ctx.stroke()
    for (const [key,low,high,color] of [
      ['pressureHpa',0,1014,'#85daff'],['temperatureC',-90,20,'#ffd16c'],
    ] as const) {
      const y=(v:number)=>h-8-(h-16)*(v-low)/(high-low)
      ctx.beginPath()
      ctx.strokeStyle=color
      ctx.lineWidth=3
      airSamples.forEach((s,i)=>ctx.lineTo(x(i/2),y(s[key])))
      ctx.stroke()
      ctx.fillStyle=color
      ctx.beginPath()
      ctx.arc(x(alt),y(airSamples[alt*2]![key]),6,0,Math.PI*2)
      ctx.fill()
    }
  },[alt])
  return <div className="be-air-chart">
    <canvas width={600} height={136} ref={plot} role="img"
      aria-label={lang==='ru'?'Давление падает с высотой, а температура то снижается, то растёт. Фиолетовая полоса: 15–35 км.':'Биіктеген сайын қысым төмендейді, ал температура бірде төмендеп, бірде көтеріледі. Күлгін жолақ: 15–35 км.'}/>
    <small>0 км <span>80 км</span></small>
    <small>{lang==='ru'?'Давление':'Қысым'} · 0–1014 гПа</small>
    <small>Температура · −90…+20 °C</small>
  </div>
}
