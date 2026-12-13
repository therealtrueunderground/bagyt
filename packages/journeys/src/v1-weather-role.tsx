import { useTabView } from './use-tab-view'
import type { RoleProps } from './v1-earth-observations'
import './v1-weather-role.css'

// Invented, same-day pressures at station height. Not reduced to sea level.
const sites = {
  valley: { ru:'Долина', kk:'Аңғар', metres:500, 9:955, 12:952 },
  ridge: { ru:'Перевал', kk:'Асу', metres:1500, 9:840, 12:841 },
}
type Site = keyof typeof sites
type Shift = {before:Site; after:Site; chosen:boolean}
function isShift(value: unknown): value is Shift {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3) return false
  const v = value as Shift
  const valid = (site: unknown) => site === 'valley' || site === 'ridge'
  return valid(v.before) && valid(v.after) && typeof v.chosen === 'boolean' &&
    (v.chosen || (v.before === 'valley' && v.after === 'ridge'))
}

export function WeatherRole({lang,fresh,onExplore}: RoleProps) {
  const t = (ru:string, kk:string) => lang === 'ru' ? ru : kk
  const [{before,after,chosen}, setShift, temporary] = useTabView<Shift>('profession:space-weather',
    {before:'valley',after:'ridge',chosen:false}, isShift, fresh)
  const delta = sites[after][12] - sites[before][9]
  const mixed = before !== after
  const change = (delta < 0 ? '−' : '+') + Math.abs(delta) + ' гПа'
  const finding = !chosen ? undefined : {
    ru: 'Учебная смена. 09:00 ' + sites[before].ru + ': ' + sites[before][9] + ' гПа, 12:00 ' + sites[after].ru + ': ' + sites[after][12] + ' гПа. ' +
      (mixed ? 'Разные станции. Это не изменение давления в одной точке.' : 'Изменение: ' + change + '. Этого недостаточно для прогноза осадков.'),
    kk: 'Оқу ауысымы. 09:00 ' + sites[before].kk + ': ' + sites[before][9] + ' гПа, 12:00 ' + sites[after].kk + ': ' + sites[after][12] + ' гПа. ' +
      (mixed ? 'Екі бөлек станция. Бұл бір жердегі қысымның өзгерісі емес.' : 'Өзгеріс: ' + change + '. Жауын-шашынды болжауға бұл жеткіліксіз.')
  }
  const host = 'https://www.kazhydromet.kz/' + (lang === 'ru' ? 'ru/' : '')

  return <section className="va-source va-observe va-weather" data-weather-role="" data-earth-role="weather" data-kk-review="kk_review_pending">
    <span className="va-kicker">{t('Учебные данные · не прогноз','Оқу мысалы · болжам емес')}</span>
    <h2>{t('Давление упало за три часа?', 'Үш сағатта қысым төмендеді ме?')}</h2>
    <p>{t('В журнале две станции. Давление указано на высоте каждой станции, не на уровне моря. Выбери по записи на каждый час: что скажешь следующей смене?',
      'Журналда екі станцияның деректері бар. Қысым теңіз деңгейінде емес, әр станцияның өз биіктігінде көрсетілген. Әр уақытқа бір жазба таңда: келесі ауысымға не айтасың?')}</p>
    <div className="vw-shift">
      {([9,12] as const).map(hour => <fieldset key={hour}>
        <legend>{hour===9?'09:00':'12:00'}</legend>
        {(['valley','ridge'] as const).map(site => <button type="button" key={site}
          data-weather-hour={hour} data-weather-station={site}
          aria-pressed={(hour===9?before:after)===site}
          onClick={()=>setShift({chosen:true, before:hour===9?site:before, after:hour===12?site:after})}>
          <span>{sites[site][lang]} · {sites[site].metres} м</span>
          <strong>{sites[site][hour]} гПа</strong>
        </button>)}
      </fieldset>)}
    </div>
    <div className="vw-note" role="status" aria-atomic="true" data-weather-result={mixed?'mixed':before}>
      <strong>{change} · {mixed?t('разные станции','екі бөлек станция'):sites[before][lang]}</strong>
      <p data-role-limit="">{mixed
        ? t('Изменились и время, и высота. На перевале воздух обычно давит слабее. Как убрать из сравнения разницу высот?',
            'Уақыт та, биіктік те өзгерді. Асуда ауа қысымы әдетте төменірек. Биіктік айырмасы әсер етпеуі үшін нені салыстырар едің?')
        : t('Теперь место одно. Запиши разность показаний барометра: в 12:00 минус в 09:00. Узнаем ли мы по этому числу, пойдёт ли дождь? Нет. Проверь и вторую станцию.',
            'Енді орын бірдей. Барометрдің сағат 12:00-дегі көрсеткішінен 09:00-дегі мәнін шегер. Жаңбыр жауа ма? Оны бір саннан біле алмаймыз. Екінші станцияны да тексер.')}</p>
    </div>
    {temporary&&<p role="alert">{t('При выходе эта проба может сброситься.', 'Беттен шыққанда таңдауың сақталмауы мүмкін.')}</p>}
    <button className="va-topic" type="button" data-weather-explore="" data-role-explore="action:space-weather" data-atlas-link="action:space-weather"
      onClick={()=>onExplore('action:space-weather',finding)}>
      {t('Проверить, как высота влияет на давление','Биіктік қысымға қалай әсер ететінін тексеру')} →
    </button>
    <details>
      <summary>{t('Как устроена смена в Казахстане','Қазақстандағы метеостанцияда ауысым қалай өтеді?')}</summary>
      <p>{t('На станции Акколь наблюдения идут и ночью. Техник-метеоролог следит за приборами, различает формы облаков и передаёт данные. Сложность в том, чтобы повторять измерения точно по расписанию, даже когда ничего необычного не происходит.',
        'Ақкөл станциясында түнде де бақылау жүргізіледі. Метеоролог-техник аспаптарды қадағалап, бұлт пішіндерін ажыратады және деректерді жібереді. Еш өзгеріс байқалмаса да, өлшеуді дәл уақытында қайталап отыру керек.')}</p>
      <p>{t('Физика объясняет, почему показания зависят от высоты. Математика помогает заметить, где давление растёт, а где падает. Синоптик сопоставляет наблюдения с картами, снимками со спутника и расчётами моделей, чтобы составить прогноз.',
        'Физика қысымның биіктікке неге тәуелді екенін түсіндіреді. Математика қай жерде қысым өсіп, қай жерде төмендегенін анықтауға көмектеседі. Синоптик бақылауларды карталармен, жерсерік суреттерімен және модель есептерімен салыстырып, болжам жасайды.')}</p>
      <p>{t('Что тебе ближе: наблюдать в срок или объяснять, почему разные источники не совпали?',
        'Саған қайсысы қызығырақ: белгіленген уақытта бақылау ма, әлде деректер неге сәйкес келмегенін түсіндіру ме?')}</p>
      <a href={host+'meteologiya/o-meteorologii'} target="_blank" rel="noopener noreferrer">
        {t('Казгидромет: что измеряют станции','Қазгидромет: станциялар нені өлшейді?')}</a>
      <a href={host+'weather/o-gidrometcentre'} target="_blank" rel="noopener noreferrer">
        {t('Казгидромет: работа синоптика','Қазгидромет: синоптиктің жұмысы')}</a>
      <a href="https://www.kazhydromet.kz/ru/post/2452" hrefLang="ru" target="_blank" rel="noopener noreferrer">
        {t('Рассказ со станции Акколь','Ақкөл станциясынан сұхбат (орысша)')}</a>
    </details>
  </section>
}
