import { useState } from 'react'
import type { Language, ReadingMode } from './model'
import { fieldBrief } from './discovery'
import { ReadingChoices } from './v1-source-comparison'
import { charynReport, isCharynRecord, questions, questionIds, sources, sourceIds, startHistory } from './v1-charyn'
import { useTabView } from './use-tab-view'
import type { CharynRecord, CharynRole } from './v1-charyn'
import canyon from '../../../ui/media/charyn.jpg'
import './v1-charyn.css'

export type HistoryHandoff = {
  record: CharynRecord
  stops: ReturnType<typeof charynReport>['stops']
}

type Props = {
  lang: Language
  mode: ReadingMode
  initial: CharynRole
  fresh?: boolean
  onCreate?: (report: HistoryHandoff) => void
  replay?: {record: CharynRecord; back: () => void}
}

// kk_review_pending. The source package is available offline, including the image.
// Links are deliberate external visits, never fetched as part of the activity.
export function CharynHistory({lang,mode,initial,fresh,onCreate,replay}: Props) {
  const t = (ru: string, kk: string) => lang === 'ru' ? ru : kk
  const [record, setRecord, temporary] = useTabView(replay ? undefined : 'phenomenon:evidence-charyn',
    replay?.record ?? startHistory(initial), isCharynRecord, fresh)
  const {role,question,documents,kept} = record
  const report = charynReport(record,lang)
  const guide = fieldBrief(lang,'guide')!
  const other = lang === 'ru' ? 'kk' : 'ru'
  const [missing, setMissing] = useState(false)
  const alt = t('Дорога петляет между высокими скалами. Светлые выступы слева похожи на башни.',
    'Жол биік жартастар арасымен ирелеңдеп өтеді. Сол жақтағы ашық түсті шығыңқы тастар мұнараларға ұқсайды.')
  const archivist = role === 'historian'
  return <section className="va-reading vc-history" data-charyn-history="" data-reading-depth={mode}
    data-kk-review="kk_review_pending" aria-label={guide.title}>
    {temporary && <p role="alert">{t('При выходе с этой страницы выбор источников может сброситься.',
      'Бұл беттен шыққанда таңдалған дереккөздер сақталмауы мүмкін.')}</p>}
    {replay && <div className="vc-back" data-charyn-replay="">
      <button type="button" onClick={replay.back}>← {t('Вернуться в аудиогид','Аудиогидке оралу')}</button>
      <p>{t('Это источники из проекта. Новые варианты не заменят сохранённый текст.',
        'Бұл жобадан алынған дереккөздер. Жаңа нұсқалар сақталған мәтінді өзгертпейді.')}</p>
    </div>}
    <div className="vc-work">
      <div className="vc-object">
        <figure>
          {missing ? <p>{alt}</p> :
            <img src={canyon} width={1280} height={960} alt={alt} onError={()=>setMissing(true)}/>}
          <figcaption>{guide.title} · kalpaktravel · <a href={guide.licenseUrl} target="_blank" rel="noopener noreferrer">CC BY 2.0</a>
            {' · '}{t('уменьшенная копия','кішірейтілген көшірме')}</figcaption>
        </figure>
        <div className="vc-prompt">
          {mode === 'guided' ? t('Что видно на фото? О чём расскажет только документ?',
            'Суреттен нені көресің? Нені тек құжаттан білуге болады?') :
           mode === 'compare' ? t('Сопоставь два источника. Они спорят о дате или рассказывают о разных событиях?',
             'Екі дереккөзді салыстыр. Жылдары қабыспай ма, әлде екі бөлек оқиға туралы ма?') :
             t('Редактор просит проверить фразу «Парк впервые принял гостей в 2004 году». Каких сведений недостаёт, даже если изучить все три записи?',
               'Редактор «Парк алғашқы қонақтарын 2004 жылы қабылдады» деген сөйлемді тексеруді сұрайды. Үш жазбаны да оқысаң, қандай дерек жетіспейді?')}
        </div>
      </div>
      <div className="vc-desk">
        <div className="vr-authors" role="group" aria-label={t('Выбери роль','Рөлді таңда')}>
          <button type="button" data-charyn-role="historian" aria-pressed={archivist}
            onClick={()=>setRecord({...record,role:'historian'})}>{t('Историк','Тарихшы')}</button>
          <button type="button" data-charyn-role="curator" aria-pressed={!archivist}
            onClick={()=>setRecord({...record,role:'curator'})}>{t('Куратор','Куратор')}</button>
        </div>
        {archivist ? <>
          <h2>{t('Какой год ищем?', 'Қай жылды іздейміз?')}</h2>
          <div className="vc-questions" role="group" aria-label={t('Вопрос к источникам','Дереккөздерге қойылатын сұрақ')}>
            {questionIds.map(id=><button key={id} type="button" data-charyn-question={id} aria-pressed={question===id}
              onClick={()=>setRecord({...record,question:id})}>{questions[id][lang]}</button>)}
          </div>
          <h3>{t('Выбери записи для проверки','Тексеру үшін жазбаларды таңда')}</h3>
          <div className="vc-records">
            {sourceIds.map(id => <div key={id}>
              <button type="button" aria-pressed={documents[id]} data-charyn-source={id}
                onClick={()=>setRecord({...record,documents:{...documents,[id]:!documents[id]}})}>
                <strong>{sources[id].year}</strong>
                <span>{sources[id].name[lang]}</span>
                <span aria-hidden="true">{documents[id] ? '✓' : '+'}</span>
              </button>
              {documents[id] && <p data-charyn-record={id}>{sources[id].fact[lang]}</p>}
            </div>)}
          </div>
          <div className="vr-caption" role="status" aria-atomic="true" data-charyn-verdict={report.witness?'supported':'unsupported'}>
            <span>{report.witness ? t('На что можно сослаться','Сүйенуге болатын дерек') : t('Вопрос открыт','Сұрақ әлі ашық')}</span>
            <p>{report.witness ? sources[report.witness].name[lang] + ' · ' + sources[report.witness].year : report.evidence[lang]}</p>
            {report.limitation && <p>{report.limitation[lang]}</p>}
          </div>
          {report.alternatives.length>0 && <div className="vc-reframe">
            <strong>{t('Другая дата не обязательно ошибка.', 'Басқа жыл көрсетілсе, бұл міндетті түрде қате емес.')}</strong>
            <small>{t('Измени вопрос, не меняя источники. Какую фразу можно оставить в гиде?',
              'Дереккөздерді сақтап, сұрақты өзгерт. Гидке қай сөйлемді енгізуге болады?')}</small>
            {report.alternatives.map(({year,answers})=><button type="button" key={answers}
              data-charyn-reframe={answers} onClick={event=>{
                event.currentTarget.closest('.vc-desk')?.querySelector<HTMLButtonElement>('[data-charyn-question="'+answers+'"]')?.focus()
                setRecord({...record,question:answers})
              }}>
              <strong>{year}</strong> {questions[answers][lang]}
            </button>)}
          </div>}
        </> : <>
          <h2>{t('Подпись для посетителя','Келушіге арналған жазу')}</h2>
          <p>{t('Скалы видны на фото. «Башни» — сравнение, а не свидетельство того, что здесь стоял замок.',
            'Суретте жартастар көрінеді. «Мұнара» деген теңеу осы жерде қамал болғанын дәлелдемейді.')}</p>
          <ReadingChoices kept={kept} change={next=>setRecord({...record,kept:next})}
            legend={t('Что оставить под снимком?', 'Сурет астында нені қалдырасың?')}
            options={{context:t('Название места','Жер атауы'), image:t('Сравнение с башнями','Мұнараға теңеу')}}
            hint={t('Это редакторская подпись, не цитата фотографа.','Бұл фотографтың сөзі емес, редактордың жазуы.')}/>
          <div className="vr-caption" role="status" aria-atomic="true">
            <span>{t('Подпись · русский','Сурет астындағы жазу · қазақша')}</span>
            <p data-reading-caption="">{report.caption[lang]}</p>
            {mode !== 'guided' && <>
              <span>{t('Сравни · қазақша','Салыстыр · русский')}</span>
              <p lang={other} data-charyn-companion="">{report.caption[other]}</p>
            </>}
          </div>
          {mode==='studio' && <p>{t('Условие выставки: до 70 знаков на каждой этикетке. Что сократишь, чтобы сохранить смысл?',
            'Көрме шарты: әр жазу 70 таңбадан аспасын. Мағынасын сақтау үшін қай тұсын қысқартасың?')}
            <strong data-charyn-count=""> RU {report.caption.ru.length}/70 · KK {report.caption.kk.length}/70</strong>
          </p>}
          <p>{t('Подумай, что услышит гость без фотографии. Попробуй прочитать обе версии вслух.',
            'Суретті көрмеген қонақ не еститінін ойла. Екі нұсқаны да дауыстап оқып көр.')}</p>
        </>}
        <button className="vc-start" type="button" data-charyn-guide="" disabled={!onCreate}
          onClick={()=>onCreate?.({record,stops:report.stops})}>
          {t('Открыть справку и подпись в новом аудиогиде','Анықтама мен жазуды жаңа аудиогидте ашу')} →
        </button>
        <small>{t('Две остановки можно переписать своими словами. Открытый вопрос останется вопросом.',
          'Екі аялдаманың мәтінін өз сөзіңмен өзгерте аласың. Жауабы табылмаған сұрақ сол күйінде қалады.')}</small>
      </div>
    </div>
    <details className="vc-references">
      <summary>{t('Откуда взялись даты и фотография?', 'Жылдар мен фотосурет қайдан алынды?')}</summary>
      <p>{t('Здесь краткий пересказ материалов, а не слова их авторов. Метаданные могут изменяться. Ссылка на копию снимка не даёт второго независимого свидетельства.',
        'Мұнда авторлардың сөздері емес, деректердің қысқаша мазмұны берілген. Метадеректер өзгеруі мүмкін. Сурет көшірмесіне сілтеме екінші тәуелсіз дәлел бола алмайды.')}</p>
      <a href={'https://adilet.zan.kz/'+(lang==='ru'?'rus':'kaz')+'/docs/P040000213_'} target="_blank" rel="noopener noreferrer">
        {t('Әділет · постановление Правительства РК № 213, пункт 1', 'Әділет · ҚР Үкіметінің № 213 қаулысы, 1-тармақ')}</a>
      <a href="https://www.unesco.org/en/mab/charyn" hrefLang="en" target="_blank" rel="noopener noreferrer">
        {t('ЮНЕСКО · Charyn, год номинации (англ.)', 'ЮНЕСКО · Charyn, ұсынылған жыл (ағылшынша)')}</a>
      <a href={'https://www.gov.kz/memleket/entities/ecogeo/press/news/details/466229'+(lang==='ru'?'?lang=ru':'')}
        target="_blank" rel="noopener noreferrer">
        {t('Минэкологии Казахстана · включение в сеть резерватов', 'ҚР Экология министрлігі · резерваттар желісіне ену')}</a>
      <a href={guide.attributionUrl} target="_blank" rel="noopener noreferrer">
        Kazakhstan, Charyn Canyon · {guide.credit} Wikimedia Commons · {t('публикация и история файла','жарияланған күні мен файл тарихы')}</a>
      <a href="https://muragat-bko.gov.kz/ru/metodologiya/metodicheskie-rekomendatsii/metodicheskie-rekomendacii-po-organizacii-i-provedeniyu-vystavok-v-gosudarstvennom-arhive-zapadno-kazahstanskoj-oblasti"
        hrefLang="ru" target="_blank" rel="noopener noreferrer">
        {t('Госархив Западно-Казахстанской области · как отбирают материалы для выставок',
          'Батыс Қазақстан облысының мемлекеттік архиві · көрмеге материал таңдау (орысша)')}</a>
    </details>
  </section>
}
