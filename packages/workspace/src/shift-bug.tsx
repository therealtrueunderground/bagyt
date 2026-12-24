/** The tester's shift: a passenger is angry, the developer sees nothing. Find the way to the mistake and describe it so that somebody else can walk it. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { coachBug } from './shift-coach'
import { Coach, SoundButton, calm, many, useAlive, useSound } from './shift-kit'
import { w, type Both } from './shift-list'
import type { WorkProps } from './shift'
import { BUG, broken, can, charged, fair, faultOf, fresh, press, replay, repeats, reviewBug, type Fault, type Phone, type Say, type Step } from './bug-model'

const said: Record<Fault, { who: Both; text: Both }> = {
  discount: { who: w('Гульнар', 'Гүлнар'), text: w('Ехали с сыном в Бурабай, было холодно, хорошо хоть сели у окна. Приложение красивое. Но денег взяли больше, чем за два школьных билета! Разберитесь.', 'Ұлыммен Бурабайға бардық, күн суық болды, әйтеуір терезе жаққа отырдық. Қосымша әдемі екен. Бірақ екі оқушы билетінен артық ақша алыпты! Анықтап беріңізші.') },
  double: { who: w('Ерлан', 'Ерлан'), text: w('Купил один билет, телефон новый, интернет быстрый. Перед оплатой ещё раз всё проверил. А с карты ушло вдвое больше. Верните!', 'Бір билет алдым, телефон жаңа, интернет жылдам. Төлер алдында бәрін тағы бір рет тексердім. Ал картадан екі есе көп ақша кетті. Қайтарыңыз!') },
  hour: { who: w('Сауле', 'Сәуле'), text: w('Брали билет на поздний автобус, читали вместе с бабушкой, ей удобнее на другом языке. Пришли к 23:40, а автобус, оказывается, ушёл в 18:10!', 'Кешкі автобусқа билет алдық, әжеммен бірге оқыдық, оған басқа тіл ыңғайлы. 23:40-қа келсек, автобус 18:10-да кетіп қалыпты!') },
}
const names: Record<Step, Both> = {
  late: w('Выбрать 23:40', '23:40-ты таңдау'), early: w('Выбрать 18:10', '18:10-ды таңдау'), more: w('Добавить пассажира', 'Жолаушы қосу'), less: w('Убрать пассажира', 'Жолаушыны алып тастау'), school: w('Нажать «Школьный»', '«Оқушы» дегенді басу'),
  window: w('Нажать «У окна»', '«Терезе жақтан» дегенді басу'), lang: w('Сменить язык', 'Тілді ауыстыру'), pay: w('Нажать «К оплате»', '«Төлемге өту» дегенді басу'), back: w('Нажать «Назад»', '«Артқа» дегенді басу'), buy: w('Нажать «Оплатить»', '«Төлеу» дегенді басу'),
}
const tenge = (n: number) => n.toLocaleString('ru-RU').replace(/\s/g, '\u00a0') + '\u00a0₸', hour = (late: boolean) => late ? '23:40' : '18:10'

function TicketPhone({ phone, kk, onPress, ghost, dev }: { phone: Phone; kk: boolean; onPress?: (step: Step) => void; ghost?: Step | undefined; dev?: boolean }) {
  const own = kk !== phone.other, t = (ru: string, kz: string) => own ? kz : ru, body = useRef<HTMLDivElement>(null), [finger, setFinger] = useState<{ x: number; y: number } | null>(null)
  useLayoutEffect(() => {
    const target = ghost && body.current?.querySelector(`[data-step="${ghost}"]`); if (!target) return
    const a = target.getBoundingClientRect(), z = body.current!.getBoundingClientRect(); setFinger({ x: a.left - z.left + a.width / 2, y: a.top - z.top + a.height / 2 })
  }, [ghost, phone])
  const button = (step: Step, label: string, more: { pressed?: boolean; name?: string; className?: string } = {}) => <button type="button" data-step={step} data-ghost={ghost === step || undefined} className={more.className} aria-label={more.name} aria-pressed={more.pressed} disabled={!onPress || !can(phone, step) && more.pressed === undefined} onClick={() => can(phone, step) && onPress?.(step)}>{label}</button>
  return <div className="sq-phone" data-dev={dev || undefined} data-screen={phone.screen} role="group" aria-label={dev ? t('Телефон разработчика', 'Әзірлеушінің телефоны') : t('Телефон с приложением', 'Қосымша ашылған телефон')}><div className="sq-screen" ref={body}>
    <header><b>Аялдама</b>{phone.screen === 'form' && button('lang', own ? 'Рус' : 'Қаз', { name: t('Сменить язык приложения', 'Қосымша тілін ауыстыру') })}</header>
    <div className="sq-road" aria-hidden="true"><i/><i/><i/><span className="sq-bus"><u/><u/><u/></span></div>
    <p className="sq-route">Астана <span aria-hidden="true">→</span> Бурабай{phone.screen === 'form' && <small>{t(`Место ${tenge(BUG.fare)}`, `Бір орын ${tenge(BUG.fare)}`)}</small>}</p>
    {phone.screen === 'form' && <div className="sq-form">
      <div className="sq-hours">{button('early', '18:10', { pressed: !phone.late })}{button('late', '23:40', { pressed: phone.late })}</div>
      <div className="sq-seats"><span>{t('Пассажиры', 'Жолаушылар')}</span><div>{button('less', '−', { name: t('Убрать пассажира', 'Жолаушыны алып тастау') })}<b>{phone.seats}</b>{button('more', '+', { name: t('Добавить пассажира', 'Жолаушы қосу') })}</div></div>
      {button('school', t('Школьный, −50%', 'Оқушы, −50%'), { pressed: phone.school, className: 'sq-switch' })}{button('window', t('У окна', 'Терезе жақтан'), { pressed: phone.window, className: 'sq-switch' })}
      {button('pay', t('К оплате', 'Төлемге өту'), { className: 'sq-pay' })}</div>}
    {phone.screen === 'pay' && <div className="sq-form"><div className="sq-card" aria-hidden="true"><i/><span>•••• 2027</span></div><p className="sq-sum">{tenge(charged({ ...phone, orders: 1 }))}</p>{button('buy', t('Оплатить', 'Төлеу'), { className: 'sq-pay' })}{button('back', t('Назад', 'Артқа'))}</div>}
    {phone.screen === 'done' && <div className="sq-done"><p className="sq-sms"><b>{t('Банк', 'Банк')}</b> {t('Списано', 'Есептен шықты:')} {tenge(charged(phone))}</p>
      <div className="sq-slot"><div className="sq-ticket"><small>{t('Билет', 'Билет')}</small><b>{hour(phone.real)}</b><span>{phone.seats} {t(many(phone.seats, 'место', 'места', 'мест'), 'орын')}{phone.school ? t(', школьный', ', оқушы') : ''}{phone.window ? t(', у окна', ', терезе жақ') : ''}</span><i aria-hidden="true"/></div></div></div>}
    {ghost && finger && <span className="sq-finger" aria-hidden="true" style={{ left: finger.x, top: finger.y }}/>}
  </div></div>
}

export function BugShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const kk = lang === 'kk', t = (ru: string, kz: string) => kk ? kz : ru, min = t('мин', 'мин'), fault = faultOf(round), claim = said[fault]
  const { after } = useAlive(), sound = useSound(), over = useRef(false), room = useRef<HTMLDivElement>(null)
  const [phone, setPhone] = useState<Phone>(fresh), [tape, setTape] = useState<readonly Step[]>([]), [stage, setStage] = useState<'hunt' | 'report' | 'play'>('hunt'), [off, setOff] = useState<readonly number[]>([]), [want, setWant] = useState<Say | null>(null), [got, setGot] = useState<Say | null>(null)
  const [demo, setDemo] = useState<{ list: readonly Step[]; at: number; send: boolean } | null>(null), [runs, setRuns] = useState(1), [checks, setChecks] = useState(0), [proved, setProved] = useState(''), [say, setSay] = useState<{ text: string; tone?: 'ok' | 'no' }>({ text: '' })
  const list = tape.filter((_, i) => !off.includes(i)), facts = { sum: tenge(fair(phone)), took: tenge(charged(phone)) }, byHour = phone.real !== phone.late
  const wants: Record<Say, string> = byHour ? { fact: t(`Билет на ${hour(phone.late)}`, `${hour(phone.late)}-қа билет`), swapped: t(`Билет на ${hour(phone.real)}`, `${hour(phone.real)}-ға билет`), vague: t('Чтобы билет был нормальный', 'Билет дұрыс болуы керек') } : { fact: t(`Списать ${facts.sum}`, `${facts.sum} алынуы керек`), swapped: t(`Списать ${facts.took}`, `${facts.took} алынуы керек`), vague: t('Чтобы деньги брали правильно', 'Ақша дұрыс алынуы керек') }
  const gots: Record<Say, string> = byHour ? { fact: t(`В билете ${hour(phone.real)}`, `Билетте ${hour(phone.real)} тұр`), swapped: t(`В билете ${hour(phone.late)}`, `Билетте ${hour(phone.late)} тұр`), vague: t('Ничего не работает!', 'Ештеңе істемейді!') } : { fact: t(`Списано ${facts.took}`, `${facts.took} алынды`), swapped: t(`Списано ${facts.sum}`, `${facts.sum} алынды`), vague: t('Ничего не работает!', 'Ештеңе істемейді!') }
  const order = (['fact', 'vague', 'swapped'] as const).map((_, i, all) => all[(i + round + 1) % 3]!), choices: readonly Say[] = order
  function tap(step: Step) { const next = press(fault, phone, step); setPhone(next); setTape([...tape, step]); setSay({ text: '' }); if (step === 'buy') { sound.play()?.tick(); after(260, () => sound.play()?.good()) } else sound.play()?.tap() }
  function again() { spend(BUG.clean); setRuns(runs + 1); setPhone(fresh); setTape([]); setOff([]); setWant(null); setGot(null); setStage('hunt'); setSay({ text: t('Приложение удалено и поставлено заново. Лента чистая.', 'Қосымша жойылып, қайта орнатылды. Таспа бос.') }) }
  function caught() {
    if (!broken(phone)) { spend(1); sound.play()?.bad(); setSay({ tone: 'no', text: t(`Здесь всё верно: заказано на ${hour(phone.late)}, к оплате ${facts.sum}, списано ${facts.took}. Пробуй другой порядок действий.`, `Мұнда бәрі дұрыс: ${hour(phone.late)}-қа тапсырыс, төлейтіні ${facts.sum}, алынғаны ${facts.took}. Әрекеттердің басқа ретін байқа.`) }); return }
    setStage('report'); sound.play()?.beep(true); setSay({ tone: 'ok', text: t('Есть! Теперь запиши её так, чтобы повторил человек, который тебя не видел. Лишнее вычеркни.', 'Таптың! Енді оны сені көрмеген адам қайталай алатындай етіп жаз. Артығын сызып таста.') })
  }
  function play(send: boolean) {
    if (!send) { spend(BUG.replay); setChecks(checks + 1) }
    setStage('play'); setSay({ text: send ? t('Санжар, разработчик: «Открыл чистый телефон. Делаю ровно то, что написано».', 'Санжар, әзірлеуші: «Таза телефонды аштым. Жазылғанды дәл солай істеп жатырмын».') : t('Чистый телефон повторяет твою запись шаг за шагом.', 'Таза телефон жазбаңды қадам сайын қайталап жатыр.') }); setDemo({ list, at: 0, send }); room.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
  }
  const run = demo && replay(fault, demo.list)
  useEffect(() => {
    if (!demo || !run) return
    const last = run.phones.length - 1, still = calm()
    if (demo.at < last) { after(still ? 1 : 620, () => { sound.play()?.tap(); setDemo(d => d && { ...d, at: d.at + 1 }) }); return }
    after(still ? 60 : 1100, () => {
      const good = repeats(fault, demo.list), end = run.phones[last]!; if (good) sound.play()?.alarm(); else sound.play()?.bad()
      const text = run.stuck !== null ? t(`Стоп на шаге ${run.stuck + 1}: такой кнопки на экране нет. Повторить нельзя.`, `${run.stuck + 1}-қадамда тоқтады: экранда ондай батырма жоқ. Қайталау мүмкін емес.`) : good ? t('Ошибка повторилась на чистом телефоне.', 'Қате таза телефонда қайталанды.') : end.screen !== 'done' ? t('Запись кончилась, а билета ещё нет. Ошибки не видно.', 'Жазба бітті, ал билет әлі жоқ. Қате көрінбейді.') : t('Билет вышел правильный. Ошибка не повторилась: в записи не хватает важного шага.', 'Билет дұрыс шықты. Қате қайталанбады: жазбада маңызды қадам жетіспейді.')
      setSay({ tone: good ? 'ok' : 'no', text }); if (good) setProved(demo.list.join())
      if (demo.send) after(still ? 200 : 1700, finish); else after(still ? 200 : 1500, () => { setDemo(null); setStage('report') })
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the replay moves by its own steps
  }, [demo])
  function finish() {
    if (over.current) return
    over.current = true
    const { kind, spare } = reviewBug(fault, list, want!, got!, left), ok = kind === 'clean' || kind === 'noise', cause = { discount: t('Скидку считали один раз, когда нажимали «Школьный», и забывали пересчитать, когда добавляли пассажира.', 'Жеңілдік «Оқушы» басылғанда бір рет есептеліп, жолаушы қосылғанда қайта есептелмеген.'), double: t('Каждый вход на страницу оплаты создавал новый заказ, а кнопка «Назад» старый не отменяла.', 'Төлем бетіне әр кірген сайын жаңа тапсырыс құрылған, ал «Артқа» батырмасы ескісін жоймаған.'), hour: t('При смене языка форма рисовалась заново, и выбранное время молча возвращалось к первому.', 'Тіл ауысқанда форма қайта салынып, таңдалған уақыт үнсіз біріншісіне қайтып кеткен.') }[fault]
    if (ok) sound.play()?.win()
    onEnd({
      lesson: `bug-${kind}`, intime: ok, ...(kind === 'closed' && { stamp: t('Не повторилось', 'Қайталанбады') }), ...(kind === 'vague' && { stamp: t('Вернули', 'Қайтарылды') }),
      title: ok ? t('Ошибку повторили и исправили', 'Қатені қайталап, түзетті') : kind === 'closed' ? t('«У меня всё работает»', '«Менде бәрі істеп тұр»') : kind === 'late' ? t('Обновление ушло с ошибкой', 'Жаңарту қатемен шығып кетті') : t('Разработчик не понял, что чинить', 'Әзірлеуші нені түзету керегін түсінбеді'),
      story: ok ? cause + ' ' + t('Исправление вошло в обновление.', 'Түзету жаңартуға енді.') : kind === 'closed' ? t('Санжар прошёл по записи и увидел правильный билет. Отчёт закрыли, а пассажиры продолжают жаловаться.', 'Санжар жазба бойынша өтіп, дұрыс билет көрді. Есеп жабылды, ал жолаушылар әлі шағымданып жатыр.') : kind === 'late' ? cause + ' ' + t('Отчёт верный, но в 17:00 обновление уже получили все.', 'Есеп дұрыс, бірақ 17:00-де жаңарту бәріне кетіп қойған еді.') : t('Шаги верные, но из отчёта не ясно, что должно было получиться и что вышло на самом деле. Санжар вернул его с вопросами.', 'Қадамдар дұрыс, бірақ не болуы керек еді, іс жүзінде не болды, есептен түсініксіз. Санжар оны сұрақтармен қайтарды.'),
      facts: [{ what: t('Шагов в отчёте', 'Есептегі қадам'), much: String(list.length) }, { what: t('Чистых запусков', 'Таза іске қосу'), much: String(runs + checks) }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, left)) }],
      trick: kind === 'clean' ? t('В отчёте ровно те шаги, без которых ошибки нет, и два факта: что ждали и что вышло. По такому отчёту причину часто видно ещё до запуска.', 'Есепте тек қатеге қажет қадамдар және екі дерек бар: не күтілді, не шықты. Мұндай есептен себебі көбіне іске қоспай-ақ көрінеді.')
        : kind === 'noise' ? t(`Ошибка повторилась, но лишних шагов в отчёте: ${spare}. Вычёркивай по одному и прогоняй снова. То, без чего ошибка исчезает, и есть подсказка о причине.`, `Қате қайталанды, бірақ есептегі артық қадам: ${spare}. Бір-бірден сызып, қайта жүргіз. Сызғанда қате жоғалса, себебі сол қадамда.`)
        : kind === 'closed' ? t('Перед отправкой пройди по своему отчёту сам, с чистого телефона и без памяти о том, что было раньше. Так ты увидишь пропущенный шаг первым.', 'Жібермес бұрын есебіңмен таза телефонда өзің өтіп шық, бұрынғыны ескерме. Сонда қалып қойған қадамды бірінші болып көресің.')
        : kind === 'late' ? t('Жалоба обычно уже содержит подсказку, но между лишними словами. Сначала выпиши из неё действия, потом пробуй их в разном порядке.', 'Шағымда әдетте белгі болады, бірақ артық сөздердің арасында. Алдымен ондағы әрекеттерді жазып ал, кейін оларды әртүрлі ретпен байқа.')
        : t('«Не работает» ничего не говорит. Нужны два факта, которые можно сравнить: сколько должно быть и сколько вышло.', '«Істемейді» деген сөз ештеңе айтпайды. Салыстыруға болатын екі дерек керек: қанша болуы керек еді, қанша шықты.'),
    })
  }
  const shown = demo && run ? run.phones[Math.min(demo.at, run.phones.length - 1)]! : phone, ghost = demo && run && demo.at < run.phones.length ? demo.list[demo.at] : undefined
  return <div className="sl sq" data-bug-shift data-stage={stage} data-busy={stage === 'play' || undefined}>
    <Coach kk={kk} goal={goal} tip={stage === 'play' ? null : coachBug(t, { fault, phone, stage, list, runs, said: !!want && !!got, proved: list.length > 0 && proved === list.join() })}/>
    <div className="sl-scene sq-scene" ref={room}><div className="sq-mug" aria-hidden="true"/><div className="sq-note" aria-hidden="true"><i/><i/><i/></div>
      <TicketPhone key={demo ? 'dev' : 'own' + runs} phone={shown} kk={kk} {...(stage === 'hunt' && { onPress: tap })} ghost={ghost} dev={demo?.send ?? false}/>
      <SoundButton kk={kk} loud={sound.loud} flip={sound.flip}/></div>
    <div className="sl-desk">
      <blockquote className="sq-claim"><b>{claim.who[lang]}, {t('пассажир', 'жолаушы')}</b>{claim.text[lang]}</blockquote>
      <p className="sl-say" role="status" data-tone={say.tone}>{say.text || (phone.screen === 'done' ? t('Билет вышел. Сверь его и сообщение банка с тем, что ты заказал.', 'Билет шықты. Оны және банк хабарламасын тапсырысыңмен салыстыр.') : t('Купи билет в телефоне. Каждое нажатие попадёт на ленту.', 'Телефоннан билет сатып ал. Әр басқаның таспаға жазылады.'))}</p>
      <ol className="sq-tape" aria-label={t('Лента шагов', 'Қадамдар таспасы')} data-empty={!tape.length || undefined}>{tape.length ? tape.map((step, i) => { const gone = off.includes(i), number = tape.slice(0, i + 1).filter((_, k) => !off.includes(k)).length, live = demo && !gone && number - 1 === demo.at
        return <li key={i} data-off={gone || undefined} data-live={live || undefined}>{stage === 'report' ? <button type="button" data-tape={i} aria-pressed={!gone} onClick={() => { setOff(gone ? off.filter(k => k !== i) : [...off, i]); sound.play()?.tap() }}><b>{gone ? '' : number}</b><span>{names[step][lang]}</span><small>{gone ? t('вернуть', 'қайтару') : t('вычеркнуть', 'сызу')}</small></button> : <p><b>{gone ? '' : number}</b><span>{names[step][lang]}</span></p>}</li> }) : <li><p>{t('Лента пустая', 'Таспа бос')}</p></li>}</ol>
      {stage === 'hunt' && <div className="so-go"><button type="button" data-bug-again disabled={!tape.length} onClick={again}>{t('Начать с чистого', 'Басынан бастау')} <small>{BUG.clean} {min}</small></button><button type="button" className="sh-main" data-bug-caught disabled={phone.screen !== 'done'} onClick={caught}>{t('Вот она, ошибка', 'Міне, қате')}</button></div>}
      {stage === 'report' && <>
        {([['want', t('Что должно было быть', 'Не болуы керек еді'), wants, want, setWant], ['got', t('Что вышло', 'Не шықты'), gots, got, setGot]] as const).map(([id, title, texts, value, set]) => <fieldset key={id} className="sq-say"><legend>{title}</legend>{choices.map(c => <button key={c} type="button" data-bug-say={`${id}-${c}`} aria-pressed={value === c} onClick={() => set(c)}>{texts[c]}</button>)}</fieldset>)}
        <div className="so-go"><button type="button" data-bug-replay disabled={!list.length} onClick={() => play(false)}>{t('Прогнать на чистом телефоне', 'Таза телефонда өткізу')} <small>{BUG.replay} {min}</small></button><button type="button" data-bug-again onClick={again}>{t('Записать заново', 'Қайта жазу')} <small>{BUG.clean} {min}</small></button>
          <button type="button" className="sh-main" data-bug-send disabled={!want || !got || !list.length} onClick={() => play(true)}>{t('Отправить разработчику', 'Әзірлеушіге жіберу')}</button></div></>}
    </div>
  </div>
}
