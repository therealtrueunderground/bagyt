import { useId, useState } from 'react'
import type { Language, ReadingMode } from './model'
import { apollo17 } from '../../../ui/media/apollo17'
import { circularOrbit, earthGM, earthRadius, heights, maxMinutes } from './v1-orbit'
import './v1-space-model.css'

const text = {
  ru: {
    question: 'Успеет ли спутник пролететь полкруга?',
    levels: ['Близко', 'Дальше', 'Далеко'],
    before: 'Меньше половины', past: 'Больше половины',
    simple: 'Внизу круга отметка половины пути. Подвигай ползунок времени и посмотри, когда спутник её пройдёт.',
    applications: ['Aqua', 'GPS', 'Погода'],
    height: 'Высота над Землёй', elapsed: 'Прошло', minutes: 'мин', hour: 'ч',
    period: 'Весь круг', speed: 'Скорость', covered: 'Часть круга',
    compare: 'За то же время на высоте 705 км',
    scale: 'Светлая дуга показывает пройденный путь. Чем выше орбита, тем мельче масштаб рисунка.',
    why: 'Почему так?', model: 'Как устроена модель',
    reason: 'Чем выше круговая орбита, тем длиннее путь и тем медленнее летит спутник. Поэтому на полный круг нужно больше времени.',
    examples: 'Примеры высот: 705 км для наблюдений за Землёй со спутника Aqua, около 20 200 км для навигации GPS. На высоте 35 786 км метеоспутник над экватором может двигаться в такт с вращением Земли и постоянно видеть одну область.',
    limits: 'Сравниваем разные спутники, а не перелёт с одной орбиты на другую. Земля в модели шар, без атмосферы. Фото неподвижно: по нему нельзя определить, над каким городом летит спутник.',
    formula: 'Радиус орбиты r равен радиусу Земли R плюс высота. Период T в секундах, скорость v в км/с.',
    reference: 'Орбиты', radius: 'Радиус Земли', parameter: 'Параметр тяготения'
  },
  kk: {
    question: 'Серік жарты айналым жасап үлгере ме?',
    levels: ['Жақын', 'Орташа', 'Алыс'],
    before: 'Жартысынан аз', past: 'Жартысынан көп',
    simple: 'Шеңбердің төменгі жағындағы белгі жолдың жартысын көрсетеді. Уақытты өзгертіп, серіктің белгіден қашан өтетінін байқап көр.',
    applications: ['Aqua', 'GPS', 'Ауа райы'],
    height: 'Жер бетінен биіктігі', elapsed: 'Өткен уақыт', minutes: 'мин', hour: 'сағ',
    period: 'Бір айналым', speed: 'Жылдамдық', covered: 'Жүрген бөлігі',
    compare: 'Дәл осы уақытта 705 км биіктікте',
    scale: 'Жарық доға серіктің жүріп өткен жолын көрсетеді. Орбита биіктеген сайын суреттің масштабы кішірейеді.',
    why: 'Неліктен?', model: 'Модель қалай жұмыс істейді?',
    reason: 'Шеңбер бойымен ұшатын серіктің орбитасы неғұрлым биік болса, жолы соғұрлым ұзақ, ал жылдамдығы төмен болады. Сондықтан толық бір айналымға көбірек уақыт кетеді.',
    examples: 'Aqua серігі Жерді 705 км биіктіктен бақылаған. GPS серіктері шамамен 20 200 км биіктікте ұшады. Экватордан 35 786 км биіктікте ауа райын бақылайтын серік Жердің айналуымен ілесе қозғалып, бір аймақты үнемі көре алады.',
    limits: 'Бір серіктің орбита ауыстыруын емес, әртүрлі серіктерді салыстырамыз. Модельде Жер атмосферасы жоқ шар деп алынған. Фотосурет қозғалмайды, одан серіктің қай қаланың үстінен ұшып бара жатқанын анықтау мүмкін емес.',
    formula: 'Орбитаның радиусы r Жер радиусы R мен биіктіктің қосындысына тең. T периоды секундпен, v жылдамдығы км/с бірлігімен берілген.',
    reference: 'Орбиталар', radius: 'Жердің радиусы', parameter: 'Гравитациялық параметр'
  }
}

export function SpaceModel({lang, mode}: {lang: Language, mode: ReadingMode}) {
  const id = useId()
  const [height, setHeight] = useState<number>(heights[0])
  const [elapsed, setElapsed] = useState(60)
  const t = text[lang]
  const guided = mode === 'guided'
  const model = circularOrbit(height, elapsed)
  // Same SI notation in both editions: group digits with spaces, decimal comma.
  // Chromium can show “20,200” for kk even with a second locale in the list.
  const number = (v: number, digits = 0) => v.toLocaleString('ru', {maximumFractionDigits: digits})
  const percent = (f: number) => number(f * 100, f < .1 || Math.abs(f - .5) < .005 ? 2 : 0) + '%'
  const progress = (f: number) => guided ? (f < .5 ? t.before : t.past) : percent(f)
  const km = (v: number) => number(v) + ' км'
  const minutes = (v: number) => number(v) + ' ' + t.minutes
  const whole = Math.round(model.period)
  const time = Math.floor(whole / 60) + ' ' + t.hour + ' ' + minutes(whole % 60)

  return <section className="va-source va-orbit" aria-labelledby={id} data-space-model="">
    <h2 id={id}>{t.question}</h2>
    <div className="vo-presets" role="group" aria-label={t.height}>
      {heights.map((v, i) => <button key={v} type="button" data-orbit-height={v}
        aria-pressed={v === height} onClick={() => setHeight(v)}>
        <strong>{guided ? t.levels[i] : t.applications[i]}</strong>{km(v)}
      </button>)}
    </div>
    <div className="vo-view">
      <div className="vo-track" role="img"
        aria-label={apollo17.alt[lang] + ' ' + t.height + ': ' + km(height) + '. ' + t.covered + ': ' + percent(model.fraction)}>
        <span className="vo-earth" style={{width: 'calc((100% - 4px) * ' + model.earthRatio + ')'}}>
          <img src={apollo17.src} width={apollo17.width} height={apollo17.height} alt=""/>
        </span>
        <span className="vo-arc" style={{backgroundImage: 'conic-gradient(#8ce8ff ' + model.fraction + 'turn, #596984 0)'}}/>
        <span className="vo-position" style={{transform: 'rotate(' + model.fraction + 'turn)'}}/>
      </div>
      <div className="vo-readings" role="status" aria-atomic="true">
        <span>{t.covered}<strong data-orbit-covered="">{progress(model.fraction)}</strong></span>
        <span>{t.period}<strong data-orbit-period="">{time}</strong></span>
        {!guided && <span>{t.speed}<strong>{number(model.speed, 2)} км/с</strong></span>}
      </div>
    </div>
    {!guided && <label>
      <span>{t.height} <strong>{km(height)}</strong></span>
      <input type="range" min={heights[0]} max={heights[2]} step={1} value={height}
        aria-label={t.height} aria-valuetext={km(height)} onChange={e => setHeight(e.target.valueAsNumber)}/>
    </label>}
    <label>
      <span>{t.elapsed} <strong>{minutes(elapsed)}</strong></span>
      <input type="range" min={0} max={maxMinutes} value={elapsed}
        aria-label={t.elapsed} aria-valuetext={minutes(elapsed)} onChange={e => setElapsed(e.target.valueAsNumber)}/>
    </label>
    {height !== heights[0] && <p>{t.compare}: <strong>{progress(circularOrbit(heights[0], elapsed).fraction)}</strong></p>}
    <p>{guided ? t.simple : t.scale}</p>
    <details>
      <summary>{mode === 'studio' ? t.model : t.why}</summary>
      {guided && <p>{t.scale}</p>}
      <p>{t.reason}</p>
      <p>{t.examples}</p>
      <p>{t.limits}</p>
      {mode === 'studio' && <>
        <p>{t.formula}</p>
        <p>v = √(μ/r); T = 2πr/v<br/>
          r ≈ {km(model.radius)}; R = {number(earthRadius, 4)} км<br/>
          μ = {number(earthGM, 6)} км³/с²
        </p>
      </>}
      <a href="https://science.nasa.gov/earth/earth-observatory/catalog-of-earth-satellite-orbits/" target="_blank" rel="noopener noreferrer">NASA · {t.reference}</a>
      <a href="https://www.gps.gov/space-segment" target="_blank" rel="noopener noreferrer">GPS.gov · {t.height}</a>
      <a href="https://ssd.jpl.nasa.gov/planets/phys_par.html" target="_blank" rel="noopener noreferrer">JPL · {t.radius}</a>
      <a href="https://ssd.jpl.nasa.gov/astro_par.html" target="_blank" rel="noopener noreferrer">JPL · {t.parameter}</a>
    </details>
    <a className="vo-credit" href={apollo17.source} target="_blank" rel="noopener noreferrer">{apollo17.credit}</a>
  </section>
}
