/** The programmer in a metal workshop: the cutting program needs five bars and the store has four. */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { coachCut } from './shift-coach'
import { Coach, SoundButton, calm, comma, many, useAlive, useSound } from './shift-kit'
import type { WorkProps } from './shift'
import type { CutScene } from './cut-scene'
import { CUT, exchange, free, orders, pack, paintOf, piecesOf, placings, reviewCut, saw, type Order, type Place, type Plan } from './cut-model'

const metres = (mm: number) => comma(mm / 1000, 1)
export function CutShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const kk = lang === 'kk', t = (ru: string, kz: string) => kk ? kz : ru, min = t('мин', 'мин'), pieces = piecesOf(round)
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<CutScene | null>(null), { alive, after } = useAlive(), sound = useSound(), over = useRef(false)
  const [has3d, setHas3d] = useState(true), [busy, setBusy] = useState(true), [order, setOrder] = useState<Order>('list'), [place, setPlace] = useState<Place>('last'), [kerf, setKerf] = useState(0), [tested, setTested] = useState(false)
  const [plan, setPlan] = useState<Plan>([]), [used, setUsed] = useState(0), [stale, setStale] = useState(false), [held, setHeld] = useState<number | null>(null), [swaps, setSwaps] = useState(0), [made, setMade] = useState<Record<number, 'ok' | 'short'>>({}), [cutting, setCutting] = useState(false), [say, setSay] = useState<{ text: string; tone?: 'ok' | 'no' }>({ text: '' })
  useEffect(() => {
    void import('./cut-scene').then(({ cutScene }) => { if (!alive.current || !canvas.current) return; scene.current = cutScene(canvas.current, calm(), sound.play); setBusy(false) }).catch(() => { if (alive.current) { setHas3d(false); setBusy(false) } })
    return () => { scene.current?.dispose(); scene.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one scene for one shift
  }, [])
  const bars = (n: number) => t(`${n} ${many(n, 'пруток', 'прутка', 'прутков')}`, `${n} шыбық`)
  function test() { setBusy(true); spend(CUT.test); setSay({ text: t('Режу обрезок длиной ровно 1000 мм…', 'Ұзындығы дәл 1000 мм қалдықты кесіп жатырмын…') }); const then = () => { setBusy(false); setTested(true); setSay({ text: t('Было 1000 мм. Получилось 560 мм и 437 мм. Остальное диск превратил в искры и пыль.', '1000 мм болды. 560 мм және 437 мм шықты. Қалғанын диск ұшқын мен шаңға айналдырды.') }) }; if (scene.current) scene.current.test(then); else after(200, then) }
  function change(act: () => void) { act(); setStale(plan.length > 0); setHeld(null) }
  function run() {
    const next = pack(pieces, order, place, kerf); setBusy(true); spend(CUT.run); setStale(false); setHeld(null); setPlan(next); setUsed(0); setSay({ text: t('Программа раскладывает детали…', 'Бағдарлама бөлшектерді орналастырып жатыр…') })
    const sequence = pieces.length, step = (n: number) => { setUsed(n); if (n < sequence) after(calm() ? 1 : 130, () => { sound.play()?.tap(); step(n + 1) }); else { setBusy(false); const extra = next.length - CUT.stock; if (extra <= 0) sound.play()?.good(); setSay(extra > 0 ? { tone: 'no', text: t(`Программе нужно ${bars(next.length)}, а на складе ${CUT.stock}. Она кладёт детали по очереди и не передумывает. Ты можешь: поменяй детали местами.`, `Бағдарламаға ${bars(next.length)} керек, ал қоймада ${CUT.stock} ғана бар. Ол бөлшектерді кезекпен салып, райынан қайтпайды. Ал сен қайта аласың: бөлшектердің орнын ауыстыр.`) } : { tone: 'ok', text: t(`По расчёту всё помещается в ${bars(next.length)}.`, `Есеп бойынша бәрі ${bars(next.length)} ішіне сыяды.`) }) } }
    step(0)
  }
  function moveTo(to: { piece: number } | { bar: number }) {
    if (held === null) return
    const result = exchange(plan, held, to, kerf); setHeld(null)
    if (!result.plan) { sound.play()?.bad(); setSay({ tone: 'no', text: t(`Не помещается: не хватает ${result.lack} мм.`, `Сыймайды: ${result.lack} мм жетпейді.`) }); return }
    if (result.plan === plan) return
    spend(CUT.swap); setSwaps(swaps + 1); setPlan(result.plan); sound.play()?.clang(.2); const extra = result.plan.length - CUT.stock
    if (extra <= 0) { sound.play()?.good(); setSay({ tone: 'ok', text: t('Пятый пруток больше не нужен. Компьютер этого не нашёл, а ты нашёл.', 'Бесінші шыбық енді керек емес. Мұны компьютер таппады, сен таптың.') }) } else setSay({ text: t('Поменял. Смотри, где собралось свободное место.', 'Ауыстырдым. Бос орын қай жерде жиналғанын қара.') })
  }
  function pick(id: number) { if (held === null) { setHeld(id); sound.play()?.tap() } else if (held === id) setHeld(null); else moveTo({ piece: id }) }
  function launch() {
    const real = saw(plan), kind = reviewCut(plan, left); setBusy(true); setCutting(true); setHeld(null); setSay({ text: t('Пила пошла. Программу уже не остановить.', 'Ара іске қосылды. Енді бағдарламаны тоқтату мүмкін емес.') }); canvas.current?.closest('.sl')?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' })
    const end = () => {
      if (over.current) return
      over.current = true; const ok = kind === 'clean'; if (ok) sound.play()?.win(); const waste = comma(real.waste * 100, 1), short = real.short[0], total = pieces.length, good = total - real.short.length - real.missing.length
      onEnd({
        lesson: `cut-${kind}`, intime: ok, ...(kind === 'kerf' && { stamp: t('Брак', 'Ақау') }), ...(kind === 'stock' && { stamp: t('Не хватило', 'Жетпей қалды') }),
        title: ok ? t('Каркас уехал целиком', 'Қаңқа толық жөнелтілді') : kind === 'kerf' ? t('Деталь короче чертежа', 'Бөлшек сызбадан қысқа') : kind === 'stock' ? t('Прутки кончились раньше деталей', 'Шыбық бөлшектен бұрын таусылды') : t('Детали готовы, машина уехала', 'Бөлшектер дайын, көлік кетіп қалды'),
        story: ok ? t(`Все ${total} деталей вышли из четырёх прутков. Монтажники соберут навес над школьным двором сегодня.`, `Барлық ${total} бөлшек төрт шыбықтан шықты. Монтаждаушылар мектеп ауласындағы қалқаны бүгін құрастырады.`)
          : kind === 'kerf' ? t(`Деталь ${metres(short!.piece.mm)} м вышла короче на ${short!.short} мм и не встала на болты. В программе ширина реза была ${kerf} мм, а диск съедает ${CUT.kerf} мм каждый раз.`, `${metres(short!.piece.mm)} м бөлшек ${short!.short} мм қысқа шығып, бұрандамаға отырмады. Бағдарламада кесу ені ${kerf} мм болды, ал диск әр жолы ${CUT.kerf} мм жейді.`)
          : kind === 'stock' ? t(`Четыре прутка разрезаны, а деталей не хватает: ${real.missing.map(p => metres(p.mm) + ' м').join(', ')}. Новый металл привезут через неделю.`, `Төрт шыбық кесілді, бірақ жетпейтін бөлшек бар: ${real.missing.map(p => metres(p.mm) + ' м').join(', ')}. Жаңа металл бір аптадан кейін келеді.`)
          : t('Раскрой верный, но погрузка закончилась раньше пилы.', 'Пішу дұрыс, бірақ кесіп болғанша көлік жүріп кетті.'),
        facts: [{ what: t('Готовых деталей', 'Дайын бөлшек'), much: t(`${good} из ${total}`, `${total}-тен ${good}`) }, { what: t('Ушло в отход', 'Қалдыққа кеткені'), much: waste + '%' }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, left)) }],
        trick: ok ? t(`Правило быстрое, но жадное: оно берёт лучшее сейчас и не возвращается. Ты начал с его плана и поправил (обменов: ${swaps}). Так работают и настоящие программы раскроя: быстрый план, потом тысячи попыток поменять детали местами.`, `Ереже жылдам, бірақ ашкөз: дәл қазір ең жақсысын алады да, артқа қайтпайды. Сен оның жоспарынан бастап, түзеттің (ауыстыру саны: ${swaps}). Нағыз пішу бағдарламалары да солай істейді: алдымен жылдам жоспар, кейін бөлшектердің орнын мыңдаған рет ауыстырып көреді.`)
          : kind === 'kerf' ? t('Любой рез превращает часть металла в пыль. Сначала режут пробный кусок, меряют обе половины и вписывают разницу в программу. На трёх резах набегает почти сантиметр.', 'Әр кесу металдың бір бөлігін шаңға айналдырады. Алдымен сынақ кесінді кесіп, екі жартысын өлшейді де, айырмасын бағдарламаға жазады. Үш кесуде бір сантиметрге жуық жиналады.')
          : kind === 'stock' ? t('Посмотри, у каких прутков остались большие хвосты. Обмен собирает мелкие остатки в одном прутке, и туда помещается последняя деталь.', 'Қай шыбықта үлкен қалдық тұрғанын қара. Ауыстыру ұсақ қалдықтарды бір шыбыққа жинайды, сонда соңғы бөлшек сыяды.')
          : t('Все девять сочетаний правил здесь дают пять прутков. Возьми «длинные первыми» и сразу переходи к обменам: коротким деталям легче найти место в конце.', 'Мұнда ережелердің тоғыз тіркесі де бес шыбық береді. «Ұзындары алдымен» дегенді алып, бірден ауыстыруға көш: қысқа бөлшекке соңында орын табу оңай.'),
      })
    }
    if (scene.current) scene.current.run(real.bars, mm => paintOf(pieces, mm), { part: m => setMade(all => ({ ...all, [m.piece.id]: m.short ? 'short' : 'ok' })), then: end }); else { setMade(Object.fromEntries(real.bars.flatMap(b => b.parts).map(m => [m.piece.id, m.short ? 'short' : 'ok']))); after(300, end) }
  }
  const queue = order === 'list' ? pieces : [...pieces].sort((a, b) => order === 'long' ? b.mm - a.mm || a.id - b.id : a.mm - b.mm || a.id - b.id), shown = new Set(queue.slice(0, used).map(p => p.id)), rows = Math.max(CUT.stock, plan.length)
  const orderName: Record<Order, string> = { list: t('по списку', 'тізім бойынша'), long: t('длинные первыми', 'ұзындары алдымен'), short: t('короткие первыми', 'қысқалары алдымен') }, placeName: Record<Place, string> = { last: t('только в последний пруток', 'тек соңғы шыбыққа'), first: t('в первый, где помещается', 'сыятын бірінші шыбыққа'), tight: t('где останется меньше места', 'орын ең аз қалатын жерге') }
  return <div className="sl ct" data-cut-shift data-busy={busy || undefined} data-cutting={cutting || undefined} data-bars={plan.length || undefined}>
    <Coach kk={kk} goal={goal} tip={busy || cutting ? null : coachCut(t, { tested, kerf, order, place, plan, stale, held, metres })}/>
    <div className="sl-scene ct-scene"><canvas ref={canvas} role="img" aria-label={t('Цех. Стальной пруток лежит на роликах перед отрезной пилой.', 'Цех. Болат шыбық кескіш араның алдында роликтерде жатыр.')}/>
      {!has3d && <p>{t('3D здесь недоступно. План раскроя виден на схеме.', 'Мұнда 3D қолжетімсіз. Пішу жоспары сызбада көрінеді.')}</p>}<SoundButton kk={kk} loud={sound.loud} flip={sound.flip}/></div>
    <div className="sl-desk">
      <p className="sl-say" role="status" data-tone={say.tone}>{say.text || t(`Нужно ${pieces.length} деталей. На складе четыре прутка по 11,7 м. Собери программу и прогони её на экране.`, `${pieces.length} бөлшек керек. Қоймада 11,7 метрлік төрт шыбық бар. Бағдарламаны құрастырып, экранда жүргізіп көр.`)}</p>
      <div className="ct-plan" style={{ '--rows': rows } as CSSProperties} data-stale={stale || undefined} role="group" aria-label={t('План раскроя', 'Пішу жоспары')}>
        {Array.from({ length: rows }, (_, i) => { const row = plan[i] ?? [], space = free(row, kerf); return <div key={i} className="ct-bar" data-none={i >= CUT.stock || undefined}><span>{i >= CUT.stock ? t('нет', 'жоқ') : i + 1}</span><div>
          {row.filter(p => shown.has(p.id)).map(p => <button key={p.id} type="button" data-piece={p.id} data-made={made[p.id]} aria-pressed={held === p.id} aria-label={t(`Деталь ${metres(p.mm)} м, пруток ${i + 1}`, `${metres(p.mm)} м бөлшек, ${i + 1}-шыбық`)} disabled={busy || cutting} style={{ '--long': p.mm, '--paint': paintOf(pieces, p.mm) } as CSSProperties} onClick={() => pick(p.id)}>{metres(p.mm)}</button>)}
          {used >= pieces.length && space > 0 && <button type="button" className="ct-free" data-free={i} style={{ '--long': space } as CSSProperties} disabled={busy || cutting || held === null} aria-label={t(`Свободно ${space} мм, пруток ${i + 1}`, `Бос орын ${space} мм, ${i + 1}-шыбық`)} onClick={() => moveTo({ bar: i })}>{space >= 1100 ? metres(space) : ''}</button>}</div></div> })}</div>
      {!cutting && <>
        <p className="ct-hint">{held !== null ? t('Теперь выбери деталь для обмена или свободное место.', 'Енді ауыстыратын бөлшекті немесе бос орынды таңда.') : plan.length ? t(`Нажми деталь, потом другую: они поменяются. Обмен ${CUT.swap} мин.`, `Бөлшекті бас, кейін екіншісін: орындары ауысады. Ауыстыру ${CUT.swap} мин.`) : t('Здесь появится план.', 'Жоспар осында шығады.')}</p>
        <fieldset className="ct-rule" disabled={busy}><legend>{t('Брать детали', 'Бөлшектерді алу')}</legend>{orders.map(o => <button key={o} type="button" data-cut-order={o} aria-pressed={order === o} onClick={() => change(() => setOrder(o))}>{orderName[o]}</button>)}</fieldset>
        <fieldset className="ct-rule" disabled={busy}><legend>{t('Класть', 'Салу')}</legend>{placings.map(p => <button key={p} type="button" data-cut-place={p} aria-pressed={place === p} onClick={() => change(() => setPlace(p))}>{placeName[p]}</button>)}</fieldset>
        <fieldset className="so-rule ct-kerf" disabled={busy}><legend>{t('Ширина реза', 'Кесу ені')} <output>{kerf} мм</output></legend><input type="range" data-cut-kerf aria-label={t('Ширина реза в миллиметрах', 'Кесу ені, миллиметр')} min={0} max={6} step={1} value={kerf} onChange={e => { const value = e.currentTarget.valueAsNumber; change(() => setKerf(value)) }}/>
          <button type="button" data-cut-test disabled={tested} onClick={test}>{tested ? '1000 → 560 + 437' : t('Пробный рез', 'Сынақ кесу')} {!tested && <small>{CUT.test} {min}</small>}</button></fieldset>
        <div className="so-go"><button type="button" data-cut-run disabled={busy} onClick={run}>{t('Прогнать программу', 'Бағдарламаны жүргізу')} <small>{CUT.run} {min}</small></button><button type="button" className="sh-main" data-cut-launch disabled={busy || !plan.length || stale} onClick={launch}>{t('Пустить пилу', 'Араны қосу')}</button></div></>}
    </div>
  </div>
}
