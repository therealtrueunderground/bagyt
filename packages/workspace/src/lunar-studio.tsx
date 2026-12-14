import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { inspectDesign, isLunarProject, type LunarProject } from './lunar-model'
import './lunar-studio.css'

const Editor = lazy(() => import('./lunar-editor').then(m=>({default:m.LunarEditor})))
const Flight = lazy(() => import('./lunar-flight').then(m=>({default:m.LunarFlight})))
const Archive = lazy(() => import('./lunar-mission').then(m=>({default:m.LunarMission})))
const Education = lazy(() => import('./lunar-education').then(m=>({default:m.LunarEducation})))
const panes = ['build','mission','learn'] as const
type Pane = typeof panes[number]
type Props = {
  lang:'ru'|'kk'
  platform:'web'|'desktop'|'mobile'
  artifact:unknown
  save:(value:LunarProject,ack:()=>void)=>boolean
  setDirty:(value:boolean)=>void
  saving:boolean
}
const words = {
  ru:{
    series:'МАСТЕРСКАЯ · 04', title:'Лунная лаборатория', build:'01 · Сборка', mission:'02 · Миссия', learn:'03 · Разобраться',
    intro:'Собери аппарат и сам управляй им в трёхмерной экспедиции к Луне. Затем сравни две попытки.',
    limit:'Вымышленные детали, условные расстояния и заряд. Движение игровое, не реальная баллистика.',
    help:'Как начать', close:'Закрыть подсказку', loading:'Загружаем рабочую область…', next:'Следующий шаг', done:'Готово',
    save:'Сохранить проект', saving:'Сохраняем…', changed:'Есть несохранённые изменения',
    invalid:'Этот формат проекта не поддерживается. Исходный файл не изменён.', archive:'Сохранённые пошаговые пробы',
    steps:[
      ['Собери аппарат','Выбери деталь, затем нажми «+» на модели или выбери ячейку в списке. Камеру можно вращать, а корпус раскрывать.'],
      ['Управляй вручную','Начни полёт, удерживай клавиши или сенсорные команды. Подбери свой курс, поставь полёт на паузу и смени камеру.'],
      ['Сравни и сохрани','Сопоставь прогноз с результатом. Измени сборку или маршрут, сравни попытки и сохрани исследование.'],
    ],
  },
  kk:{
    series:'ШЕБЕРХАНА · 04', title:'Ай зертханасы', build:'01 · Құрастыру', mission:'02 · Миссия', learn:'03 · Зерттеу',
    intro:'Аппарат құрастыр да, Айға үшөлшемді сапарда оны өзің басқар. Содан кейін екі талпынысты салыстыр.',
    limit:'Бөлшектер ойдан шығарылған, арақашықтық пен қуат шартты. Бұл нақты баллистика емес.',
    help:'Қалай бастаймын?', close:'Кеңесті жабу', loading:'Жұмыс алаңы ашылып жатыр…', next:'Келесі қадам', done:'Дайын',
    save:'Жобаны сақтау', saving:'Сақталып жатыр…', changed:'Сақталмаған өзгерістер бар',
    invalid:'Жоба пішімі қолдау таппады. Бастапқы файл өзгерген жоқ.', archive:'Сақталған қадамдық сынақтар',
    steps:[
      ['Аппарат құрастыр','Бөлшекті таңдап, үлгідегі «+» таңбасын бас не тізімнен ұяшықты таңда. Камераны бұрып, қаптаманы ашуға болады.'],
      ['Өзің басқар','Ұшуды баста, пернелерді не сенсорлық батырмаларды басып тұр. Бағытты, камераны таңда және ұшуды кідіртіп көр.'],
      ['Салыстыр және сақта','Болжамды нәтижемен салыстыр. Құрастырылымды не жолды өзгерт, талпыныстарды салыстыр да, зерттеуді сақта.'],
    ],
  },
} as const

export function LunarStudio(props:Props) {
  if(!isLunarProject(props.artifact))return <p role="alert">{words[props.lang].invalid}</p>
  return <Studio {...props} artifact={props.artifact}/>
}

function Studio({lang,platform,artifact,save,setDirty,saving}:Omit<Props,'artifact'> & {artifact:LunarProject}) {
  const t=words[lang]
  const [project,setProject]=useState(artifact)
  const [accepted,setAccepted]=useState(artifact)
  const [pane,setPane]=useState<Pane>('build')
  const [visited,visit]=useState({build:true,mission:false,learn:false})
  const [tutorial,setTutorial]=useState<number>()
  const [archive,showArchive]=useState(false)
  const help=useRef<HTMLButtonElement>(null)
  const flushFlight=useRef<(()=>LunarProject)|null>(null)
  const dirty=project!==accepted
  const flight=project.flight
  const stepsDone=[inspectDesign(project.design).ready,(flight?.elapsed??0)>0,
    !!project.previousFlight&&!!flight&&flight.status!=='playing'&&!dirty]
  useEffect(()=>{setDirty(dirty)},[dirty,setDirty])
  useEffect(()=>()=>setDirty(false),[setDirty])
  function show(next:Pane){
    if(pane==='mission'&&next!=='mission'){
      const snapshot=flushFlight.current?.()
      if(snapshot)setProject(snapshot)
    }
    setPane(next);visit(v=>({...v,[next]:true}))
  }
  function showStep(n:number){
    if(tutorial===n){setTutorial(undefined);help.current?.focus();return}
    setTutorial(n)
    if(n===0)show('build')
    if(n===1)show('mission')
  }
  function commit(){
    const snapshot=(pane==='mission'?flushFlight.current?.():undefined)??project
    setProject(snapshot)
    save(snapshot,()=>setAccepted(snapshot))
  }
  return <section className="bl-studio" data-lunar-workshop aria-label={t.title}>
    <header className="bl-top">
      <div><span>{t.series}</span><h1>{t.title}</h1><p>{t.intro}</p></div>
      <div className="bl-actions">
        <button type="button" ref={help} data-lunar-help aria-expanded={tutorial!==undefined} onClick={()=>showStep(tutorial??0)}>{t.help}</button>
        <button type="button" className="bl-save" data-lunar-save disabled={!dirty||saving} onClick={commit}>{saving?t.saving:t.save}</button>
      </div>
    </header>
    <div className="bl-lower"><p>{t.limit}</p>{dirty&&<p role="status" className="bl-dirty">{t.changed}</p>}</div>
    {tutorial!==undefined && <section className="bl-tutorial" data-lunar-tutorial={tutorial} onKeyDown={e=>{
      if(e.key==='Escape'){e.stopPropagation();showStep(tutorial)}
    }}>
      <div className="bl-steps" role="group" aria-label={t.help}>
        {t.steps.map(([title],i)=><button type="button" key={title} data-lunar-step={i} aria-pressed={tutorial===i}
          data-lunar-step-done={stepsDone[i]||undefined} onClick={()=>{if(i!==tutorial)showStep(i)}}>
          {'0'+(i+1)} · {title}{stepsDone[i]&&<span className="bl-step-check" aria-label={t.done}> ✓</span>}</button>)}
      </div>
      <p>{t.steps[tutorial]?.[1]}</p>
      {tutorial<2&&stepsDone[tutorial]&&<button type="button" className="bl-tutorial-close bl-next" data-lunar-tutorial-next
        onClick={()=>showStep(tutorial+1)}>{t.next} →</button>}
      <button type="button" className="bl-tutorial-close" onClick={()=>showStep(tutorial)}>{t.close}</button>
    </section>}
    <div className="bl-tabs" role="group" aria-label={t.title}>
      {panes.map(p=><button type="button" key={p} data-lunar-pane={p} aria-pressed={pane===p} onClick={()=>show(p)}>{t[p]}</button>)}
    </div>
    <Suspense fallback={<p role="status" className="bl-load">{t.loading}</p>}>
      {visited.build && <div hidden={pane!=='build'}><Editor lang={lang} project={project} onChange={setProject} onBegin={()=>show('mission')}/></div>}
      {visited.mission && <div hidden={pane!=='mission'}>
        <Flight lang={lang} platform={platform} project={project} onChange={setProject} onEdit={()=>show('build')} onLearn={()=>show('learn')}
          active={pane==='mission'} flushRef={flushFlight}/>
        {(project.run||project.previous)&&<details className="bl-archive" onToggle={e=>showArchive(e.currentTarget.open)}>
          <summary>{t.archive}</summary>
          {archive&&<Archive lang={lang} project={project} onChange={()=>{}} active={pane==='mission'} archival/>}
        </details>}
      </div>}
      {visited.learn && <div hidden={pane!=='learn'}><Education lang={lang} platform={platform} active={pane==='learn'}/></div>}
    </Suspense>
  </section>
}
