import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { apollo17 } from '../../../ui/media/apollo17'
import type { Language } from './model'
import type { LabReplay } from './flagship-lab-model'
import './flagship.css'

const Solar = lazy(() => import('./flagship-solar').then(m => ({default:m.FlagshipSolar})))
const Lab = lazy(() => import('./flagship-lab').then(m => ({default:m.FlagshipLab})))
const Education = lazy(() => import('./flagship-education').then(m => ({default:m.FlagshipEducation})))
const Media = lazy(() => import('./flagship-media').then(m => ({default:m.FlagshipMedia})))
const Moon = lazy(() => import('./flagship-moon').then(m => ({default:m.FlagshipMoon})))

const chapters = ['solar','moon','lab','evidence','watch'] as const
type Chapter = typeof chapters[number]
type Props = {
  language:Language
  videoPlayback?:boolean
  mobile?:boolean
  initialMoon?:boolean
  onEarth:()=>void
  onSave?:(title:string, notes:string, replay:LabReplay)=>void
  replay?:{initial:LabReplay; back:()=>void}
}
const copy = {
  ru:{
    title:'От Земли до звёзд',
    intro:'Что меняется, если смотреть на один и тот же мир с другой точки? Сначала проверь на Земле. Затем собери обсерваторию и выясни, что меняется в твоих данных.',
    earth:'Исследовать Землю', solar:'Солнечная система', moon:'Луна', lab:'Обсерватория',
    evidence:'Знания и профессии', watch:'Видео и источники',
    prompt:'Зачем знать математику?', caption:'Земля с борта Apollo 17 · NASA, 1972',
    wait:'Открываем экспонат…', guide:'Разделы космической лаборатории',
  },
  kk:{
    title:'Жерден жұлдыздарға дейін',
    intro:'Бір әлемге басқа нүктеден қарасақ, не өзгереді? Алдымен Жер үлгісімен тексер. Сосын обсерватория құрып, деректеріңде не өзгеретінін байқа.',
    earth:'Жерді зерттеу', solar:'Күн жүйесі', moon:'Ай', lab:'Обсерватория',
    evidence:'Білім мен кәсіп', watch:'Бейне мен дереккөздер',
    prompt:'Математика не үшін керек?', caption:'Apollo 17 бортынан түсірілген Жер · NASA, 1972',
    wait:'Экспонат ашылып жатыр…', guide:'Ғарыш зертханасының бөлімдері',
  },
} as const

export function Flagship({language,videoPlayback,mobile,initialMoon=false,onEarth,onSave,replay}:Props) {
  const t = copy[language]
  const [chosen,setChapter] = useState<Chapter|undefined>(initialMoon ? 'moon' : undefined)
  const [labVisited,keepLab] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const jump = useRef(initialMoon)
  const restoring = replay !== undefined
  const chapter = restoring ? 'lab' : chosen
  useEffect(()=>{
    if(!chapter || (!restoring && !jump.current))return
    jump.current = false
    heading.current?.focus({preventScroll:true})
    heading.current?.scrollIntoView({block:'start'})
  },[chapter,restoring])
  return <section className="bs-flagship" data-space-flagship aria-label={t.guide}>
    {replay ? <div className="va-research-note" data-flagship-replay>
      <button type="button" className="va-topic" onClick={replay.back}>
        ← {language==='ru'?'Вернуться к исследованию':'Зерттеуге оралу'}
      </button>
      <p>{language==='ru'?'Сохранённая конфигурация. Можно повторить замер, не меняя исходную запись.':'Сақталған жинақ. Бастапқы жазбаны өзгертпей, өлшеуді қайталауға болады.'}</p>
    </div> : <div className="bs-flagship-nav" role="group" aria-label={t.guide}>
      <button type="button" className="bs-flagship-primary" data-flagship-earth onClick={onEarth}>{t.earth}<b aria-hidden="true">↗</b></button>
      {chapters.map(key=><button key={key} type="button" aria-pressed={chapter===key} data-flagship-tab={key}
        onClick={()=>{if(key==='lab')keepLab(true);setChapter(value=>value===key?undefined:key)}}>{t[key]}</button>)}
    </div>}
    <div className="bs-flagship-exhibit" hidden={!chapter} data-flagship-exhibit={chapter}>
      {chapter && <h2 ref={heading} tabIndex={-1} className="bs-flagship-current">{t[chapter]}</h2>}
      <Suspense fallback={<p className="bs-flagship-loading" role="status">{t.wait}</p>}>
        {chapter==='solar' && <Solar language={language}/>}
        {chapter==='moon' && <Moon language={language}/>}
        {(labVisited||replay) && <div hidden={chapter!=='lab'}><Lab key={replay?'saved':'live'} language={language}
          onSave={replay?undefined:onSave} initial={replay?.initial}/></div>}
        {chapter==='evidence' && <Education language={language}/>}
        {chapter==='watch' && <Media language={language} videoPlayback={videoPlayback} mobile={mobile}/>}
      </Suspense>
    </div>
    {!replay && <div className="bs-flagship-hero">
      <div className="bs-flagship-summary">
        <h2>{t.title}</h2>
        <p>{t.intro}</p>
        <div className="bs-flagship-actions">
          <button type="button" className="bs-flagship-secondary" data-flagship-question onClick={()=>{
            if(chapter==='evidence')heading.current?.focus()
            else {jump.current = true;setChapter('evidence')}
          }}>{t.prompt}</button>
        </div>
      </div>
      <figure>
        <img src={apollo17.src} width={apollo17.width} height={apollo17.height}
          alt={language==='ru'?'Земля на чёрном фоне: Африка, Антарктида и облака':'Қара фонда Жер: Африка, Антарктида және бұлттар'}/>
        <figcaption><a href={apollo17.source} target="_blank" rel="noreferrer">{t.caption}</a></figcaption>
      </figure>
    </div>}
  </section>
}
