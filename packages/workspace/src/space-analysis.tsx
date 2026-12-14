import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ATMOSPHERE, DT } from './space-physics'
import { missionRequirements } from './space-mission'
import { analyze, PARTS, type Design } from './space-engineering'
import {
  branchAttempt, comparisonKind, evaluateGoal, isTerminal, liftDifference, MAX_ATTEMPTS, replayAttemptAsync, type Attempt, type Replay,
} from './space-experiments'
import './space-analysis.css'

type Props = {
  lang:'ru'|'kk'; attempts:Attempt[]; design:Design; onChange:(attempts:Attempt[])=>void
  initialAttemptId?:string; onResume?:(a:Attempt)=>void; forecast?:number|null; hypothesis?:string; limit?:number
}
const words = {
  ru: {
    title:'Журнал полётов', empty:'Здесь появится запись, когда ты завершишь первый опыт в разделе «Симуляция».',
    attempt:'Опыт', compare:'Сравнить с', none:'Не сравнивать', manual:'Ручной', repeat:'Повтор',
    again:'Повторить команды на текущей сборке', blocked:'Сначала заверши сборку аппарата.',
    full:'Нет места для ещё одного опыта. Записи не удаляются автоматически.',
    wait:'Восстанавливаем полёт по командам…', invalid:'Не удаётся воспроизвести запись. Исходные данные не изменены.',
    cancel:'Отменить', remove:'Удалить запись', confirm:'Удалить этот опыт вместе с заметками?', yes:'Да, удалить',
    time:'Время', play:'Воспроизвести', pause:'Пауза', branch:'Продолжить отсюда', plot:'График',
    altitude:'Высота', speed:'Скорость', acceleration:'Ускорение', mass:'Масса', fuel:'Топливо', flow:'Расход',
    temperature:'Температура', load:'Перегрузка', maxAltitude:'Макс. высота над Землёй', maxSpeed:'Макс. скорость',
    duration:'Длительность', maxLoad:'Макс. перегрузка', burned:'Сгорело топлива', left:'Остаток', initial:'Масса на старте',
    throttle:'Регулятор тяги', controls:'Управление и положение', axes:'Тангаж / рыскание / крен', position:'Координаты от центра Земли, м',
    velocity:'Скорость в земных осях, м/с', earth:'Земля', moon:'Луна', sequence:'События', clipped:'Показаны первые 256 событий.',
    noneYet:'Смена режима не зафиксирована.', result:'Результат', delta:'Разница', notes:'Наблюдения и выводы',
    hint:'Что изменилось? Что ещё нужно проверить?', hypothesis:'Гипотеза', predicted:'Прогноз высоты', error:'Результат минус прогноз',
    controlled:'Контрольный повтор. Условия старта и команды совпадают на каждом шаге.',
    prefix:'Один полёт закончился раньше. Команды одинаковы только до конца более короткой записи.',
    warning:'Это не контрольная пара. Разницу нельзя объяснить только конструкцией.',
    multi:'Изменено несколько факторов. Нельзя отделить их влияние по одному сравнению.',
    unchanged:'Состав и параметры одинаковы.', changed:'Изменения относительно сравниваемой сборки',
    one:'Изменена одна деталь. Сравни стартовую массу, расход и высоту.',
    status:{pad:'Аппарат остался на площадке', flight:'Запись остановлена в полёте', crashed:'Полёт прерван', landed:'Посадка'},
    met:'Условия выполнены', missedGoal:'Не все условия выполнены', bound:'Лучший перицентр орбиты Земли', noOrbit:'Орбиты не было',
    actual:'Факт', plan:'Условие', reserve:'Остаток в конце', noLimit:'Без лимита', predictedFuel:'Прогноз расхода за опыт',
    ideal:'Сравнить с идеальным расчётом', estimate:'Для цели без потерь на сопротивление и управление', insufficient:'В этой сборке даже идеального запаса Δv для цели не хватает.',
    observed:'По записи', modelNote:'Это оценка для цели, не обещание результата. В опыте учитываются время тяги, воздух и команды. Остаток относится только к бакам на аппарате.',
    noFuelPrediction:'Прогноза расхода нет.', fuelError:'Сгорело минус прогноз', noCredit:'Авария прервала опыт.',
    forceLift:'В первый такт тяга была одинаковой. Для более лёгкой сборки она превысила вес, и аппарат оторвался. Более тяжёлая осталась на опоре.',
    ignitionData:'Первый такт с тягой', beforeBurn:'Средняя тяга за такт и вес перед расходом топлива', noBurn:'Двигатель не создал тягу.',
    events:{space:'Выход за предел атмосферы модели',atmosphere:'Вход в атмосферу',dark:'Аккумуляторы разряжены',lost:'Потерян орбитальный модуль',launch:'Отрыв от поверхности', ignition:'Начало расхода топлива', cutoff:'Расход прекратился',
      empty:'Топливо ступени исчерпано', stage:'Отделение ступени', orbit:'Выход на орбиту', exitOrbit:'Уход с орбиты',
      parachute:'Раскрыт парашют', separate:'Отделён модуль', dock:'Стыковка', earth:'Область Земли', moon:'Область Луны',
      research:'Начало исследования', landed:'Посадка', impact:'Удар о поверхность', heat:'Перегрев', load:'Превышен предел нагрузки', crashed:'Авария'},
    graphNote:'По горизонтали — время в секундах. Точки взяты из расчёта, линии соединяют их для чтения. Пики в итоге учтены за каждый шаг.',
    weak:'При первом включении тяга не превысила вес.', force:'Тяга / вес при запуске', powerOff:'Запись не содержит команд тяги.',
    draft:'Черновик прогноза для повтора', checkDraft:'Проверь прогноз для повтора',
    prediction:'Новый прогноз для повтора (необязательно)', reason:'Сопоставь тягу и вес. Если тяга меньше, аппарат расходует топливо, но остаётся на опоре.',
    missing:'У первой ступени не было топлива.', local:'Высота и скорость показаны относительно указанного небесного тела.',
    missed:'Проверь горизонтальную скорость и высоту нижней точки орбиты. Одной высоты для орбиты мало.',
  },
  kk: {
    title:'Ұшу журналы', empty:'«Симуляция» бөлімінде алғашқы сынақты аяқтағанда, жазба осында шығады.',
    attempt:'Сынақ', compare:'Салыстыру', none:'Салыстырмау', manual:'Қолмен', repeat:'Қайталау',
    again:'Қазіргі құрастырылыммен командаларды қайталау', blocked:'Алдымен аппаратты құрастыруды аяқта.',
    full:'Жаңа сынаққа орын жоқ. Жазбалар өздігінен өшірілмейді.',
    wait:'Командалар арқылы ұшу қалпына келтірілуде…', invalid:'Жазбаны ойнату мүмкін емес. Бастапқы деректер өзгерген жоқ.',
    cancel:'Бас тарту', remove:'Жазбаны жою', confirm:'Бұл сынақ пен жазбаларың жойылсын ба?', yes:'Иә, жою',
    time:'Уақыт', play:'Ойнату', pause:'Кідірту', branch:'Осы жерден жалғастыру', plot:'График',
    altitude:'Биіктік', speed:'Жылдамдық', acceleration:'Үдеу', mass:'Масса', fuel:'Отын', flow:'Шығын',
    temperature:'Температура', load:'Артық жүктеме', maxAltitude:'Жерден ең үлкен биіктік', maxSpeed:'Ең жоғары жылдамдық',
    duration:'Ұзақтығы', maxLoad:'Ең көп жүктеме', burned:'Жанған отын', left:'Қалдық', initial:'Бастапқы масса',
    throttle:'Тарту реттегіші', controls:'Басқару және орны', axes:'Тангаж / бағыт / қисаю', position:'Жер орталығына қатысты координаталар, м',
    velocity:'Жер осьтеріндегі жылдамдық, м/с', earth:'Жер', moon:'Ай', sequence:'Оқиғалар', clipped:'Алғашқы 256 оқиға көрсетілді.',
    noneYet:'Режим өзгерген жоқ.', result:'Нәтиже', delta:'Айырма', notes:'Бақылау және қорытынды',
    hint:'Не өзгерді? Тағы нені тексеру керек?', hypothesis:'Болжам', predicted:'Болжанған биіктік', error:'Нәтиже мен болжам айырмасы',
    controlled:'Бақылау сынағы. Бастапқы жағдай мен командалар әр қадамда бірдей.',
    prefix:'Бір ұшу ертерек аяқталды. Командалар тек қысқа жазбаның соңына дейін бірдей.',
    warning:'Бұл бақылау жұбы емес. Айырмашылықты тек құрылыммен түсіндіруге болмайды.',
    multi:'Бірнеше фактор өзгерді. Бір салыстырумен олардың әсерін ажырату мүмкін емес.',
    unchanged:'Құрамы мен параметрлері бірдей.', changed:'Салыстырылып отырған құрылымнан айырмашылықтар',
    one:'Бір бөлшек өзгерді. Бастапқы массаны, шығынды және биіктікті салыстыр.',
    status:{pad:'Аппарат алаңда қалды',flight:'Жазба ұшу кезінде тоқтатылды',crashed:'Ұшу үзілді',landed:'Қону'},
    met:'Шарттар орындалды', missedGoal:'Барлық шарт орындалған жоқ', bound:'Жер орбитасының ең жоғары перицентрі', noOrbit:'Орбитаға шықпады',
    actual:'Нәтиже', plan:'Шарт', reserve:'Соңғы қалдық', noLimit:'Шексіз', predictedFuel:'Сынақтағы отын шығынының болжамы',
    ideal:'Идеал есеппен салыстыру', estimate:'Кедергі мен басқару шығынынсыз мақсатқа жету үшін', insufficient:'Осы құрылымда мақсатқа жетуге идеал Δv қоры да жетпейді.',
    observed:'Жазба бойынша', modelNote:'Бұл мақсатқа арналған есеп, кепілдік емес. Тәжірибеде тарту уақыты, ауа мен командалар ескеріледі. Қалдық тек аппараттағы бактарға қатысты.',
    noFuelPrediction:'Отын шығыны болжанған жоқ.', fuelError:'Жанған отын мен болжам айырмасы', noCredit:'Сынақ апаттан үзілді.',
    forceLift:'Бірінші қадамда тарту күші бірдей болды. Ол жеңіл аппараттың салмағынан асып, аппарат көтерілді. Ауыр аппарат тіректе қалды.',
    ignitionData:'Тарту күші пайда болған алғашқы қадам', beforeBurn:'Қадамдағы орташа тарту күші мен отын жұмсалғанға дейінгі салмақ', noBurn:'Қозғалтқыш тарту күшін тудырмады.',
    events:{space:'Үлгідегі атмосфера шегінен шығу',atmosphere:'Атмосфераға кіру',dark:'Аккумуляторлар разрядталды',lost:'Орбиталық модуль жоғалды',launch:'Беттен көтерілу',ignition:'Отын жұмсала бастады',cutoff:'Шығын тоқтады',empty:'Сатының отыны таусылды',
      stage:'Саты ажырады',orbit:'Орбитаға шықты',exitOrbit:'Орбитадан шықты', parachute:'Парашют ашылды',separate:'Модуль ажырады',
      dock:'Түйісу',earth:'Жер аймағы',moon:'Ай аймағы',research:'Зерттеу басталды',landed:'Қону',impact:'Бетке соғылу',
      heat:'Шектен тыс қызды',load:'Жүктеме шектен асты',crashed:'Апат'},
    graphNote:'Көлденең ось секундпен берілген. Нүктелер есептелген, сызықтар оларды қосады. Ең үлкен мәндерді әр қадамда тексереміз.',
    weak:'Алғашқы тарту күші салмақтан аспады.', force:'Іске қосылғандағы тарту күші / салмақ', powerOff:'Жазбада тарту пәрмені жоқ.',
    draft:'Қайталауға арналған болжам нобайы', checkDraft:'Қайталауға арналған болжамды тексер',
    prediction:'Қайталау үшін жаңа болжам (міндетті емес)', reason:'Тарту күші мен салмақты салыстыр. Күш салмақтан аз болса, аппарат отын жұмсайды, бірақ тіректе қалады.',
    missing:'Бірінші сатыда отын болған жоқ.', local:'Биіктік пен жылдамдық көрсетілген аспан денесіне қатысты.',
    missed:'Көлденең жылдамдықты және орбитаның ең төменгі нүктесін тексер. Орбитаға биіктік жеткіліксіз.',
  },
} as const
type Copy = (typeof words)[Props['lang']]
const units = {altitude:'м',speed:'м/с',acceleration:'м/с²',mass:'кг',fuel:'кг',flow:'кг/с',temperature:'K',load:'g'}
type Metric = keyof typeof units
const metrics = Object.keys(units) as Metric[]
const fmt = new Intl.NumberFormat('ru',{maximumFractionDigits:2})
const n = (v:number) => fmt.format(v)
const signed = (v:number) => (v>=.005?'+':'') + n(v)
const xy = (v:{x:number;y:number;z:number}) => [v.x,v.y,v.z].map(n).join(' / ')

function useReplay(a?:Attempt) {
  const [state,set] = useState<{commands:Attempt['commands']; result?:Replay; failed?:boolean}>()
  useEffect(()=>{
    if (!a) return
    const ctrl = new AbortController()
    const commands = a.commands
    replayAttemptAsync(a,undefined,a.ticks,ctrl.signal).then(result=>{
      if (!ctrl.signal.aborted) set({commands,result})
    },()=>{if (!ctrl.signal.aborted) set({commands,failed:true})})
    return ()=>ctrl.abort()
  },[a?.commands,a?.design])
  return state?.commands===a?.commands ? state : undefined
}

function nearest(replay:Replay,time:number) {
  const list = replay.samples
  let lo=0,hi=list.length-1
  while (lo<hi) {
    const mid = (lo+hi)>>>1
    if (list[mid]!.flight.time<time) lo=mid+1
    else hi=mid
  }
  if (lo && time-list[lo-1]!.flight.time<list[lo]!.flight.time-time) return lo-1
  return lo
}

type ChartProps = {t:Copy; result:Replay; base?:Replay; metric:Metric; index:number; seek:(i:number)=>void}
function Chart({t,result,base,metric,index,seek}:ChartProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const duration = Math.max(.05,result.flight.time,base?.flight.time??0)
  const point = result.samples[index]!
  const [low,high] = useMemo(()=>{
    const values = [...result.samples,...(base?.samples??[])].map(s=>s.data[metric])
    const lo = Math.min(...values), hi = Math.max(...values)
    return hi===lo ? [Math.max(0,lo-.5),hi+.5] as const : [lo,hi] as const
  },[result,base,metric])
  const fx = point.flight.time/duration, fy = (high-point.data[metric])/(high-low)
  useLayoutEffect(()=>{
    const c = ref.current!
    const g = c.getContext('2d')
    if (!g) return
    function draw(ctx:CanvasRenderingContext2D) {
      const w = c.clientWidth, h = c.clientHeight
      if (w<1 || h<1) return
      const dpr = Math.min(2,devicePixelRatio)
      c.width = Math.round(w*dpr)
      c.height = Math.round(h*dpr)
      ctx.scale(dpr,dpr)
      const x = (time:number)=>8+(w-16)*time/duration
      const y = (v:number)=>20+(h-54)*(high-v)/(high-low)
      ctx.font='12px system-ui'
      ctx.fillStyle='#a6bdce'
      ctx.strokeStyle='#22394c'
      for (let i=0;i<=4;i++) {
        const v=high-(high-low)*i/4
        ctx.beginPath();ctx.moveTo(8,y(v));ctx.lineTo(w-8,y(v));ctx.stroke()
        ctx.fillText(n(v),9,y(v)-4)
      }
      const count = w<400?2:4
      for(let i=0;i<=count;i++){
        const sec=duration*i/count
        ctx.textAlign=i===0?'left':i===count?'right':'center'
        ctx.fillText(n(sec),x(sec),h-8)
      }
      for (const r of [base,result]) {
        if (!r) continue
        ctx.beginPath()
        ctx.strokeStyle=r===result?'#8de5d7':'#ffbf78'
        ctx.setLineDash(r===result?[]:[6,4])
        ctx.lineWidth=2
        r.samples.forEach(({flight,data},i)=>{
          if (i===0 || flight.body!==r.samples[i-1]!.flight.body) ctx.moveTo(x(flight.time),y(data[metric]))
          else ctx.lineTo(x(flight.time),y(data[metric]))
        })
        ctx.stroke()
      }
    }
    const observer = new ResizeObserver(()=>draw(g))
    observer.observe(c)
    draw(g)
    return ()=>observer.disconnect()
  },[result,base,metric,duration,low,high])
  function pick(clientX:number) {
    const box = ref.current!.getBoundingClientRect()
    seek(nearest(result,(clientX-box.left-8)*duration/Math.max(1,box.width-16)))
  }
  return <div className="sa-plot"><canvas data-space-chart ref={ref} role="img" aria-label={t[metric]+', '+units[metric]+'. '+t.graphNote}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pick(e.clientX)}}
    onPointerMove={e=>{if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e.clientX)}}/>
    <i aria-hidden="true" style={{left:'calc('+100*fx+'% + '+(8-16*fx)+'px)'}}><b style={{top:100*fy+'%'}}/></i>
  </div>
}

function designChanges(a:Design,b:Design,lang:Props['lang']) {
  const changes:string[] = []
  const before = new Map(b.parts.map(p=>[p.id,p]))
  for (const p of a.parts) {
    const q = before.get(p.id)
    before.delete(p.id)
    const label = PARTS[p.kind][lang]+' '+p.id
    if (!q) changes.push('+ '+label)
    else if (q.kind!==p.kind) changes.push(PARTS[q.kind][lang]+' → '+label)
    else {
      if (p.kind==='tank' && (p.fill??1)!==(q.fill??1))
        changes.push(label+': '+n(100*(q.fill??1))+'% → '+n(100*(p.fill??1))+'%')
      if (p.kind==='payload' && p.payload!==q.payload)
        changes.push(label+': '+n(q.payload??500)+' → '+n(p.payload??500)+' кг')
      if (q.x!==p.x || q.y!==p.y || q.z!==p.z) changes.push(label+': '+xy(q)+' → '+xy(p))
      if (q.rotation!==p.rotation) changes.push(label+': '+n(q.rotation)+'° → '+n(p.rotation)+'°')
    }
  }
  for (const q of before.values()) changes.push('− '+PARTS[q.kind][lang]+' '+q.id)
  return changes
}

// Preserve the sign and size of a near miss (e.g. 1.0014 g against a 1 g cap).
// If even six decimals hide it, mark the reading as rounded and keep the signed gap.
const goalDigits = [fmt,new Intl.NumberFormat('ru',{maximumFractionDigits:4}),new Intl.NumberFormat('ru',{maximumFractionDigits:6})]
function goalDigitsFor(actual:number|null,limit:number|null) {
  if (actual===null || limit===null || actual===limit) return {format:n,gap:'0'}
  const diff=actual-limit
  const digits=goalDigits.find(f=>f.format(actual)!==f.format(limit) && f.format(Math.abs(diff))!=='0')
  const gap=digits?digits.format(diff):diff.toExponential(1).replace('.',',')
  return {format:digits?digits.format:(v:number)=>'≈'+goalDigits[2]!.format(v),gap:(diff>0?'+':'')+gap}
}

export function SpaceGoalResults({result,lang}:{result:Replay; lang:Props['lang']}) {
  const t=words[lang]
  const budget = useMemo(()=>result.attempt.plan && missionRequirements(result.attempt.design,result.attempt.plan.goal),[result])
  const outcome = evaluateGoal(result)
  if (!outcome || !budget) return null
  const {goal,met,reached,targetMet,reserve,reserveMet,loadMet,predictedFuel,fuelDelta} = outcome
  const rows = [
    {key:'target',label:goal.kind==='orbit'?t.bound:t.maxAltitude,unit:'м',actual:reached,limit:goal.altitude,pass:targetMet},
    {key:'reserve',label:t.reserve,unit:'кг',actual:reserve,limit:goal.reserve,pass:reserveMet},
    {key:'load',label:t.maxLoad,unit:'g',actual:result.maxLoad,limit:goal.maxLoad,pass:loadMet},
  ] as const
  return <section className="sa-results sa-goal" data-analysis-goal={met?'met':'missed'}>
    <strong>{goal.name.trim()?goal.name+' · ':''}{met?t.met:t.missedGoal}</strong>
    <table>
      <thead><tr><th>{t.plan}</th><th>{t.actual}</th><th>{t.delta}</th></tr></thead>
      <tbody>{rows.map(({key,label,unit,actual,limit,pass})=>{
        const {format,gap}=goalDigitsFor(actual,limit)
        return <tr key={key}>
          <th scope="row">{label} {limit===null?'':(key==='load'?'≤ ':'≥ ')+format(limit)+' '+unit}</th>
          <td data-analysis-target={key==='target'?'':undefined} data-analysis-reserve={key==='reserve'?'':undefined}
            data-analysis-load={key==='load'?'':undefined} data-limit={limit??undefined}
            data-met={pass===null?'none':pass?'yes':'no'} data-value={actual??undefined}>
            {actual===null?t.noOrbit:format(actual)+' '+unit}
          </td>
          <td>{limit===null?t.noLimit:actual===null?'—':gap+' '+unit}</td>
        </tr>
      })}</tbody>
    </table>
    {result.flight.status==='crashed' && <p>{t.noCredit}</p>}
    <p data-analysis-fuel-delta data-value={fuelDelta??undefined} data-predicted={predictedFuel??undefined}>
      {t.burned}: {n(result.flight.burned)} кг. {predictedFuel===null || fuelDelta===null ? t.noFuelPrediction :
        t.predictedFuel+': '+n(predictedFuel)+' кг. '+t.fuelError+': '+signed(fuelDelta)+' кг.'}
    </p>
    <details>
      <summary>{t.ideal}</summary>
      {budget.idealBurn===null || budget.remaining===null ? <p>{t.insufficient}</p> :
        <p>{t.estimate}: {t.burned.toLowerCase()} <b data-analysis-ideal-burn data-value={budget.idealBurn}>{n(budget.idealBurn)} кг</b>, {t.left.toLowerCase()} {n(budget.remaining)} кг.</p>}
      <p>{t.observed}: {t.burned.toLowerCase()} {n(result.flight.burned)} кг, {t.left.toLowerCase()} {n(reserve)} кг.</p>
      <p>{t.modelNote}</p>
    </details>
  </section>
}

function ForceCell({r,reference=false}:{r:Replay;reference?:boolean}) {
  const power = r.firstPowered
  return <td data-analysis-twr={reference?undefined:''} data-analysis-twr-base={reference?'':undefined}
    data-value={power?.twr} data-thrust={power?.thrust} data-weight={power?.weight}
    data-throttle={power?.throttle} data-tick={power?.tick}>
    {power ? power.twr.toLocaleString('ru',{maximumFractionDigits:4}) : '—'}
  </td>
}
function measuredForce(r:Replay,t:Copy) {
  const p = r.firstPowered
  if (!p) return t.noBurn
  const relation = p.thrust>p.weight?' > ':p.thrust<p.weight?' < ':' = '
  return n(p.startTime)+' с · '+n(p.throttle*100)+'% · '+n(p.thrust)+' Н'+relation+n(p.weight)+' Н'
}

function Results({result,base,lang,a,b}:{result:Replay; base?:Replay; lang:Props['lang']; a:number; b:number}) {
  const t = words[lang]
  const {flight,attempt} = result
  const baseline = base?.attempt
  const kind = baseline && comparisonKind(attempt,baseline)
  const changes = baseline ? designChanges(attempt.design,baseline.design,lang) : []
  const summary = (r:Replay) => [r.maxAltitude, r.flight.burned, r.samples.at(-1)!.data.fuel,
    r.samples[0]!.data.mass,r.firstPowered?.twr??null,r.maxSpeed,r.maxLoad,r.flight.time]
  const labels = [t.maxAltitude,t.burned,t.left,t.initial,t.force,t.maxSpeed,t.maxLoad,t.duration]
  const units = ['м','кг','кг','кг','','м/с','g','с']
  const other = base && summary(base)
  const lighterTakesOff = changes.length===1 && base && liftDifference(result,base)
  const event = flight.reason ?? (flight.status==='flight' && result.samples.at(-1)!.data.orbit?'orbit':null)
  return <section className="sa-results">
    <h3>{event?t.events[event]:t.status[flight.status]}
      {flight.reason==='impact'?' · '+n(flight.impactSpeed)+' м/с':''}
      {flight.reason==='load'?' · '+n(flight.load)+' g':''}
      {flight.reason==='heat'?' · '+n(flight.temperature)+' K':''}</h3>
    {flight.status==='pad' && <p>{attempt.commands.every(c=>!c[1])?t.powerOff:
      !result.firstPowered?(!result.samples[0]!.flight.fuel?t.missing:t.noBurn):
      result.firstPowered.twr<=1?t.weak:t.reason}</p>}
    {!result.orbit && (flight.reason==='impact'||result.maxAltitude>=ATMOSPHERE) && <p>{t.missed}</p>}
    <table aria-label={t.result}>
      <thead><tr><th>{t.result}</th><th className="sa-main">#{a+1}</th>
        {base && <><th className="sa-base">#{b+1}</th><th>{t.delta}</th></>}
      </tr></thead>
      <tbody>{summary(result).map((v,i)=><tr key={i}>
        <th scope="row">{labels[i]}{units[i]?', '+units[i]:''}</th>
        {i===4?<ForceCell r={result}/>:<td data-analysis-max={i===0?'':undefined} data-analysis-burned={i===1?'':undefined} data-value={v??undefined}>{n(v!)}</td>}
        {base && other && <>
          {i===4?<ForceCell r={base} reference/>:<td>{n(other[i]!)}</td>}
          <td>{v===null || other[i]===null?'—':signed(v-other[i]!)}</td>
        </>}
      </tr>)}</tbody>
    </table>
    {(result.firstPowered || base?.firstPowered) && <div className="sa-forces">
      <strong>{t.ignitionData} ({n(DT)} с)</strong>
      <p>{t.beforeBurn}</p>
      <div className="sa-main">#{a+1} · {measuredForce(result,t)}</div>
      {base && <div className="sa-base">#{b+1} · {measuredForce(base,t)}</div>}
    </div>}
    {attempt.forecast!==null && <p>{t.predicted}: {n(attempt.forecast)} м. {t.error}: {signed(result.maxAltitude-attempt.forecast)} м.</p>}
    {kind && <div className="sa-explain" data-analysis-compare={kind}>
      <p>{kind==='manual'?t.warning:t[kind]}</p>
      {changes.length?<><strong>{t.changed}</strong>
        <ul>{changes.map((s,i)=><li key={i}>{s}</li>)}</ul>
        {lighterTakesOff?<p data-analysis-lift>{t.forceLift}</p>:kind!=='manual' && <p>{changes.length===1?t.one:t.multi}</p>}</>:<p>{t.unchanged}</p>}
    </div>}
  </section>
}

function Playback({lang,result,base,onResume}:{lang:Props['lang']; result:Replay; base?:Replay; onResume?:Props['onResume']}) {
  const t=words[lang]
  const [metric,selectMetric] = useState<Metric>('altitude')
  const [playing,setPlaying] = useState(false)
  const samples = result.samples, last=samples.length-1
  const [index,select] = useState(last)
  const cursor = useRef(index)
  const {data,flight,controls} = samples[index]!
  function seek(i:number) {
    setPlaying(false);cursor.current=i;select(i)
  }
  const rate = Math.max(1,Math.ceil(result.flight.time/25))
  useEffect(()=>{
    if (!playing) return
    const start = performance.now(), from=samples[cursor.current]!.flight.time
    let request = 0
    function frame(now:number) {
      const at=from+(now-start)*rate/1000
      const i=nearest(result,at)
      cursor.current=i
      select(i)
      if (i===last) setPlaying(false)
      else request=requestAnimationFrame(frame)
    }
    request=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(request)
  },[playing,result,rate,last,samples])
  return <section className="sa-replay">
    <header>
      <select aria-label={t.plot} data-analysis-metric value={metric} onChange={e=>selectMetric(e.target.value as Metric)}>
        {metrics.map(m=><option key={m} value={m}>{t[m]}, {units[m]}</option>)}
      </select>
      <strong className="sa-main">{n(data[metric])} {units[metric]}</strong>
      <span>{t[flight.body]} · {n(flight.time)} с</span>
    </header>
    <Chart t={t} result={result} base={base} metric={metric} index={index} seek={seek}/>
    <div className="sa-transport">
      <button type="button" disabled={!last} onClick={()=>{
        if (!playing && index===last) seek(0)
        setPlaying(!playing)
      }}>{playing?t.pause:t.play} {rate>1?'×'+rate:''}</button>
      <input type="range" data-analysis-scrub min={0} max={last} step={1} value={index} disabled={!last}
        aria-label={t.time} aria-valuetext={n(flight.time)+' с'} onChange={e=>seek(+e.target.value)}/>
      {onResume && <button type="button" data-analysis-resume disabled={isTerminal(flight)}
        onClick={()=>onResume(branchAttempt(result.attempt,flight.tick))}>{t.branch}</button>}
    </div>
    <p>{t.graphNote} {result.flight.body==='moon' && t.local}</p>
    <div className="sa-metrics">{metrics.map(m=><button key={m} type="button" aria-pressed={metric===m} onClick={()=>selectMetric(m)}>
      <small>{t[m]}</small><b>{n(data[m])} {units[m]}</b>
    </button>)}</div>
    <SpaceGoalResults result={result} lang={lang}/>
    <details><summary>{t.controls}</summary>
      <p>{t.throttle}: {n(controls.throttle*100)}%. {t.axes}: {[controls.pitch,controls.yaw,controls.roll].map(x=>n(x??0)).join(' / ')}</p>
      <p>{t.position}: {xy(flight.position)}</p><p>{t.velocity}: {xy(flight.velocity)}</p>
    </details>
    <details open><summary>{t.sequence} · {result.events.length}</summary>
      {!result.events.length && <p>{t.noneYet}</p>}
      <div className="sa-events">{result.events.map(({kind,index:i},j)=>
        <button type="button" key={j} onClick={()=>seek(i)}><time>{n(samples[i]!.flight.time)} с</time> {t.events[kind]}</button>)}</div>
      {result.eventsClipped && <p>{t.clipped}</p>}
    </details>
  </section>
}

type RepeatDraft={prediction?:string;question?:string;fuel?:string}

export function SpaceAnalysis({lang,attempts,design,onChange,onResume,initialAttemptId,forecast=null,hypothesis='',limit=MAX_ATTEMPTS}:Props) {
  const t = words[lang]
  const [selected,choose] = useState(initialAttemptId??attempts.at(-1)?.id)
  const [compare,against] = useState<string>()
  const [confirm,prompt] = useState(false)
  const [failed,error] = useState(false)
  const [pending,wait] = useState(false)
  // Drafts are local to this view and to a source ID, never a row number.
  // A deleted attempt must not donate hidden predictions to the next selection.
  const [drafts,setDrafts] = useState<Record<string,RepeatDraft>>({})
  const job = useRef<AbortController|null>(null)
  useEffect(()=>()=>job.current?.abort(),[])
  const current = attempts.find(a=>a.id===selected)??attempts.at(-1)
  const alternative = attempts.find(a=>a.id===current?.source)??[...attempts].reverse().find(a=>a!==current)
  const base = compare===undefined?alternative:attempts.find(a=>a.id===compare && a!==current)
  const run = useReplay(current), reference = useReplay(base)
  if (!current) return <section data-space-analysis className="sa"><h2>{t.title}</h2><p>{t.empty}</p></section>
  const {prediction='',question='',fuel=''}=drafts[current.id]??{}
  const edit=(patch:RepeatDraft)=>setDrafts(d=>({...d,[current.id]:{...d[current.id],...patch}}))
  const discard=(id:string)=>setDrafts(d=>{const {[id]:_removed,...kept}=d;return kept})
  const predictedFuel = fuel.trim()===''?null:Number(fuel)
  const guessed = prediction.trim()===''?null:Number(prediction)
  const valid = (predictedFuel===null || predictedFuel>=0 && predictedFuel<=1e6) &&
    (guessed===null || guessed>=0 && guessed<=1e10) && !/[\uD800-\uDFFF]/u.test(question)
  const index = attempts.indexOf(current)
  const available = attempts.length<Math.min(limit,MAX_ATTEMPTS)
  const canLaunch = analyze(design).canLaunch
  const caption = (a:Attempt,i:number) => '#'+(i+1)+' · '+(a.source?t.repeat:t.manual)
  async function repeat(a:Attempt) {
    if (job.current || !available || !canLaunch || !valid) return
    const ctrl = new AbortController()
    job.current=ctrl
    wait(true);error(false);prompt(false)
    try {
      const replay = await replayAttemptAsync(a,design,a.ticks,ctrl.signal)
      if (ctrl.signal.aborted) return
      const next = {...replay.attempt,forecast:guessed,hypothesis:question}
      if (next.plan) next.plan = {...next.plan,predictedFuel}
      discard(a.id)
      onChange([...attempts,next])
      choose(next.id);against(a.id)
    } catch {
      if (!ctrl.signal.aborted) error(true)
    } finally {
      if (!ctrl.signal.aborted) {job.current=null;wait(false)}
    }
  }
  return <section data-space-analysis className="sa" aria-label={t.title}>
    <div className="sa-toolbar">
      <label className="sa-main">{t.attempt} <select data-analysis-attempt disabled={pending} value={current.id}
        onChange={e=>{choose(e.target.value);against(undefined);prompt(false);error(false)}}>
        {attempts.map((a,i)=><option key={a.id} value={a.id}>{caption(a,i)}</option>)}
      </select></label>
      {attempts.length>1 && <label className="sa-base">{t.compare} <select value={base?.id??''} disabled={pending} onChange={e=>against(e.target.value)}>
        <option value="">{t.none}</option>
        {attempts.map((a,i)=>a!==current && <option key={a.id} value={a.id}>{caption(a,i)}</option>)}
      </select></label>}
      <button data-analysis-repeat type="button" disabled={pending||!available||!canLaunch||!run?.result||!current.ticks||!valid}
        onClick={()=>void repeat(current)}>{t.again}</button>
      {pending && <button type="button" onClick={()=>{job.current?.abort();job.current=null;wait(false)}}>{t.cancel}</button>}
      {!available?<p>{t.full}</p>:!canLaunch?<p>{t.blocked}</p>:null}
    </div>
    {available && canLaunch && <details key={current.id} className="sa-prediction">
      <summary>{!valid?t.checkDraft:prediction||fuel||question?t.draft:t.prediction}</summary>
      <label>{t.predicted}, м <input type="number" min={0} max={1e10} step="any" value={prediction} placeholder={forecast===null?'':String(forecast)}
        disabled={pending} onChange={e=>edit({prediction:e.target.value})}/></label>
      {current.plan && <label>{t.predictedFuel}, кг <input data-analysis-predicted-fuel type="number" min={0} max={1e6}
        step="any" value={fuel} disabled={pending} onChange={e=>edit({fuel:e.target.value})}/></label>}
      <label>{t.hypothesis} <textarea rows={2} maxLength={500} value={question} placeholder={hypothesis}
        disabled={pending} onChange={e=>edit({question:e.target.value})}/></label>
    </details>}
    {(failed||run?.failed||reference?.failed) && <p role="alert">{t.invalid}</p>}
    {(pending||!run||base&&!reference) && <p role="status">{t.wait}</p>}
    {run?.result && <div className="sa-grid">
      <Playback key={current.id} lang={lang} result={run.result} base={reference?.result} onResume={pending||!available?undefined:onResume}/>
      <div className="sa-side">
        <Results lang={lang} result={run.result} base={reference?.result} a={index} b={base?attempts.indexOf(base):-1}/>
        {current.hypothesis && <p><b>{t.hypothesis}.</b> {current.hypothesis}</p>}
        <label>{t.notes}<textarea data-analysis-notes rows={3} maxLength={1000} placeholder={t.hint} disabled={pending} value={current.notes}
          onChange={e=>{
            const notes=e.target.value
            if (!/[\uD800-\uDFFF]/u.test(notes)) onChange(attempts.map(a=>a===current?{...a,notes}:a))
          }}/></label>
      </div>
    </div>}
    {confirm?<div className="sa-remove" role="group" aria-label={t.confirm}>
      <b>{t.confirm}</b>
      <button type="button" onClick={()=>prompt(false)}>{t.cancel}</button>
      <button type="button" disabled={pending} onClick={()=>{
        discard(current.id)
        onChange(attempts.filter(a=>a!==current));choose(undefined);against(undefined);prompt(false);error(false)
      }}>{t.yes}</button>
    </div>:<div><button type="button" data-analysis-delete disabled={pending} onClick={()=>prompt(true)}>{t.remove} #{index+1}</button></div>}
  </section>
}
