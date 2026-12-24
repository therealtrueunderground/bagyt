import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import type { Language } from './model'
import { auKm, periodDays, planets, solarOrbit, type Planet, type SolarPose, type SolarScale, type SolarView } from './flagship-solar-model'
import { solarPainter, type SolarHit } from './flagship-solar-paint'
import dayMap from './earth-daymap.webp'
// NASA/Jet Propulsion Laboratory & Caltech · Viking imagery processed by USGS.
// https://science.nasa.gov/3d-resources/mars/
// Educational use: https://www.nasa.gov/nasa-brand-center/images-and-media/
// Original https://assets.science.nasa.gov/content/dam/science/cds/3d/resources/image/mars/Mars.jpg
// SHA-256 12ec6bf02ebd42a246edc778cb2ce8c595b4d9f0892badf0bfff8abb2303c780
// Unmodified NASA 1024 × 512 JPEG (88,949 bytes), packaged for offline use:
// https://assets.science.nasa.gov/dynamicimage/assets/science/cds/3d/resources/image/mars/Mars.jpg?w=1024
// SHA-256 4a0b23c0da1a43a36e9ccb20c3e8bce9b1166fb5a679a50a651b12a976d2d81a
import marsMap from './media/mars-viking-nasa.jpg'
import './flagship-solar.css'

const copy = {
  ru:{
    heading:'У какой планеты год длиннее?', modes:'Вид модели', system:'Орбиты', focus:'Крупно', compare:'Сравнить',
    planet:'Планета', pair:'Вторая планета', distances:'Расстояния', compact:'Сжать орбиты', linear:'Один масштаб',
    compactNote:'Далёкие орбиты сближены. Солнце и планеты увеличены.',
    linearNote:'Расстояния в одном масштабе. Линейка по горизонтали. Солнце и планеты увеличены.',
    focusNote:'Поверни планету. Освещение и цвета условные, это не снимок на выбранную дату.',
    pairNote:'Диаметры в одном масштабе. Кольца не учитываются.',
    gesture:'Вращай пальцем или мышью. Стрелки поворачивают, + и − меняют масштаб, Home возвращает вид.',
    rotate:'Поворот модели', above:'Сверху', side:'Сбоку', reset:'Сбросить вид', plus:'Приблизить', minus:'Отдалить',
    left:'Повернуть влево', right:'Повернуть вправо', up:'Повернуть вверх', down:'Повернуть вниз',
    start:'Пуск', stop:'Пауза', speed:'Скорость времени', rate:'сут/с', elapsed:'Земных суток с 01.09.2027',
    year:'Год', days:'земных суток', distance:'От Солнца', diameter:'Средний диаметр', unit:'а. е.', million:'млн км',
    elapsedYears:'Прошло местных лет', yearsRatio:'Отношение длин года', sizeRatio:'Отношение диаметров',
    experiment:'Выбери 365 суток. Земля почти вернётся к началу. А Марс? Проверь ещё раз на отметке 687.',
    sizePrompt:'Сравни Землю и Марс. У какой планеты меньше диаметр, но дольше длится год?',
    measure:'Сравни не рисунки на орбитах, а диаметры в общем масштабе.',
    detail:'Как читать модель и откуда данные', data:'Данные по всем планетам', source:'Орбиты', reference:'Размеры и периоды',
    units:'Единицы', noCanvas:'Рисунок недоступен. Выбирай планеты и сравнивай числа в таблице.',
    model:'Положение восьми планет рассчитано приближённо по данным NASA/JPL на полдень выбранной даты. Вместо центра Земли взят общий центр масс Земли и Луны. Это учебная модель, не наблюдение в реальном времени.',
    limits:'Вид сверху помогает сравнить расстояния без сильного сокращения в перспективе. 1 а. е. ≈ 149,6 млн км. Длительность года округлена до земных суток. Число местных лет — прошедшее время, делённое на период обращения, а не доля пройденного пути.',
    art:'Карта Земли: Solar System Scope / INOVE. Карта Марса: снимки Viking, обработка USGS. Обе карты спроецированы на шар с условным освещением. Это мозаики разных снимков. Для остальных планет и колец Сатурна нарисованы условные узоры.',
  },
  kk:{
    heading:'Қай планетада жыл ұзағырақ?', modes:'Модель көрінісі', system:'Орбиталар', focus:'Жақыннан', compare:'Салыстыру',
    planet:'Планета', pair:'Екінші планета', distances:'Қашықтық', compact:'Ықшамдау', linear:'Бір масштаб',
    compactNote:'Алыстағы орбиталар жақындатылған. Күн мен планеталар үлкейтілген.',
    linearNote:'Қашықтықтар бір масштабта. Сызғыш көлденең бағытты көрсетеді. Күн мен планеталар үлкейтілген.',
    focusNote:'Планетаны бұрып көр. Жарық пен түстер шартты. Бұл таңдалған күндегі фотосурет емес.',
    pairNote:'Диаметрлер бір масштабта берілген. Сақиналар есепке алынбаған.',
    gesture:'Саусақпен не тінтуірмен айналдыр. Көрсеткілер бұрады, + және − масштабты өзгертеді, Home бастапқы көріністі қайтарады.',
    rotate:'Модельді бұру', above:'Жоғарыдан', side:'Қырынан', reset:'Бастапқы көрініс', plus:'Жақындату', minus:'Алыстату',
    left:'Солға бұру', right:'Оңға бұру', up:'Жоғары бұру', down:'Төмен бұру',
    start:'Бастау', stop:'Үзіліс', speed:'Уақыт жылдамдығы', rate:'тәулік/с', elapsed:'01.09.2027 күнінен бері өткен тәулік',
    year:'Бір жыл', days:'Жер тәулігі', distance:'Күнге дейін', diameter:'Орташа диаметр', unit:'а. б.', million:'млн км',
    elapsedYears:'Өткен жергілікті жыл саны', yearsRatio:'Жыл ұзақтығының қатынасы', sizeRatio:'Диаметрлердің қатынасы',
    experiment:'365 тәулікті таңда. Жер бастапқы орнына дерлік оралады. Ал Марс ше? 687 тәулік өткенде қайта тексер.',
    sizePrompt:'Жер мен Марсты салыстыр. Қай планетаның диаметрі кіші, бірақ жылы ұзағырақ?',
    measure:'Планеталардың орбитадағы суреттерін емес, бір масштабтағы диаметрлерін салыстыр.',
    detail:'Модель мен дереккөздер', data:'Барлық планета туралы деректер', source:'Орбиталар', reference:'Өлшемдер мен айналу кезеңдері',
    units:'Өлшем бірліктері', noCanvas:'Сурет қолжетімсіз. Планеталарды таңдап, кестедегі сандарды салыстыр.',
    model:'Сегіз планетаның орны NASA/JPL деректері бойынша таңдалған күннің түс мезгіліне жуықтап есептеледі. Жердің ортасының орнына Жер мен Айдың ортақ масса центрі алынды. Бұл нақты уақыттағы бақылау емес, оқу моделі.',
    limits:'Жоғарыдан қарағанда қашықтықты салыстыру оңай. 1 а. б. ≈ 149,6 млн км. Жыл ұзақтығы Жер тәулігіне дейін дөңгелектелген. Жергілікті жыл санын табу үшін өткен уақытты айналу кезеңіне бөлеміз. Бұл жүрілген жолдың үлесі емес.',
    art:'Жер картасы: Solar System Scope / INOVE. Марс картасы: Viking суреттерін USGS өңдеген. Екі карта да түрлі суреттерден құрастырылып, шартты жарық түсірілген шарға салынды. Басқа планеталар мен Сатурн сақиналарының өрнегі шартты.',
  }
} as const

const initialDay=10105 // 1 September 2027, a fixed starting sky across time zones
const duration=3652
const views=['system','focus','compare'] as const
const initialPose=(view:SolarView):SolarPose=>view==='system'?{yaw:168,pitch:35,zoom:1}:{yaw:28,pitch:18,zoom:1}
const number=(value:number,digits=0)=>value.toLocaleString('ru',{maximumFractionDigits:digits})
const diameter=(planet:Planet)=>number(planet.radius*2)+' км'
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b))

export function FlagshipSolar({language}: {language:Language}) {
  const t=copy[language], id=useId()
  const [selected,setSelected]=useState<Planet>(planets[2])
  const [pair,setPair]=useState<Planet>(planets[3])
  const [view,setView]=useState<SolarView>('system')
  const [scale,setScale]=useState<SolarScale>('compact')
  const [pose,setPose]=useState(()=>initialPose('system'))
  const [elapsed,setElapsed]=useState(0)
  const [speed,setSpeed]=useState(30)
  const [playing,setPlaying]=useState(false)
  const [moving,setMoving]=useState(false)
  const [fallback,setFallback]=useState(false)
  const canvas=useRef<HTMLCanvasElement>(null)
  const painter=useRef<ReturnType<typeof solarPainter>>(undefined)
  const hits=useRef<SolarHit[]>([])
  const pointers=useRef(new Map<number,{x:number;y:number}>())
  const dragged=useRef(false)
  const [redraw,redrawFrame]=useState(0)
  const day=initialDay+elapsed
  const date=new Date(Date.UTC(2000,0,1+day)).toISOString().slice(0,10)
  const orbits=useMemo(()=>planets.map(p=>solarOrbit(p,day)),[day])
  const current=orbits.find(o=>o.planet===selected)!
  const system=view==='system', compare=view==='compare'
  const maxZoom=system?24:1.8
  const note=compare?t.pairNote:system?(scale==='compact'?t.compactNote:t.linearNote):t.focusNote
  const title=selected[language]+(compare?' / '+pair[language]:'')
  const year=(planet:Planet)=>number(periodDays(planet))+' '+t.days
  const localYears=elapsed/periodDays(selected)

  useLayoutEffect(()=>{
    const el=canvas.current
    if(!el || fallback) return
    try { painter.current=solarPainter(el) } catch { painter.current=undefined }
    if(!painter.current) { setFallback(true); return }
    let active=true
    const refresh=()=>{ if(active) redrawFrame(n=>n+1) }
    const observer=new ResizeObserver(refresh)
    observer.observe(el)
    const lost=()=>setFallback(true)
    el.addEventListener('contextlost',lost)
    window.addEventListener('resize',refresh)
    const images=([['earth',dayMap],['mars',marsMap]] as const).map(([key,src])=>{
      const image=new Image()
      image.onload=()=>{ if(active) { painter.current?.setImage(key,image); refresh() } }
      image.src=src
      return image
    })
    return ()=>{
      active=false
      for(const image of images) image.onload=null
      observer.disconnect()
      window.removeEventListener('resize',refresh)
      el.removeEventListener('contextlost',lost)
      painter.current=undefined
      hits.current=[]
    }
  },[fallback])

  useLayoutEffect(()=>{
    if(!painter.current || fallback) return
    const frame=requestAnimationFrame(()=>{
      try {
        hits.current=painter.current?.draw({pose,view,scale,orbits,selected,pair,lang:language,moving}) ?? []
      } catch { setFallback(true) }
    })
    return ()=>cancelAnimationFrame(frame)
  },[pose,view,scale,orbits,selected,pair,language,moving,redraw,fallback])

  // Time advances only by explicit request. Never accumulate a jump on resume.
  useEffect(()=>{
    if(!playing) return
    let tick=0, time=performance.now(), fraction=0
    function play(now:number) {
      fraction+=clamp(now-time,0,125)*speed/1000
      time=now
      const step=Math.floor(fraction)
      if(step) {
        setElapsed(v=>Math.min(duration,v+step))
        fraction-=step
      }
      tick=requestAnimationFrame(play)
    }
    const pause=()=>{ if(document.hidden) setPlaying(false) }
    document.addEventListener('visibilitychange',pause)
    const observer=new IntersectionObserver(entries=>{ if(!entries[0]?.isIntersecting) setPlaying(false) })
    if(canvas.current) observer.observe(canvas.current)
    tick=requestAnimationFrame(play)
    return ()=>{
      observer.disconnect()
      cancelAnimationFrame(tick)
      document.removeEventListener('visibilitychange',pause)
    }
  },[playing,speed])
  useEffect(()=>{ if(elapsed===duration) setPlaying(false) },[elapsed])

  function seek(n:number) { setPlaying(false); setElapsed(n) }
  function choose(planet:Planet) {
    if(planet===pair) setPair(selected)
    setSelected(planet)
    if(system && pose.zoom>1) setPose(p=>({...p,zoom:1}))
  }
  function changeView(next:SolarView) {
    pointers.current.clear()
    setMoving(false)
    setPlaying(false)
    setView(next)
    setPose(initialPose(next))
  }
  function rotate(dx=0,dy=0,factor=1) {
    setPose(p=>({yaw:(p.yaw+dx+360)%360,pitch:clamp(p.pitch+dy,system?0:-89,90),
      zoom:clamp(p.zoom*factor,system?1:.7,maxZoom)}))
  }
  function key(event:KeyboardEvent<HTMLCanvasElement>) {
    if(event.altKey || event.ctrlKey || event.metaKey) return
    switch(event.key) {
      case 'ArrowLeft': rotate(-12); break
      case 'ArrowRight': rotate(12); break
      case 'ArrowUp': rotate(0,10); break
      case 'ArrowDown': rotate(0,-10); break
      case '+': case '=': rotate(0,0,1.3); break
      case '-': rotate(0,0,1/1.3); break
      case 'Home': setPose(initialPose(view)); break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
  }
  function down(e:PointerEvent<HTMLCanvasElement>) {
    const active=pointers.current
    if(compare || e.button!==0 || active.size>=2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    active.set(e.pointerId,{x:e.clientX,y:e.clientY})
    dragged.current=active.size>1
  }
  function drag(e:PointerEvent<HTMLCanvasElement>) {
    const active=pointers.current, last=active.get(e.pointerId)
    if(!last) return
    const dx=e.clientX-last.x, dy=e.clientY-last.y
    if(!dragged.current && Math.hypot(dx,dy)<5) return
    dragged.current=true
    setMoving(true)
    const other=[...active.values()].find(point=>point!==last)
    if(other) {
      const before=Math.hypot(last.x-other.x,last.y-other.y)
      if(before>3) rotate(0,0,Math.hypot(e.clientX-other.x,e.clientY-other.y)/before)
    } else rotate((system?1:-1)*dx*.48,dy*.45)
    active.set(e.pointerId,{x:e.clientX,y:e.clientY})
  }
  function release(e:PointerEvent<HTMLCanvasElement>) {
    if(!pointers.current.delete(e.pointerId)) return
    if(!pointers.current.size) setMoving(false)
    if(!system || dragged.current || e.type!=='pointerup') return
    const rect=e.currentTarget.getBoundingClientRect()
    const x=(e.clientX-rect.left)*e.currentTarget.clientWidth/rect.width
    const y=(e.clientY-rect.top)*e.currentTarget.clientHeight/rect.height
    const hit=hits.current.filter(p=>Math.abs(x-p.x)<=p.w/2 && Math.abs(y-p.y)<=p.h/2)
      .sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0]
    if(hit) choose(hit.planet)
  }
  const planetSelector=(second:boolean)=><label>
    {second?t.pair:t.planet}
    <select data-solar-select={second?undefined:''} data-solar-pair={second?'':undefined}
      value={second?pair.id:selected.id} onChange={e=>{
        const next=planets.find(p=>p.id===e.target.value)
        if(next) second?setPair(next):choose(next)
      }}>
      {planets.map(planet=><option key={planet.id} value={planet.id}
        disabled={second && planet===selected}>{planet[language]}</option>)}
    </select>
  </label>

  return <section className="bs-solar" data-bs-solar="" data-view={view} data-planet={selected.id}
    data-distance={scale} data-day={day} aria-labelledby={id}>
    <div className="bs-solar-heading">
      <h3 id={id}>{t.heading}</h3>
      <div className="bs-solar-switch" role="group" aria-label={t.modes}>
        {views.map(key=><button key={key} type="button" aria-pressed={view===key}
          data-solar-view={key} onClick={()=>changeView(key)}>{t[key]}</button>)}
      </div>
    </div>
    <div className="bs-solar-board">
      <div className="bs-solar-selectors">
        {planetSelector(false)}
        {compare && planetSelector(true)}
      </div>
      <div className="bs-solar-scene">
        {!fallback && <canvas ref={canvas} data-yaw={pose.yaw} data-pitch={pose.pitch} data-zoom={pose.zoom}
          role="img" aria-label={t[view]+' · '+title+'. '+note} aria-describedby={compare?undefined:id+'-gesture'}
          tabIndex={compare?undefined:0} onKeyDown={key} onPointerDown={down} onPointerMove={drag}
          onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}/>}
        {!fallback && !compare && <div className="bs-solar-controls" role="group" aria-label={t.rotate}>
          {system && <button type="button" onClick={()=>setPose(p=>({...p,pitch:p.pitch>=80?15:90}))}>{pose.pitch>=80?t.side:t.above}</button>}
          <button type="button" aria-label={t.left} onClick={()=>rotate(-20)}>←</button>
          <button type="button" aria-label={t.right} onClick={()=>rotate(20)}>→</button>
          {!system && <><button type="button" aria-label={t.up} onClick={()=>rotate(0,15)}>↑</button>
            <button type="button" aria-label={t.down} onClick={()=>rotate(0,-15)}>↓</button></>}
          <button type="button" aria-label={t.minus} disabled={pose.zoom<=(system?1:.7)} onClick={()=>rotate(0,0,1/1.5)}>−</button>
          <button type="button" aria-label={t.plus} disabled={pose.zoom>=maxZoom} onClick={()=>rotate(0,0,1.5)}>+</button>
          <button type="button" aria-label={t.reset} title={t.reset} data-solar-reset="" onClick={()=>setPose(initialPose(view))}>↺</button>
        </div>}
        {!fallback && <p>{note}</p>}
        {fallback && <p role="status">{t.noCanvas}</p>}
      </div>
      <div className="bs-solar-notes">
        <div data-solar-readout="" aria-live={playing?'off':'polite'}>
          <strong>{title}</strong>
          {compare?<dl data-solar-ratio="">
            <dt>{t.diameter}</dt><dd>{diameter(selected)} / {diameter(pair)}</dd>
            <dt>{t.sizeRatio}</dt><dd>{number(selected.radius/pair.radius,3)} : 1</dd>
            <dt>{t.year} · {t.days}</dt><dd>{number(periodDays(selected))} / {number(periodDays(pair))}</dd>
            <dt>{t.yearsRatio}</dt><dd>{number(selected.years/pair.years,3)} : 1</dd>
          </dl>:<dl>
            {system && <><dt>{t.distance}</dt>
              <dd>{number(current.distance,3)} {t.unit} <small>≈ {number(current.distance*auKm/1e6,1)} {t.million}</small></dd></>}
            <dt>{t.year}</dt><dd>{year(selected)}</dd>
            <dt>{t.diameter}</dt><dd>{diameter(selected)}</dd>
            {system && <><dt>{t.elapsedYears}</dt><dd>{localYears>0 && localYears<.001?'< 0,001':number(localYears,3)}</dd></>}
          </dl>}
        </div>
        {system && !fallback && <div className="bs-solar-switch" role="group" aria-label={t.distances}>
          {(['compact','linear'] as const).map(key=><button key={key} type="button"
            data-solar-scale={key} aria-pressed={scale===key} onClick={()=>{setScale(key);setPose(p=>({...p,zoom:1}))}}>{t[key]}</button>)}
        </div>}
        <p>{system?t.experiment:compare?t.sizePrompt:t.measure}</p>
      </div>
      {system && <div className="bs-solar-clock">
        <label className="bs-solar-range">
          <span>{t.elapsed}: <b>{elapsed}</b></span>
          <time dateTime={date}>{date.split('-').reverse().join('.')}</time>
          <input type="range" min={0} max={duration} value={elapsed} data-solar-time=""
            aria-label={t.elapsed} aria-valuetext={elapsed+' · '+date} onChange={e=>seek(e.target.valueAsNumber)}/>
        </label>
        <div className="bs-solar-actions">
          <button type="button" data-solar-play="" aria-pressed={playing} onClick={()=>{
            if(elapsed===duration) setElapsed(0)
            setPlaying(!playing)
          }}>{playing?t.stop:t.start}</button>
          <select aria-label={t.speed} value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
            {[6,30,90].map(value=><option key={value} value={value}>{value} {t.rate}</option>)}
          </select>
          <div className="bs-solar-switch" role="group" aria-label={t.elapsed}>
            {[0,365,687].map(value=><button type="button" key={value} data-solar-days={value}
              aria-pressed={elapsed===value} onClick={()=>seek(value)}>{value}</button>)}
          </div>
        </div>
      </div>}
    </div>
    <details className="bs-solar-data" open={fallback || undefined}>
      <summary>{t.data}</summary>
      <ul>{orbits.map(({planet,distance})=><li key={planet.id}>
        <strong>{planet[language]}</strong>
        <span>{t.distance} · {number(distance,3)} {t.unit}</span>
        <span>{t.year} · {year(planet)}</span>
        <span>{t.diameter} · {diameter(planet)}</span>
      </li>)}</ul>
    </details>
    <details className="bs-solar-source">
      <summary>{t.detail}</summary>
      <p id={id+'-gesture'}>{t.gesture}</p>
      <p>{t.model}</p>
      <p>{t.limits}</p>
      <p>{t.art}</p>
      <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html" target="_blank" rel="noopener noreferrer">JPL · {t.source}</a>
      <a href="https://ssd.jpl.nasa.gov/planets/phys_par.html" target="_blank" rel="noopener noreferrer">JPL · {t.reference}</a>
      <a href="https://ssd.jpl.nasa.gov/astro_par.html" target="_blank" rel="noopener noreferrer">JPL · {t.units}</a>
      <a href="https://science.nasa.gov/3d-resources/mars/" target="_blank" rel="noopener noreferrer">Mars · NASA/Jet Propulsion Laboratory &amp; Caltech</a>
      <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener noreferrer">Earth Day Map · INOVE</a>
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
    </details>
  </section>
}
