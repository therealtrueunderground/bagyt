import {OriginalFilm} from './learning-original-video.jsx';
import {isOriginalLessonVideo} from './learning-original-media.mjs';
import React, { useEffect, useRef, useState } from 'react';
import { nasaSpotlite } from './learning-catalog.mjs';
import { textFor, videoUrls } from './learning-model.mjs';

const stamp = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const interval = clip => stamp(clip.start) + '–' + stamp(clip.end);

function focusHere(node) {
  if (!node) return;
  node.focus({ preventScroll:true });
  node.scrollIntoView({ block:'nearest', inline:'nearest' });
}

// No external request until a chapter, the local cover, or a provider is chosen.
// The linked eClips YouTube upload is private. Its publisher offers MP4 + VTT
// separately. The second NASA film is a different, public, opt-in Web embed.
function MoonFilm({ video, locale, web }) {
  const t = (ru, kk) => locale === 'kk' ? kk : ru;
  const [online, setOnline] = useState(() => globalThis.navigator?.onLine ?? true);
  const [selected, setSelected] = useState(null);
  const [failed, setFailed] = useState(false);
  const [captionError, setCaptionError] = useState(false);
  const [manualPlay, setManualPlay] = useState(false);
  const [canEmbed, setCanEmbed] = useState(false);
  const deck = useRef(null), player = useRef(null), origin = useRef(null);
  const cover = useRef(null), notice = useRef(null), startOnLoad = useRef(false);
  const youtube = selected === 'youtube';
  const clip = youtube ? video.supplement : video.excerpts[selected];
  const film = clip && !youtube;
  const showEmbed = web && canEmbed;

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => { setOnline(false); setSelected(null); };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    if (!web || typeof ResizeObserver === 'undefined') return;
    // Even on rotation honour Google's minimum 200 x 200 px player viewport.
    const observer = new ResizeObserver(([entry]) => {
      const fits = entry.contentRect.width >= 356;
      setCanEmbed(fits);
      if (!fits) setSelected(previous => previous === 'youtube' ? null : previous);
    });
    observer.observe(deck.current);
    return () => observer.disconnect();
  }, [web]);

  useEffect(() => {
    if (selected !== null) focusHere(failed ? notice.current : player.current);
    else if (origin.current) {
      const target = origin.current;
      origin.current = null;
      focusHere(!online ? notice.current : target.isConnected ? target : cover.current);
    }
  }, [selected, failed, online]);

  const play = node => {
    setManualPlay(false);
    void node.play().catch(error => {
      if (node === player.current && error.name !== 'AbortError') setManualPlay(true);
    });
  };
  const replay = () => {
    const node = player.current;
    if (!node || !film) return;
    node.currentTime = clip.start;
    play(node);
    focusHere(node);
  };
  const choose = (event, index, playNow = false) => {
    origin.current = event.currentTarget;
    if (index === selected && !failed) { if (film) replay(); else focusHere(player.current); return; }
    startOnLoad.current = playNow;
    setManualPlay(false);
    setCaptionError(false);
    setFailed(false);
    setSelected(index);
  };
  const bound = event => {
    const node = event.currentTarget;
    if (node.currentTime >= clip.end) {
      if (!node.paused) node.pause();
      if (node.currentTime > clip.end + .001) node.currentTime = clip.end;
    } else if (node.currentTime < clip.start - .001) node.currentTime = clip.start;
  };
  const close = () => { setSelected(null); setFailed(false); };
  const open = t('Открыть фрагмент NASA', 'NASA үзіндісін ашу');
  const fullTitle = clip && textFor(clip.title, locale);
  const publisher = <a href={video.source} target="_blank" rel="noreferrer" hrefLang="en">{t('Оригинал на сайте NASA', 'NASA сайтындағы түпнұсқа')}</a>;

  return <>
    <p id="learning-media-origin">{!web && t('Вместо закрытой записи на YouTube: ', 'YouTube-тағы жабық жазбаның орнына: ')}{t('NASA eClips · На английском, с субтитрами. Видео загружается с сайта NASA только по нажатию.', 'NASA eClips · Ағылшынша, субтитрмен. Бейне NASA сайтынан батырманы басқанда ғана жүктеледі.')}</p>
    <div className="bagyt-learning__player" onKeyDown={e => {
      if (e.key === 'Escape' && selected !== null && !document.fullscreenElement) { e.stopPropagation(); close(); }
    }}>
      <div className="lesson-film" ref={deck}>
        {!online ? <p role="status" tabIndex={-1} ref={notice}>{t('Нет сети. Можно читать текст и выполнять задания.', 'Желі жоқ. Мәтінді оқып, тапсырмаларды орындауға болады.')}</p>
        : !clip ? <button type="button" ref={cover} className="lesson-film-cover" aria-describedby="learning-media-origin" onClick={e=>choose(e, 0, true)}>
          <span><span className="lesson-play-mark" aria-hidden="true"/>{t('Смотреть с 0:17', '0:17-ден көру')}</span>
        </button>
        : failed ? <div ref={notice} tabIndex={-1} className="lesson-film-failure">
          <p role="status">{t('Видео не загрузилось. Текст урока и задание доступны без него.', 'Бейне жүктелмеді. Сабақ мәтіні мен тапсырма бейнесіз де қолжетімді.')}</p>
          <button type="button" onClick={()=>setFailed(false)}>{t('Повторить загрузку', 'Қайта жүктеу')}</button>
          {web && publisher}
        </div>
        : youtube ? (showEmbed && <iframe key="youtube" ref={player}
          title={fullTitle + ' · NASA Goddard · YouTube'} tabIndex={0}
          src={videoUrls(clip, locale).embed} allow="encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>)
        : <video key={clip.start} ref={player} tabIndex={0} controls playsInline preload="metadata" crossOrigin="anonymous"
          aria-label={fullTitle + ' · ' + interval(clip)}
          src={video.officialVideo + '#t=' + clip.start + ',' + clip.end}
          onError={e => { if (e.target === e.currentTarget) setFailed(true); }}
          onLoadedMetadata={e => {
            e.currentTarget.currentTime = clip.start;
            if (startOnLoad.current) { startOnLoad.current = false; play(e.currentTarget); }
          }}
          onPlay={e => {
            const node = e.currentTarget;
            if (node.currentTime < clip.start || node.currentTime >= clip.end - .01) node.currentTime = clip.start;
          }}
          onTimeUpdate={bound} onSeeked={bound}>
          <track kind="captions" srcLang="en" label="English" default src={video.captionsEvidence} onError={()=>setCaptionError(true)}/>
        </video>}
      </div>
      {clip && online && <div className="lesson-film-actions">
        {film && !failed && <button type="button" onClick={replay}>{t('Повторить фрагмент','Үзіндіні қайталау')}</button>}
        {youtube && <button type="button" onClick={e=>choose(e, 0)}>{t('К видео NASA eClips','NASA eClips бейнесіне оралу')}</button>}
        <button type="button" onClick={close}>{t('Закрыть плеер','Ойнатқышты жабу')}</button>
      </div>}
      {film && !failed && manualPlay && <p role="status">{t('Нажми «Воспроизвести» в плеере.', 'Ойнатқыштағы «Ойнату» батырмасын бас.')}</p>}
      {film && !failed && captionError && <p role="status">{t('Субтитры NASA не загрузились. Выше есть текст урока.', 'NASA субтитрлері жүктелмеді. Сабақ мәтіні жоғарыда берілген.')}</p>}
    </div>
    <ul aria-label={t('Фрагменты NASA eClips','NASA eClips үзінділері')}>{video.excerpts.map((part, i) => {
      const title = textFor(part.title, locale);
      return <li key={part.start}>
        <button type="button" disabled={!online} aria-pressed={selected === i}
          aria-label={[open, interval(part), title].join(' · ')} onClick={e=>choose(e, i)}>
          <i className="lesson-play-mark" aria-hidden="true"/>
          <time>{interval(part)}</time><span>{title}</span>
        </button>
      </li>;
    })}</ul>
    {showEmbed && online && <details className="lesson-youtube">
      <summary>{t('Ещё один пример: фазы Луны за месяц','Тағы бір мысал: бір айдағы Ай фазалары')} · YouTube</summary>
      <p>{t('Сравни форму освещённой части в начале и в конце фрагмента. Открой со взрослым: YouTube получит сетевой адрес и может показать рекламу.', 'Үзіндінің басы мен соңындағы жарық түскен бөліктің пішінін салыстыр. Ересекпен бірге аш: YouTube желі мекенжайын алады және жарнама көрсетуі мүмкін.')}</p>
      <button type="button" onClick={e=>choose(e, 'youtube')} aria-pressed={youtube}>
        {t('Открыть YouTube','YouTube бейнесін ашу')} · NASA Goddard · {interval(video.supplement)}
      </button>
    </details>}
    <details>
      <summary>{t('Источники и условия просмотра','Дереккөздер және көру шарттары')}</summary>
      <p>{t('YouTube-версия eClips закрыта. Здесь встроена открытая версия того же фильма с сайта NASA.', 'eClips бейнесінің YouTube нұсқасына қолжетімділік шектеулі. Мұнда сол фильмнің NASA сайтындағы ашық нұсқасы берілген.')}</p>
      <p>{web ? publisher : video.source} · {video.author}</p>
      <p>{t('Карта Луны на обложке','Мұқабадағы Ай картасы')}: NASA SVS / LROC · Ernie Wright, Noah Petro.</p>
      {web && <p><a href={video.supplement.source} target="_blank" rel="noreferrer" hrefLang="en">NASA Goddard · Moon Phase and Libration, 2026</a></p>}
    </details>
  </>;
}

function EarthFilm({ video, locale, web, desktop }) {
  const t = (ru, kk) => locale === 'kk' ? kk : ru;
  const player = useRef(null);
  const [failed, setFailed] = useState(false);
  // Initialise WebKitGTK's optional media stack only when a learner asks for it.
  const [started, setStarted] = useState(!desktop);
  const [alternate, setAlternate] = useState(desktop);
  const retried = useRef(false);
  useEffect(()=>{
    const node = player.current;
    if (!node || !node.addTextTrack || !globalThis.VTTCue) return;
    // This is a silent USGS film. These are our observations, not a transcript.
    let track = Array.from(node.textTracks).find(item => item.language === locale);
    if (!track) {
      track = node.addTextTrack('captions', t('Пояснения BAĞYT','BAĞYT түсіндірмесі'), locale);
      for (const [start, end, note] of [
        [0, 2.5, t('P-волны расходятся от толчка.', 'P-толқындар дүмпу орнынан таралады.')],
        [2.5, 5.5, t('На границе ядра пути изгибаются.', 'Ядро шекарасында толқын бағыты өзгереді.')],
        [5.5, video.end, t('Тёмные дуги: сюда не приходят прямые P-волны.', 'Қара доғаларға тікелей P-толқындар жетпейді.')],
      ]) track.addCue(new VTTCue(start, end, note));
    }
    for (const item of Array.from(node.textTracks)) item.mode = item === track ? 'showing' : 'disabled';
  }, [locale, video, failed, alternate, started]);
  return <>
    <p>{textFor(video.purpose, locale)}</p>
    <div className="bagyt-learning__player">
      {failed ? <p role="status">{t('Видео не загрузилось.', 'Бейне жүктелмеді.')} {textFor(video.alternative, locale)}</p> :
        !started ? <button type="button" onClick={()=>setStarted(true)}>{t('Открыть видео USGS','USGS бейнесін ашу')}</button> :
        <video ref={player} controls playsInline preload={desktop ? 'none' : 'metadata'} muted={desktop}
          aria-label={t('Сейсмическая тень: схема USGS', 'Сейсмикалық көлеңке: USGS сызбасы')}
          key={alternate ? 'ogg' : 'mp4'}
          src={alternate ? new URL('../../journeys/src/media/shadowzone.ogv', import.meta.url).href : video.asset.href}
          onError={()=>{ if (desktop && !retried.current) { retried.current = true; setAlternate(value=>!value); } else setFailed(true); }}/>}
    </div>
    <p>{t('Схема без звука · пояснения BAĞYT', 'Дыбыссыз сызба · BAĞYT түсіндірмесі')} · 0:09</p>
    <details><summary>{t('Как читать схему','Сызбаны қалай оқимыз')}</summary>
      <p>{textFor(video.alternative, locale)}</p>
      <p>{web ? <a href={video.source} target="_blank" rel="noreferrer">{video.title}</a> : video.title} · {video.author} · {video.rights}</p>
    </details>
  </>;
}

export function LessonVideo({ video, locale, platform, headingRef, onContinue }) {
  const original = isOriginalLessonVideo(video);
  const moon = video === nasaSpotlite;
  const Film = moon ? MoonFilm : EarthFilm;
  // The Linux desktop WebKit media stack can block before reporting an error
  // when an optional GStreamer sink is missing. Keep the lesson usable there.
  const linuxDesktop = platform === 'desktop' && /Linux/i.test(globalThis.navigator?.userAgent ?? '');
  return <section aria-labelledby="learning-video">
    <h2 id="learning-video" data-learning-point="video" ref={headingRef} tabIndex={-1}>{original?video.title[locale]:moon
      ? (locale === 'kk' ? 'Бейне: Ай фазалары мен көлеңке' : 'Видео: фазы Луны и тень')
      : (locale === 'kk' ? 'Бейне: сейсмикалық көлеңке' : 'Видео: сейсмическая тень')}</h2>
    {original?<OriginalFilm video={video} locale={locale} desktopFallback={linuxDesktop} onContinue={onContinue}/>:
    linuxDesktop ? <div className="bagyt-learning__player" data-native-media-fallback="linux">
      <p>{locale === 'kk'
        ? 'Бұл Linux қолданбасында кірістірілген бейне өшірулі. Бейнені көру үшін осы сабақты BAĞYT Web нұсқасында ашыңыз. Мәтін, модель және тапсырмалар осында қолжетімді.'
        : 'В этом приложении для Linux встроенный плеер отключён. Для просмотра откройте этот урок в BAĞYT Web. Текст, модель и задания доступны здесь.'}</p>
      {!moon && <p>{textFor(video.alternative, locale)}</p>}
      <label>{locale === 'kk' ? 'Түпнұсқа мекенжайы' : 'Адрес оригинала'} <input type="url" value={video.source} readOnly onFocus={event=>event.currentTarget.select()}/></label>
    </div> : <Film video={video} locale={locale} web={platform === 'web'} desktop={platform === 'desktop'}/>}
  </section>;
}
