import {DT,type Flight,type Telemetry} from './space-physics'

const words={
  ru:{
    approach:['Земля и Луна','Луна движется. Даже если пунктир проходит через её отметку на карте, аппарат и Луна могут оказаться там в разное время.'],
    capture:['У Луны','При нынешней скорости относительно Луны траектория не замыкается, если учитывать только её притяжение.'],
    noPath:'Пунктир на карте рассчитывается только в полёте.',
    intersects:'В расчёте для Луны нижняя точка лежит на поверхности или под ней. Полного витка нет.',
    beyond:'Верхняя точка достигает границы области влияния Луны или выходит за неё. Модель не считает это лунной орбитой.',
    compare:'Сравни текущую высоту над Луной с нижней и верхней точками орбиты.',
    dashed:'Как читать пунктир на карте?',
    coast:'Куда полетит аппарат, если останется только притяжение Земли и движущейся Луны? Пунктир не учитывает тягу и сопротивление воздуха. При касании поверхности расчёт останавливается.',
    localMoon:'«Орбитальная карта»: до 3 ч относительно Луны.',
    localEarth:'«Орбитальная карта»: до 2 ч относительно Земли.',
    wide:'«Земля и Луна»: до 4 суток относительно Земли.',
    apses:'Если учитывать только притяжение Луны, высоты нижней и верхней точек сейчас',
    orbit:['Лунная орбита','Для посадки отдели посадочный модуль на лунной орбите. Верхняя ступень со стыковочным узлом останется в полёте.'],
    detached:['Посадочный модуль','Перед касанием направь нос наружу от поверхности и погаси вертикальную и горизонтальную скорость. После взлёта сравни движение модулей.'],
    surface:['Поверхность Луны','Включи научный прибор и запусти время, чтобы провести измерения. Перед взлётом проверь остаток топлива.'],
    rendezvous:['Сближение на лунной орбите','Для стыковки нужно сближаться на лунной орбите: до 20 м, относительная скорость до 2 м/с. Обоим модулям нужна энергия.'],
    pauseDock:'Стыковка выключит двигатель. Время сдвинется ровно на один такт без тяги:',
    pauseSeparate:'При отделении модуля двигатель выключится. Пройдёт один такт без тяги:',
    docked:['Модули состыкованы','Проверь запас и прогноз. При необходимости отдели отработанную ступень перед излётом к Земле.'],
    returning:['Возврат к Земле','Следи за высотой, нагревом и перегрузкой. Встреча с атмосферой ещё не посадка.'],
    landed:['Посадка после лунного участка','Заверши запись и разбери расход топлива, температуру и нагрузки.'],
    failed:['Полёт прерван','Разбери запись, чтобы найти причину и повторить манёвр из сохранённой точки.'],
    moon:'До поверхности Луны',fuel:'Топливо',range:'Расстояние между модулями',relative:'Относительная скорость',rate:'Скорость изменения дистанции',
    samples:'Время замеров',science:'Научный прибор',separate:'Отделить посадочный модуль',dock:'Стыковаться',unit:'км',m:'м',speed:'м/с',mass:'кг',sec:'с',
  },
  kk:{
    approach:['Жер мен Ай','Ай қозғалып отырады. Үзік сызық картадағы Айдың белгісінен өтсе де, аппарат пен Ай ол жерге әр уақытта келуі мүмкін.'],
    capture:['Ай маңында','Тек Айдың тартылысын ескерсек, Айға қатысты қазіргі жылдамдықпен ұшу жолы тұйықталмайды.'],
    noPath:'Картадағы үзік сызық тек ұшу кезінде есептеледі.',
    intersects:'Есеп бойынша ең төменгі нүкте Ай бетінде немесе одан төмен жатыр. Аппарат Айды толық айналып шыға алмайды.',
    beyond:'Ең жоғарғы нүкте Айдың ықпал аймағының шекарасына жетеді немесе одан асады. Модель мұны Ай орбитасы деп есептемейді.',
    compare:'Ай бетінен қазіргі биіктікті орбитаның ең төменгі және ең жоғарғы нүктелерінің биіктігімен салыстыр.',
    dashed:'Картадағы үзік сызық нені көрсетеді?',
    coast:'Аппаратқа тек Жер мен қозғалыстағы Айдың тартылысы әсер етсе, ол қайда ұшады? Үзік сызықты есептегенде қозғалтқыштың тарту күші мен ауа кедергісі ескерілмейді. Аппарат Жерге не Айға тигенде есептеу тоқтайды.',
    localMoon:'«Орбита картасы»: Айға қатысты 3 сағатқа дейін.',
    localEarth:'«Орбита картасы»: Жерге қатысты 2 сағатқа дейін.',
    wide:'«Жер мен Ай»: Жерге қатысты 4 тәулікке дейін.',
    apses:'Тек Айдың тартылысын ескерсек, ең төменгі және ең жоғарғы нүктелердің қазіргі есептік биіктіктері',
    orbit:['Ай орбитасы','Ай орбитасында қону модулін ажырат. Түйісу торабы бар жоғарғы саты ұшуын жалғастырады.'],
    detached:['Қону модулі','Қонар алдында тұмсықты беттен сыртқа бағыттап, тік және көлденең жылдамдықты азайт. Көтерілген соң модульдер қозғалысын салыстыр.'],
    surface:['Ай беті','Өлшеу үшін зерттеу аспабын қосып, уақытты іске қос. Ұшар алдында отын қалдығын тексер.'],
    rendezvous:['Ай орбитасында жақындау','Ай орбитасында түйісу шарттары: арақашықтық 20 м-ге дейін, салыстырмалы жылдамдық 2 м/с-қа дейін. Екі модульге де қуат керек.'],
    pauseDock:'Түйісу кезінде қозғалтқыш өшеді. Уақыт тартусыз дәл бір қадамға жылжиды:',
    pauseSeparate:'Модуль ажырағанда қозғалтқыш өшеді. Тарту күшінсіз бір қадам өтеді:',
    docked:['Модульдер түйісті','Отын қалдығы мен болжамды тексер. Қажет болса, Жерге ұшу алдында пайдаланылған сатыны ажырат.'],
    returning:['Жерге оралу','Биіктікті, қызуды және артық жүктемені бақыла. Атмосфераға ену қонуды білдірмейді.'],
    landed:['Айға ұшудан кейінгі қону','Жазуды аяқтап, отын шығынын, температура мен жүктемені талда.'],
    failed:['Ұшу тоқтады','Себепті анықтау үшін жазбаны талда. Сақталған жерден маневрді қайтала.'],
    moon:'Ай бетіне дейін',fuel:'Отын',range:'Модульдер арасы',relative:'Салыстырмалы жылдамдық',rate:'Арақашықтықтың өзгеру жылдамдығы',
    samples:'Өлшеу уақыты',science:'Зерттеу аспабы',separate:'Қону модулін ажырату',dock:'Түйістіру',unit:'км',m:'м',speed:'м/с',mass:'кг',sec:'с',
  },
} as const

type Props={lang:keyof typeof words;frame:Flight;data:Telemetry;visited:boolean;running:boolean;science:boolean;hasScience:boolean
  onScience:(enabled:boolean)=>void;onSeparate:(()=>void)|undefined;onDock:(()=>void)|undefined}
export function SpaceLunarOps({lang,frame,data,visited,running,science,hasScience,onScience,onSeparate,onDock}:Props) {
  const t=words[lang]
  const phase=frame.status==='crashed'?'failed':frame.body==='moon'?
    (frame.status==='landed'?'surface':frame.docked?'docked':frame.orbiter?(data.orbit?'rendezvous':'detached'):data.orbit?'orbit':'capture'):
    visited?(frame.status==='landed'?'landed':'returning'):'approach'
  const format=new Intl.NumberFormat(lang,{maximumFractionDigits:2})
  // Do not round a small positive clearance down to an apparent collision.
  const height=(m:number)=>m<10?(m<.01?'< '+format.format(.01):format.format(m))+' '+t.m:format.format(m/1000)+' '+t.unit
  // The wide map can be opened on the pad. Neither opening it nor entering
  // the Moon's neighbourhood establishes a transfer or a closed orbit.
  const hint=phase==='approach'&&frame.status!=='flight'?t.noPath:
    phase==='capture'&&data.bound?(data.periapsis<=0?t.intersects:t.beyond):
    phase==='orbit'&&(!data.canSeparate||!onSeparate)?t.compare:t[phase][1]
  return <section className="space-lesson-hint" data-space-lunar-phase={phase}>
    <strong>{t[phase][0]}</strong><p>{hint}</p>
    <p>{t.moon}: {format.format(data.distanceToMoon/1000)} {t.unit} · {t.fuel}: {format.format(data.fuel)} {t.mass}</p>
    {data.range!==null&&<p>{t.range}: {format.format(data.range)} {t.m} · {t.relative}: <span className="space-measure">{format.format(data.relativeSpeed??0)} {t.speed}</span>
      {' · '}{t.rate}: <span className="space-measure">{format.format(data.rangeRate??0)} {t.speed}</span></p>}
    {phase==='surface'&&<><p>{t.samples}: {format.format(frame.samples)} {t.sec}</p>
      <label><input type="checkbox" checked={science&&hasScience} disabled={!hasScience} onChange={e=>onScience(e.target.checked)}/>{t.science}</label>
    </>}
    {!running&&onDock&&data.canDock&&<p data-space-dock-paused>{t.pauseDock} {format.format(DT)} {t.sec}</p>}
    {!running&&onSeparate&&data.canSeparate&&<p data-space-separate-paused>{t.pauseSeparate} {format.format(DT)} {t.sec}</p>}
    {frame.body==='moon'&&<div className="space-links">
      <button type="button" data-space-lunar-separate disabled={!onSeparate||!data.canSeparate} onClick={onSeparate}>{t.separate}</button>
      <button type="button" data-space-lunar-dock disabled={!onDock||!data.canDock} onClick={onDock}>{t.dock}</button>
    </div>}
    {frame.status==='flight'&&<details data-space-coast={frame.body}>
      <summary>{t.dashed}</summary>
      <p>{t.coast}</p>
      <p>{frame.body==='moon'?t.localMoon:t.localEarth} {t.wide}</p>
      {frame.body==='moon'&&data.orbit&&<p>{t.apses}: {height(data.periapsis)} · {height(data.apoapsis)}.</p>}
    </details>}
  </section>
}
