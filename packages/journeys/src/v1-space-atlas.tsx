import { useState } from 'react'
import type { Language, ReadingMode } from './model'
import type { V1NodeId } from './v1-graph'
import { apollo17 } from '../../../ui/media/apollo17'
import paranal from '../../../ui/media/paranal-trails.webp'
import { SpaceModel } from './v1-space-model'

type Branch = 'hub' | 'sky' | 'planet' | 'star' | 'orbit'
type Props = {lang: Language, mode: ReadingMode}

// Only the historical unsuffixed space nodes describe radio travel time.
// Route a project to its actual material, not to an editor inferred from a topic.
export function spaceBranch(id: V1NodeId): Branch | 'signal' | undefined {
  if (id === 'interest:space') return 'hub'
  const [, group, focus] = id.split(/[:-]/)
  if (group !== 'space') return
  if (id === 'template:space-orbit') return 'planet'
  if (focus === 'sky' || focus === 'planet' || focus === 'star' || focus === 'orbit') return focus
  if (!focus) return 'signal'
}

const text = (ru: string, kk: string) => ({ru, kk})
export const paranalPhoto = {
  src: paranal, width: 1280, height: 852, credit: 'ESO/F. Kamphues',
  source: 'https://www.eso.org/public/images/potw2040a/',
  license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  alt: text('Дуги разной длины над обсерваторией Параналь в Чили. С горы тянется прямой луч.',
    'Чилидегі Параналь обсерваториясының үстінде ұзындығы әртүрлі доғалар көрінеді. Таудан тік сәуле шығады.')
} as const
export const spaceOutside = {
  hub: {
    guided: text('Найди на снимке белые облака и ледяной край Антарктиды. Чем они отличаются?', 'Суреттен ақ бұлттар мен Антарктиданың мұзды шетін тап. Қандай айырмашылық байқадың?'),
    compare: text('Покажи на глобусе ту же сторону Земли. Какой материк остался за краем снимка?', 'Глобустан Жердің дәл осы жағын көрсет. Қай құрлық суретке түспей қалды?'),
    studio: text('Выбери объект на глобусе и предложи, как часто нужно снимать его из космоса. Какое изменение ты хочешь заметить?', 'Глобустан бір нысан таңда. Оны ғарыштан қаншалықты жиі түсіру керек? Қандай өзгеріс байқағың келеді?')
  },
  sky: {
    guided: text('Из окна найди яркую точку над крышей. Позже взгляни снова с того же места. Она там же?', 'Терезеден шатыр үстіндегі жарық нүктені тап. Кейін сол жерден қайта қара. Орны өзгерді ме?'),
    compare: text('Поверни глобус. Сравни путь точки у полюса и точки на экваторе.', 'Глобусты бұр. Полюске жақын нүкте мен экватордағы нүкте жүрген жолды салыстыр.'),
    studio: text('На двух рисунках неба отметь время и неподвижный ориентир. Как обнаружить, что наблюдатель поменял место?', 'Аспанның екі суретінде уақыт пен тұрақты бағдарды белгіле. Бақылаушының орны өзгергенін қалай байқауға болады?')
  },
  planet: {
    guided: text('Две бумажные полоски обозначают по земному году. Покажи, где закончится марсианский год.', 'Екі қағаз жолақтың әрқайсысы Жердегі бір жылға тең. Марстың жылы қай жерде аяқталатынын көрсет.'),
    compare: text('Придумай день рождения на Марсе. Как часто ты отмечал бы его по земному календарю?', 'Марста туған күніңді елестет. Жер күнтізбесі бойынша оны қаншалықты жиі атап өтер едің?'),
    studio: text('Придумай календарь для двух планет. Что нужно указать рядом с датой, чтобы не перепутать годы и сутки?', 'Екі планетаға ортақ күнтізбе ойлап тап. Жыл мен тәулікті шатастырмас үшін күннің жанына не жазу керек?')
  },
  star: {
    guided: text('Посмотри на вечернее небо со взрослым. Все яркие точки одного оттенка? Не смотри на Солнце.', 'Ересек адаммен бірге кешкі аспанға қара. Жарық нүктелердің реңктері бірдей ме? Күнге қарама.'),
    compare: text('Посмотри на белую бумагу через цветную плёнку. Изменилась бумага или свет по пути к глазу?', 'Ақ қағазға түрлі түсті мөлдір үлдір арқылы қара. Қағаз өзгерді ме, әлде көзіңе жеткен жарық па?'),
    studio: text('Сравни один предмет при двух источниках света. Запиши, что нужно оставить одинаковым для честного сравнения цвета.', 'Бір затты екі түрлі жарық көзінде салыстыр. Түсті дұрыс салыстыру үшін нені өзгертпеу керек?')
  },
  orbit: {
    guided: text('Обведи пальцем два круга разного размера. Двигайся одинаково быстро. Какой обход займёт больше времени?', 'Саусағыңмен екі түрлі шеңберді бірдей жылдамдықпен айналып шық. Қайсысына көп уақыт кетті?'),
    compare: text('Нарисуй две орбиты. Отметь, где будут оба спутника через полчаса, а потом сверь с моделью.', 'Екі орбита сыз. Жарты сағаттан кейін екі серік қай жерде болатынын белгілеп, модельмен салыстыр.'),
    studio: text('Составь пары «высота и период». Удвоение высоты удвоит период? А если удвоить расстояние от центра Земли?', '«Биіктік пен период» жұптарын жаз. Биіктікті екі есе арттырғанда период та екі есе арта ма? Ал Жер ортасына дейінгі қашықтықты ше?')
  }
} satisfies Record<Branch, Record<ReadingMode,Record<Language,string>>>

function Years({lang,mode}: Props) {
  const [elapsed, setElapsed] = useState(365)
  const days = lang === 'ru' ? 'Земные сутки' : 'Жердегі тәулік'
  return <section className="va-source va-observe" data-space-calendar="">
    <h2>{text('Два календаря, один старт', 'Екі күнтізбе, бір бастау')[lang]}</h2>
    <div className="va-years" role="status" aria-atomic="true">
      {([['Земля','Жер',365],['Марс','Марс',687]] as const).map(([ru,kk,year]) =>
        <div key={year}>
          <strong>{lang === 'ru' ? ru : kk} · {year}</strong>
          <span className="va-daybar" style={{width:year/687*100+'%'}}>
            <span style={{width:Math.min(100,elapsed/year*100)+'%'}}/>
          </span>
          <span>{elapsed >= year ? text('Год прошёл', 'Бір жыл өтті')[lang] :
            text('До конца года: ', 'Жыл соңына дейін: ')[lang] + (year-elapsed)}</span>
        </div>)}
    </div>
    <label>{days} · <strong>{elapsed}</strong>
      <input type="range" min="0" max="687" value={elapsed} onChange={e=>setElapsed(e.target.valueAsNumber)}/>
    </label>
    <p>{text('Обе полоски начинаются в один день. Закрась первый год каждой планеты, меняя число прошедших суток.',
      'Екі жолақ бір күннен басталады. Өткен тәулік санын өзгертіп, әр планетаның алғашқы жылын боя.')[lang]}</p>
    {mode === 'studio' && <p>{text('Годы округлены до целых земных суток. Полоска показывает время, а не пройденное расстояние.',
      'Жылдар Жердегі бүтін тәулікке дейін дөңгелектелген. Жолақ қашықтықты емес, уақытты көрсетеді.')[lang]}</p>}
    <a href="https://science.nasa.gov/resource/mars-in-a-minute-how-long-is-a-year-on-mars/" target="_blank" rel="noopener noreferrer">NASA · Mars in a Minute</a>
  </section>
}

function Starlight({lang,mode}: Props) {
  const [temperature, setTemperature] = useState(3500)
  // Relative spectral radiance B_lambda in two very narrow channels of
  // equal width. Same object at both wavelengths; common factors cancel.
  const power = (nm: number) => 1 / (nm**5 * Math.expm1(14387769 / (nm * temperature)))
  const blue = power(450), red = power(650)
  const ratio = blue / red
  const max = Math.max(blue,red)
  const guided = mode === 'guided'
  return <section className="va-source va-observe" data-space-spectrum="">
    <h2>{text('Через два фильтра', 'Екі сүзгі арқылы')[lang]}</h2>
    <div className="va-years" role="status" aria-atomic="true">
      {([['Синий','Көк',blue,450],['Красный','Қызыл',red,650]] as const).map(([ru,kk,light,nm]) =>
        <div key={nm}>
          <strong>{lang === 'ru' ? ru : kk}{!guided && ' · ' + nm + ' нм'}</strong>
          <span className="va-daybar"><span style={{width:light/max*100+'%'}}/></span>
        </div>)}
      <span data-space-ratio={ratio.toFixed(3)}>
        {ratio > 1 ? text('Больше синего света', 'Көк жарық көбірек')[lang] :
          text('Больше красного света', 'Қызыл жарық көбірек')[lang]}
        {mode === 'studio' && ' · B₄₅₀ / B₆₅₀ ≈ ' + ratio.toLocaleString('ru',{maximumFractionDigits:2})}
      </span>
    </div>
    <label>{text('Температура поверхности', 'Бетінің температурасы')[lang]} · <strong>{temperature} K</strong>
      <input type="range" min="3000" max="12000" step="100" value={temperature} onChange={e=>setTemperature(e.target.valueAsNumber)}/>
    </label>
    <p>{text('Сравни две полоски при одной температуре. Более яркая всегда занимает всю ширину. Это модель, не снимок звезды.',
      'Екі жолақты бір температурада салыстыр. Жарығы көбірек жолақ әрдайым толық енді алады. Бұл жұлдыздың суреті емес, модель.')[lang]}</p>
    {mode === 'studio' && <p>{text('Закон Планка для абсолютно чёрного тела. Сравниваем излучение в двух одинаково узких полосах длин волн без пыли и атмосферы.',
      'Абсолют қара денеге арналған Планк заңы. Ені бірдей екі тар толқын аралығындағы сәулені салыстырамыз. Шаң мен атмосфера ескерілмейді.')[lang]}</p>}
    <a href="https://science.nasa.gov/asset/webb/continuous-spectra-blackbody-curves-of-stars/" target="_blank" rel="noopener noreferrer">NASA · {text('Спектры звёзд','Жұлдыз спектрлері')[lang]}</a>
  </section>
}

export function SpaceReading({branch, lang, mode}: Props & {branch: Branch}) {
  if (branch === 'orbit') return <SpaceModel lang={lang} mode={mode}/>
  if (branch === 'planet') return <Years lang={lang} mode={mode}/>
  if (branch === 'star') return <Starlight lang={lang} mode={mode}/>
  if (branch === 'sky') return <figure className="va-earth va-trails">
    <img src={paranalPhoto.src} width={paranalPhoto.width} height={paranalPhoto.height} alt={paranalPhoto.alt[lang]}/>
    <figcaption>
      {text('Найди центр дуг. В Чили виден южный полюс неба, не Полярная звезда. Здесь совмещены несколько длинных выдержек. Прямой луч дал лазер телескопа.',
        'Доғалардың ортасын тап. Чилиден Темірқазық емес, аспанның оңтүстік полюсі көрінеді. Ұзақ түсірілген бірнеше кадр біріктірілген. Түзу сәуле телескоптың лазерінен шыққан.')[lang]}
      <div><a href={paranalPhoto.source} target="_blank" rel="noopener noreferrer">{paranalPhoto.credit}</a>
      {' · '}<a href={paranalPhoto.licenseUrl} target="_blank" rel="noopener noreferrer">{paranalPhoto.license}</a></div>
    </figcaption>
  </figure>
  return <figure className="va-earth">
    <img src={apollo17.src} alt={apollo17.alt[lang]} width={apollo17.width} height={apollo17.height}/>
    <figcaption>{apollo17.alt[lang]}
      <a href={apollo17.source} target="_blank" rel="noopener noreferrer">{apollo17.credit}</a>
    </figcaption>
  </figure>
}
