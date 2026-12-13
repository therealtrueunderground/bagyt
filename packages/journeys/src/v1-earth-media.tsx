import { useId, useState } from 'react'
import type { Language } from './model'
import type { EarthMode } from './earth-model'
import { clipFor, stations } from './v1-media'
import './v1-earth-media.css'

function time(seconds: number) {
  const ms=Math.round(seconds*1000)
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+
    (ms%1000 ? ','+String(ms%1000).padStart(3,'0') : '')
}

export function EarthMedia({lang,mode,videoPlayback=true}: {lang:Language; mode:EarthMode; videoPlayback?:boolean}) {
  const clip=clipFor(mode)
  return clip ? <SeismicClip lang={lang} clip={clip} videoPlayback={videoPlayback}/> : null
}

function SeismicClip({lang,clip,videoPlayback}: {lang:Language; clip:NonNullable<ReturnType<typeof clipFor>>; videoPlayback:boolean}) {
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
        <small>
          {videoPlayback ? <a href={clip.source} target="_blank" rel="noopener noreferrer">{clip.title}</a> : clip.title} · {time(clip.start)}–{time(clip.end)} · {t('без звука, подписи на английском','дыбыссыз, жазуы ағылшынша')}
          <br/>{clip.author} · {clip.rights}
        </small>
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
