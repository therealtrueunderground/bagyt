/** A shift: three minutes of somebody's real working day. Something has already gone wrong, the clock runs, and the decision is yours. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { Bars } from './bars'
import { dayNumber } from './engineering-model.mjs'
import { ShiftBoard, feelings, store } from './shift-board'
import { hm, rows, w, type Both, type Lang, type ShiftRow } from './shift-list'
import { isShift, shiftIds, type Feel, type ShiftId, type ShiftRecord } from './shift-model'
import './shift.css'

export type { Lang } from './shift-list'
export type Report = { intime: boolean; stamp?: string | undefined; title: string; story: string; facts: { what: string; much: string }[]; trick: string }
export type WorkProps = { lang: Lang; round: number; left: number; spend: (minutes: number) => void; onEnd: (report: Report) => void }

/** `who` does this for a living. */
type Shift = ShiftRow & { brief: Both; duty: Both; who: Both; work: ComponentType<WorkProps> }
export const shifts: Record<ShiftId, Shift> = {
  line: {
    ...rows.line,
    brief: w('В 14:50 уходит машина с заказами. Линия сортировки подвела именно сейчас. Найди, что сломалось, и почини.', '14:50-де тапсырыс тиелген көлік кетеді. Сұрыптау желісі дәл қазір істен шықты. Не бұзылғанын тауып, жөнде.'),
    duty: w('Каждый замер занимает 3 минуты, каждый ремонт 6 минут.', 'Әр өлшеу 3 минут, әр жөндеу 6 минут алады.'),
    who: w('Так работают наладчики и техники-мехатроники: на складах, на заводах, в аэропортах.', 'Баптаушылар мен техник-мехатрониктер қоймада, зауытта, әуежайда дәл осылай жұмыс істейді.'),
    work: lazy(() => import('./shift-line').then(m => ({ default: m.LineShift }))),
  },
  moon: {
    ...rows.moon,
    brief: w('Корабль падает к Луне. Выбери высоту, на которой включится двигатель. Рано: кончится топливо. Поздно: не успеем затормозить.', 'Кеме Айға құлап барады. Қозғалтқыш қосылатын биіктікті таңда. Ерте болса, отын таусылады. Кеш болса, тежеп үлгермейміз.'),
    duty: w('Репетиция на симуляторе занимает минуту. Посадка настоящая и одна.', 'Симулятордағы дайындық бір минут алады. Нағыз қону біреу-ақ.'),
    who: w('Так готовят посадки инженеры-баллистики: сотни раз на компьютере и один раз по-настоящему.', 'Баллистик инженерлер қонуды осылай дайындайды: компьютерде жүздеген рет, шын мәнінде бір-ақ рет.'),
    work: lazy(() => import('./shift-moon').then(m => ({ default: m.MoonShift }))),
  },
  apples: {
    ...rows.apples,
    brief: w('Камера с ИИ отправляет спелые яблоки в отход, а зелёные в магазин. В 10:10 погрузка. Выясни, чему её научили неправильно.', 'ЖИ камерасы піскен алманы қалдыққа, көгін дүкенге жіберіп жатыр. 10:10-да тиеу басталады. Оған нені қате үйреткенін анықта.'),
    duty: w('Проверка одной фотографии: 2 минуты. Новые снимки: 6 минут. Обучение: 4 минуты.', 'Бір фотоны тексеру: 2 минут. Жаңа суреттер: 6 минут. Оқыту: 4 минут.'),
    who: w('Так работают инженеры данных: чаще чинят не саму модель, а примеры, на которых она училась.', 'Деректер инженерлері осылай жұмыс істейді: көбіне модельді емес, ол үйренген мысалдарды түзейді.'),
    work: lazy(() => import('./shift-apples').then(m => ({ default: m.ApplesShift }))),
  },
  news: {
    ...rows.news,
    brief: w('Заметка о Чарыне уходит на сайт в 19:00. Автор торопился. Проверь четыре утверждения по документам и реши, что печатать.', 'Шарын туралы мақала 19:00-де сайтқа шығады. Автор асыққан. Төрт тұжырымды құжаттармен тексеріп, нені басатынымызды шеш.'),
    duty: w('Чтение одного документа занимает 2 минуты.', 'Бір құжатты оқу 2 минут алады.'),
    who: w('Так работают фактчекеры и редакторы: ищут первый источник, а не самый громкий пересказ.', 'Фактчекерлер мен редакторлар осылай жұмыс істейді: ең шулы сөзді емес, алғашқы дереккөзді іздейді.'),
    work: lazy(() => import('./shift-news').then(m => ({ default: m.NewsShift }))),
  },
  robot: {
    ...rows.robot,
    brief: w('Ночью камеру над столом повернули. Робот видит детали, но тянется не туда. Объясни ему, куда теперь смотрят стрелки камеры.', 'Түнде үстел үстіндегі камераны бұрып қойған. Робот бөлшектерді көреді, бірақ басқа жаққа созылады. Камера жебелері енді қайда қарайтынын оған түсіндір.'),
    duty: w('Каждая проба занимает 3 минуты.', 'Әр сынақ 3 минут алады.'),
    who: w('Так настраивают роботов на заводах: связывают картинку камеры с настоящим столом. Для этого и нужны матрицы.', 'Зауытта роботтарды осылай баптайды: камера суретін нақты үстелмен байланыстырады. Матрица дәл осыған керек.'),
    work: lazy(() => import('./shift-robot').then(m => ({ default: m.RobotShift }))),
  },
}


function Clock({ shift, left, lang }: { shift: Shift; left: number; lang: Lang }) {
  const late = left < 0, now = shift.from + shift.minutes - left
  return <div className="sh-clock" data-late={late || undefined} data-left={left}>
    <b key={left} aria-label={lang === 'kk' ? `Қазір ${hm(now)}` : `Сейчас ${hm(now)}`}>{hm(now)}</b>
    <span className="sh-ticks" aria-hidden="true">{Array.from({ length: shift.minutes }, (_, i) => <i key={i} data-gone={i < shift.minutes - left || undefined}/>)}</span>
    <span>{late ? lang === 'kk' ? `${-left} мин кешіктік` : `опоздали на ${-left} мин` : lang === 'kk' ? `${left} мин қалды` : `осталось ${left} мин`}</span>
  </div>
}

function After({ id, lang, report, left, onAgain }: { id: ShiftId; lang: Lang; report: Report; left: number; onAgain: () => void }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, shift = shifts[id], kept = store().read()[id]
  const [feel, setFeel] = useState<Feel | undefined>(undefined), [note, setNote] = useState(kept?.note ?? ''), [saved, setSaved] = useState<boolean | null>(null)
  const heading = useRef<HTMLHeadingElement>(null), records = store().read(), next = shiftIds.find(other => other !== id && !records[other]) ?? shiftIds[(shiftIds.indexOf(id) + 1) % shiftIds.length]!
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.closest('.sh')?.scrollIntoView({ block: 'start' }) }, [])
  return <div className="sh-after" data-shift-after={report.intime ? 'intime' : 'late'}>
    <article className="sh-order">
      <p className="sh-stamp" data-ok={report.intime || undefined}><b>{report.stamp ?? (report.intime ? t('Принято', 'Қабылданды') : t('С опозданием', 'Кешігіп'))}</b><span>{hm(shift.from + shift.minutes - left)}</span></p>
      <h1 ref={heading} tabIndex={-1}>{report.title}</h1><p>{report.story}</p>
      <dl>{report.facts.map(fact => <div key={fact.what}><dt>{fact.what}</dt><dd>{fact.much}</dd></div>)}</dl>
    </article>
    <section className="sh-trick"><Bars pose={report.intime ? 'joy' : 'think'} size={132}/><div><h2>{t('Как делают профи', 'Маман қалай істейді')}</h2><p>{report.trick}</p><p className="sh-who">{shift.who[lang]}</p></div></section>
    <section className="sh-feel" aria-labelledby="sh-feel"><h2 id="sh-feel">{t('Ну как, твоё?', 'Қалай, саған келе ме?')}</h2>
      <div role="group" aria-labelledby="sh-feel">{(['more', 'fine', 'no'] as const).map(value => <button key={value} type="button" data-feel={value} aria-pressed={feel === value} onClick={() => { setFeel(value); setSaved(store().save(id, { feel: value })) }}>{feelings[value][lang]}</button>)}</div>
      {feel && <p role="status">{saved === false ? t('Браузер не дал сохранить ответ.', 'Браузер жауапты сақтауға рұқсат бермеді.') : feel === 'no' ? t('Это тоже ответ. Теперь ты знаешь это не из теста.', 'Бұл да жауап. Енді мұны тесттен емес, өз тәжірибеңнен білесің.') : feel === 'more' ? t('Записали. Ниже видно, куда с этим идти.', 'Жазып қойдық. Қайда баруға болатыны төменде.') : t('Записали. Попробуй другую смену и сравни.', 'Жазып қойдық. Басқа ауысымды байқап, салыстыр.')}</p>}
      <label htmlFor="sh-note">{t('Напиши сменщику одной фразой, что случилось и что ты сделал', 'Келесі ауысымға бір сөйлеммен жаз: не болды, сен не істедің')}</label>
      <textarea id="sh-note" rows={2} maxLength={600} value={note} onChange={e => setNote(e.currentTarget.value)} onBlur={() => { if (note.trim() !== (kept?.note ?? '')) setSaved(store().save(id, { note: note.trim() })) }}/></section>
    <section className="sh-next" aria-labelledby="sh-next"><h2 id="sh-next">{t('Куда с этим идти', 'Осымен қайда баруға болады')}</h2>
      <ul>{shift.next.map(item => { const inside = item.href.startsWith('#'); return <li key={item.name.ru}><a href={item.href} {...(!inside && { target: '_blank', rel: 'noreferrer' })}><strong>{item.name[lang]}</strong><span>{item.note[lang]}</span><i aria-hidden="true">{inside ? '→' : '↗'}</i></a></li> })}</ul></section>
    <nav className="sh-go"><a className="sh-main" href={'#shift/' + next} data-shift-next>{t('Следующая смена', 'Келесі ауысым')}: {shifts[next].role[lang]}</a>
      <button type="button" onClick={onAgain} data-shift-again>{id === 'line' ? t('Ещё раз, с другой поломкой', 'Тағы бір рет, басқа ақаумен') : t('Пройти ещё раз', 'Қайта өту')}</button><a href="#shift">{t('Все смены', 'Барлық ауысым')}</a></nav>
  </div>
}

function OneShift({ id, lang }: { id: ShiftId; lang: Lang }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, shift = shifts[id], Work = shift.work
  const [round, setRound] = useState(() => store().read()[id]?.times ?? 0), [stage, setStage] = useState<'brief' | 'work' | 'after'>('brief')
  const [left, setLeft] = useState(shift.minutes), [report, setReport] = useState<Report | null>(null)
  function end(result: Report) {
    store().save(id, { day: dayNumber(), intime: result.intime, left, times: round + 1 }); setReport(result); setStage('after')
  }
  const latest = useRef(end); latest.current = end
  return <main className="sh" id="shift-main" data-shift-page={id} data-stage={stage} lang={lang}>
    <header className="sh-head"><a href="#shift">{t('Смены', 'Ауысымдар')}</a><p><b>{shift.role[lang]}</b> <span>{shift.place[lang]}</span></p><Clock shift={shift} left={left} lang={lang}/></header>
    {stage === 'brief' ? <div className="sh-brief"><Bars pose={shift.pose} size={220}/><div><h1>{shift.news[lang]}</h1><p>{shift.brief[lang]}</p><p className="sh-duty">{shift.duty[lang]}</p>
      <button type="button" className="sh-main" data-shift-start onClick={() => setStage('work')}>{t('Заступить на смену', 'Ауысымға кірісу')}</button></div></div>
      : stage === 'work' ? <Suspense fallback={<p className="sh-wait" role="status">{t('Открываю рабочее место…', 'Жұмыс орны ашылып жатыр…')}</p>}><Work key={round} lang={lang} round={round} left={left} spend={minutes => setLeft(now => now - minutes)} onEnd={result => latest.current(result)}/></Suspense>
        : report && <After id={id} lang={lang} report={report} left={left} onAgain={() => { setRound(round + 1); setLeft(shift.minutes); setReport(null); setStage('work') }}/>}
  </main>
}

/** What a person has tried and what they said about it: something to show at home or to a school adviser. */
function Diary({ lang }: { lang: Lang }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, records = useMemo(() => store().read(), []), tried = shiftIds.flatMap(id => records[id] ? [[id, records[id]] as const] : [])
  const date = (row: ShiftRecord) => new Date(row.day * 86400000).toLocaleDateString(lang === 'kk' ? 'kk-KZ' : 'ru-KZ', { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const liked = tried.filter(([, row]) => row.feel === 'more').map(([id]) => shifts[id].role[lang].toLowerCase()), not = tried.filter(([, row]) => row.feel === 'no').map(([id]) => shifts[id].role[lang].toLowerCase())
  return <main className="sh sh-diary" lang={lang} data-shift-diary><header className="sh-head"><a href="#shift">{t('Смены', 'Ауысымдар')}</a></header>
    <h1>{t('Дневник проб', 'Сынақ күнделігі')}</h1>
    {!tried.length ? <p>{t('Здесь появятся смены, которые ты попробуешь.', 'Байқап көрген ауысымдарың осында шығады.')} <a href="#shift">{t('Выбрать первую', 'Біріншісін таңдау')}</a></p> : <>
      <p className="sh-sum">{liked.length ? t(`Хочется ещё: ${liked.join(', ')}.`, `Тағы істегім келеді: ${liked.join(', ')}.`) : t('Пока ничего не зацепило. Попробуй ещё одну смену.', 'Әзірге ештеңе қызықтырмады. Тағы бір ауысымды байқап көр.')} {not.length > 0 && t(`Не моё: ${not.join(', ')}.`, `Маған емес: ${not.join(', ')}.`)}</p>
      <ul>{tried.map(([id, row]) => <li key={id}><div><b>{shifts[id].role[lang]}</b><span>{date(row)}</span></div><p>{row.intime ? t('Справился вовремя', 'Уақытында үлгерді') : t('Закончил с опозданием', 'Кешігіп аяқтады')}{row.feel && <>. {feelings[row.feel][lang]}</>}.</p>{row.note && <blockquote>{row.note}</blockquote>}<a href={'#shift/' + id}>{t('Открыть смену', 'Ауысымды ашу')}</a></li>)}</ul>
      <button type="button" className="sh-main" onClick={() => window.print()}>{t('Распечатать для родителей', 'Ата-анаға басып шығару')}</button>
      <p className="sh-small">{t('Дневник хранится только в этом браузере. Это твои пробы и твои слова, а не оценка способностей.', 'Күнделік тек осы браузерде сақталады. Бұл сенің сынақтарың мен өз сөзің, қабілетіңе қойылған баға емес.')}</p></>}
  </main>
}

export function ShiftView({ lang, route }: { lang: Lang; route: string }) {
  const id = route.split('/')[1]
  useEffect(() => { window.scrollTo(0, 0) }, [route])
  if (id === 'diary') return <Diary lang={lang}/>
  return isShift(id) ? <OneShift key={id} id={id} lang={lang}/> : <ShiftBoard lang={lang} page/>
}
