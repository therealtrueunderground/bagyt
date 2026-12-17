import {useEffect,useRef,useState,type CSSProperties} from 'react'
import type {Language} from './links'

const duration=3, minSpeed=1, maxSpeed=6, maxDistance=maxSpeed*duration
const position=(distance:number)=>72+756*distance/maxDistance
const svgPosition=(distance:number)=>({'--travel':position(distance)+'px'} as CSSProperties)

const text={
 ru:{
  area:'Механика',question:'Как далеко уедет коробка?',time:'Время',scale:'Шкала пути, м',model:'Скорость постоянна, проскальзывания нет.',
  speed:'Скорость ленты',path:'Путь за 3 секунды',mark:'Запомнить результат',remark:'Взять за исходное',
  compare:'Запомни путь, затем измени только скорость.',remove:'Убрать исходный результат',
  before:'Было',after:'Стало',delta:'Разница',calculate:'Как считается путь',explain:'Путь равен скорости, умноженной на время. Длина нарисованной коробки условна. Сравнение остаётся на этой странице.',
  show:'Показать движение',stop:'Остановить показ',
 },
 kk:{
  area:'Механика',question:'Қорап қанша жол жүреді?',time:'Уақыт',scale:'Жол шкаласы, м',model:'Жылдамдық тұрақты, қорап сырғанамайды.',
  speed:'Таспа жылдамдығы',path:'3 секундтағы жол',mark:'Нәтижені белгілеу',remark:'Бастапқы мән ету',
  compare:'Жолды белгілеп, содан соң тек жылдамдықты өзгерт.',remove:'Бастапқы нәтижені алып тастау',
  before:'Бұрын',after:'Қазір',delta:'Айырма',calculate:'Жол қалай есептеледі',explain:'Жолды табу үшін жылдамдықты уақытқа көбейтеміз. Сызбадағы қораптың өлшемі шартты. Салыстыру осы бетте ғана сақталады.',
  show:'Қозғалысты көрсету',stop:'Көрсетуді тоқтату',
 },
} as const

export function ConveyorExhibit({lang}:{lang:Language}){
 const t=text[lang], [speed,setSpeed]=useState(3), [reference,setReference]=useState<number>()
 const [playing,setPlaying]=useState(false), [reduce,setReduce]=useState(()=>{
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false
 })
 const sample=useRef<SVGGElement>(null), animation=useRef<Animation|null>(null), record=useRef<HTMLButtonElement>(null)
 const distance=speed*duration
 const x=position(distance), start=position(0)
 const delta=reference===undefined?undefined:distance-reference
 const signed=delta===undefined?'':new Intl.NumberFormat(lang==='ru'?'ru-RU':'kk-KZ',{signDisplay:'exceptZero'}).format(delta)
 function stop(){
  const active=animation.current
  animation.current=null
  active?.cancel()
  setPlaying(false)
 }
 useEffect(()=>{
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)')
  const changed=()=>{
   setReduce(preference.matches)
   if(preference.matches)stop()
  }
  preference.addEventListener('change',changed)
  return ()=>{
   preference.removeEventListener('change',changed)
   const active=animation.current
   animation.current=null
   active?.cancel()
  }
 },[])
 function play(){
  if(animation.current){stop();return}
  if(reduce||!sample.current?.animate)return
  const active=sample.current.animate(
   [{transform:'translateX('+position(0)+'px)'},{transform:'translateX('+position(distance)+'px)'}],
   {duration:duration*1000,easing:'linear'},
  )
  animation.current=active
  setPlaying(true)
  void active.finished.then(()=>{
   if(animation.current===active){animation.current=null;setPlaying(false)}
  },()=>{})
 }
 return <section className="site-demo site-exhibit" id="quick-trial" data-site-demo data-exhibit-running={playing} aria-labelledby="site-demo-title">
  <div className="frame exhibit-inner">
   <header className="exhibit-head">
    <p className="exhibit-topic">{t.area}</p>
    <h2 id="site-demo-title">{t.question}</h2>
    <p className="exhibit-time">{t.time} <b>{duration} с</b></p>
   </header>
   <figure className="exhibit-figure">
    <svg viewBox="0 0 900 300" aria-hidden="true" focusable="false">
     <defs>
      <pattern id="exhibit-grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="currentColor" opacity=".16"/></pattern>
      <pattern id="exhibit-rollers" width="27" height="18" patternUnits="userSpaceOnUse"><path d="M0 14L15 0M16 18L27 7" fill="none" stroke="currentColor" opacity=".48"/></pattern>
     </defs>
     <path d="M0 16H900V282H0Z" fill="url(#exhibit-grid)"/>
     <path d="M72 112H828M72 217H828" fill="none" stroke="currentColor" strokeDasharray="3 7" opacity=".40"/>
     <path d="M77 162H849L829 181H53Z" className="exhibit-belt-top"/>
     <path d="M77 162H849L829 181H53Z" fill="url(#exhibit-rollers)"/>
     <path d="M53 178H829A12 12 0 0 1 829 202H53A12 12 0 0 1 53 178Z" className="exhibit-belt"/>
     <path d="M55 181H829M55 199H829" className="exhibit-rail" fill="none" strokeWidth="1.45"/>
     {[53,174,296,418,540,661,783,829].map(cx=><g key={cx}>
      <circle cx={cx} cy="190" r="6.3" className="exhibit-roller"/>
      <circle cx={cx} cy="190" r="2.1" className="exhibit-roller-axle"/>
     </g>)}
     <path d="M86 202V225H109M258 202V225H281M430 202V225H453M602 202V225H625M795 202V225H818M86 211L105 202M258 211L277 202M430 211L449 202M602 211L621 202M795 211L814 202"
      className="exhibit-rail" fill="none" strokeWidth="1.5"/>
     <path d="M72 246H828M72 238V256M324 238V256M576 238V256M828 238V256" fill="none" stroke="currentColor" strokeWidth="1.5"/>
     <path d="M198 241V251M450 241V251M702 241V251" fill="none" stroke="currentColor" strokeWidth="1.25" opacity=".7"/>
     <text x="72" y="280">0</text><text x="324" y="280">6</text><text x="576" y="280">12</text><text x="828" y="280">18 м</text>
     <g className="exhibit-origin" style={svgPosition(0)}>
      <path d="M0 112V246M-38 125V177H29V125L45 110V163L29 177M-38 125L-22 110H45L29 125H-38"
       fill="none" stroke="currentColor" strokeDasharray="4 4" opacity=".77"/>
      <circle cy="246" r="5" fill="var(--stage-back)" stroke="currentColor" strokeWidth="1.5"/>
     </g>
     {!playing&&<g className="exhibit-measure-line">
      <path d={`M${start} 74V97 M${start} 85H${x} M${x} 74V97 M${start+7} 81L${start} 85L${start+7} 89 M${x-7} 81L${x} 85L${x-7} 89`} className="exhibit-dimension" fill="none" strokeWidth="1.55"/>
      <text x={(start+x)/2} y="66">{distance} м</text>
     </g>}
     {reference!==undefined&&<g className="exhibit-reference" style={svgPosition(reference)}>
      <path d="M0 103V247" stroke="currentColor" strokeWidth="2" strokeDasharray="4 5"/>
      <circle cy="246" r="7" fill="none" stroke="currentColor" strokeWidth="2"/>
      <path d="M-31 128V170H31V128L42 117V158L31 170M-31 128L-20 117H42L31 128H-31" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 5"/>
     </g>}
     <g ref={sample} className="exhibit-sample" style={svgPosition(distance)}>
      <path d="M0 77V245" className="exhibit-indicator" fill="none" strokeWidth="2"/>
      <circle cy="246" r="5.5" className="exhibit-dot"/>
      <path className="exhibit-crate-top" d="M-38 125L-22 110H45L29 125Z"/>
      <path className="exhibit-crate-side" d="M29 125L45 110V163L29 177Z"/>
      <path className="exhibit-crate-front" d="M-38 125H29V177H-38Z"/>
      <path d="M-12 125L4 110H16L0 125V144H-12Z" className="exhibit-crate-tape"/>
      <path d="M-26 156H-12M-26 161H-17M35 142L40 137" fill="none" className="exhibit-crate-mark" strokeWidth="1.3"/>
     </g>
    </svg>
    <figcaption><span>{t.scale}</span><span>{t.model}</span></figcaption>
   </figure>
   <div className="exhibit-controls">
    <output data-site-distance={distance} htmlFor="exhibit-speed" aria-live="polite" aria-atomic="true">
     <span>{t.path}</span><b>{distance} <small>м</small></b><span>{speed} м/с × {duration} с</span>
    </output>
    <label className="exhibit-drive" htmlFor="exhibit-speed">
     <span>{t.speed}</span><strong aria-hidden="true">{speed} м/с</strong>
     <input id="exhibit-speed" type="range" min={minSpeed} max={maxSpeed} step={1} value={speed}
      data-site-speed aria-valuetext={speed+' м/с'} onChange={event=>{stop();setSpeed(event.currentTarget.valueAsNumber)}}/>
     <span className="exhibit-end" aria-hidden="true">{minSpeed}</span><span className="exhibit-end" aria-hidden="true">{maxSpeed}</span>
    </label>
    <div className="exhibit-actions">
     <button type="button" ref={record} data-site-record onClick={()=>setReference(distance)}>{reference===undefined?t.mark:t.remark}</button>
     {!reduce&&<button type="button" data-site-play onClick={play} aria-pressed={playing}>{playing?t.stop:t.show}</button>}
    </div>
   </div>
   <div className="exhibit-comparison">
    <p aria-live="polite" role="status" data-site-comparison={delta===undefined?'none':delta}>
     {reference===undefined?t.compare:<>
      <span className="exhibit-series"><i aria-hidden="true"/>{t.before} <b>{reference} м</b></span>
      <span className="exhibit-series"><i aria-hidden="true"/>{t.after} <b>{distance} м</b></span>
      <span className="exhibit-series">{t.delta} <b>{signed} м</b></span>
     </>}
    </p>
    {reference!==undefined&&<button type="button" data-site-clear onClick={()=>{setReference(undefined);record.current?.focus()}}>{t.remove}</button>}
    <details className="exhibit-assumption"><summary><span>{t.calculate}</span></summary><p>{t.explain}</p></details>
   </div>
  </div>
 </section>
}
