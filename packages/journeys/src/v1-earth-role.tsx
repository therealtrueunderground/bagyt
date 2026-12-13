import { useTabView } from './use-tab-view'
import type { Language } from './model'
import { bandComparison, bandViews, contactReport, cores, june, lakeReport, waterIndex,
  isCoreView, isLakeView, type CoreView, type LakeView, type RoleProps } from './v1-earth-observations'
import './v1-earth-role.css'

export function earthOutside(id: string, lang: Language) {
  const t = (ru: string, kk: string) => lang === 'ru' ? ru : kk
  switch (id) {
    case 'concept:space-strata':
    case 'profession:space-geologist':
    case 'action:space-geologist':
      return t('Нарисуй две разные линии с одинаковыми концами. Прикрой середину листком. Какая ещё точка помогла бы отличить одну линию от другой?',
        'Ұштары бірдей екі түрлі сызық сыз. Ортасын қағазбен жап. Екі сызықты ажырату үшін тағы қай нүктені көру керек?')
    case 'concept:space-pixels':
    case 'profession:space-sensing':
    case 'action:space-sensing':
      return t('Нарисуй пруд по клеткам. Попроси кого-нибудь закрыть часть берега монетой. Какие площади всё ещё возможны?',
        'Торкөз қағазға тоған сал. Біреуден жағасының бір бөлігін тиынмен жауып тұруын сұра. Ауданы қанша болуы мүмкін?')
    case 'profession:space-weather':
    case 'action:space-weather':
      return t('Сравни два показания одного термометра в разное время. Что нужно записать, чтобы другой человек мог проверить сравнение?',
        'Бір термометрдің екі мезгілдегі көрсеткішін салыстыр. Басқа адам салыстыруды тексере алуы үшін нені жазып алу керек?')
  }
}

export function EarthRole({ id, ...props }: RoleProps & {
  id: 'profession:space-geologist' | 'profession:space-sensing'
}) {
  return id === 'profession:space-geologist' ? <Geologist {...props}/> : <Sensing {...props}/>
}

function Geologist({ lang, fresh, onExplore }: RoleProps) {
  const t = (ru: string, kk: string) => lang === 'ru' ? ru : kk
  const [{depth:guess,opened}, setView, temporary] = useTabView<CoreView>(
    'profession:space-geologist', {depth:null,opened:false}, isCoreView, fresh)
  const estimate = guess ?? undefined
  const report = contactReport(estimate, opened)
  const depth = report.guess
  const columns = [
    { name:t('Слева','Сол жақ'), depth:cores.left },
    { name:t('Середина','Орта'), depth:opened ? cores.middle : depth },
    { name:t('Справа','Оң жақ'), depth:cores.right }
  ]
  return <section className="va-source va-observe va-earth-role" data-earth-role="geologist" data-kk-review="kk_review_pending">
    <span className="va-kicker">{t('Учебный разрез · глубина от поверхности','Оқу қимасы · жер бетінен есептелген тереңдік')}</span>
    <h2>{t('Где начинается глина?', 'Саз қай жерден басталады?')}</h2>
    <div className="ve-trial">
      <div>
        <p>{t('На ровном участке под песком нашли глину. Для музейного стенда нужны три столбца. Покажи, где провести границу посередине, а потом открой третью запись геолога.',
          'Тегіс жерде құмның астынан саз табылды. Музейдегі стендке үш баған керек. Ортаңғы бағандағы шекараны белгілеп, геологтың үшінші жазбасын аш.')}</p>
        <figure className="ve-cores">
          <figcaption>{t('Вверху песок, ниже глина. Пунктир показывает предположение, а не измерение.',
            'Үстінде құм, астында саз. Үзік сызық өлшенген мәнді емес, болжамды көрсетеді.')}</figcaption>
          {columns.map((column,i) => <div key={i}>
            <span>{column.name}</span>
            <span className="ve-column" aria-hidden="true">
              <span style={{height:column.depth / cores.bottom * 100 + '%'}}/>
              {i === 1 && <i style={{top:depth / cores.bottom * 100 + '%'}}/>}
            </span>
            <strong>{!opened && i === 1 && '≈ '}{column.depth} м</strong>
          </div>)}
        </figure>
        <label>{report.label[lang]}: <strong>{depth} м</strong>
          <input type="range" min="1" max={cores.bottom - 1} step="1" disabled={opened} value={depth} data-core-depth=""
            aria-valuetext={depth + ' м'} onChange={event => setView({depth:event.currentTarget.valueAsNumber,opened:false})}/>
        </label>
        <button type="button" className="ve-check" data-core-check="" aria-expanded={opened}
          onClick={() => setView({depth:opened?null:guess,opened:!opened})}>
          {opened ? t('Проверить другую версию','Басқа болжамды тексеру') : t('Открыть запись из середины','Ортадағы ұңғыманың жазбасын ашу')}
        </button>
      </div>
      <div>
        {temporary&&<p role="alert">{t('При выходе эта проба может сброситься.', 'Беттен шыққанда таңдауың сақталмауы мүмкін.')}</p>}
        <div className="ve-output" role="status" aria-atomic="true" data-core-result={opened ? 'checked' : 'estimate'}>
          <strong>{report.check[lang]}</strong>
        </div>
        <p data-role-limit="">{t('На стенде покажи измеренные границы сплошной чертой, а возможное продолжение пунктиром. Один образец не доказывает, что слой сплошной.',
          'Стендте өлшенген шекараны тұтас, ықтимал жалғасын үзік сызықпен белгіле. Бір үлгі қабаттың тұтас екенін дәлелдемейді.')}</p>
        <button className="va-topic" type="button" data-role-explore="action:space-geologist" data-atlas-link="action:space-geologist"
          onClick={() => onExplore('action:space-geologist', opened || estimate !== undefined ? report.finding : undefined)}>
          {t('Сравнить с разрезом Земли','Жер қимасымен салыстыру')} →
        </button>
        <details>
          <summary>{t('Что геолог привозит из экспедиции?', 'Геолог экспедициядан не әкеледі?')}</summary>
          <p>{t('Керн — столбик породы из скважины. В плане разведки участка Маятас в Костанайской области описано, как геолог проверяет порядок образцов в ящике и записывает глубины в журнал. Перепутанные подписи могут изменить весь разрез.',
            'Керн дегеніміз ұңғымадан алынған баған тәрізді тау жынысы. Қостанай облысындағы Маятас аумағын барлау жоспарында геологтың жәшіктегі үлгілердің ретін тексеріп, тереңдігін журналға қалай жазатыны сипатталған. Белгілер шатасса, бүкіл қима өзгеруі мүмкін.')}</p>
          <p>{t('Математика помогает выбрать масштаб для чертежа, естествознание — отличить состав пород. Что тебе интереснее: описывать образцы или восстанавливать по ним скрытую картину?',
            'Математика сызбаның масштабын таңдауға, жаратылыстану тау жыныстарының құрамын ажыратуға көмектеседі. Саған үлгіні сипаттау қызық па, әлде сол арқылы жер астын елестету ме?')}</p>
          <a href="https://www.gov.kz/api/v1/public/assets/2022/10/27/ed1c3a499e4932262328be9ca65d6829_original.3614660.pdf#page=42"
            hrefLang="ru" target="_blank" rel="noopener noreferrer">
            {t('Маятас: документация керна, § 5.6.4 (PDF)', 'Маятас: кернді құжаттау, § 5.6.4 (орысша, PDF)')}</a>
          <a href="https://pubs.usgs.gov/of/1995/ofr95415/pdf/ofr_95-415_c.pdf#page=15"
            hrefLang="en" target="_blank" rel="noopener noreferrer">
            {t('USGS: как строят геологический разрез (англ., PDF)', 'USGS: геологиялық қима қалай жасалады (ағылшынша, PDF)')}</a>
        </details>
      </div>
    </div>
  </section>
}

function Sensing({ lang, fresh, onExplore }: RoleProps) {
  const t = (ru: string, kk: string) => lang === 'ru' ? ru : kk
  const [view, setView, temporary] = useTabView<LakeView>('profession:space-sensing',
    {checked:[],channel:'green',point:4,include:false}, isLakeView, fresh)
  const {checked:selected,channel,point,include} = view
  const change = (next:Partial<LakeView>) => setView(previous=>({...previous,...next}))
  const comparison = bandComparison(channel,point)
  const survey = lakeReport(selected,include ? comparison : undefined)
  const finding = selected.length || include ? survey.finding : undefined
  const label = (value: string) => value === '?' ? t('облако','бұлт') :
    value === 'W' ? t('вода','су') : t('суша','құрлық')
  const symbol = (value: string) => value === '?' ? '?' : value === 'W' ? '≈' : '·'
  return <section className="va-source va-observe va-earth-role" data-earth-role="sensing" data-kk-review="kk_review_pending">
    <span className="va-kicker">{t('Учебные карты · одна клетка = 100 м²','Оқу карталары · бір торкөз = 100 м²')}</span>
    <h2>{t('Озеро стало больше?', 'Көл үлкейді ме?')}</h2>
    <div className="ve-trial">
      <div>
        <p>{t('Редактор карты ждёт ответ. Летом один участок сняли дважды. В июле часть берега закрыли облака. Выбери «?», чтобы свериться с записью с берега в тот же момент. Когда данных уже достаточно?',
          'Карта редакторы жауап күтіп отыр. Жазда бір жерді екі рет суретке түсірді. Шілдеде жағалаудың бір бөлігін бұлт жапты. Сол сәтте жағадан жасалған бақылауды көру үшін «?» белгісін таңда. Қай кезде дерек жеткілікті болады?')}</p>
        <div className="ve-maps">
          <figure>
            <figcaption>{t('Июнь','Маусым')} · {survey.reference} м²</figcaption>
            <div className="ve-map" aria-hidden="true">
              {Array.from(june, (value, i) => <span key={i} data-cell={value}>{symbol(value)}</span>)}
            </div>
          </figure>
          <figure>
            <figcaption>{t('Июль','Шілде')} · {survey.range} м²</figcaption>
            <div className="ve-map">
              {survey.cells.map(({masked,value},i) => masked ?
                <button key={i} data-cell={value} type="button" data-water-cell={i} aria-pressed={value !== '?'}
                  aria-label={t('Проверка с берега','Жағадан тексеру') + ' ' + (i + 1) + ': ' + label(value)}
                  onClick={() => change({checked:selected.includes(i) ? selected.filter(index => index !== i) : [...selected,i]})}>
                  {symbol(value)}
                </button> : <span key={i} data-cell={value} aria-hidden="true">{symbol(value)}</span>)}
            </div>
          </figure>
        </div>
        <p>{t('≈ вода · точка — суша · ? не видно. Нажми на клетку с рамкой ещё раз, чтобы убрать запись.',
          '≈ су · нүкте — құрлық · ? көрінбейді. Жазбаны алып тастау үшін жиекті торкөзді қайта бас.')}</p>
      </div>
      <div>
        <div className="ve-output" role="status" aria-atomic="true" data-water-result={survey.increase ? 'increase' : 'uncertain'}>
          <strong>{t('Июль','Шілде')}: {survey.range} м² · {t('ещё не видно','анықталмаған')}: {survey.remaining}</strong>
          <p>{survey.conclusion[lang]}</p>
        </div>
        <p data-role-limit="">{t('Нижняя граница учитывает только видимую и проверенную воду. Для верхней добавь все «?». Считаем, что каждая клетка целиком занята водой или сушей. По площади нельзя узнать глубину.',
          'Төменгі шекке тек көрінген және тексерілген су кіреді. Жоғарғы шек үшін барлық «?» торкөздерін қос. Әр торкөзді түгел су немесе түгел құрлық деп аламыз. Аудан арқылы тереңдікті біле алмаймыз.')}</p>
        {temporary&&<p role="alert">{t('При выходе эта проба может сброситься.', 'Беттен шыққанда таңдауың сақталмауы мүмкін.')}</p>}
        <button className="ve-check" type="button" data-water-reset="" disabled={!selected.length} onClick={()=>change({checked:[]})}>
          {t('Оставить только снимки','Тек суреттерді қалдыру')}
        </button>
        <PixelChannels lang={lang} view={view} change={change} comparison={comparison}/>
        <button className="va-topic" type="button" data-role-explore="action:space-sensing" data-atlas-link="action:space-sensing"
          onClick={()=>onExplore('action:space-sensing',finding)}>
          {t('Проверить освещение на глобусе','Глобустан жарықты тексеру')} →
        </button>
        <button className="va-topic" type="button" data-sensing-light=""
          onClick={()=>onExplore('concept:space-seasons',finding)}>
          {t('В каком сезоне больше времени на дневную съёмку?', 'Қай мезгілде күн жарығында түсіруге көбірек уақыт бар?')} →
        </button>
        <details>
          <summary>{t('Кому в Казахстане нужны такие карты?', 'Қазақстанда мұндай карталар кімге керек?')}</summary>
          <p>{t('При разливе реки Жарлы в Карагандинской области снимки KazEOSat-2 помогли увидеть, куда пошла вода. Аналитик сопоставляет даты, масштаб и границы на карте. Если участок закрыт облаком, его нельзя просто закрасить как сушу.',
            'Қарағанды облысында Жарлы өзені тасығанда KazEOSat-2 суреттері судың қай жаққа аққанын көруге көмектесті. Талдаушы түсірілген күндерді, масштаб пен картадағы шекараларды салыстырады. Бұлт жапқан аумақты құрлық деп бояй салуға болмайды.')}</p>
          <p>{t('География помогает совместить карты, математика — оценить площадь. Что легче объяснить другому человеку: одну цифру или диапазон с причиной неопределённости?',
            'География карталарды беттестіруге, математика ауданды бағалауға көмектеседі. Басқа адамға бір санды түсіндіру оңай ма, әлде аралықты және оның неге дәл емес екенін түсіндіру ме?')}</p>
          <a href="https://www.gov.kz/org/kazcosmos/press/news/details/25080?lang=ru" hrefLang="ru"
            target="_blank" rel="noopener noreferrer">
            {t('Аэрокосмический комитет РК: съёмка паводков', 'ҚР Аэроғарыш комитеті: тасқынды ғарыштан түсіру (орысша)')}</a>
          <a href="https://www.usgs.gov/landsat-missions/landsat-surface-reflectance-quality-assessment" hrefLang="en"
            target="_blank" rel="noopener noreferrer">
            {t('USGS: как отмечают помехи на снимках Landsat (англ.)', 'USGS: Landsat суреттеріндегі кедергілердің белгіленуі (ағылшынша)')}</a>
        </details>
      </div>
    </div>
  </section>
}

function PixelChannels({lang, view, change, comparison}: {
  lang: Language
  view: LakeView
  change: (next: Partial<LakeView>) => void
  comparison: ReturnType<typeof bandComparison>
}) {
  const t = (ru: string, kk: string) => lang === 'ru' ? ru : kk
  const channels = {
    green: t('Зелёный','Жасыл'),
    infrared: t('Ближний ИК','Жақын ИҚ'),
    difference: t('Разность','Айырма'),
  }
  const {channel,point,include} = view
  const difference = channel === 'difference'
  const {water,sample,target,values,caption} = comparison
  return <details className="ve-bands" data-water-bands="">
    <summary>{t('Как отличить воду от суши по числам?', 'Су мен құрлықты сандар арқылы қалай ажыратамыз?')}</summary>
    <p>{t('Тот же июльский снимок. Сравни точку А на воде с любой клеткой без облаков. Переключи канал.',
      'Шілдедегі сол сурет. Су бетіндегі А нүктесін бұлтсыз кез келген торкөзбен салыстыр. Арнаны ауыстыр.')}</p>
    <div className="ve-band-switch" role="group" aria-label={t('Канал снимка','Сурет арнасы')}>
      {bandViews.map(id=><button type="button" key={id} data-band-view={id} aria-pressed={channel===id}
        onClick={()=>change({channel:id})}>{channels[id]}</button>)}
    </div>
    <div className="ve-samples">
      <div className="ve-map" role="group" aria-label={t('Июль: выбери точку Б','Шілде: Б нүктесін таңда')}>
        {values.map((v,i)=>{
          if (v===null) return <span data-cell="?" key={i} aria-label={t('Облако','Бұлт')+' №'+(i+1)}>?</span>
          const fixed = i===waterIndex
          const prefix = fixed?'А':i===point?'Б':''
          const value = v > 0 && difference ? '+'+v : String(v)
          const unit = difference ? t(' процентных пунктов',' пайыздық тармақ') : ' %'
          const label = prefix+' №'+(i+1)+': '+value+unit
          const content = <>{prefix&&<b>{prefix}</b>}{value}</>
          return fixed ? <span key={i} data-band-anchor="" aria-label={label}>{content}</span> :
            <button key={i} type="button" data-band-cell={i} aria-label={label}
              aria-pressed={i===point} onClick={()=>change({point:i})}>{content}</button>
        })}
      </div>
      <div className="ve-band-reading" role="status" aria-atomic="true">
        <strong data-band-output="">{caption[lang]}</strong>
        <span>{target==='W'?
          t('Обе точки на воде. Даже у одной поверхности значения могут различаться. Попробуй Б на суше: слева от А.',
            'Екі нүкте де суда. Бір беттің өзінде мәндер әртүрлі болуы мүмкін. Б нүктесін А-ның сол жағындағы құрлықтан таңдап көр.'):
          water===sample?
            t('Одинаковые числа, а поверхности разные. Отличишь их в ближнем инфракрасном канале?',
              'Сандары бірдей, ал беттері әртүрлі. Оларды жақын инфрақызыл арнада ажырата аласың ба?'):
            t('Здесь значения разные. Вода сильно поглощает ближний инфракрасный свет. По одной паре нельзя провести границу всего озера.',
              'Мұнда мәндер әртүрлі. Су жақын инфрақызыл сәулені көп жұтады. Бір жұпқа қарап бүкіл көлдің шекарасын сыза алмаймыз.')}</span>
      </div>
    </div>
    <small>{difference?
      t('Для каждой клетки вычти из доли отражённого зелёного света долю ближнего ИК. В А: 8 % − 2 % = 6 процентных пунктов.',
        'Әр торкөзде шағылған жасыл жарықтың үлесінен жақын ИҚ сәуленің үлесін азайт. А нүктесінде: 8 % − 2 % = 6 пайыздық тармақ.'):
      t('Учебные числа: сколько процентов света отражается. В «?» облако скрыло поверхность. Запись с берега не заменяет снимок.',
        'Оқу мысалы: жарықтың қанша пайызы шағылады? «?» түрінде белгіленген жерді бұлт жауып тұр. Жағадан алынған дерек суретті алмастырмайды.')}</small>
    <label className="ve-include">
      <input type="checkbox" data-band-include="" checked={include} onChange={e=>change({include:e.currentTarget.checked})}/>
      {t('Взять сравнение с собой на глобус','Салыстыруды глобусқа бірге алып өту')}
    </label>
    <details>
      <summary>{t('Где здесь матрицы и векторы?', 'Мұнда матрица мен вектор қайда?')}</summary>
      <p>{t('У каждого канала своя таблица из трёх строк и четырёх столбцов. Это матрица. Два значения в одном месте образуют вектор. Для разности умножь первое на 1, второе на −1 и сложи. Под облаком вектора нет.',
        'Әр арнада үш жол мен төрт бағаннан тұратын кесте бар. Бұл — матрица. Бір нүктедегі екі мән вектор құрайды. Айырманы табу үшін біріншісін 1-ге, екіншісін −1-ге көбейтіп, нәтижелерді қос. Бұлт астындағы нүктеге вектор берілмеген.')}</p>
      <a href="https://science.nasa.gov/earth/earth-observatory/remote-sensing/" hrefLang="en" target="_blank" rel="noopener noreferrer">
        {t('NASA: как спутник видит разные поверхности (англ.)', 'NASA: жер серігі әртүрлі беттерді қалай көреді (ағылшынша)')}</a>
    </details>
  </details>
}
