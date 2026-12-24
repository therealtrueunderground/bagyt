/** The trainer's shift: the robot worked yesterday in another hall and drives off the ring today. The program and the load are in your hands. */
import { useEffect, useRef, useState } from 'react'
import { coachSumo } from './shift-coach'
import { Coach, SoundButton, calm, comma, useAlive, useSound } from './shift-kit'
import type { WorkProps } from './shift'
import type { SumoScene } from './sumo-scene'
import { RING, RULES, SUMO, bout, hallOf, ourPush, reviewSumo, rivalOf, rivalPush, seats, stock, stopping, surfaces, tour, weightOf, type Bout, type Setup, type Surface } from './sumo-model'

const TOP = 1000
/** What the sensor said during the bout, next to the limit. The curve is the evidence. */
function Trace({ data, limit, at, label, kk }: { data: Bout; limit: number; at: number | null; label: string; kk: boolean }) {
  const end = data.time, x = (t: number) => 40 + t / end * 350, y = (n: number) => 8 + (1 - n / TOP) * 104, path = data.frames.map((f, i) => `${i ? 'L' : 'M'}${x(f.t).toFixed(1)} ${y(f.read).toFixed(1)}`).join('')
  const now = at === null ? end : at, touch = data.events.find(e => e.what === 'touch')?.t
  return <figure className="so-trace"><figcaption>{label}</figcaption><svg viewBox="0 0 400 136" role="img" aria-label={label}>
    <clipPath id="so-now"><rect x="0" y="0" width={x(now) + 1} height="136"/></clipPath>
    <path className="so-axis" d="M40 8V112H390"/><text x="34" y="14" textAnchor="end">1000</text><text x="34" y="114" textAnchor="end">0</text><text x="390" y="130" textAnchor="end">{comma(end, 1)} {kk ? 'с' : 'с'}</text>
    <path className="so-limit" d={`M40 ${y(limit)}H390`}/><text className="so-limit-word" x="388" y={y(limit) < 26 ? y(limit) + 15 : y(limit) - 5} textAnchor="end">{kk ? 'шек' : 'порог'} {limit}</text>
    {touch !== undefined && touch <= now && <><path className="so-touch" d={`M${x(touch)} 8V112`}/><text x={x(touch) + 4} y="108">{kk ? 'түйісу' : 'контакт'}</text></>}
    <g clipPath="url(#so-now)"><path className="so-read" d={path}/>{data.events.filter(e => e.what === 'line' || e.what === 'strip').map((e, i) => <circle key={i} className="so-hit" cx={x(e.t)} cy={y(limit)} r="5"/>)}</g></svg></figure>
}

/** The program as it is written, and the rule that works at this very moment. */
function Program({ data, at, setup, kk }: { data: Bout; at: number | null; setup: Setup; kk: boolean }) {
  const f = data.frames[Math.max(0, data.frames.findIndex(x => x.t > (at ?? data.time)) - 1)]!, now = at === null ? -1 : f.back ? 0 : f.see || f.touch ? 1 : 2
  const rules = kk ? [[`Датчик ${setup.limit}-ден кіші`, `кері, ${setup.turn}° бұрыл`], ['Қарсыласты көрдім', 'толық алға'], ['Басқа жағдайда', 'тура жүріп, ізде']] : [[`Датчик меньше ${setup.limit}`, `назад и поворот на ${setup.turn}°`], ['Вижу соперника', 'полный вперёд'], ['Иначе', 'еду прямо и ищу']]
  return <ol className="so-program" aria-label={kk ? 'Робот бағдарламасы' : 'Программа робота'}>{rules.map(([when, then], i) => <li key={i} data-now={now === i || undefined}><span>{when}</span><b>{then}</b></li>)}</ol>
}

export function SumoShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const kk = lang === 'kk', t = (ru: string, kz: string) => kk ? kz : ru, hall = hallOf(round), rival = rivalOf(round), names = { berkut: t('Беркут', 'Бүркіт'), tulpar: t('Тулпар', 'Тұлпар'), qulan: t('Кулан', 'Құлан') }, foe = names[rival.name]
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<SumoScene | null>(null), { alive, after } = useAlive(), sound = useSound(), over = useRef(false)
  const [has3d, setHas3d] = useState(true), [setup, setSetup] = useState<Setup>(() => stock(round)), [read, setRead] = useState<readonly Surface[]>([]), [busy, setBusy] = useState(true), [trials, setTrials] = useState(0)
  const [last, setLast] = useState<{ bout: Bout; limit: number; setup: Setup } | null>(null), [at, setAt] = useState<number | null>(null), [count, setCount] = useState(0), [score, setScore] = useState<readonly [number, number] | null>(null), [say, setSay] = useState<{ text: string; tone?: 'ok' | 'no' }>({ text: '' })
  useEffect(() => {
    void import('./sumo-scene').then(({ sumoScene }) => { if (!alive.current || !canvas.current) return; scene.current = sumoScene(canvas.current, calm(), sound.play); scene.current.fit(stock(round)); setBusy(false) }).catch(() => { if (alive.current) { setHas3d(false); setBusy(false) } })
    return () => { scene.current?.dispose(); scene.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one scene for one shift
  }, [])

  const names3: Record<Surface, string> = { black: t('Чёрное поле', 'Қара алаң'), strip: t('Коричневая полоска', 'Қоңыр жолақ'), white: t('Белая линия', 'Ақ сызық') }
  const change = (part: Partial<Setup>) => { const next = { ...setup, ...part }; setSetup(next); scene.current?.fit(next) }
  function look(surface: Surface) {
    setBusy(true); spend(SUMO.read); setSay({ text: t('Ставлю датчик на место…', 'Датчикті орнына қойып жатырмын…') })
    const then = () => { setBusy(false); setRead([...read, surface]); setSay({ text: `${names3[surface]}: ${hall[surface]}. ` + (surface === 'white' ? t('Белое отражает почти весь свет, поэтому число маленькое.', 'Ақ түс жарықты түгелге жуық шағылыстырады, сондықтан сан кіші.') : surface === 'black' ? t('Чёрное поглощает свет, число большое.', 'Қара түс жарықты жұтады, сан үлкен.') : t('Полоска темнее линии, но светлее поля. Робот не должен принять её за край.', 'Жолақ сызықтан қара, бірақ алаңнан ашық. Робот оны шет деп ойламауы керек.')) }) }
    if (scene.current) scene.current.look(surface, then); else after(250, then)
  }
  function fight(data: Bout, then: () => void) {
    setLast({ bout: data, limit: setup.limit, setup }); setAt(0); canvas.current?.closest('.sl')?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
    const done = () => { if (over.current) return; setAt(null); setCount(0); then() }
    if (!scene.current) { after(500, done); return }
    let shown = 0; scene.current.fight(data, { count: setCount, at: now => { if (now - shown > .06 || now < shown) { shown = now; setAt(now) } }, then: done })
  }
  function why(b: Bout): string {
    const low = Math.min(...b.frames.map(f => f.read))
    if (b.end === 'blind') return t(`Над линией датчик показал ${low}, а порог ${setup.limit}. Робот не узнал край и уехал сам.`, `Сызық үстінде датчик ${low} көрсетті, ал шек ${setup.limit}. Робот шетті танымай, өзі шығып кетті.`)
    if (b.strips) return t('Робот принял коричневую полоску за край и попятился в центре. Порог слишком высокий.', 'Робот қоңыр жолақты шет деп ойлап, ортада кері шегінді. Шек тым жоғары.')
    if (b.end === 'slid') return t(`Линию увидел, но нож проехал ещё ${comma(stopping(setup.speed) * 100, 1)} см. А линия шириной ${comma(RING.line * 100, 1)} см.`, `Сызықты көрді, бірақ пышақ тағы ${comma(stopping(setup.speed) * 100, 1)} см жүріп кетті. Ал сызықтың ені ${comma(RING.line * 100, 1)} см.`)
    if (b.end === 'pushed' && (b.side === 'us' || b.lines > 1)) return t(`Поворот на ${setup.turn}° не вывел робота к центру. Борт остался открыт, и ${foe} ударил сбоку.`, `${setup.turn}° бұрылу роботты ортаға шығармады. Бүйірі ашық қалды да, ${foe} сол жағынан соқты.`)
    if (b.end === 'pushed') return t(`Встретились лоб в лоб, но ${foe} толкает сильнее: ${comma(rivalPush(rival), 1)} Н против ${comma(ourPush(setup), 1)} Н у Барса.`, `Маңдай тіресті, бірақ ${foe} күштірек итереді: ${comma(rivalPush(rival), 1)} Н, ал Барста ${comma(ourPush(setup), 1)} Н.`)
    if (b.end === 'time') return t('Никто не вытолкнул соперника. По правилам очко берёт более лёгкий робот.', 'Ешкім қарсыласын шығара алмады. Ереже бойынша ұпайды жеңілірек робот алады.')
    if (b.end === 'they-fell') return t(`${foe} не удержался и съехал с ринга сам.`, `${foe} тоқтап үлгермей, рингтен өзі шығып кетті.`)
    if (b.side === 'them') return t(`Барс повернулся быстрее и вытолкнул соперника в открытый борт.`, `Барс тезірек бұрылып, қарсыласын ашық бүйірінен итеріп шығарды.`)
    return t(`Барс толкает ${comma(ourPush(setup), 1)} Н против ${comma(rivalPush(rival), 1)} Н и выводит соперника за линию.`, `Барс ${comma(ourPush(setup), 1)} Н күшпен итеріп, ${comma(rivalPush(rival), 1)} Н күші бар қарсыласын сызықтан шығарды.`)
  }
  function trial() {
    const data = bout(setup, round, 3); setBusy(true); setTrials(trials + 1); spend(SUMO.trial); setSay({ text: t('Пять секунд робот стоит, как требуют правила.', 'Ереже бойынша робот бес секунд қозғалмай тұрады.') })
    fight(data, () => { setBusy(false); setSay({ tone: data.won ? 'ok' : 'no', text: (data.won ? t('Проба удалась. ', 'Сынақ сәтті өтті. ') : '') + why(data) }) })
  }
  function hand() {
    if (weightOf(setup) > RULES.grams) { spend(SUMO.inspect); setSay({ tone: 'no', text: t(`Судья взвесил робота: ${weightOf(setup)} г. По регламенту не больше ${RULES.grams}. Даны три минуты, чтобы исправить.`, `Төреші роботты өлшеді: ${weightOf(setup)} г. Регламент бойынша ${RULES.grams} грамнан аспауы керек. Түзетуге үш минут берілді.`) }); sound.play()?.bad(); return }
    if (left < 0) { finish([]); return }
    const bouts = tour(setup, round); setBusy(true); setScore([0, 0]); setSay({ text: t('Робот сдан. Теперь его нельзя трогать до конца тура.', 'Робот тапсырылды. Енді тур біткенше оған тиюге болмайды.') })
    const next = (i: number) => fight(bouts[i]!, () => {
      const done = bouts.slice(0, i + 1), us = done.filter(b => b.won).length; setScore([us, done.length - us]); setSay({ tone: bouts[i]!.won ? 'ok' : 'no', text: why(bouts[i]!) })
      after(calm() || !scene.current ? 300 : 1500, () => { if (over.current) return; if (i + 1 < bouts.length) next(i + 1); else finish(bouts) })
    })
    next(0)
  }
  function finish(bouts: readonly Bout[]) {
    if (over.current) return
    over.current = true; const us = bouts.filter(b => b.won).length, them = bouts.length - us, won = us >= RULES.wins, kind = bouts.length ? reviewSumo(setup, round, bouts, read) : 'late'
    if (won) sound.play()?.win()
    onEnd({
      lesson: `sumo-${kind}`, intime: won, ...(!won && { stamp: kind === 'late' ? t('Не допущен', 'Жіберілмеді') : t('Поражение', 'Жеңіліс') }), title: won ? t('Барс проходит дальше', 'Барс келесі турға өтті') : kind === 'late' ? t('Карантин уже закрыт', 'Карантин жабылып қалды') : bouts.every(b => b.won || b.end === 'blind' || b.end === 'slid') ? t('Барс съехал с ринга сам', 'Барс рингтен өзі шығып кетті') : t(`${foe} сильнее в этом туре`, `Бұл турда ${foe} мықты болды`),
      story: kind === 'late' ? t('Робота нужно было сдать судьям до начала тура. Команда получила техническое поражение.', 'Роботты тур басталғанша төрешілерге тапсыру керек еді. Командаға техникалық жеңіліс жазылды.') : `${t('Счёт', 'Есеп')} ${us}:${them}. ` + why(bouts.find(b => b.won === won) ?? bouts[0]!),
      facts: [{ what: t('Проб на ринге', 'Рингтегі сынақ'), much: String(trials) }, { what: t('Вес, г', 'Салмағы, г'), much: String(weightOf(setup)) }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, left)) }],
      trick: kind === 'clean' ? t(`Сначала замерил поверхности, потом поставил порог между линией (${hall.white}) и полоской (${hall.strip}). Тренеры делают так в каждом новом зале: свет другой, и вчерашние числа не годятся.`, `Алдымен беттерді өлшеп, кейін шекті сызық (${hall.white}) пен жолақтың (${hall.strip}) арасына қойдың. Жаттықтырушылар әр жаңа залда солай істейді: жарық басқа, кешегі сандар жарамайды.`)
        : kind === 'guess' ? t(`Победа есть, но порог ты поставил без замеров. Белая линия сегодня даёт ${hall.white}, полоска ${hall.strip}. Две минуты с датчиком снимают догадки.`, `Жеңіс бар, бірақ шекті өлшемей қойдың. Бүгін ақ сызық ${hall.white}, жолақ ${hall.strip} береді. Датчикпен екі минут жұмыс болжамды қажет етпейді.`)
        : kind === 'line' ? t(`Порог должен стоять между линией (${hall.white}) и полоской (${hall.strip}). Ниже робот не увидит край, выше испугается полоски в центре.`, `Шек сызық (${hall.white}) пен жолақтың (${hall.strip}) арасында тұруы керек. Төмен болса, робот шетті көрмейді, жоғары болса, ортадағы жолақтан шошиды.`)
        : kind === 'brake' ? t('Скорость выбирают по тормозному пути. Он растёт как квадрат скорости: вдвое быстрее значит вчетверо дальше. Остановиться надо раньше, чем кончится линия в 2,5 см.', 'Жылдамдықты тежелу жолына қарап таңдайды. Ол жылдамдықтың квадратымен өседі: екі есе жылдам болса, төрт есе алыс. Ені 2,5 см сызық біткенше тоқтап үлгеру керек.')
        : kind === 'turn' ? t('После линии робот должен смотреть в центр. Маленький поворот ведёт вдоль края, а там подставлен борт. От края к центру нужно повернуть примерно на 135–165°.', 'Сызықтан кейін робот ортаға қарауы керек. Аз бұрылса, шетпен жүріп, бүйірін ашып береді. Шеттен ортаға шамамен 135–165° бұрылу керек.')
        : kind === 'weight' ? t('Толкает не мотор, а сцепление колёс. Оно зависит от веса, который давит на ведущие колёса. Поэтому груз добирают почти до 500 г и ставят над колёсами.', 'Итеретін мотор емес, дөңгелектің ілінісуі. Ол жетекші дөңгелекті басып тұрған салмаққа байланысты. Сондықтан жүкті 500 грамға жеткізіп, дөңгелектің үстіне қояды.')
        : t('Каждая проба стоит трёх минут. После пробы читай график: он показывает, что именно случилось. Меняй одну настройку и проверяй её.', 'Әр сынақ үш минут алады. Сынақтан кейін графикті оқы: ол нақты не болғанын көрсетеді. Бір баптауды өзгертіп, соны тексер.'),
    })
  }
  const min = t('мин', 'мин'), grams = weightOf(setup), mark = (n: number) => ({ insetInlineStart: n / TOP * 100 + '%' }), playing = score !== null, turn = setup.turn * Math.PI / 180, arrow = [Math.sin(turn), -Math.cos(turn)] as const
  return <div className="sl so" data-sumo-shift={rival.name} data-busy={busy || undefined} data-playing={playing || undefined}>
    <Coach kk={kk} goal={goal} tip={busy || playing ? null : coachSumo(t, { read, hall, setup, last: last && { bout: last.bout, same: last.setup === setup }, push: rivalPush(rival) })}/>
    <div className="sl-scene so-scene"><canvas ref={canvas} role="img" aria-label={t('Чёрный круглый ринг на столе. На нём два маленьких робота, вокруг школьники.', 'Үстел үстіндегі дөңгелек қара ринг. Онда екі шағын робот, айналасында оқушылар.')}/>
      {!has3d && <p>{t('3D здесь недоступно. Бой виден по графику датчика.', 'Мұнда 3D қолжетімсіз. Жекпе-жекті датчик графигінен көруге болады.')}</p>}
      <p className="so-score"><b>{t('Барс', 'Барс')}</b><output>{score ? `${score[0]} : ${score[1]}` : t('проба', 'сынақ')}</output><b>{foe}</b></p>
      {count > 0 && <span key={count} className="so-count" aria-hidden="true">{count}</span>}
      <SoundButton kk={kk} loud={sound.loud} flip={sound.flip}/></div>
    <div className="sl-desk">
      <p className="sl-say so-say" role="status" data-tone={say.tone}>{say.text || t('В том зале Барс побеждал, а здесь съезжает с ринга сам. Свет другой. Начни с датчика.', 'Барс басқа залда жеңіп жүрген, ал мұнда рингтен өзі шығып кетеді. Жарық басқа. Датчиктен баста.')}</p>
      {last && <Trace data={last.bout} limit={last.limit} at={at} kk={kk} label={t('Что видел датчик линии', 'Сызық датчигі не көрді')}/>}
      {(at !== null || playing) && last && <Program data={last.bout} at={at} setup={setup} kk={kk}/>}
      {!playing && at === null && <>
        <fieldset className="so-rule" data-rule="limit" disabled={busy}><legend>{t('Датчик меньше', 'Датчик мәні')} <output>{setup.limit}</output>{t(': это край', '-ден кіші болса: бұл шет')}</legend>
          <div className="so-scale" aria-hidden="true">{surfaces.filter(x => read.includes(x)).map(x => <i key={x} data-surface={x} style={mark(hall[x])}><b>{hall[x]}</b></i>)}<u style={mark(setup.limit)}/></div>
          <input type="range" data-sumo="limit" aria-label={t('Порог датчика линии', 'Сызық датчигінің шегі')} min={0} max={TOP} step={10} value={setup.limit} onChange={e => change({ limit: e.currentTarget.valueAsNumber })}/>
          <div className="so-reads">{surfaces.map(x => <button key={x} type="button" data-sumo-read={x} disabled={read.includes(x)} onClick={() => look(x)}><i data-surface={x} aria-hidden="true"/>{read.includes(x) ? `${names3[x]}: ${hall[x]}` : names3[x]} {!read.includes(x) && <small>{SUMO.read} {min}</small>}</button>)}</div></fieldset>
        <fieldset className="so-rule so-turn" data-rule="turn" disabled={busy}><legend>{t('Увидел край: назад и поворот на', 'Шетті көрсе: кері шегініп, бұрылу:')} <output>{setup.turn}°</output></legend>
          <svg viewBox="-34 -22 68 62" aria-hidden="true"><path className="so-edge" d="M-34 -4A60 60 0 0 1 34 -4"/><rect x="-7" y="1" width="14" height="14" rx="2.5"/><path className="so-way" d={`M0 8L${arrow[0] * 21} ${8 + arrow[1] * 21}`}/><circle cx={arrow[0] * 21} cy={8 + arrow[1] * 21} r="3.4"/></svg>
          <input type="range" data-sumo="turn" aria-label={t('Угол поворота от края', 'Шеттен бұрылу бұрышы')} min={15} max={180} step={15} value={setup.turn} onChange={e => change({ turn: e.currentTarget.valueAsNumber })}/></fieldset>
        <fieldset className="so-rule" data-rule="speed" disabled={busy}><legend>{t('Скорость', 'Жылдамдық')} <output>{comma(setup.speed)} {t('м/с', 'м/с')}</output></legend>
          <p className="so-fact" data-over={stopping(setup.speed) >= RING.line || undefined}>{t(`Тормозит за ${comma(stopping(setup.speed) * 100, 1)} см. Белая линия шириной ${comma(RING.line * 100, 1)} см.`, `${comma(stopping(setup.speed) * 100, 1)} см-де тоқтайды. Ақ сызықтың ені ${comma(RING.line * 100, 1)} см.`)}</p>
          <input type="range" data-sumo="speed" aria-label={t('Скорость робота', 'Робот жылдамдығы')} min={.2} max={.9} step={.05} value={setup.speed} onChange={e => change({ speed: +e.currentTarget.valueAsNumber.toFixed(2) })}/></fieldset>
        <fieldset className="so-rule" data-rule="ballast" disabled={busy}><legend>{t('Груз', 'Жүк')} <output>{setup.ballast} г</output>, {t('робот весит', 'робот салмағы')} <output data-over={grams > RULES.grams || undefined}>{grams} г</output></legend>
          <p className="so-fact" data-over={ourPush(setup) <= rivalPush(rival) || undefined}>{t(`Барс толкает на ${comma(ourPush(setup), 1)} Н, ${foe} на ${comma(rivalPush(rival), 1)} Н. Можно до ${RULES.grams} г.`, `Барс ${comma(ourPush(setup), 1)} Н, ${foe} ${comma(rivalPush(rival), 1)} Н күшпен итереді. ${RULES.grams} грамға дейін болады.`)}</p>
          <input type="range" data-sumo="ballast" aria-label={t('Груз в граммах', 'Жүк, грамм')} min={0} max={100} step={10} value={setup.ballast} onChange={e => change({ ballast: e.currentTarget.valueAsNumber })}/>
          <div className="so-seats" role="group" aria-label={t('Где стоит груз', 'Жүк қайда тұр')}>{seats.map(x => <button key={x} type="button" data-sumo-seat={x} aria-pressed={setup.seat === x} onClick={() => change({ seat: x })}>{x === 'nose' ? t('Спереди', 'Алдында') : x === 'wheels' ? t('Над колёсами', 'Дөңгелек үстінде') : t('Сзади', 'Артында')}</button>)}</div></fieldset>
        <div className="so-go"><button type="button" data-sumo-trial disabled={busy} onClick={trial}>{t('Проба на ринге', 'Рингте сынау')} <small>{SUMO.trial} {min}</small></button><button type="button" className="sh-main" data-sumo-fight disabled={busy} onClick={hand}>{t('Сдать робота и выйти на бой', 'Роботты тапсырып, жекпе-жекке шығу')}</button></div>
      </>}
      {playing && <button type="button" data-sumo-skip onClick={() => finish(tour(setup, round))}>{t('Сразу к итогу тура', 'Бірден тур қорытындысына')}</button>}
    </div>
  </div>
}
