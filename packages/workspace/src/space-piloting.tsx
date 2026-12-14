import {useLayoutEffect,useRef,useState,type MutableRefObject,type PointerEvent as ReactPointer} from 'react'
import {DT,type Flight,type telemetry} from './space-physics'
import {attitudeAngles} from './space-attitude'
import './space-piloting.css'

const words={
  ru:{horizon:'Горизонт',nose:'Нос',track:'Путь',delta:'Угол 3D',pitch:'Тангаж',yaw:'Рыскание',roll:'Крен',
    guide:'Ориентация и управление',stick:'Стик: тангаж и рыскание',hold:'Удерживай кнопку или клавишу. Отпусти, чтобы снять команду.',
    explain:'На шкале 0° означает местный горизонт, +90° — вертикально вверх. Треугольник показывает наклон носа, круг — направление движения относительно небесного тела. Без скорости круга нет. Угол 3D между носом и скоростью учитывает и боковой снос.',
    keys:'W/S и A/D наклоняют нос в двух плоскостях. Q/E вращают аппарат вокруг продольной оси. Оси поворачиваются вместе с ним. Поворот носа не меняет скорость мгновенно.'},
  kk:{horizon:'Көкжиек',nose:'Тұмсық',track:'Жол',delta:'3D бұрыш',pitch:'Тангаж',yaw:'Бағыт',roll:'Қисаю',
    guide:'Бағдар және басқару',stick:'Тұтқа: тангаж және бағыт',hold:'Батырманы немесе пернені басып тұр. Босатсаң, пәрмен тоқтайды.',
    explain:'Шкалада 0° — жергілікті көкжиек, +90° — тік жоғары. Үшбұрыш тұмсықтың көлбеуін, шеңбер аспан денесіне қатысты қозғалыс бағытын көрсетеді. Жылдамдық нөл болса, шеңбер жоқ. Тұмсық пен жылдамдық арасындағы 3D бұрыш бүйірлік ығысуды да ескереді.',
    keys:'W/S және A/D тұмсықты екі жазықтықта еңкейтеді. Q/E аппаратты бойлық ось бойымен айналдырады. Осьтер де аппаратпен бірге бұрылады. Тұмсықты бұрғанда жылдамдық бірден өзгермейді.'},
}
type Lang=keyof typeof words

export function SpaceAttitude({lang,frame,readout}:{lang:Lang;frame:Flight;readout:ReturnType<typeof telemetry>}){
  const t=words[lang],{nose,track,error}=attitudeAngles(frame,readout)
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:1})
  const angle=(n:number|null)=>n===null?'—':fmt.format(Math.abs(n)<.05?0:n)+'°'
  const dial=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const g=dial.current?.getContext('2d')
    if(!g)return
    // Right semicircle is an elevation scale only, not a compass bearing.
    g.setTransform(2,0,0,2,28,98);g.clearRect(-14,-49,74,98)
    g.strokeStyle='#6992af';g.lineWidth=1
    g.beginPath();g.arc(0,0,40,-Math.PI/2,Math.PI/2);g.stroke()
    g.fillStyle='#c6daeb';g.font='11px system-ui'
    g.fillText('0°',43,4);g.fillText('+',-11,-36);g.fillText('−',-11,44)
    g.beginPath();g.moveTo(0,-40);g.lineTo(0,40);g.moveTo(-4,0);g.lineTo(40,0);g.stroke()
    if(track!==null){
      g.save();g.rotate(-track*Math.PI/180);g.strokeStyle='#75e7ee';g.lineWidth=2
      g.beginPath();g.moveTo(0,0);g.lineTo(35,0);g.stroke()
      g.beginPath();g.arc(40,0,4,0,Math.PI*2);g.stroke();g.restore()
    }
    g.save();g.rotate(-nose*Math.PI/180);g.fillStyle='#fbbf69';g.fillRect(0,-1.5,22,3)
    g.beginPath();g.moveTo(30,0);g.lineTo(20,-5);g.lineTo(20,5);g.fill();g.restore()
  },[nose,track])
  return <div className="sp-att" data-space-attitude data-nose={nose} data-track={track} data-error={error}
    role="group" aria-label={t.horizon}>
    <div className="sp-dial"><canvas ref={dial} width="148" height="196" aria-hidden="true"/><span>{t.horizon}</span></div>
    <div className="sp-angles">
      <span>▸ {t.nose}<b>{angle(nose)}</b></span>
      <span>○ {t.track}<b>{angle(track)}</b></span>
      <span>{t.delta}<b>{angle(error)}</b></span>
    </div>
  </div>
}

const pairs=[['pitch','KeyW','KeyS'],['yaw','KeyD','KeyA'],['roll','KeyE','KeyQ']] as const
const timerCopy={
  ru:{label:'Точная пауза',time:'Длительность, с',stick:'Удерживать',none:'Без поворота',amount:'Отклонение',start:'Запустить на интервал',
    hint:'Действуют текущие тяга и переключатели. В конце интервала время остановится, стик вернётся в центр. Пауза прервёт интервал.',
    valid:'Шаг 0,05 с, максимум 604 800 с (7 дней).',left:'До паузы',sec:'с',power:'Команда тяги'},
  kk:{label:'Дәл кідіріс',time:'Ұзақтығы, с',stick:'Ұстап тұру',none:'Бұрылмай',amount:'Ауытқу',start:'Аралықты бастау',
    hint:'Тарту күші мен тетіктердің қазіргі баптауы қолданылады. Соңында уақыт тоқтап, тұтқа ортаға оралады. Кідіріс аралықты үзеді.',
    valid:'Қадам 0,05 с, ең көбі 604 800 с (7 күн).',left:'Кідіріске дейін',sec:'с',power:'Тарту пәрмені'},
} as const
export type TimedPress={pitch:number;yaw:number;roll:number;end:number}
type TimerProps={lang:Lang;tick:number;power:number;running:boolean;active:TimedPress|null;onStart:(press:TimedPress)=>void}

// One manual hold, not a sequence. Use integer tick counts even for long
// intervals, and reject rather than round a request between two ticks.
export function SpaceTimer({lang,tick,power,running,active,onStart}:TimerProps){
  const [duration,setDuration]=useState('0,05')
  const [direction,setDirection]=useState('')
  const [amount,setAmount]=useState(8)
  const t=timerCopy[lang],fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:2})
  const seconds=Number(duration.trim().replace(',','.'))
  const ticks=Math.round(seconds/DT)
  const valid=/^\d{1,6}(?:[.,]\d{1,2})?$/.test(duration.trim())&&ticks>0&&seconds<=7*86400&&Math.abs(ticks*DT-seconds)<1e-8
  function start(){
    if(running||!valid)return
    const press={pitch:0,yaw:0,roll:0,end:tick+ticks}
    for(const [key,positive,negative] of pairs){
      if(direction===positive)press[key]=amount/8
      if(direction===negative)press[key]=-amount/8
    }
    onStart(press)
  }
  return <details className="sp-timer" data-space-timer>
    <summary>{t.label}{active&&<> · {t.left}: {fmt.format((active.end-tick)*DT)} {t.sec}</>}</summary>
    <div>
      <label>{t.time}
        <input data-space-duration type="text" inputMode="decimal" maxLength={9} value={duration}
          aria-invalid={!valid} disabled={running} onChange={e=>setDuration(e.target.value)}/>
      </label>
      <label>{t.stick}
        <select data-space-direction disabled={running} value={direction} onChange={e=>setDirection(e.target.value)}>
          <option value="">{t.none}</option>
          {pairs.map(([key,positive,negative])=>[positive,negative].map(code=>
            <option key={code} value={code}>{code.slice(-1)} · {words[lang][key]} {code===positive?'+':'−'}</option>))}
        </select>
      </label>
      {direction&&<label>{t.amount}
        <select data-space-deflection disabled={running} value={amount} onChange={e=>setAmount(+e.target.value)}>
          {[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{fmt.format(12.5*n)}%</option>)}
        </select>
      </label>}
    </div>
    <p className={valid?undefined:'sp-warning'}>{t.valid}</p>
    <p>{t.hint}</p>
    <button type="button" data-space-run-for disabled={running||!valid} onClick={start}>
      {t.start} · {t.power}: {fmt.format(100*power)}%
    </button>
  </details>
}

type Touch={pitch:number;yaw:number;roll:number;id:number|null}
type Steering={lang:Lang;running:boolean;touch:MutableRefObject<Touch>;held:MutableRefObject<Set<string>>}
const blank=()=>({pitch:0,yaw:0,roll:0,id:null} as Touch)
const limit=(n:number)=>Math.max(-1,Math.min(1,n))

export function SpaceSteering({lang,running,touch,held}:Steering){
  const t=words[lang]
  // Each held key or pointer has its own lifetime. Releasing one finger
  // must not cancel a simultaneous roll, or leave a hidden input on resume.
  const commands=useRef(new Map<string,string>()),stick=useRef(blank())
  const [axes,setAxes]=useState(blank)
  function sync(){
    const values=Array.from(commands.current.values()),out={...stick.current}
    for(const [name,plus,minus] of pairs)
      out[name]=limit(out[name]+Number(values.includes(plus))-Number(values.includes(minus)))
    touch.current=out;setAxes(out)
  }
  function off(id:string){
    if(commands.current.delete(id))sync()
  }
  function hold(id:string,key:string){
    if(!running)return
    commands.current.set(id,key);sync()
  }
  useLayoutEffect(()=>{
    const reset=()=>{commands.current.clear();stick.current=blank();touch.current=blank();setAxes(blank())}
    if(!running)reset()
    window.addEventListener('blur',reset)
    return ()=>{window.removeEventListener('blur',reset);touch.current=blank();commands.current.clear();stick.current=blank()}
  },[running,touch])
  function move(e:ReactPointer<HTMLDivElement>){
    if(stick.current.id!==e.pointerId||!running)return
    const r=e.currentTarget.getBoundingClientRect()
    const quant=(n:number)=>Math.round(limit(n)*8)/8
    stick.current.pitch=quant(1-2*(e.clientY-r.top)/r.height)
    stick.current.yaw=quant(2*(e.clientX-r.left)/r.width-1)
    sync()
  }
  function release(e:ReactPointer<HTMLDivElement>){
    if(stick.current.id===e.pointerId){stick.current=blank();sync()}
  }
  return <div className="sp-steer">
    <div className="sp-hands">
      <div className="space-stick" role="img" aria-label={t.stick} aria-disabled={!running}
        onPointerDown={e=>{
          if(!running||stick.current.id!==null||e.button!==0)return
          e.currentTarget.setPointerCapture(e.pointerId);stick.current.id=e.pointerId;move(e)
        }} onPointerMove={move} onPointerCancel={release} onPointerUp={release} onLostPointerCapture={release}>
        <span>W</span><span>A</span><span>D</span><span>S</span>
        <i style={{left:50+axes.yaw*40+'%',top:50-axes.pitch*40+'%'}}/>
      </div>
      <div className="sp-axes" role="group" aria-label={t.hold}>
        {pairs.map(([axis,plus,minus])=><div key={axis}>
          <span>{t[axis]}</span>
          <div>{[minus,plus].map(code=>{
            const sign=code===plus?1:-1
            const label=code.slice(-1)+' '+(sign>0?'+':'−')
            return <button type="button" key={code} data-space-steer={code} disabled={!running}
              aria-keyshortcuts={code.slice(-1)} aria-label={t[axis]+' '+label}
              aria-pressed={running&&(held.current.has(code)||axes[axis]*sign>0)}
              onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);hold('p'+e.pointerId,code)}}}
              onPointerUp={e=>off('p'+e.pointerId)} onPointerCancel={e=>off('p'+e.pointerId)}
              onLostPointerCapture={e=>off('p'+e.pointerId)}
              onKeyDown={e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)hold('k'+code,code)}}}
              onKeyUp={e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();off('k'+code)}}}
              onBlur={()=>off('k'+code)}>{label}</button>
          })}</div>
        </div>)}
      </div>
    </div>
    <details><summary>{t.guide}</summary><p>{t.hold} {t.keys}</p><p>{t.explain}</p></details>
  </div>
}
