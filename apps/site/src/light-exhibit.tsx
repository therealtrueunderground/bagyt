import {useId,useRef,type ReactNode} from 'react'
import {useMediaTimeline} from '@bagyt/journeys/media-timeline'
import {relativePointFlux} from '@bagyt/journeys/relative-light'
import type {Language} from './links'
import {siteActionFor} from './action-return'
import './light-exhibit.css'

const last=20, fullDuration=2800
const copy={
 ru:{
  plate:'Научный зал', field:'Оптика',
  title:'Почему свет тускнеет?',
  promise:'Отодвинь датчик. Источник останется тем же: изменится только расстояние.',
  dial:'Расстояние', dialDescription:'Расстояние до источника', flux:'Свет на датчике', baseline:'При 2 r₀',
  setup:'Условная схема. Точечный источник, без поглощения и фонового света.',
  source:'Источник', sensor:'Датчик', near:'Ближе', far:'Дальше',
  run:'Проиграть', pause:'Пауза', reset:'К началу',
  proof:'Как устроен расчёт', law:'При удвоении расстояния тот же свет распределяется по площади в четыре раза больше. Поэтому на такой же датчик попадает в четыре раза меньше света.',
 },
 kk:{
  plate:'Ғылыми зал', field:'Оптика',
  title:'Жарық неге әлсірейді?',
  promise:'Датчикті алыстат. Жарық көзі сол күйінде қалады: тек қашықтық өзгереді.',
  dial:'Қашықтық', dialDescription:'Жарық көзіне дейінгі қашықтық', flux:'Датчикке түскен жарық', baseline:'2 r₀ кезінде',
  setup:'Шартты сызба. Жарық нүктелік көзден таралады, жұтылу мен фондық жарық есепке алынбайды.',
  source:'Жарық көзі', sensor:'Датчик', near:'Жақын', far:'Алыс',
  run:'Ойнату', pause:'Кідірту', reset:'Басына оралу',
  proof:'Мән қалай есептеледі?', law:'Қашықтық екі есе артса, сол жарық төрт есе үлкен ауданға таралады. Сондықтан өлшемі бірдей датчикке төрт есе аз жарық түседі.',
 },
} as const

/** A physically labeled, procedural plate. Position controls the one actual
 * model input, not a recording passed off as an experiment. */
export function LightExhibit({lang,action}:{lang:Language;action:ReactNode}){
 const t=copy[lang], local=lang==='ru'?'ru-RU':'kk-KZ', ids=useId()
 const host=useRef<HTMLElement>(null)
 const scan=useMediaTimeline(last,fullDuration,host,Number(siteActionFor('light-exhibit')?.view))
 const distance=2+scan.frame/10, flux=relativePointFlux(distance,1)
 const base=relativePointFlux(2,1), fraction=flux/base
 // At these values a dot in a locale fallback can only be the decimal separator.
 const decimal=(digits:Intl.NumberFormatOptions)=>{
  const format=new Intl.NumberFormat(local,digits)
  return (n:number)=>format.format(n).replace('.',',')
 }
 const signal=decimal({maximumFractionDigits:4})
 const r=decimal({minimumFractionDigits:1,maximumFractionDigits:1})
 const centerY=239, left=116, along=(r:number)=>left+132*r
 const detector=along(distance), diameter=56*(distance/2), half=diameter/2
 const led=ids+'-led', glass=ids+'-glass', cone=ids+'-cone'
 return <section ref={host} className="optics-exhibit site-hero" aria-labelledby="mission"
   data-optics-scene data-visual-anchor="SITE-PHOTOMETRY-001" data-optics-frame={scan.frame} data-optics-playing={scan.playing}>
  <div className="frame optics-grid">
   <header className="optics-intro">
    <p className="optics-eyebrow">{t.plate} <span>{t.field}</span></p>
    <h1 id="mission">{t.title}</h1>
    <p className="optics-lede">{t.promise}</p>
   </header>
   <figure className="optics-plate">
    <svg viewBox="0 0 756 435" role="presentation" aria-hidden="true" focusable="false">
     <defs>
      <radialGradient id={led} cx=".38" cy=".38" r=".65"><stop stopColor="#fff6ca"/><stop offset=".5" stopColor="#fdcc78"/><stop offset="1" stopColor="#b77245"/></radialGradient>
      <linearGradient id={glass} x2="0" y2="1"><stop stopColor="#466a64"/><stop offset=".5" stopColor="#22423f"/><stop offset="1" stopColor="#102321"/></linearGradient>
      <linearGradient id={cone}><stop stopColor="#f2c378" stopOpacity=".36"/><stop offset=".95" stopColor="#a9ca9f" stopOpacity=".02"/></linearGradient>
     </defs>
     <g className="optics-grid-lines">
      {[75,131,187,243,299,355,411].map(y=><path key={y} d={'M28 '+y+'H728'}/>)}
      {[62,118,174,230,286,342,398,454,510,566,622,678].map(x=><path key={x} d={'M'+x+' 62V411'}/>)}
     </g>
     <path d={'M'+left+' '+centerY+'L'+detector+' '+(centerY-half)+'V'+(centerY+half)+'Z'} fill={'url(#'+cone+')'} className="optic-beam"/>
     <g className="optics-rays">
      {[-1,-.5,0,.5,1].map(n=><path key={n} d={'M'+left+' '+centerY+'L'+detector+' '+(centerY+half*n)}/>)}
     </g>
     <path d="M92 332H699M116 365H644" className="optics-rail" fill="none"/>
     {[2,3,4].map((r)=>{const x=along(r);return <g key={r} className="optics-scale">
      <path d={'M'+x+' 354v23'}/><text x={x} y="400">{r} r₀</text>
     </g>})}
     <path d={'M116 330H'+detector+'M116 320v20M'+detector+' 320v20'} className="optics-measure" fill="none"/>
     <g data-optics-source={left}>
      <path d="M65 306h101l-8 15H58ZM74 279h74v26H74Z" fill={'url(#'+glass+')'} stroke="#759489"/>
      <circle cx={left} cy={centerY} r="58" fill="#211a14" opacity=".5"/>
      <circle cx={left} cy={centerY} r="48" fill="#76573a" opacity=".37"/>
      <circle cx={left} cy={centerY} r="40" fill="#202d29" stroke="#778f77" strokeWidth="2"/>
      <circle cx={left} cy={centerY} r="29" fill={'url(#'+led+')'} stroke="#f2d49b" strokeWidth="1.5"/>
      <circle cx={left-6} cy={centerY-7} r="10" fill="#fff4cb" opacity=".65"/>
      <text className="optics-plate-label" x={left} y="155" textAnchor="middle">{t.source}</text>
     </g>
     <g transform={'translate('+detector+' 0)'} data-optics-detector={detector}>
      <ellipse cx="0" cy={centerY} rx={half*.37} ry={half} fill="none" stroke="#b5ddc5" strokeDasharray="4 5" strokeWidth="2"/>
      <path d="M-14 298V205l16-8 17 9v85l-16 9Z" fill={'url(#'+glass+')'} stroke="#8aafa2" strokeWidth="1.5"/>
      <rect x="-10" y={centerY-12} width="20" height="24" rx="2" fill="#dcfddd" opacity={.3+.7*fraction}/>
      <path d="M-17 317H26M5 300v17M0 171v-19" fill="none" stroke="#95b3a8" strokeWidth="2"/>
      <text className="optics-plate-label" x="0" y="135" textAnchor="middle">{t.sensor}</text>
      <circle cx="0" cy="365" r="8" fill="#f7dba5" stroke="#1c2b26" strokeWidth="2"/>
     </g>
    </svg>
    <figcaption>{t.setup}</figcaption>
   </figure>
   <div className="optics-console">
    <div className="optics-ruler">
     <label htmlFor={ids+'-position'}>{t.dial}</label>
     <output htmlFor={ids+'-position'}>{r(distance)} r₀</output>
     <input id={ids+'-position'} data-optics-range type="range" min="0" max={last} step="1" value={scan.frame}
       aria-label={t.dialDescription} aria-valuetext={r(distance)+' r₀'} onChange={ev=>scan.seek(ev.currentTarget.valueAsNumber)}/>
     <span>{t.near} · 2 r₀</span><span>{t.far} · 4 r₀</span>
    </div>
    <output className="optics-readout" aria-live={scan.playing?'off':'polite'} aria-atomic="true" data-optics-flux={flux}>
     <span>{t.flux}</span><strong>{signal(flux)} <small>F₀</small></strong>
     {scan.frame>0&&<span className="optics-compare">{t.baseline}: <b>{signal(base)}&nbsp;F₀</b></span>}
    </output>
    <div className="optics-control-row">
     <div className="optics-actions">
      {scan.automatic&&<button type="button" data-optics-play onClick={scan.play}>{scan.playing?t.pause:t.run}</button>}
      <button type="button" data-optics-reset onClick={()=>scan.seek(0)}>{t.reset}</button>
     </div>
     <div className="optics-next" data-site-action-scope="light-exhibit" data-site-action-view={scan.frame} data-optics-continue>{action}</div>
    </div>
   </div>
   <details className="optics-proof"><summary><span>{t.proof}</span></summary>
    <p><b>F / F₀ = 1 / (r / r₀)².</b> {t.law}</p>
   </details>
  </div>
 </section>
}
