import { useEffect, useRef, useState } from 'react'
import type { Language } from './model'
import { apollo17 } from '../../../ui/media/apollo17'
import { clipFor, shootMonths } from './v1-media'
import { externalFilms, filmCopy, filmTime, filmTopics, planetExcerpt, seasonCaptions, watchLink, type FilmTopic } from './flagship-films'
import './flagship-media.css'

type Props = {language:Language; videoPlayback?:boolean; mobile?:boolean}
type View = 0 | 1
const motion = clipFor('motion')
const seasons = motion && {...motion,topic:'seasons' as const,captions:seasonCaptions}

export function FlagshipMedia({language,videoPlayback=false,mobile=false}:Props) {
  const [topic,choose] = useState<FilmTopic>('seasons')
  return <div className="bs-films" data-flagship-media lang={language}>
    <div className="bs-film-topics" role="group" aria-label={language==='ru'?'Сюжеты NASA':'NASA бейнелері'}>
      {filmTopics.map(id=><button key={id} type="button" data-film-topic={id}
        aria-pressed={id===topic} onClick={()=>choose(id)}>{filmCopy[id].title[language]}</button>)}
    </div>
    {/* A change of subject closes the player and any external link disclosure. */}
    <Film key={topic} topic={topic} language={language} videoPlayback={videoPlayback} mobile={mobile}/>
  </div>
}

function Film({topic,language:lang,videoPlayback,mobile}:Required<Props> & {topic:FilmTopic}) {
  const externalLinks = videoPlayback && !mobile
  const t = (ru:string,kk:string) => lang==='ru'?ru:kk
  const item = filmCopy[topic]
  const [view,setView] = useState<View>(0)
  const [playing,play] = useState(false)
  const [failed,fail] = useState(false)
  const frame = shootMonths[view]
  const clip = topic==='seasons' ? seasons : topic==='planets' ? planetExcerpt : undefined
  const video = videoPlayback && playing && !failed && clip
  const days = view===0 ? 365 : 687
  const percent = Math.round(100*days/687)
  return <div className="bs-film-study">
    <h3>{item.question[lang]}</h3>
    <figure>
      <div className="bs-film-screen">
        {video && <LocalPlayer language={lang} clip={video} onFailure={()=>fail(true)}/>}
        {!video && topic==='seasons' &&
          <img className="bs-film-still" src={frame.frame.href} alt={item.caption[view][lang]}/>}
        {topic==='crew' && <img className="bs-film-photo" data-zoom={view}
          src={apollo17.src} alt={view===0?apollo17.alt[lang]:t('Мадагаскар у берега Африки','Африка жағалауындағы Мадагаскар')}/>}
        {!video && topic==='planets' && <div className="bs-film-year">
          <div style={{backgroundImage:'conic-gradient(#ffb489 '+percent+'%, #405469 0)'}}>
            <strong>{percent}%</strong>
          </div>
          <span>{t('Марсианский год','Марстағы жыл')} · {days} / 687 {t('земных суток','Жер тәулігі')}</span>
        </div>}
      </div>
      <figcaption>
        {topic==='seasons' && (video ? t('Северные сезоны · без звука','Солтүстіктегі жыл мезгілдері · дыбыссыз') :
          'NASA · '+filmTime(frame.at)+' · '+frame[lang])}
        {topic==='crew' && t('Фото Apollo 17, 1972. Это не кадр с МКС.','Apollo 17 суреті, 1972 жыл. Бұл ХҒС-та түсірілген кадр емес.')}
        {topic==='planets' && (video ?
          <><span lang="en">{planetExcerpt.credit}</span> {t('Без звука. Масштаб условный.','Дыбыссыз. Масштаб шартты.')}</> :
          t('Схема по данным NASA, не кадр фильма.','NASA деректеріне негізделген сызба. Бейнекадр емес.'))}
      </figcaption>
    </figure>
    <div className="bs-film-reading">
      <div className="bs-film-views" role="group" aria-label={t('Сравнить','Салыстыру')}>
        {([0,1] as const).map(i=><button key={i} type="button" data-film-view={i}
          aria-pressed={!video && view===i} onClick={()=>{play(false);setView(i)}}>{item.views[i][lang]}</button>)}
      </div>
      <p data-film-caption aria-live="polite">{video?video.purpose[lang]:item.caption[view][lang]}</p>
      <details>
        <summary data-film-reveal>{item.reveal[lang]}</summary>
        <p>{item.answer[lang]}</p>
      </details>
      {failed && <p role="status">{t('Видео не открылось. Сравнение выше по-прежнему доступно.',
        'Бейне ашылмады. Жоғарыдағы екі нұсқаны салыстыруға болады.')}</p>}
      {videoPlayback && clip && <button className="bs-film-action" type="button" data-film-play
        onClick={()=>{fail(false);play(!video)}}>
        {video ? t('Вернуться к сравнению','Салыстыруға оралу') :
          t('Смотреть фрагмент NASA','NASA үзіндісін көру')+' · '+Math.round(clip.end-clip.start)+' с'}
      </button>}
      {topic==='seasons' ? seasons && <>
        <details>
          <summary>{t('Источник и подписи','Дереккөз және жазулар')}</summary>
          <p>{seasons.author} · <cite lang="en">{seasons.title}</cite> · {seasons.rights}</p>
          <p>{t('Английские надписи относятся к северному полушарию. Пояснения добавлены в BAĞYT.',
            'Ағылшынша жазулар солтүстік жарты шарға қатысты. Түсіндірмелерді BAĞYT қосты.')}</p>
          <Notes captions={seasonCaptions} lang={lang}/>
          {externalLinks ? <a href={seasons.source} target="_blank" rel="noopener noreferrer" hrefLang="en">NASA SVS · 20063 ↗</a> :
            <span className="bs-film-address">{seasons.original+'#t='+seasons.start+','+seasons.end}</span>}
        </details>
      </> : <ExternalFilm topic={topic} language={lang} externalLinks={externalLinks}/>}
    </div>
  </div>
}

function Notes({captions,lang}:{captions:readonly typeof seasonCaptions[number][];lang:Language}) {
  return <ol className="bs-film-notes">{captions.map(cue=><li key={cue.start}>
    <span>{filmTime(cue.start)}–{filmTime(cue.end)}</span>{cue[lang]}
  </li>)}</ol>
}

function ExternalFilm({topic,language:lang,externalLinks}:{language:Language;externalLinks:boolean;topic:'planets'|'crew'}) {
  const [show,setShow] = useState(false)
  const t = (ru:string,kk:string) => lang==='ru'?ru:kk
  const film = externalFilms[topic]
  const start = filmTime(film.captions[0].start), stop = filmTime(film.captions[1].end)
  return <div className="bs-film-source">
    <strong>{film.author} · {start}–{stop}</strong>
    <details>
      <summary>{t('Пояснения по времени оригинала','Түпнұсқа уақыты бойынша түсіндірмелер')}</summary>
      <Notes captions={film.captions} lang={lang}/>
      <p><cite lang="en">{film.title}</cite></p>
      {topic==='planets' && <p><span lang="en">{planetExcerpt.credit}</span> {t(
        'Фрагмент из файла JPL без звука. Подписи добавлены в BAĞYT.',
        'JPL файлынан алынған дыбыссыз үзінді. Жазуларды BAĞYT қосты.')}</p>}
      {externalLinks ? <a target="_blank" rel="noopener noreferrer" href={film.source} hrefLang="en">
        {t('Источник NASA','NASA дереккөзі')} ↗</a> : <span className="bs-film-address">{film.source}</span>}
      {topic==='crew' && <p>{apollo17.credit}</p>}
    </details>
    <details onToggle={e=>setShow(e.currentTarget.open)}>
      <summary data-film-consent>{t('Видео на YouTube · на английском','YouTube-тағы бейне · ағылшынша')}</summary>
      <p>{t('Открывай со взрослым. YouTube получит сетевой адрес и может показать рекламу. Поставь на паузу в ',
        'Ересек адаммен бірге аш. YouTube желі мекенжайын алады және жарнама көрсетуі мүмкін. Бейнені мына тұста тоқтат: ')}
        <strong>{stop}</strong>{t(': видео продолжится само.', '. Әйтпесе бейне жалғаса береді.')}</p>
      {show && (externalLinks ?
        <a className="bs-film-action" data-film-external href={watchLink(film)} target="_blank"
          rel="noopener noreferrer" referrerPolicy="no-referrer" hrefLang="en">
          {t('Открыть YouTube в новой вкладке','YouTube-ты жаңа қойындыда ашу')} ↗</a> :
        <span className="bs-film-address">{watchLink(film)}</span>)}
    </details>
  </div>
}

// Only mounted by an explicit play action. Unlike the full SVS file, the JPL
// file is already trimmed; it uses the native timeline and rebased captions.
function LocalPlayer({clip,language,onFailure}:{
  clip:NonNullable<typeof seasons>|typeof planetExcerpt; language:Language; onFailure:()=>void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(()=>{
    const el = ref.current
    if(!el || typeof VTTCue==='undefined' || !el.addTextTrack) return
    for(const lang of ['ru','kk'] as const) {
      let track = Array.from(el.textTracks).find(item=>item.language===lang)
      if(!track) {
        track = el.addTextTrack('captions',lang==='ru'?'Русский':'Қазақша',lang)
        for(const cue of clip.captions) track.addCue(new VTTCue(cue.start,cue.end,cue[lang]))
      }
      track.mode = language===lang?'showing':'disabled'
    }
  },[language,clip])
  function clamp(el:HTMLVideoElement) {
    if(clip.topic==='planets') return
    if(el.currentTime<clip.start) el.currentTime=clip.start
    if(el.currentTime>=clip.end) {
      if(!el.paused) el.pause()
      if(el.currentTime>clip.end+.001) el.currentTime=clip.end
    }
  }
  return <video ref={ref} muted playsInline controls preload="metadata" data-film-local={clip.topic}
    poster={clip.topic==='seasons'?shootMonths[0].frame.href:undefined}
    aria-label={'NASA: '+filmCopy[clip.topic].title[language]}
    src={clip.topic==='seasons'?clip.asset.href+'#t='+clip.start+','+clip.end:clip.asset.href}
    onLoadedMetadata={e=>{
      const el = e.currentTarget
      if(clip.start) el.currentTime=clip.start
      void el.play().catch(()=>{/* Native controls remain available when playback requires another tap. */})
    }}
    onPlay={e=>{
      const el = e.currentTarget
      if(clip.topic==='seasons' && (el.currentTime<clip.start || el.currentTime>=clip.end-.01)) el.currentTime=clip.start
    }}
    onTimeUpdate={e=>clamp(e.currentTarget)} onSeeked={e=>clamp(e.currentTarget)}
    onError={onFailure}/>
}
