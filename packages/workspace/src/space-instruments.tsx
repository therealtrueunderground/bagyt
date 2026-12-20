import {useEffect, useMemo, useRef, useState} from 'react'
import {calculate, convert, decimal, units} from './lab-math'
import {analyze, fuelBudget, PARTS, positions, type Design, type Engineering} from './space-engineering'
import {ATMOSPHERE, EARTH_GRAVITY, G0, launch} from './space-physics'
import {defaultMissionGoal,isMissionGoal,missionRequirements,type MissionGoal} from './space-mission'
import './space-instruments.css'
import {LessonClips} from './lesson-clips'

type Lang='ru'|'kk'
type Props={lang:Lang;design:Design;versions?:readonly {name:string;design:Design}[]}
const labels={
  ru:{
    calculator:'Научный калькулятор',formula:'Своя формула',invalidFormula:'Проверь выражение и область допустимых значений.',type:'Например, F/m − g',clear:'Очистить',
    variables:'Подставь величины из текущей сборки. Они обновляются вместе с ней.',
    radians:'Аргументы sin, cos, tan в радианах. ln — натуральный логарифм, log — десятичный. Умножай явно. Размерности не проверяются.',
    convert:'Перевод единиц',value:'Величина',source:'Из единиц',destination:'В единицы',swap:'Поменять единицы местами',invalidUnit:'Проверь число. Температура не может быть ниже 0 K.',
    watch:'Секундомер',realTime:'Реальное время в конструкторе. Сверни, чтобы остановить.',run:'Пуск',pause:'Пауза',reset:'Сброс',
    title:'Инженерные расчёты',basis:'Земля · полный газ на старте',start:'Собери командный модуль, бак и двигатель. Масса меняется с каждой деталью.',
    mass:'Полная масса',dryMass:'Без топлива',fuel:'Топливо',payload:'Груз',thrust:'Тяга',flow:'Расход',
    twr:'Тяга / вес',acceleration:'Ускорение¹',deltaV:'Запас Δv',burnTime:'Время тяги',weight:'Вес',
    sim:'¹ Без опоры и сопротивления воздуха. При тяге меньше веса опора удержит аппарат.',
    fuelPlan:'Расчёт топлива',target:'Нужное Δv, м/с',stage:'Ступень',minimum:'Минимум в баке',used:'Уйдёт из запаса',left:'Останется',shortfall:'Не хватает Δv',
    missing:'Добавь двигатель для расчёта.',invalid:'Введи число от 0 до 100 000 м/с.',overflow:'Такой запас не поместится в баки ступени.',
    distinction:'Минимум рассчитан для пустых баков, которые заправляют только на манёвр. Расход и остаток учитывают фактическую заправку этой ступени.',
    distinction2:'В вакууме без потерь. Δv не равно скорости на орбите. Для всех следующих ступеней сохраняется выбранная заправка.',
    stages:'Ступени и нагрузки',order:'Масса перед пуском включает верхние ступени, тяга и расход относятся только к работающей ступени. Топливо отделённой ступени теряется.',
    ignition:'Масса перед пуском',ownFuel:'В баках ступени',load:'Нагрузка от тяги',limit:'Предел нагрузки',temperature:'На площадке',heat:'Предел нагрева',
    energy:'Электропитание',power:'Все приборы включены',solar:'На свету',battery:'Запас энергии',dark:'В тени хватит на',hours:'ч',
    normalPower:'Без научных приборов',darkAll:'В тени со всеми приборами',stageFuel:'В первой ступени',
    balance:'Тяга и расход на первом шаге. Время тяги и Δv суммируются по всем ступеням.',
    limited:'На полный шаг топлива не хватает. Показаны средние тяга и расход за шаг.',
    dimensions:'Размеры и баланс',size:'Ш × В × Г',area:'Лобовая площадь',volume:'Объём',center:'Центр масс',inertia:'Поперечная инерция',roll:'Вдоль оси',
    cylinders:'Для расчёта модули заменены однородными цилиндрами. Координаты X, Y, Z от центра основания, Y вверх. Инерция на момент включения ступени.',
    measure:'Линейка и угломер',from:'От детали',to:'До детали',distance:'Между центрами',angle:'Угол с осью +Y',
    compare:'Сравнить конструкции',pin:'Запомнить для сравнения',reference:'Исходный вариант',pinned:'Отметка на время сборки',diff:'Текущая минус исходная. Одинаковые условия на старте, без команд пилота.',
    formulas:'Откуда числа?',explain:'m включает груз и топливо. Полный газ, g ≈ 9,82 м/с². Если тяга F меньше веса mg, аппарат сначала расходует топливо на опоре.',
    explainFuel:'ṁ — расход за секунду. Начальная масса m₀ включает верхние ступени. Конечная m₁ — та же сборка без топлива этой ступени.',
    explainStaging:'Суммируем Δv после полного расхода каждой ступени и её отделения. Боковые двигатели одной ступени работают вместе.',
    onPad:'Порог отрыва',hint:'Распределение массы: корпус и оборудование, груз, топливо.',
  },
  kk:{
    calculator:'Ғылыми калькулятор',formula:'Өз формулаң',invalidFormula:'Өрнекті және мүмкін мәндер ауқымын тексер.',type:'Мысалы, F/m − g',clear:'Тазарту',
    variables:'Қазіргі құрылымнан шамаларды қос. Құрылым өзгергенде мәндер де жаңарады.',
    radians:'sin, cos, tan аргументтері радианмен беріледі. ln — натурал, log — ондық логарифм. Көбейту белгісін қой. Өлшем бірліктері тексерілмейді.',
    convert:'Өлшем бірліктерін ауыстыру',value:'Шама',source:'Бастапқы бірлік',destination:'Қажетті бірлік',swap:'Бірліктердің орнын ауыстыру',invalidUnit:'Санды тексер. Температура 0 K мәнінен төмен болмайды.',
    watch:'Секундомер',realTime:'Құрастырғыштағы нақты уақыт. Тоқтату үшін жап.',run:'Бастау',pause:'Кідіріс',reset:'Нөлдеу',
    title:'Инженерлік есептер',basis:'Жер · старттағы толық қуат',start:'Басқару модулін, бак пен қозғалтқышты құрастыр. Әр бөлшек массаны өзгертеді.',
    mass:'Толық масса',dryMass:'Отынсыз масса',fuel:'Отын',payload:'Жүк',thrust:'Тарту күші',flow:'Отын шығыны',
    twr:'Тарту / салмақ',acceleration:'Үдеу¹',deltaV:'Δv қоры',burnTime:'Жұмыс уақыты',weight:'Салмақ',
    sim:'¹ Тірек пен ауа кедергісін есептемегенде. Егер тарту күші салмақтан аз болса, аппаратты тірек ұстап тұрады.',
    fuelPlan:'Отын есебі',target:'Қажетті Δv, м/с',stage:'Саты',minimum:'Ең аз отын',used:'Жұмсалады',left:'Қалады',shortfall:'Δv тапшылығы',
    missing:'Есептеу үшін қозғалтқыш қос.',invalid:'0 мен 100 000 м/с аралығында сан енгіз.',overflow:'Мұндай қор саты бактарына сыймайды.',
    distinction:'Ең аз мөлшер маневрге жететіндей ғана отын құйғанда есептеледі. Шығын мен қалдық осы сатыдағы нақты отынға негізделген.',
    distinction2:'Вакуумда, шығынсыз. Δv орбитадағы жылдамдыққа тең емес. Келесі сатыларға құйылған отын өзгермейді.',
    stages:'Сатылар мен жүктеме',order:'Бастапқы массаға жоғарғы сатылар кіреді. Тарту күші мен шығын жұмыс істейтін сатыға ғана қатысты. Ажыратылған сатының отыны жоғалады.',
    ignition:'Іске қосылардағы масса',ownFuel:'Саты бактарында',load:'Тартудан жүктеме',limit:'Жүктеме шегі',temperature:'Алаңда',heat:'Қызу шегі',
    energy:'Электр қуаты',power:'Барлық аспап қосулы',solar:'Жарықта',battery:'Энергия қоры',dark:'Көлеңкеде жетеді',hours:'сағ',
    normalPower:'Ғылыми аспаптарсыз',darkAll:'Көлеңкеде барлық аспаппен',stageFuel:'Бірінші сатыда',
    balance:'Тарту күші мен шығын бірінші қадам үшін берілген. Жұмыс уақыты мен Δv барлық саты бойынша қосылады.',
    limited:'Толық қадамға отын жетпейді. Бір қадамдағы орташа тарту күші мен шығын көрсетілген.',
    dimensions:'Өлшемдер мен теңгерім',size:'Ені × биіктігі × тереңдігі',area:'Маңдай ауданы',volume:'Көлем',center:'Масса центрі',inertia:'Көлденең инерция',roll:'Бойлық осьте',
    cylinders:'Есепте модульдер біртекті цилиндрлер деп алынады. X, Y, Z координаталары табан ортасынан, Y жоғары. Инерция саты қосылған сәтте есептелген.',
    measure:'Сызғыш пен бұрышөлшегіш',from:'Бастапқы бөлшек',to:'Соңғы бөлшек',distance:'Орталар арасы',angle:'+Y осімен бұрыш',
    compare:'Құрылымдарды салыстыру',pin:'Салыстыруға белгілеу',reference:'Бастапқы нұсқа',pinned:'Құрастыру кезіндегі белгі',diff:'Қазіргі мәннен бастапқы мән алынды. Ұшу алдындағы шарттар бірдей, ұшқыш пәрмендері жоқ.',
    formulas:'Сандар қайдан шықты?',explain:'m жүк пен отынды қамтиды. Толық тарту күші, g ≈ 9,82 м/с². Тарту күші F салмақтан mg аз болса, аппарат алдымен тіректе отын жұмсайды.',
    explainFuel:'ṁ — бір секундтағы шығын. Бастапқы m₀ массаға жоғарғы сатылар кіреді. Соңғы m₁ — осы сатының отынынсыз сол құрылым.',
    explainStaging:'Әр саты отынын толық жұмсап, ажырағаннан кейін Δv мәндерін қосамыз. Бір сатының бүйірлік қозғалтқыштары бірге жұмыс істейді.',
    onPad:'Көтерілу шегі',hint:'Массаның таралуы: корпус пен жабдық, жүк, отын.',
  },
}

const meters=[
  ['mass','кг'],['dryMass','кг'],['payload','кг'],['fuel','кг'],['thrust','Н'],['flow','кг/с'],
  ['twr',''],['acceleration','м/с²'],['deltaV','м/с'],['burnTime','с'],
] as const
const fmt=new Intl.NumberFormat('ru-KZ',{maximumFractionDigits:2})
const f=(n:number)=>fmt.format(n)
const unit=(n:number,u:string)=>f(n)+(u?' '+u:'')
const row=(label:string,value:string)=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>

function FuelPlan({a,lang}:{a:Engineering;lang:Lang}) {
  const t=labels[lang]
  const [target,edit]=useState('1000')
  const [selected,select]=useState(0)
  const i=Math.min(selected,a.stages.length-1), s=a.stages[i]!
  const delta=decimal(target)
  const plan=fuelBudget(s,delta)
  return <details data-fuel-plan>
    <summary>{t.fuelPlan}</summary>
    {a.stages.length>1&&<label>{t.stage}
      <select value={i} onChange={e=>select(Number(e.target.value))}>
        {a.stages.map((_,n)=><option key={n} value={n}>{n+1}</option>)}
      </select>
    </label>}
    <label>{t.target}
      <input data-target-dv type="text" inputMode="decimal" maxLength={12} value={target} onChange={e=>edit(e.target.value)}/>
    </label>
    {plan ? <>
      <dl aria-live="polite">
        <div><dt>{t.minimum}</dt><dd data-fuel-min data-value={plan.minimum}>{unit(plan.minimum,'кг')}</dd></div>
        <div><dt>{t.used}</dt><dd data-fuel-used data-value={plan.used}>{unit(plan.used,'кг')}</dd></div>
        <div><dt>{t.left}</dt><dd data-fuel-left data-value={plan.left}>{unit(plan.left,'кг')}</dd></div>
        {plan.shortfall>.005&&<div className="space-caution"><dt>{t.shortfall}</dt><dd data-fuel-shortfall>{unit(plan.shortfall,'м/с')}</dd></div>}
      </dl>
      {plan.minimum>s.capacity+.005&&<p className="space-caution">{t.overflow}</p>}
      <code>mₘᵢₙ = m₁ × (exp(Δv × ṁ/F) − 1)</code>
      <p>{t.distinction}</p><p>{t.distinction2}</p>
    </> : <p role="status">{s.thrust?t.invalid:t.missing}</p>}
  </details>
}

function Measure({design,lang}:{design:Design;lang:Lang}) {
  const t=labels[lang]
  const [first,setFirst]=useState(''), [second,setSecond]=useState('')
  const parts=positions(design)
  const p=parts.find(p=>p.id===first)??parts[0]!
  const q=parts.find(q=>q.id===second && q!==p)??parts.find(q=>q!==p)!
  const length=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)
  const angle=Math.atan2(Math.hypot(q.x-p.x,q.z-p.z),q.y-p.y)*180/Math.PI
  const options=parts.map((part,i)=><option value={part.id} key={part.id}>{i+1} · {PARTS[part.kind][lang]}</option>)
  return <details>
    <summary>{t.measure}</summary>
    <label>{t.from}<select value={p.id} onChange={e=>setFirst(e.target.value)}>{options}</select></label>
    <label>{t.to}<select value={q.id} onChange={e=>setSecond(e.target.value)}>{options.filter(o=>o.key!==p.id)}</select></label>
    <dl>{row(t.distance,unit(length,'м'))}{row(t.angle,f(angle)+'°')}</dl>
  </details>
}

function Comparison({design,versions=[],lang,a}:Props & {a:Engineering}) {
  const t=labels[lang]
  const [pin,mark]=useState<Design|null>(null), [index,select]=useState(0)
  const ref=(index<0 ? pin : versions[index]?.design)??pin
  const previous=useMemo(()=>ref?analyze(ref):null,[ref])
  return <details data-design-comparison>
    <summary>{t.compare}</summary>
    <button data-compare-design type="button" onClick={()=>{mark(design);select(-1)}}>{t.pin}</button>
    {(pin||versions.length>0)&&<label>{t.reference}
      <select value={index} onChange={e=>select(Number(e.target.value))}>
        {pin&&<option value="-1">{t.pinned}</option>}
        {versions.map((v,i)=><option value={i} key={i}>{v.name}</option>)}
      </select>
    </label>}
    {previous&&<><p>{t.diff}</p><dl>{meters.map(([key,u])=>{
      const diff=a[key]-previous[key]
      return <div key={key}><dt>{t[key]}</dt><dd data-change={key} data-value={diff}>{diff>.005?'+':''}{unit(diff,u)}</dd></div>
    })}</dl></>}
  </details>
}

const scientific=new Intl.NumberFormat('ru-KZ',{maximumSignificantDigits:10})
const number=(n:number)=>Math.abs(n)>=1e10 || (n!==0 && Math.abs(n)<1e-6) ? n.toExponential(6) : scientific.format(n)

function Formula({lang,a}:{lang:Lang;a:Engineering}) {
  const t=labels[lang]
  const [formula,set]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const values={m:a.mass,F:a.thrust,g:EARTH_GRAVITY,fuel:a.fuel,flow:a.flow,dry:a.dryMass,
    A:a.area,V:a.volume,E:a.battery,P:a.power}
  const symbols={m:'кг',F:'Н',g:'м/с²',fuel:'кг',flow:'кг/с',dry:'кг',A:'м²',V:'м³',E:'Дж',P:'Вт'}
  const result=calculate(formula,values)
  function insert(key:string) {
    const node=input.current
    if (!node) return
    const begin=node.selectionStart??formula.length, end=node.selectionEnd??begin
    const next=formula.slice(0,begin)+key+formula.slice(end)
    if (next.length>192) return
    node.setRangeText(key,begin,end,'end')
    set(next)
    node.focus()
  }
  return <details data-lab-calculator>
    <summary>{t.calculator}</summary>
    <label>{t.formula}
      <input ref={input} data-formula value={formula} autoComplete="off" autoCapitalize="none" spellCheck={false}
        placeholder="F/m − g" maxLength={192} onChange={e=>set(e.target.value)}/>
    </label>
    <output aria-live="polite" data-formula-result data-value={result??undefined}>
      {formula.trim() ? result===null ? t.invalidFormula : '= '+number(result) : t.type}
    </output>
    <div className="space-keys">
      {['(',')','+','−','×','÷','^','%','π','sqrt(','sin(','cos(','ln(','exp('].map(key=>
        <button type="button" key={key} onClick={()=>insert(key)}>{key}</button>)}
      <button type="button" onClick={()=>set('')}>{t.clear}</button>
    </div>
    <p>{t.variables}</p>
    <div className="space-keys">
      {(Object.keys(values) as (keyof typeof values)[]).map(key=>
        <button type="button" key={key} onClick={()=>insert(key)}>{key} · {key==='g'?number(values.g)+' '+symbols.g:unit(values[key],symbols[key])}</button>)}
    </div>
    <p>{t.radians}</p>
  </details>
}

function Converter({lang}:{lang:Lang}) {
  const t=labels[lang]
  const [from,left]=useState('м/с'), [to,right]=useState('км/ч')
  const [value,set]=useState('1')
  const group=units.find(row=>row.some(u=>u.label===from))!
  const result=convert(decimal(value),from,to)
  const show=(s:string)=>lang==='kk'?s.replace('км/ч','км/сағ').replace('кВт·ч','кВт·сағ'):s
  return <details data-unit-converter>
    <summary>{t.convert}</summary>
    <label>{t.value}<input value={value} inputMode="decimal" maxLength={24} onChange={e=>set(e.target.value)}/></label>
    <div className="space-conversion">
      <select value={from} aria-label={t.source} onChange={e=>{
        const unit=e.target.value
        left(unit)
        const options=units.find(row=>row.some(u=>u.label===unit))!
        if (!options.some(u=>u.label===to) || unit===to) right(options.find(u=>u.label!==unit)!.label)
      }}>
        {units.flat().map(u=><option key={u.label} value={u.label}>{show(u.label)}</option>)}
      </select>
      <button type="button" aria-label={t.swap} onClick={()=>{left(to);right(from)}}>⇄</button>
      <select value={to} aria-label={t.destination} onChange={e=>right(e.target.value)}>
        {group.filter(u=>u.label!==from).map(u=><option key={u.label} value={u.label}>{show(u.label)}</option>)}
      </select>
    </div>
    <output data-converted data-value={result??undefined} aria-live="polite">
      {result===null ? t.invalidUnit : '= '+number(result)+' '+show(to)}
    </output>
  </details>
}

function Stopwatch({lang}:{lang:Lang}) {
  const t=labels[lang]
  const [elapsed,update]=useState(0), [since,start]=useState<number|null>(null)
  useEffect(()=>{
    if (since===null) return
    const timer=window.setInterval(()=>update(performance.now()-since),100)
    return ()=>window.clearInterval(timer)
  },[since])
  function stop() {
    if (since===null) return
    update(performance.now()-since)
    start(null)
  }
  return <details onToggle={e=>{if (!e.currentTarget.open) stop()}}>
    <summary>{t.watch}</summary>
    <p>{t.realTime}</p>
    <div className="space-keys">
      <span role="timer">{(elapsed/1000).toFixed(1)} с</span>
      <button type="button" onClick={()=>since===null ? start(performance.now()-elapsed) : stop()}>
        {since===null ? t.run : t.pause}
      </button>
      <button type="button" onClick={()=>{start(null);update(0)}}>{t.reset}</button>
    </div>
  </details>
}

export function SpaceInstruments(props:Props) {
  const {lang,design}=props
  const t=labels[lang]
  const a=useMemo(()=>analyze(design),[design])
  return <section className="space-instruments" data-space-instruments aria-label={t.title}>
    <h3>{t.title}</h3>
    <LessonClips place="space-delta-v" locale={props.lang}/>
    {!a.mass ? <p>{t.start}</p> : <>
      <p>{t.basis}</p>
      <div className="space-mass-bar" title={t.hint} aria-hidden="true">
        <span style={{flexGrow:a.dryMass-a.payload}}/><span style={{flexGrow:a.payload}}/><span style={{flexGrow:a.fuel}}/>
      </div>
      <dl>{meters.map(([key,u])=><div key={key}>
        <dt>{t[key]}</dt>
        <dd data-engineering={key} data-value={a[key]} className={key==='twr'&&a.twr<=1?'space-caution':''}>{unit(a[key],u)}</dd>
      </div>)}</dl>
      {a.stages.length>1&&<>
        <dl><div><dt>{t.stageFuel}</dt><dd data-engineering="stageFuel" data-value={a.stages[0]!.fuel}>{unit(a.stages[0]!.fuel,'кг')}</dd></div></dl>
        <p>{t.balance}</p>
      </>}
      {a.issues.length>0&&<ul role="status">{a.issues.map((issue,i)=><li key={i}>{issue[lang]}</li>)}</ul>}
      <p>{t.sim}</p>
      <FuelPlan lang={lang} a={a}/>
      <details>
        <summary data-stage-summary>{t.stages} · {a.stages.length}</summary>
        {a.stages.length>1&&<p>{t.order}</p>}
        {a.stages.map((s,i)=><section key={i} data-engineering-stage={i+1}>
          <strong>{t.stage} {i+1}</strong>
          <dl>{row(t.ignition,unit(s.mass,'кг'))}
            {row(t.ownFuel,f(s.fuel)+' / '+unit(s.capacity,'кг'))}
            <div><dt>{t.thrust}</dt><dd data-stage-thrust data-value={s.initialThrust}>{unit(s.initialThrust,'Н')}</dd></div>
            <div><dt>{t.flow}</dt><dd data-stage-flow data-value={s.initialFlow}>{unit(s.initialFlow,'кг/с')}</dd></div>
            {row(t.deltaV,unit(s.deltaV,'м/с'))}{row(t.burnTime,unit(s.burnTime,'с'))}</dl>
          {s.initialFlow>0&&s.initialFlow<s.flow&&<p>{t.limited}</p>}
        </section>)}
        <dl>{row(t.weight,unit(a.weight,'Н'))}{a.twr>1&&row(t.onPad,'> '+unit(100*a.weight/a.nominal,'%'))}
          {row(t.load,unit(a.load/G0,'g'))}{row(t.limit,unit(a.limit/G0,'g'))}
          {a.canLaunch&&row(t.temperature,unit(launch(a.vehicle).temperature,'K'))}
          {row(t.heat,unit(a.heatLimit,'K'))}</dl>
      </details>
      <details>
        <summary>{t.dimensions}</summary>
        <dl>{row(t.size,[a.width,a.height,a.depth].map(f).join(' × ')+' м')}
          {row(t.area,unit(a.area,'м²'))}{row(t.volume,unit(a.volume,'м³'))}
          {row(t.center,[a.center.x,a.center.y,a.center.z].map(f).join('; ')+' м')}
          {row(t.inertia,unit(a.inertia,'кг·м²'))}{row(t.roll,unit(a.rollInertia,'кг·м²'))}</dl>
        <p>{t.cylinders}</p>
      </details>
      <details>
        <summary>{t.energy}</summary>
        <dl>{row(t.battery,unit(a.battery,'Дж'))}{row(t.solar,unit(a.solar,'Вт'))}
          {row(t.normalPower,unit(a.defaultPower,'Вт'))}
          {a.defaultPower>0&&row(t.dark,unit(a.battery/a.defaultPower/3600,t.hours))}
          {a.power>a.defaultPower&&<>
            {row(t.power,unit(a.power,'Вт'))}
            {row(t.darkAll,unit(a.battery/a.power/3600,t.hours))}
          </>}</dl>
      </details>
      {design.parts.length>1&&<Measure design={design} lang={lang}/>}
      <Comparison {...props} a={a}/>
      <details>
        <summary>{t.formulas}</summary>
        <code>F / (mg) ; a = F/m − g</code><p>{t.explain}</p>
        <code>Δv = (F/ṁ) ln(m₀/m₁)</code><p>{t.explainFuel}</p><p>{t.explainStaging}</p>
      </details>
    </>}
    <Formula lang={lang} a={a}/>
    <Converter lang={lang}/>
    <Stopwatch lang={lang}/>
  </section>
}

type MissionProps={
  lang:Lang; design:Design; goal:MissionGoal|null; predictedFuel:number|null
  onGoalChange:(goal:MissionGoal)=>void; onPredictedFuelChange:(fuel:number|null)=>void
}
const missionText={
  ru:{
    title:'Цель опыта',empty:'Выбери высоту или орбиту',name:'Название опыта',placeholder:'Что хочу проверить?',kind:'Моя цель',
    altitude:'Достичь высоты',orbit:'Выйти на орбиту',height:'Высота, м',peri:'Нижняя точка орбиты, м',
    reserve:'Оставить не меньше, кг',limit:'Не превысить, g',optional:'Не задано',forecast:'Мой прогноз расхода, кг',
    forecastHint:'Введи свой прогноз на всю попытку. Расчёт не изменит твоё число.',
    apply:'Применить к попытке',applied:'Цель выбрана',draft:'Правки не применены',plan:'Требования к сборке',
    invalid:'Проверь поля: высота 1–2 000 000 м, орбита выше 120 000 м, топливо 0–1 000 000 кг, перегрузка 0,1–100 g.',
    dv:'Нижняя граница Δv',circular:'Скорость на круге',minimum:'Минимум с резервом',capacity:'Ёмкость баков',
    burn:'Идеальный расход',left:'Расчётный остаток',twr:'Тяга / вес на старте',strength:'Предел конструкции',
    notEnough:'Не хватает',missing:'Вместимость, расход и запас появятся при сборке. Начни с командного модуля, бака и двигателя.',
    need:'При таком резерве дефицит Δv:',unavailable:'Даже при равномерной полной заправке запаса недостаточно.',
    shortReserve:'Ты хочешь оставить больше топлива, чем залито.',noLift:'Первая ступень не поднимет аппарат при этой заправке.',
    wait:'Тяга меньше веса. Даже при полном газе аппарат останется на опоре примерно',seconds:'с. Проверь, что изменится, если залить меньше.',
    pressure:'Нагрузка от тяги в начале',weakest:'Предел задаёт',heavy:'Полная тяга при старте превысит ограничение. Попробуй меньшее положение регулятора.',
    limitWarn:'Твой предел выше предела конструкции. Он не изменяет прочность деталей.',
    padLimit:'Уже на опоре нагрузка выше твоего предела:',cannot:'Сравни с полётом: расчёт не учитывает воздух, время разгона и повороты.',
    estimate:'Как получены числа?',altDetail:'Высота: в двухтельной модели подъём требует энергии μh/(Rr) на килограмм. На вершине скорость может быть нулевой.',
    orbitDetail:'Орбита: нужна ещё и поперечная скорость. Чтобы нижняя точка была не ниже цели, нужна как минимум энергия круговой орбиты этого радиуса.',
    common:'R — радиус Земли, h — высота, r = R + h, μ — гравитационный параметр Земли. Старт из покоя, без Луны и воздуха. Это идеальная нижняя граница, не программа полёта.',
    tanks:'Минимум: одинаковая доля заполнения баков на всех ступенях с двигателями. Резерв остаётся на борту. Расход и остаток: фактическая заправка, ступени снизу вверх. Обе оценки идеальны. Не складывай расход с потерями на опоре: масса при этом меняется.',
    loadDetail:'Начальная нагрузка от тяги = F/(m·g₀). На опоре действует её реакция. В полёте масса уменьшается и нагрузка может возрасти. Пределы учебные, в долях g₀ = 9,80665 м/с².',
    padMargin:'Запас массы до равенства тяги и веса',now:'Сейчас залито',
    spendable:'Сверх резерва',available:'Δv сверх резерва',usable:'Баки с двигателями',idleTanks:'Бак ступени без двигателя остаётся пустым. В минимальную заправку он не входит.',
    padFuel:'До отрыва на опоре сгорит примерно',reserveRisk:'Даже до отрыва ты затратишь больше, чем позволяет резерв.',
    forecastRisk:'Проверь прогноз: расход и резерв вместе больше запаса на борту.',
    burns:'Идеальный расход по ступеням',stage:'Ступень',endLoad:'Нагрузка в конце тяги',
    burnInfo:'Нагрузка при полном газе в конце расчётного расхода. С уменьшением массы она растёт. В полёте влияют и сопротивление воздуха, и положение регулятора.',
    loadRisk:'В идеальном расчёте на полном газе предел будет превышен. Проверь регулятор по мере расхода топлива. Ступень:',
  },
  kk:{
    title:'Сынақ мақсаты',empty:'Биіктікті немесе орбитаны таңда',name:'Сынақ атауы',placeholder:'Нені тексергім келеді?',kind:'Мақсатым',
    altitude:'Биіктікке жету',orbit:'Орбитаға шығу',height:'Биіктік, м',peri:'Орбитаның ең төменгі нүктесі, м',
    reserve:'Қалатын ең аз отын, кг',limit:'Жүктеме шегі, g',optional:'Берілмеген',forecast:'Отын шығыны болжамым, кг',
    forecastHint:'Бүкіл сынаққа өз болжамыңды енгіз. Есеп оны өзгертпейді.',
    apply:'Сынаққа қолдану',applied:'Мақсат таңдалды',draft:'Өзгерістер қолданылмады',plan:'Құрылымға қойылатын талаптар',
    invalid:'Мәндерді тексер: биіктік 1–2 000 000 м, орбита 120 000 м-ден жоғары, отын 0–1 000 000 кг, жүктеме 0,1–100 g.',
    dv:'Δv төменгі шегі',circular:'Шеңберлік жылдамдық',minimum:'Қормен бірге минимум',capacity:'Бактар сыйымдылығы',
    burn:'Идеал шығын',left:'Есептік қалдық',twr:'Бастапқы тарту / салмақ',strength:'Құрылым шегі',
    notEnough:'Жеткіліксіз',missing:'Сыйымдылық, шығын мен қор құрастырғанда көрінеді. Басқару модулінен, бактан және қозғалтқыштан баста.',
    need:'Осы қор сақталса, Δv тапшылығы:',unavailable:'Барлық бакты толтырғанда да қор жеткіліксіз.',
    shortReserve:'Қалдырғың келген отын мөлшері құйылғаннан көп.',noLift:'Мұнша отынмен бірінші саты аппаратты көтермейді.',
    wait:'Тарту күші салмақтан аз. Толық қуатта да аппарат тіректе шамамен',seconds:'с тұрады. Отынды азырақ құйып, не өзгеретінін тексер.',
    pressure:'Тарту күшінен бастапқы жүктеме',weakest:'Шекті анықтайтын бөлшек',heavy:'Бастапқы толық тарту күші шектен асады. Реттегішті азайтып көр.',
    limitWarn:'Сенің шегің құрылымның шегінен жоғары. Ол бөлшектерді берік етпейді.',
    padLimit:'Тіректегі жүктеменің өзі шегіңнен жоғары:',cannot:'Ұшумен салыстыр: есеп ауа кедергісін, үдеу уақытын және бұрылыстарды ескермейді.',
    estimate:'Бұл сандар қалай шықты?',altDetail:'Биіктік: екі дене үлгісінде көтерілуге әр килограмм үшін μh/(Rr) энергиясы қажет. Ең жоғары нүктеде жылдамдық нөл болуы мүмкін.',
    orbitDetail:'Орбита: көлденең жылдамдық та қажет. Ең төменгі нүкте мақсаттан төмен болмауы үшін кем дегенде осы радиустағы шеңберлік орбитаның энергиясы керек.',
    common:'R — Жер радиусы, h — биіктік, r = R + h, μ — Жердің гравитациялық параметрі. Ай мен ауасыз, тыныштықтан бастау. Бұл ұшу бағдарламасы емес, идеал төменгі шек.',
    tanks:'Минимум: қозғалтқышы бар сатылардың бактары бірдей пайызға толады, қор бортта қалады. Шығын мен қалдық нақты құйылған отын үшін есептеледі, сатылар төменнен жоғары қарай қолданылады. Екі есеп те идеал. Тіректе кеткен отынды шығынға қоспа: отын жұмсалған сайын масса өзгереді.',
    loadDetail:'Тарту күшінен бастапқы жүктеме = F/(m·g₀). Тіректе тіректің реакциясы бар. Ұшқанда масса азайып, жүктеме өсуі мүмкін. Шектер оқу үлгісіне арналған, g₀ = 9,80665 м/с² еселіктерімен өлшенеді.',
    padMargin:'Тарту күші мен салмақ теңескенге дейінгі масса қоры',now:'Қазір құйылған',
    spendable:'Қордан тыс отын',available:'Қор сақталғандағы Δv',usable:'Қозғалтқышы бар сатылардың бактары',idleTanks:'Қозғалтқышы жоқ сатының багы бос қалады. Ең аз отын есебіне кірмейді.',
    padFuel:'Тіректен көтерілгенше шамамен мынадай отын жұмсалады:',reserveRisk:'Көтерілгенге дейін-ақ қалатын қор азайып кетеді.',
    forecastRisk:'Болжамды тексер: шығын мен қордың қосындысы борттағы отыннан көп.',
    burns:'Сатылар бойынша идеал шығын',stage:'Саты',endLoad:'Тарту соңындағы жүктеме',
    burnInfo:'Есептік отын шығынының соңындағы толық қуаттағы жүктеме. Масса азайғанда ол өседі. Ұшу кезінде ауа кедергісі мен реттегіш те әсер етеді.',
    loadRisk:'Идеал есеп бойынша толық қуатта жүктеме шектен асады. Отын азайған сайын реттегішті тексер. Саты:',
  },
}

function missionDraft(goal:MissionGoal|null,forecast:number|null) {
  const g=goal??defaultMissionGoal
  return {name:g.name,kind:g.kind,altitude:String(g.altitude),reserve:String(g.reserve),
    maxLoad:String(g.maxLoad??''),forecast:String(forecast??'')}
}

export function MissionGoalPanel({lang,design,goal,onGoalChange,predictedFuel,onPredictedFuelChange}:MissionProps) {
  const t=missionText[lang]
  const [draft,edit]=useState(()=>missionDraft(goal,predictedFuel))
  useEffect(()=>edit(missionDraft(goal,predictedFuel)),[goal,predictedFuel])
  const dirty=JSON.stringify(draft)!==JSON.stringify(missionDraft(goal,predictedFuel))
  const target=useMemo(()=>({
    name:draft.name,kind:draft.kind,altitude:decimal(draft.altitude),reserve:decimal(draft.reserve),
    maxLoad:draft.maxLoad.trim()===''?null:decimal(draft.maxLoad),
  }),[draft])
  const prediction=draft.forecast.trim()===''?null:decimal(draft.forecast)
  const plan=useMemo(()=>isMissionGoal(target) ? missionRequirements(design,target) : null,[design,target])
  const valid=!!plan && (prediction===null || (prediction>=0 && prediction<=1e6))
  const orbit=target.kind==='orbit'
  const overload=plan?.burns.find(b=>b.overLimit)
  const shown=(n:number|null,u='кг')=>n===null?t.notEnough:unit(n,u)
  function apply() {
    if(!valid) return
    onGoalChange(target)
    onPredictedFuelChange(prediction)
  }
  return <details className="space-mission" data-mission-goal>
    <summary>
      <b>{t.title}</b>
      <span>{goal ? (goal.name||t[goal.kind])+' · '+unit(goal.altitude,'м') : t.empty}</span>
      {dirty&&<em>{t.draft}</em>}
    </summary>
    <div className="space-mission-body">
      <form onSubmit={e=>{e.preventDefault();apply()}}>
        <label>{t.name}<input data-mission-name placeholder={t.placeholder} maxLength={80} value={draft.name}
          onChange={e=>edit({...draft,name:e.target.value})}/></label>
        <label>{t.kind}<select data-mission-kind value={draft.kind} onChange={e=>{
          const kind=e.target.value as MissionGoal['kind']
          edit({...draft,kind,altitude:kind==='orbit'&&target.altitude<=ATMOSPHERE?'200000':draft.altitude})
        }}>
          <option value="altitude">{t.altitude}</option><option value="orbit">{t.orbit}</option>
        </select></label>
        <label>{orbit?t.peri:t.height}<input data-mission-altitude inputMode="decimal" maxLength={16} value={draft.altitude}
          onChange={e=>edit({...draft,altitude:e.target.value})}/></label>
        <label>{t.reserve}<input data-mission-reserve inputMode="decimal" maxLength={16} value={draft.reserve}
          onChange={e=>edit({...draft,reserve:e.target.value})}/></label>
        <label>{t.limit}<input data-mission-max-load inputMode="decimal" maxLength={16} value={draft.maxLoad} placeholder={t.optional}
          onChange={e=>edit({...draft,maxLoad:e.target.value})}/></label>
        <label>{t.forecast}<input data-mission-predicted-fuel inputMode="decimal" maxLength={16} value={draft.forecast} placeholder={t.optional}
          onChange={e=>edit({...draft,forecast:e.target.value})}/></label>
        <p className={valid?'':'mission-warning'} role="status">{valid ? t.forecastHint : t.invalid}</p>
        <button type="submit" data-mission-apply disabled={!valid || (!!goal&&!dirty)}>{goal&&!dirty?t.applied:t.apply}</button>
      </form>
      {plan&&<section data-mission-requirements aria-label={t.plan}>
        <h3>{t.plan}</h3>
        <dl>
          <div><dt>{t.dv}</dt><dd data-mission-dv data-value={plan.deltaV}>{unit(plan.deltaV,'м/с')}</dd></div>
          {orbit&&<div><dt>{t.circular}</dt><dd data-mission-circular data-value={plan.circularSpeed}>{unit(plan.circularSpeed,'м/с')}</dd></div>}
          {plan.canLaunch&&<>
            <div><dt>{t.minimum}</dt><dd data-mission-minimum data-value={plan.minimumFuel??undefined}>{shown(plan.minimumFuel)}</dd></div>
            <div><dt>{t.burn}</dt><dd data-mission-ideal-burn data-value={plan.idealBurn??undefined}>{shown(plan.idealBurn)}</dd></div>
            <div><dt>{t.left}</dt><dd data-mission-remaining data-value={plan.remaining??undefined}>{shown(plan.remaining)}</dd></div>
            <div><dt>{t.now} / {t.capacity}</dt><dd>{f(plan.fuel)} / {unit(plan.capacity,'кг')}</dd></div>
            <div><dt>{t.twr}</dt><dd data-mission-pad-twr data-value={plan.twr}>{f(plan.twr)}</dd></div>
            <div><dt>{t.pressure}</dt><dd>{unit(plan.startLoad,'g')}</dd></div>
            <div><dt>{t.strength}</dt><dd data-mission-load-limit data-value={plan.loadLimit}>{unit(plan.loadLimit,'g')}</dd></div>
          </>}
        </dl>
        {!plan.canLaunch?<p>{t.missing}</p>:<>
          {plan.twr<=1&&<p className="mission-warning">{plan.padSeconds===null ? t.noLift : t.wait+' '+f(plan.padSeconds)+' '+t.seconds}</p>}
          {target.reserve>plan.fuel?<p className="mission-warning">{t.shortReserve}</p>:
            plan.padFuel!==null&&plan.padFuel>plan.spendable&&<p className="mission-warning" data-mission-pad-reserve>{t.reserveRisk}</p>}
          {prediction!==null&&prediction>plan.spendable&&<p className="mission-warning" data-mission-forecast-limit>{t.forecastRisk}</p>}
          {plan.usableCapacity<plan.capacity&&<p>{t.idleTanks}</p>}
          {plan.minimumFuel===null?<p className="mission-warning">{t.unavailable}</p>:
            plan.shortfall>.005&&<p className="mission-warning">{t.need} {unit(plan.shortfall,'м/с')}</p>}
          {target.maxLoad!==null&&target.maxLoad>plan.loadLimit&&<p className="mission-warning">{t.limitWarn}</p>}
          {plan.effectiveLimit<plan.padLoad?<p className="mission-warning" data-mission-pad-load>{t.padLimit} {number(plan.padLoad)} g.</p>:
            plan.startLoad>plan.effectiveLimit?<p className="mission-warning">{t.heavy}</p>:
            overload&&<p className="mission-warning" data-mission-load-risk>{t.loadRisk} {overload.stage} ({unit(overload.endLoad,'g')}).</p>}
          <p>{t.cannot}</p>
        </>}
        <details>
          <summary data-mission-equations>{t.estimate}</summary>
          <p>{orbit?t.orbitDetail:t.altDetail}</p>
          <code>{orbit?'v = √(μ/r) · Δv ≥ √(2μh/(Rr) + v²)':'Δv ≥ √(2μh/(Rr))'}</code>
          <p>{t.common}</p>
          {plan.canLaunch&&<>
            <code>Δv = (F/ṁ) ln(m₀/m₁)</code>
            <p>{t.tanks}</p>
            <dl>
              {plan.usableCapacity<plan.capacity&&row(t.usable,unit(plan.usableCapacity,'кг'))}
              <div><dt>{t.spendable}</dt><dd data-mission-spendable data-value={plan.spendable}>{unit(plan.spendable,'кг')}</dd></div>
              <div><dt>{t.available}</dt><dd data-mission-available data-value={plan.available}>{unit(plan.available,'м/с')}</dd></div>
            </dl>
            {plan.padFuel!==null&&plan.padFuel>0&&<p>{t.padFuel} <b data-mission-pad-fuel data-value={plan.padFuel}>{unit(plan.padFuel,'кг')}</b>.</p>}
            {plan.burns.length>0&&<>
              <strong>{t.burns}</strong>
              {plan.burns.map(b=><dl data-mission-burn-stage={b.stage} key={b.stage}>
                {row(t.stage+' '+b.stage,unit(b.used,'кг'))}{row(t.endLoad,unit(b.endLoad,'g'))}
              </dl>)}
              <p>{t.burnInfo}</p>
            </>}
            <p>{t.padMargin}: {unit(plan.massMargin,'кг')}. {plan.weakest&&t.weakest+': '+PARTS[plan.weakest][lang]+'.'}</p>
            <p>{t.loadDetail}</p>
          </>}
        </details>
      </section>}
    </div>
  </details>
}
