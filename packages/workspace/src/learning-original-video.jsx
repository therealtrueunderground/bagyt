import React, {useEffect,useRef,useState} from 'react';
import {originalFrame, originalSeek} from './learning-original-video-window.mjs';

const labelTime=sec=>Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
const interval=part=>labelTime(part.start)+'–'+labelTime(part.end);
const supported=r=>typeof r==='function';
const languages=['ru','kk'];

export function OriginalFilm({video,locale,desktopFallback,onContinue}){
 const t=(ru,kk)=>locale==='kk'?kk:ru;
 const [selection,select]=useState(null),[generation,bump]=useState(0),[state,setState]=useState('closed');
 const [captionError,captionFailed]=useState(null);
 const player=useRef(null),stopFrame=useRef(()=>{}),ended=useRef(false);
 const part=selection===null?null:video.intervals[selection];
 const first=part?.start??0;
 const last=part?originalFrame(part,video.fps):0;
 const choose=i=>{
  stopFrame.current();player.current?.pause();ended.current=false;captionFailed(null);
  setState('loading');select(i);bump(v=>v+1);
 };
 const close=()=>{
  stopFrame.current();player.current?.pause();ended.current=false;captionFailed(null);
  setState('closed');select(null);
 };
 const captions=node=>{
  for(const track of Array.from(node.textTracks))track.mode=track.language===locale?'showing':'disabled';
 };
 useEffect(()=>{
  if(player.current)captions(player.current);
 },[generation,locale]);
 useEffect(()=>()=>stopFrame.current(),[]);
 const fail=()=>{
  stopFrame.current();player.current?.pause();setState('unavailable');
 };
 const finish=node=>{
  if(ended.current)return;
  ended.current=true;stopFrame.current();node.pause();
  if(Math.abs(node.currentTime-last)>.002)node.currentTime=last;
  setState('finished');
 };
 const constrain=node=>{
  const bounded=originalSeek(node.currentTime,part,video.fps);
  if(bounded.position===null)return;
  if(bounded.boundary==='after')finish(node);
  else if(bounded.boundary==='before')node.currentTime=bounded.position;
 };
 const monitor=node=>{
  stopFrame.current();
  const native=supported(node.requestVideoFrameCallback)&&supported(node.cancelVideoFrameCallback);
  let queued=null;
  const schedule=()=>{
   queued=native?node.requestVideoFrameCallback(check):requestAnimationFrame(check);
  };
  function check(_now,frame){
   queued=null;
   if(player.current!==node||node.paused||ended.current)return;
   if((frame?.mediaTime??node.currentTime)>=last-.001)finish(node);
   else schedule();
  }
  stopFrame.current=()=>{
   if(queued!==null){
    if(native)node.cancelVideoFrameCallback(queued);else cancelAnimationFrame(queued);
    queued=null;
   }
  };
  schedule();
 };
 const reset=node=>{
  stopFrame.current();ended.current=false;node.currentTime=first;setState('ready');
 };
 const unavailable=desktopFallback||state==='unavailable';
 return <div data-original-video={video.id} data-original-video-state={desktopFallback?'desktop-fallback':state}>
  <p>{video.caveat[locale]}</p>
  <ul aria-label={t('Фрагменты оригинальной схемы','Түпнұсқа сызбаның үзінділері')}>
   {video.intervals.map((p,i)=><li key={p.start}><button type="button" data-original-clip={i}
    disabled={desktopFallback} aria-pressed={selection===i} onClick={()=>choose(i)}>
    <i className="lesson-play-mark" aria-hidden="true"/><time>{interval(p)}</time><span>{p.purpose[locale]}</span>
   </button></li>)}
  </ul>
  <div className="bagyt-learning__player">
   {part&&!unavailable&&<video key={generation} ref={player} controls playsInline muted preload="metadata"
    src={video.asset} aria-label={video.title[locale]+': '+part.purpose[locale]}
    onLoadedMetadata={e=>{
     const node=e.currentTarget;
     if(!Number.isFinite(node.duration)||Math.abs(node.duration-video.duration)>1/video.fps){fail();return;}
     captions(node);reset(node);
    }}
    onSeeking={e=>constrain(e.currentTarget)} onTimeUpdate={e=>constrain(e.currentTarget)}
    onPlay={e=>{
     const node=e.currentTarget;
     if(ended.current||node.currentTime>=last){ended.current=false;node.currentTime=first;}
     setState('playing');monitor(node);
    }}
    onPause={()=>{
     stopFrame.current();
     if(!ended.current)setState(previous=>previous==='playing'?'ready':previous);
    }}
    onEnded={e=>finish(e.currentTarget)} onError={fail}>
    {languages.map(code=><track key={code} kind="captions" srcLang={code}
     label={code==='kk'?'Қазақша':'Русский'} src={video.captions[code]} onError={()=>captionFailed(code)}/>)}
   </video>}
  {state==='finished'&&<p role="status" data-original-finished>{t('Фрагмент завершён.','Үзінді аяқталды.')}</p>}
  {unavailable&&<p role="status" data-original-fallback>{desktopFallback?
   t('В этом Linux-приложении встроенное видео недоступно. Ниже есть схема и текст; воспроизведение доступно в BAĞYT Web.',
    'Бұл Linux қолданбасында кірістірілген бейне қолжетімсіз. Төменде сызба мен мәтін бар; бейнені BAĞYT Web нұсқасында көруге болады.'):
   t('Локальное видео не загрузилось. Схема, текст и задание доступны ниже.',
    'Жергілікті бейне жүктелмеді. Сызба, мәтін мен тапсырма төменде қолжетімді.')}</p>}
  {part&&!unavailable&&captionError===locale&&<p role="status">{t('Подписи не загрузились. Их текст можно прочитать ниже.',
   'Жазбалар жүктелмеді. Олардың мәтінін төменде оқуға болады.')}</p>}
  <div className="lesson-film-actions">
   {part&&!unavailable&&state!=='loading'&&<button type="button" data-original-play onClick={()=>{
    const node=player.current;if(!node)return;
    if(!node.paused){node.pause();return;}
    if(ended.current)reset(node);
    void node.play().catch(()=>{});
   }}>{state==='playing'?t('Пауза','Кідіріс'):state==='finished'?
    t('Повторить фрагмент','Үзіндіні қайталау'):t('Воспроизвести фрагмент','Үзіндіні ойнату')}</button>}
   {part&&<button type="button" data-original-close onClick={close}>{t('Закрыть плеер','Ойнатқышты жабу')}</button>}
   {onContinue&&<button type="button" data-original-next onClick={()=>{player.current?.pause();onContinue(video.task);}}>
    {t('К заданию','Тапсырмаға өту')}
   </button>}
  </div>
  </div>
  <details open={unavailable||undefined} data-original-transcript>
   <summary>{t('Схема и текст подписей','Сызба және жазбалар мәтіні')}</summary>
   <figure style={{marginInline:0}}>
    <img loading="lazy" src={video.diagram} width="960" height="540" style={{display:'block',maxWidth:'100%',height:'auto'}}
     alt={video.title[locale]+'. '+video.caveat[locale]}/>
    <figcaption>{video.title[locale]} · BAĞYT</figcaption>
   </figure>
   <ol>{video.scenes.map(s=><li key={s.from}><time>{labelTime(s.from)}</time>{' · '}{s[locale].join(' ')}</li>)}</ol>
  </details>
 </div>;
}
