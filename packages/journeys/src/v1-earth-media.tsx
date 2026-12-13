import { useEffect, useId, useRef, useState } from 'react'
import type { Language } from './model'
import { earthText, readEarth, type EarthMode, type EarthState } from './earth-model'
import { clipFor, shootMonths, shootWindows, stations } from './v1-media'
import './v1-earth-media.css'

function time(seconds: number) {
  const ms=Math.round(seconds*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+
    (ms%1000 ? ','+String(ms%1000).padStart(3,'0') : '')
}

type Clip = NonNullable<ReturnType<typeof clipFor>>
type Scene = {state:EarthState; onChange:(state:EarthState)=>void}
type Media = {lang:Language; clip:Clip; videoPlayback:boolean}

export function EarthMedia({lang,mode,videoPlayback=true,...scene}: Scene & {lang:Language; mode:EarthMode; videoPlayback?:boolean}) {
  const clip=clipFor(mode)
  if (!clip) return null
  return mode==='motion' ? <Seasons {...scene} lang={lang} clip={clip} videoPlayback={videoPlayback}/> :
    <SeismicClip lang={lang} clip={clip} videoPlayback={videoPlayback}/>
}

function Credit({lang,clip,videoPlayback}:Media) {
  const t=(ru:string, kk:string)=>lang==='ru'?ru:kk
  return <details className="be-media-credit">
    <summary>{t('Об источнике','Дереккөз туралы')} · <cite lang="en">{clip.title}</cite></summary>
    <small>
      {videoPlayback ? <a href={clip.source} target="_blank" rel="noopener noreferrer" hrefLang="en">{clip.title}</a> : clip.title}
      {' · '}{time(clip.start)}–{time(clip.end)}{clip.duration!==clip.end && ' / '+time(clip.duration)}
      <br/>{t('Без звука и субтитров. Подписи на английском. Кадры проверены.',
        'Дыбыс пен субтитр жоқ. Жазуы ағылшынша. Кадрлар тексерілді.')}
      <br/>{clip.author} · {clip.rights}
    </small>
    {clip.original && !videoPlayback && <small data-earth-media-source>
      {t('Адрес фрагмента для браузера:','Браузерде ашылатын үзінді мекенжайы:')}{' '}
      <span>{clip.original+'#t='+clip.start+','+clip.end}</span>
    </small>}
  </details>
}

function Seasons({lang,clip,videoPlayback,state,onChange}:Media & Scene) {
  const t=(ru:string, kk:string)=>lang==='ru'?ru:kk
  const id=useId()
  const video=useRef<HTMLVideoElement>(null)
  const [open,setOpen]=useState(false)
  const [failed,setFailed]=useState(false)
  const {number,coords}=earthText(lang)
  const location=readEarth(state).place
  const windows=shootWindows(state)
  const current=windows.find(item=>item.day===state.day)
  // The globe, site entry, a replay and an experiment can all change the date.
  // Never leave an earlier month's poster next to a new observation.
  const frame=current??shootMonths[0]
  function seek(at:number) {
    const player=video.current
    if (player) {
      player.pause()
      if (player.readyState>=1) player.currentTime=at
    }
  }
  useEffect(()=>{ seek(frame.at) },[frame.at,state.day])
  const result={
    horizon:t('Солнце на горизонте весь день, а не над ним. Светлые часы здесь не считаем.',
      'Күн күні бойы көкжиекте, одан жоғары көтерілмейді. Мұндай сағаттарды есептемейміз.'),
    enough:t('В модели времени хватает. Уточни местные часы восхода, заката и погоду.',
      'Модель бойынша уақыт жеткілікті. Жергілікті күн шығатын, бататын уақытты және ауа райын нақтыла.'),
    short:t('Света не хватит на всю съёмку. Попробуй другой месяц или сократи съёмку.',
      'Бүкіл түсірілімге жарық уақыт жетпейді. Басқа айды таңда немесе түсірілімді қысқарт.'),
    border:t('До границы меньше минуты. Не планируй съёмку без запаса.',
      'Шектен айырмасы бір минутқа да жетпейді. Түсірілімге қосымша уақыт қалдыр.'),
  }
  function select(month:typeof windows[number]) {
    onChange({...state,day:month.day})
    // Pressing the selected month should return to its frame even mid-play.
    if (month===current) seek(month.at)
  }
  return <details className="be-seismic be-seasons" data-earth-media="motion" onToggle={event=>{
    setOpen(event.currentTarget.open)
    if (!event.currentTarget.open) setFailed(false)
  }}>
    <summary>{t('Когда снимать при дневном свете?', 'Күн жарығында түсіру үшін қай айды таңдайсың?')}
      {' · NASA · '}{videoPlayback ? '12 с' : t('стоп-кадры','бейнекадрлар')}</summary>
    {open && <div className="be-seismic-body">
      <p id={id}>{clip.purpose[lang]}</p>
      <div className="be-seismic-figure" data-earth-still={frame.at}>
        {!current && <small>{t('Для сравнения показан пример северного лета, не выбранная дата.',
          'Салыстыру үшін таңдалған күн емес, солтүстік жарты шардағы жаз көрсетілген.')}</small>}
        {videoPlayback && !failed ?
          <video ref={video} controls playsInline preload="metadata"
            src={clip.asset.href+'#t='+clip.start+','+clip.end} poster={frame.frame.href}
            aria-label={t('NASA: смена сезонов на орбите','NASA: орбитада жыл мезгілдерінің ауысуы')}
            aria-describedby={id}
            onLoadedMetadata={event=>{event.currentTarget.currentTime=frame.at}}
            onPlay={event=>{
              const el=event.currentTarget
              if(el.currentTime<clip.start || el.currentTime>=clip.end-.01) el.currentTime=clip.start
            }}
            onTimeUpdate={event=>{
              const el=event.currentTarget
              // A browser may pause its media fragment before firing timeupdate,
              // especially at high playback rates. Clamp the paused frame too.
              if(el.currentTime>=clip.end) {
                if(!el.paused) el.pause()
                if(el.currentTime>clip.end+.001) el.currentTime=clip.end
              }
            }}
            onError={()=>setFailed(true)}/> :
          <>
            <img src={frame.frame.href} alt={frame.day===171.25 ?
              t('Summer: северный конец оси обращён к Солнцу.','Summer: осьтің солтүстік ұшы Күнге қарай бағытталған.') :
              t('Winter: северный конец оси отклонён от Солнца.','Winter: осьтің солтүстік ұшы Күннен әрі қарай бағытталған.')}/>
            <small role="status">{failed && t('Видео не открылось. ','Бейне ашылмады. ')}
              {t('Кадр NASA','NASA бейнекадры')} · {time(frame.at)}</small>
          </>}
        {videoPlayback && !failed && <button type="button" className="be-earth-toggle" data-earth-film
          onClick={()=>{
            const player=video.current
            if (!player) return
            player.currentTime=clip.start
            void player.play().catch(error=>{if(error.name!=='AbortError') setFailed(true)})
          }}>{t('Смотреть с начала фрагмента','Үзіндіні басынан көру')} · 12 с</button>}
        <Credit lang={lang} clip={clip} videoPlayback={videoPlayback}/>
      </div>
      <p>{t('Фотографу нужно 10 часов подряд с Солнцем над горизонтом. Выбери месяц на глобусе и посмотри соответствующий кадр.',
        'Фотографқа Күн көкжиектен жоғары тұратын 10 сағат қатарынан керек. Глобустан айды таңдап, тиісті кадрды қара.')}</p>
      <div className="be-shoot">
        <strong>{location ? location[lang==='ru'?2:3] : coords(state)}</strong>
        <div className="be-earth-picks" role="group" aria-label={t('Месяц съёмки','Түсірілім айы')}>
          {windows.map(month=><button type="button" key={month.day} data-earth-shoot={month.day}
            aria-pressed={month===current} onClick={()=>select(month)}>
            <span>{month[lang]}</span><strong>{number(month.daylightHours)}{t(' ч',' сағ')}</strong>
            <span className="be-light-length" aria-hidden="true">
              <i style={{width:month.daylightHours/24*100+'%'}}/>
            </span>
          </button>)}
        </div>
        <small>{t('Полоса: 24 часа. Черта: 10 часов.','Жолақ: 24 сағат. Сызық: 10 сағат.')}</small>
        <p role="status" data-earth-shoot-result={current?.result}>
          {current && <>{current[lang]} · {result[current.result]} </>}
          {state.tilt===0 && t('Ось модели выпрямлена. В видео она наклонена.','Модельде ось тік. Бейнеде ол көлбеу.')}
        </p>
      </div>
      <details>
        <summary>{t('Почему сезоны противоположны?', 'Жыл мезгілдері неге қарама-қарсы?')}</summary>
        <p>{clip.alternative[lang]}</p>
        <p>{t('Кадры иллюстрируют сезоны, а не точные даты. Длительность дня рассчитана для точки на глобусе. Смени полушарие и проверь свой выбор.',
          'Кадрлар нақты күндерді емес, жыл мезгілдерін көрсетеді. Күн ұзақтығы глобустағы нүкте үшін есептелген. Жарты шарды ауыстырып, таңдауыңды тексер.')}</p>
      </details>
    </div>}
  </details>
}

function SeismicClip({lang,clip,videoPlayback}: Media) {
  const id=useId()
  const [open,setOpen]=useState(false)
  const [failed,setFailed]=useState(false)
  const [station,setStation]=useState<typeof stations[number]>()
  const t=(ru:string, kk:string)=>lang==='ru'?ru:kk
  return <details className="be-seismic" data-earth-media onToggle={event=>{
    setOpen(event.currentTarget.open)
    if(!event.currentTarget.open) setFailed(false)
  }}>
    <summary>{t('Куда пропала волна?','Толқын қайда кетті?')} · {Math.round(clip.end-clip.start)} с</summary>
    <div className="be-seismic-body">
      <p id={id}>{clip.purpose[lang]}</p>
      <div className="be-seismic-figure">
        {open && videoPlayback && !failed && <video controls playsInline preload="metadata" src={clip.asset.href}
          aria-label={t('Сейсмическая тень: схема USGS','Сейсмикалық көлеңке: USGS сызбасы')}
          aria-describedby={id} onError={()=>setFailed(true)}/>}
        {failed && <p role="status">{t('Видео не открылось. Сравнить станции можно и без него.',
          'Бейне ашылмады. Станцияларды бейнесіз де салыстыруға болады.')}</p>}
        <Credit lang={lang} clip={clip} videoPlayback={videoPlayback}/>
        {!videoPlayback && <small data-earth-media-source>
          {t('Чтобы посмотреть анимацию, скопируй адрес в браузер.','Анимацияны көру үшін мекенжайды браузерге көшір.')}{' '}
          <span>{clip.source}</span>
        </small>}
      </div>
      <p>{t('Сейсмолог сравнивает записи станций. Какая станция попадёт в тень на этой схеме? 90° от эпицентра — четверть окружности Земли.',
        'Сейсмолог станциялардың жазбаларын салыстырады. Сызбада қай станция көлеңкеде қалады? Эпицентрден 90° — Жер шеңберінің төрттен бірі.')}</p>
      <div className="be-earth-picks" role="group" aria-label={t('Расстояние от эпицентра на схеме','Сызбадағы эпицентрден қашықтық')}>
        {stations.map(item=><button key={item.angle} type="button" data-earth-station={item.angle}
          onClick={()=>setStation(item)} aria-pressed={item===station}>{item.angle}°</button>)}
      </div>
      <div aria-live="polite" aria-atomic="true">{station&&<p><strong>{station.angle}°</strong> · {station[lang]}</p>}</div>
      <details>
        <summary>{t('Как читать эту схему','Сызбаны қалай оқимыз?')}</summary>
        <p>{clip.alternative[lang]}</p>
        <p>{t('Ещё одна улика: поперечные S-волны сквозь жидкость не проходят. На видео их нет. Проверить вывод об устройстве Земли помогают записи многих землетрясений, а не одна анимация.',
          'Тағы бір айғақ: көлденең S-толқындар сұйықтық арқылы өтпейді. Бейнеде олар көрсетілмеген. Жердің құрылысы туралы тұжырымды бір анимациямен емес, көптеген жер сілкінісінің жазбаларын салыстырып тексереді.')}</p>
        <a href="https://www.usgs.gov/media/images/p-wave-and-s-wave-paths-through-earth" target="_blank" rel="noopener noreferrer">
          {t('Схема обеих волн · USGS','Екі толқынның сызбасы · USGS')}
        </a>
      </details>
    </div>
  </details>
}
