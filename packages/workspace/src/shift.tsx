/** A shift: three minutes of somebody's real working day. Something has already gone wrong, the clock runs, and the decision is yours. */
import { dayName } from './day-name'
import { CityLit, CityMap } from './kz-map'
import { ParentCard } from './shift-card'
import { cityOf } from './kz-map-model'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { Bars } from './bars'
import { dayNumber } from './engineering-model.mjs'
import { ShiftBoard, feelings, store } from './shift-board'
import { lessons, type LessonKey } from './shift-lessons'
import { hm, rows, w, type Both, type Lang, type ShiftRow } from './shift-list'
import { isShift, shiftIds, type Feel, type ShiftId, type ShiftRecord } from './shift-model'
import './shift.css'

export type { Lang } from './shift-list'
/** `lesson` names what the person did, so that the lesson after the shift is about exactly that. */
export type Report = { lesson: LessonKey; intime: boolean; stamp?: string | undefined; title: string; story: string; facts: { what: string; much: string }[]; trick: string }
export type WorkProps = { lang: Lang; goal: string; round: number; left: number; spend: (minutes: number) => void; onEnd: (report: Report) => void }

/** `who` does this for a living. */
type Shift = ShiftRow & { /** What counts as done, in one line. It stays on the screen during the work. */ goal: Both; brief: Both; duty: Both; who: Both; work: ComponentType<WorkProps> }
export const shifts: Record<ShiftId, Shift> = {
  line: {
    ...rows.line,
    goal: w('Шесть коробок в своих лотках: крупные в зелёном, мелкие в оранжевом. Успеть до 14:50.', 'Алты қорап өз науасына түссін: үлкені жасылға, кішісі қызғылт сарыға. 14:50-ге дейін үлгер.'),
    brief: w('В 14:50 уходит машина с заказами. Линия сортировки подвела именно сейчас. Найди, что сломалось, и почини.', '14:50-де тапсырыс тиелген көлік кетеді. Сұрыптау желісі дәл қазір істен шықты. Не бұзылғанын тауып, жөнде.'),
    duty: w('Каждый замер занимает 3 минуты, каждый ремонт 6 минут.', 'Әр өлшеу 3 минут, әр жөндеу 6 минут алады.'),
    who: w('Так работают наладчики и техники-мехатроники: на складах, на заводах, в аэропортах.', 'Баптаушылар мен техник-мехатрониктер қоймада, зауытта, әуежайда дәл осылай жұмыс істейді.'),
    work: lazy(() => import('./shift-line').then(m => ({ default: m.LineShift }))),
  },
  moon: {
    ...rows.moon,
    goal: w('Коснуться Луны мягко: не быстрее 3 м/с, пока есть топливо.', 'Айға жұмсақ қон: 3 м/с-тан аспай, отын біткенше.'),
    brief: w('Корабль падает к Луне. Выбери высоту, на которой включится двигатель. Рано: кончится топливо. Поздно: не успеем затормозить.', 'Кеме Айға құлап барады. Қозғалтқыш қосылатын биіктікті таңда. Ерте болса, отын таусылады. Кеш болса, тежеп үлгермейміз.'),
    duty: w('Репетиция на симуляторе занимает минуту. Посадка настоящая и одна.', 'Симулятордағы дайындық бір минут алады. Нағыз қону біреу-ақ.'),
    who: w('Так готовят посадки инженеры-баллистики: сотни раз на компьютере и один раз по-настоящему.', 'Баллистик инженерлер қонуды осылай дайындайды: компьютерде жүздеген рет, шын мәнінде бір-ақ рет.'),
    work: lazy(() => import('./shift-moon').then(m => ({ default: m.MoonShift }))),
  },
  apples: {
    ...rows.apples,
    goal: w('Камера должна верно решить 11 яблок из 12. Успеть до 10:10.', 'Камера 12 алманың 11-ін дұрыс шешуі керек. 10:10-ға дейін үлгер.'),
    brief: w('Камера с ИИ отправляет спелые яблоки в отход, а зелёные в магазин. В 10:10 погрузка. Выясни, чему её научили неправильно.', 'ЖИ камерасы піскен алманы қалдыққа, көгін дүкенге жіберіп жатыр. 10:10-да тиеу басталады. Оған нені қате үйреткенін анықта.'),
    duty: w('Проверка одной фотографии: 2 минуты. Новые снимки: 6 минут. Обучение: 4 минуты.', 'Бір фотоны тексеру: 2 минут. Жаңа суреттер: 6 минут. Оқыту: 4 минут.'),
    who: w('Так работают инженеры данных: чаще чинят не саму модель, а примеры, на которых она училась.', 'Деректер инженерлері осылай жұмыс істейді: көбіне модельді емес, ол үйренген мысалдарды түзейді.'),
    work: lazy(() => import('./shift-apples').then(m => ({ default: m.ApplesShift }))),
  },
  news: {
    ...rows.news,
    goal: w('Напечатать только то, что подтверждает документ. Успеть до 19:00.', 'Құжатпен расталғанын ғана бас. 19:00-ге дейін үлгер.'),
    brief: w('Заметка о Чарыне уходит на сайт в 19:00. Автор торопился. Проверь четыре утверждения по документам и реши, что печатать.', 'Шарын туралы мақала 19:00-де сайтқа шығады. Автор асыққан. Төрт тұжырымды құжаттармен тексеріп, нені басатынымызды шеш.'),
    duty: w('Чтение одного документа занимает 2 минуты.', 'Бір құжатты оқу 2 минут алады.'),
    who: w('Так работают фактчекеры и редакторы: ищут первый источник, а не самый громкий пересказ.', 'Фактчекерлер мен редакторлар осылай жұмыс істейді: ең шулы сөзді емес, алғашқы дереккөзді іздейді.'),
    work: lazy(() => import('./shift-news').then(m => ({ default: m.NewsShift }))),
  },
  robot: {
    ...rows.robot,
    goal: w('Рука должна взять все три гайки со стола. Успеть до 11:30.', 'Қол үстелдегі үш сомынның бәрін алуы керек. 11:30-ға дейін үлгер.'),
    brief: w('Ночью камеру над столом повернули. Робот видит детали, но тянется не туда. Объясни ему, куда теперь смотрят стрелки камеры.', 'Түнде үстел үстіндегі камераны бұрып қойған. Робот бөлшектерді көреді, бірақ басқа жаққа созылады. Камера жебелері енді қайда қарайтынын оған түсіндір.'),
    duty: w('Каждая проба занимает 3 минуты.', 'Әр сынақ 3 минут алады.'),
    who: w('Так настраивают роботов на заводах: связывают картинку камеры с настоящим столом. Для этого и нужны матрицы.', 'Зауытта роботтарды осылай баптайды: камера суретін нақты үстелмен байланыстырады. Матрица дәл осыған керек.'),
    work: lazy(() => import('./shift-robot').then(m => ({ default: m.RobotShift }))),
  },
  lamps: {
    ...rows.lamps,
    goal: w('Найти перегоревшую лампу и зажечь гирлянду. Успеть до 19:00.', 'Күйген шамды тауып, гирлянданы жақ. 19:00-ге дейін үлгер.'),
    brief: w('В 19:00 на сцену парка выходит школьный оркестр, а гирлянда над ней тёмная. Шестнадцать ламп висят на одном проводе: перегорела одна, погасли все. Найди её с подъёмника и замени.', '19:00-де саябақ сахнасына мектеп оркестрі шығады, ал үстіндегі гирлянда қараңғы. Он алты шам бір сымда тұр: біреуі күйсе, бәрі сөнеді. Көтергішпен көтеріліп, соны тауып, ауыстыр.'),
    duty: w('Замер: 3 минуты. Замена лампы: 3 минуты. Замеряют под напряжением, а меняют только при выключенном автомате.', 'Өлшеу: 3 минут. Шам ауыстыру: 3 минут. Кернеу бар кезде өлшейді, ал шамды тек автомат өшірулі кезде ауыстырады.'),
    who: w('Так работают электромонтёры: делят цепь на части, а перед работой снимают напряжение и вешают плакат. Дома розетки и провода сам не чини, позови взрослого.', 'Электромонтерлер осылай жұмыс істейді: тізбекті бөліп тексереді, ал жұмыс алдында кернеуді алып, плакат іледі. Үйде розетка мен сымды өзің жөндеме, ересек адамды шақыр.'),
    work: lazy(() => import('./shift-lamps').then(m => ({ default: m.LampsShift }))),
  },
  sumo: {
    ...rows.sumo,
    goal: w('Вытолкнуть соперника с ринга дважды и не съехать самому. Сдать робота до 13:00.', 'Қарсыласты рингтен екі рет шығар, өзің шығып кетпе. Роботты 13:00-ге дейін тапсыр.'),
    brief: w('Вчера Барс побеждал в другом зале, а сегодня в первом же пробном бою уехал за линию сам. В 13:00 начинается тур, и судьи забирают робота. Правила как на настоящем мини-сумо: до 10×10 см, до 500 г, две победы.', 'Кеше Барс басқа залда жеңіп жүрген, ал бүгін алғашқы сынақта-ақ сызықтан өзі шығып кетті. Тур 13:00-де басталады, төрешілер роботты алып кетеді. Ережесі нағыз мини-сумодағыдай: 10×10 см-ге дейін, 500 грамға дейін, екі жеңіс керек.'),
    duty: w('Замер датчиком: 1 минута. Проба на ринге: 3 минуты. После старта робот едет сам, пульта нет.', 'Датчикпен өлшеу: 1 минут. Рингте сынау: 3 минут. Старттан кейін робот өзі жүреді, пульт жоқ.'),
    who: w('Так работают инженеры-робототехники: сначала измеряют, что видит датчик, потом меняют одну настройку и проверяют её. Команды школьников делают это на турнирах между боями.', 'Робототехник инженерлер осылай жұмыс істейді: алдымен датчик не көретінін өлшейді, кейін бір баптауды өзгертіп, соны тексереді. Оқушылар командасы турнирде жекпе-жек арасында дәл осыны жасайды.'),
    work: lazy(() => import('./shift-sumo').then(m => ({ default: m.SumoShift }))),
  },
  leak: {
    ...rows.leak,
    goal: w('Проверить пять мест и закрыть дыры. Успеть до 8:00.', 'Бес жерді тексеріп, осал жерлерін жап. 8:00-ге дейін үлгер.'),
    brief: w('Электронный дневник написали за ночь вместе с ИИ-помощником. Всё работает, и в 8:00 его откроют для 412 учеников. Пять мест ещё никто не проверял. Побудь чужим, найди дыры и закрой их раньше других.', 'Электрондық күнделікті бір түнде ЖИ көмекшісімен бірге жазып шықты. Бәрі жұмыс істейді, 8:00-де оны 412 оқушыға ашады. Бес жерді әлі ешкім тексерген жоқ. Бөтен адам болып көр де, осал жерлерін басқалардан бұрын тауып, жап.'),
    duty: w('Попытка войти: 1 минута. Правка: 3 минуты. Дневник учебный и живёт только в этой смене. Чужие сайты так проверять нельзя: на это нужно письменное разрешение владельца.', 'Кіріп көру: 1 минут. Түзету: 3 минут. Күнделік оқу үшін жасалған, тек осы ауысымда бар. Бөтен сайттарды бұлай тексеруге болмайды: иесінің жазбаша рұқсаты керек.'),
    who: w('Так работают инженеры по безопасности: по договору пробуют войти как чужие, записывают найденное и проверяют каждую правку той же попыткой.', 'Қауіпсіздік инженерлері осылай жұмыс істейді: келісім бойынша бөтен адам болып кіріп көреді, тапқанын жазады, әр түзетуді сол әрекетпен қайта тексереді.'),
    work: lazy(() => import('./shift-leak').then(m => ({ default: m.LeakShift }))),
  },
  bug: {
    ...rows.bug,
    goal: w('Повторить ошибку пассажира и описать её разработчику. Успеть до 17:00.', 'Жолаушы көрген қатені қайталап, әзірлеушіге сипатта. 17:00-ге дейін үлгер.'),
    brief: w('Пассажиры жалуются на приложение автобусных билетов. Разработчик Санжар проверил: у него всё работает. В 17:00 приложение обновится у всех. Найди, после каких действий появляется ошибка, и опиши её так, чтобы Санжар увидел то же самое.', 'Жолаушылар автобус билеті қосымшасына шағымданып жатыр. Әзірлеуші Санжар тексерген: оның телефонында бәрі істейді. 17:00-де қосымша бәрінде жаңарады. Қате қандай әрекеттерден кейін шығатынын тауып, Санжар да соны көретіндей етіп сипатта.'),
    duty: w('Чистый запуск приложения: 2 минуты. Прогон отчёта на чистом телефоне: 2 минуты. Нажимать в приложении можно сколько угодно.', 'Қосымшаны таза күйден бастау: 2 минут. Есепті таза телефонда өткізу: 2 минут. Қосымшада қанша рет бассаң да болады.'),
    who: w('Так работают тестировщики: ищут самый короткий путь к ошибке и пишут отчёт, по которому её повторит любой. Хороший отчёт экономит команде часы.', 'Тестілеушілер осылай жұмыс істейді: қатеге апаратын ең қысқа жолды тауып, кез келген адам қайталай алатын есеп жазады. Жақсы есеп команданың уақытын үнемдейді.'),
    work: lazy(() => import('./shift-bug').then(m => ({ default: m.BugShift }))),
  },
  cut: {
    ...rows.cut,
    goal: w('Выкроить 13 деталей из четырёх прутков. Успеть до 10:30.', 'Төрт шыбықтан 13 бөлшек кес. 10:30-ға дейін үлгер.'),
    brief: w('В 10:30 уезжает машина с каркасом навеса для школьного двора. Нужно 13 деталей, а прутков на складе четыре. Программа раскроя просит пять. Разберись, почему, и уложись в то, что есть.', '10:30-да мектеп ауласына арналған қалқаның қаңқасын тиеген көлік кетеді. 13 бөлшек керек, ал қоймада төрт шыбық қана бар. Пішу бағдарламасы бесеуін сұрап тұр. Себебін анықтап, барына сыйғыз.'),
    duty: w('Прогон программы: 2 минуты. Пробный рез: 2 минуты. Обмен двух деталей: 1 минута. Пилу после пуска не остановить.', 'Бағдарламаны жүргізу: 2 минут. Сынақ кесу: 2 минут. Екі бөлшекті ауыстыру: 1 минут. Ара қосылған соң тоқтамайды.'),
    who: w('Так работают программисты на производстве: их код решает, сколько металла станет деталями, а сколько уйдёт в лом. К станку без обучения и защиты не подходят.', 'Өндірістегі бағдарламашылар осылай жұмыс істейді: металдың қаншасы бөлшекке, қаншасы қалдыққа айналатынын олардың коды шешеді. Станокқа оқымай және қорғаныссыз жақындамайды.'),
    work: lazy(() => import('./shift-cut').then(m => ({ default: m.CutShift }))),
  },
}

/** The same question before and after the work, with the same answers: only then the two can be compared. */
const wish = w('Хотел бы ты этим заниматься?', 'Осымен айналысқың келе ме?')
function Answers({ lang, value, onChange, label }: { lang: Lang; value: Feel | undefined; onChange: (value: Feel) => void; label: string }) {
  return <div className="sh-answers" role="group" aria-labelledby={label}>{(['more', 'fine', 'no'] as const).map(one => <button key={one} type="button" data-feel={one} aria-pressed={value === one} onClick={() => onChange(one)}>{feelings[one][lang]}</button>)}</div>
}
/** What a person thought before the shift next to what they think now. */
function Turned({ lang, before, feel }: { lang: Lang; before: Feel; feel: Feel }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  return <dl className="sh-turned" data-changed={before !== feel || undefined}><div><dt>{t('До смены', 'Ауысымға дейін')}</dt><dd>{feelings[before][lang]}</dd></div><div><dt>{t('После', 'Кейін')}</dt><dd>{feelings[feel][lang]}</dd></div></dl>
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
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, shift = shifts[id], kept = store().read()[id], lesson = lessons[report.lesson]
  const [feel, setFeel] = useState<Feel | undefined>(undefined), [note, setNote] = useState(kept?.note ?? ''), [saved, setSaved] = useState<boolean | null>(null)
  // The first shift of a city lights it; the second one finds the lights on.
  const [lights] = useState(() => { const all = store().read(); return all[id]?.times === 1 && !shiftIds.some(other => other !== id && cityOf[other] === cityOf[id] && all[other]) })
  const heading = useRef<HTMLHeadingElement>(null), records = store().read(), next = shiftIds.find(other => other !== id && !records[other]) ?? shiftIds[(shiftIds.indexOf(id) + 1) % shiftIds.length]!
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.closest('.sh')?.scrollIntoView({ block: 'start' }) }, [])
  return <div className="sh-after" data-shift-after={report.intime ? 'intime' : 'late'}>
    <article className="sh-order">
      <p className="sh-stamp" data-ok={report.intime || undefined}><b>{report.stamp ?? (report.intime ? t('Принято', 'Қабылданды') : t('С опозданием', 'Кешігіп'))}</b><span>{hm(shift.from + shift.minutes - left)}</span></p>
      <h1 ref={heading} tabIndex={-1}>{report.title}</h1><p>{report.story}</p>
      <dl>{report.facts.map(fact => <div key={fact.what}><dt>{fact.what}</dt><dd>{fact.much}</dd></div>)}</dl>
    </article>
    {lights && <CityLit id={id} lang={lang}/>}
    <section className="sh-trick"><Bars pose={report.intime ? 'joy' : 'think'} size={132}/><div><h2>{t('Как делают профи', 'Маман қалай істейді')}</h2><p>{report.trick}</p><p className="sh-who">{shift.who[lang]}</p></div></section>
    <section className="sh-lesson" aria-labelledby="sh-lesson"><h2 id="sh-lesson">{'further' in lesson ? t('Что узнать дальше', 'Енді не білуге болады') : t('Урок по этой ошибке', 'Осы қате туралы сабақ')}</h2>
      <a href={'#learn/' + lesson.id} data-shift-lesson={report.lesson}><strong>{lesson.title[lang]}</strong><span>{lesson.why[lang]}</span><i aria-hidden="true">→</i></a></section>
    <section className="sh-feel" aria-labelledby="sh-feel"><h2 id="sh-feel">{kept?.before ? t('А теперь: хотел бы ты этим заниматься?', 'Ал енді: осымен айналысқың келе ме?') : wish[lang]}</h2>
      <Answers lang={lang} label="sh-feel" value={feel} onChange={value => { setFeel(value); setSaved(store().save(id, { feel: value })) }}/>
      {feel && kept?.before && <Turned lang={lang} before={kept.before} feel={feel}/>}
      {feel && <p role="status">{saved === false ? t('Браузер не дал сохранить ответ.', 'Браузер жауапты сақтауға рұқсат бермеді.') : kept?.before && kept.before !== feel ? t('Ответ изменился. Теперь он из опыта, а не из догадки.', 'Жауабың өзгерді. Енді ол болжамнан емес, тәжірибеден.') : feel === 'no' ? t('Это тоже ответ. Теперь ты знаешь это не из теста.', 'Бұл да жауап. Енді мұны тесттен емес, өз тәжірибеңнен білесің.') : feel === 'more' ? t('Записали. Ниже видно, куда с этим идти.', 'Жазып қойдық. Қайда баруға болатыны төменде.') : t('Записали. Попробуй другую смену и сравни.', 'Жазып қойдық. Басқа ауысымды байқап, салыстыр.')}</p>}
      <label htmlFor="sh-note">{t('Напиши сменщику одной фразой, что случилось и что ты сделал', 'Келесі ауысымға бір сөйлеммен жаз: не болды, сен не істедің')}</label>
      <textarea id="sh-note" rows={2} maxLength={600} value={note} onChange={e => setNote(e.currentTarget.value)} onBlur={() => { if (note.trim() !== (kept?.note ?? '')) setSaved(store().save(id, { note: note.trim() })) }}/></section>
    <section className="sh-next" aria-labelledby="sh-next"><h2 id="sh-next">{t('Куда с этим идти', 'Осымен қайда баруға болады')}</h2>
      <ul>{shift.next.map(item => { const inside = item.href.startsWith('#'); return <li key={item.name.ru}><a href={item.href} {...(!inside && { target: '_blank', rel: 'noreferrer' })}><strong>{item.name[lang]}</strong><span>{item.note[lang]}</span><i aria-hidden="true">{inside ? '→' : '↗'}</i></a></li> })}</ul></section>
    <nav className="sh-go"><a className="sh-main" href={'#shift/' + next} data-shift-next>{t('Следующая смена', 'Келесі ауысым')}: {shifts[next].role[lang]}</a>
      <button type="button" onClick={onAgain} data-shift-again>{id === 'line' ? t('Ещё раз, с другой поломкой', 'Тағы бір рет, басқа ақаумен') : t('Пройти ещё раз', 'Қайта өту')}</button><a href="#shift/diary">{t('Показать дома', 'Үйдегілерге көрсету')}</a><a href="#shift">{t('Все смены', 'Барлық ауысым')}</a></nav>
  </div>
}

function OneShift({ id, lang }: { id: ShiftId; lang: Lang }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, shift = shifts[id], Work = shift.work
  const [round, setRound] = useState(() => store().read()[id]?.times ?? 0), [stage, setStage] = useState<'brief' | 'work' | 'after'>('brief')
  const [left, setLeft] = useState(shift.minutes), [report, setReport] = useState<Report | null>(null)
  // Asked once, before the first shift: afterwards it is no longer a guess.
  const [fresh] = useState(() => !store().read()[id]), [before, setBefore] = useState<Feel | undefined>(undefined)
  function end(result: Report) {
    store().save(id, { day: dayNumber(), intime: result.intime, left, times: round + 1, ...(fresh && before && { before }) }); setReport(result); setStage('after')
  }
  const latest = useRef(end); latest.current = end
  // The frame itself says that a desk is open: web views before Chrome 105 know no :has().
  const page = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const frame = page.current?.closest('.app-frame'); frame?.toggleAttribute('data-shift-desk', stage === 'work')
    return () => frame?.removeAttribute('data-shift-desk')
  }, [stage])
  return <main className="sh" id="shift-main" ref={page} data-shift-page={id} data-stage={stage} lang={lang}>
    <header className="sh-head"><a href="#shift">{t('Смены', 'Ауысымдар')}</a><p><b>{shift.role[lang]}</b> <span>{shift.place[lang]}</span></p><Clock shift={shift} left={left} lang={lang}/></header>
    {stage === 'brief' ? <div className="sh-brief"><Bars pose={shift.pose} size={220}/><div><h1>{shift.news[lang]}</h1><p>{shift.brief[lang]}</p><p className="sh-goal"><b>{t('Цель', 'Мақсат')}</b> {shift.goal[lang]}</p><p className="sh-duty">{shift.duty[lang]}</p>
      {fresh && <div className="sh-before"><p id="sh-before">{wish[lang]} <span>{t('Спросим и после смены. Можно пропустить.', 'Ауысымнан кейін де сұраймыз. Өткізіп жіберуге болады.')}</span></p><Answers lang={lang} label="sh-before" value={before} onChange={value => setBefore(before === value ? undefined : value)}/></div>}
      <button type="button" className="sh-main" data-shift-start onClick={() => setStage('work')}>{t('Заступить на смену', 'Ауысымға кірісу')}</button></div></div>
      : stage === 'work' ? <Suspense fallback={<p className="sh-wait" role="status">{t('Открываю рабочее место…', 'Жұмыс орны ашылып жатыр…')}</p>}><Work key={round} lang={lang} goal={shift.goal[lang]} round={round} left={left} spend={minutes => setLeft(now => now - minutes)} onEnd={result => latest.current(result)}/></Suspense>
        : report && <After id={id} lang={lang} report={report} left={left} onAgain={() => { setRound(round + 1); setLeft(shift.minutes); setReport(null); setStage('work') }}/>}
  </main>
}

/** The Android web view has no printing. */
const canPrint = !('bagytShare' in globalThis)
/** What a person has tried and what they said about it: something to show at home or to a school adviser. */
function Diary({ lang }: { lang: Lang }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, records = useMemo(() => store().read(), []), tried = shiftIds.flatMap(id => records[id] ? [[id, records[id]] as const] : [])
  const date = (row: ShiftRecord) => dayName(new Date(row.day * 86400000), lang)
  const liked = tried.filter(([, row]) => row.feel === 'more').map(([id]) => shifts[id].role[lang].toLowerCase()), not = tried.filter(([, row]) => row.feel === 'no').map(([id]) => shifts[id].role[lang].toLowerCase())
  return <main className="sh sh-diary" lang={lang} data-shift-diary><header className="sh-head"><a href="#shift">{t('Смены', 'Ауысымдар')}</a></header>
    <h1>{t('Дневник проб', 'Сынақ күнделігі')}</h1>
    {!tried.length ? <p>{t('Здесь появятся смены, которые ты попробуешь.', 'Байқап көрген ауысымдарың осында шығады.')} <a href="#shift">{t('Выбрать первую', 'Біріншісін таңдау')}</a></p> : <>
      <p className="sh-sum">{liked.length ? t(`Хочется ещё: ${liked.join(', ')}.`, `Тағы істегім келеді: ${liked.join(', ')}.`) : t('Пока ничего не зацепило. Попробуй ещё одну смену.', 'Әзірге ештеңе қызықтырмады. Тағы бір ауысымды байқап көр.')} {not.length > 0 && t(`Не моё: ${not.join(', ')}.`, `Маған емес: ${not.join(', ')}.`)}</p>
      <ParentCard lang={lang} records={records}/>
      <ul>{tried.map(([id, row]) => <li key={id}><div><b>{shifts[id].role[lang]}</b><span>{date(row)}</span></div><p>{row.intime ? t('Справился вовремя', 'Уақытында үлгерді') : t('Закончил с опозданием', 'Кешігіп аяқтады')}{row.feel && !row.before && <>. {feelings[row.feel][lang]}</>}.</p>{row.feel && row.before && <Turned lang={lang} before={row.before} feel={row.feel}/>}{row.note && <blockquote>{row.note}</blockquote>}<a href={'#shift/' + id}>{t('Открыть смену', 'Ауысымды ашу')}</a></li>)}</ul>
      {canPrint && <button type="button" className="sh-print" onClick={() => window.print()}>{t('Распечатать дневник', 'Күнделікті басып шығару')}</button>}
      <p className="sh-small">{t('Дневник хранится только в этом браузере. Это твои пробы и твои слова, а не оценка способностей.', 'Күнделік тек осы браузерде сақталады. Бұл сенің сынақтарың мен өз сөзің, қабілетіңе қойылған баға емес.')}</p></>}
  </main>
}

export function ShiftView({ lang, route }: { lang: Lang; route: string }) {
  const id = route.split('/')[1]
  useEffect(() => { window.scrollTo(0, 0) }, [route])
  if (id === 'diary') return <Diary lang={lang}/>
  return isShift(id) ? <OneShift key={id} id={id} lang={lang}/> : <ShiftBoard lang={lang} page map={<CityMap lang={lang}/>}/>
}
