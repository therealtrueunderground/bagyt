/** The technician's shift: seven parts, one of them is broken, and the truck leaves in half an hour. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { probe } from './engineering-model.mjs'
import { SoundMark } from './home-live'
import { lineSound, rememberSound, soundWanted, type SwitchableSound } from './line-sound'
import { LINE, lineShow, lineTask, parts, reviewSearch, troubleOf, type Part } from './shift-model'
import type { WorkProps } from './shift'
import { coachLine, suspects } from './shift-coach'
import { Coach } from './shift-kit'
import type { SortingLine } from './sorting-line'

const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const number = (n: number) => String(n).replace('.', ',')

export function LineShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const task = useMemo(() => lineTask(round), [round]), trouble = troubleOf(task.fault)
  const canvas = useRef<HTMLCanvasElement>(null), line = useRef<SortingLine | null>(null), noise = useRef<SwitchableSound | null>(null), pins = useRef<Partial<Record<Part, HTMLButtonElement | null>>>({})
  const [scene, setScene] = useState(true), [loud, setLoud] = useState(() => soundWanted(true)), [busy, setBusy] = useState(true)
  const [at, setAt] = useState<Part | null>(null), [read, setRead] = useState<Part[]>([]), [swapped, setSwapped] = useState<Part[]>([]), [say, setSay] = useState('')
  const [fixed, setFixed] = useState(false)

  const names: Record<Part, string> = { battery: t('Батарея', 'Батарея'), switch: t('Ключ', 'Қосқыш'), motor: t('Мотор', 'Мотор'), belt: t('Лента', 'Таспа'), sensor: t('Датчик', 'Датчик'), rule: t('Порог', 'Шек'), sorter: t('Плита', 'Плита') }
  const jobs: Record<Part, string> = {
    battery: t('Даёт ток всей линии', 'Бүкіл желіге ток береді'), switch: t('Пропускает ток к мотору', 'Токты моторға өткізеді'), motor: t('Крутит ленту', 'Таспаны айналдырады'), belt: t('Везёт коробки', 'Қораптарды тасиды'),
    sensor: t('Измеряет высоту коробки', 'Қорап биіктігін өлшейді'), rule: t('Решает, крупная ли коробка', 'Қорап үлкен бе, соны шешеді'), sorter: t('Поворачивает коробку в лоток', 'Қорапты науаға бұрады'),
  }
  const repairs: Record<Part, string> = {
    battery: t('Поставить новую батарею', 'Жаңа батарея қою'), switch: t('Заменить ключ', 'Қосқышты ауыстыру'), motor: t('Заменить мотор', 'Моторды ауыстыру'), belt: t('Натянуть ленту', 'Таспаны тарту'),
    sensor: t('Протереть и настроить датчик', 'Датчикті сүртіп, баптау'), rule: t(`Вернуть порог ${task.threshold} см`, `Шекті ${task.threshold} см-ге қайтару`), sorter: t('Починить плиту', 'Плитаны жөндеу'),
  }
  const seen = trouble === 'still' ? t('Линия стоит. Ни одна коробка не вышла.', 'Желі тұр. Бірде-бір қорап шықпады.') : trouble === 'floor' ? t('Лента едет, но коробки падают с конца линии на пол.', 'Таспа жүріп тұр, бірақ қораптар желінің шетінен еденге құлап жатыр.')
    : t('Лента едет, но крупные коробки падают в оранжевый лоток.', 'Таспа жүріп тұр, бірақ үлкен қораптар қызғылт сары науаға түсіп жатыр.')

  /** One measurement: a short value for the chain and a sentence that compares it with the norm. */
  function reading(part: Part): { short: string; full: string; bad: boolean } {
    const r = probe(task, part)
    if (r.value === null) return { short: '–', full: t('Линия стоит, поэтому мерить здесь пока нечего.', 'Желі тұр, сондықтан мұнда әзірге өлшейтін нәрсе жоқ.'), bad: false }
    if (part === 'sorter') {
      const stuck = task.fault === 'sorter'
      return stuck ? { short: t('стоит', 'тұр'), full: t('Команда «в зелёный» пришла, но колёса не повернулись.', '«Жасылға» деген бұйрық келді, бірақ дөңгелектер бұрылмады.'), bad: true }
        : { short: t('слушается', 'тыңдайды'), full: t('Пришла команда «в оранжевый», колёса повернулись в оранжевый. Плита выполняет то, что ей сказали.', '«Қызғылт сарыға» деген бұйрық келді, дөңгелектер солай бұрылды. Плита айтылғанды орындап тұр.'), bad: false }
    }
    const bad = r.value !== r.norm, v = number(Number(r.value)), n = number(Number(r.norm))
    if (part === 'battery') return { short: `${v} В`, full: bad ? t(`${v} В вместо ${n}. Батарея пуста.`, `${n} орнына ${v} В. Батарея бос.`) : t(`${v} В, как и должно быть.`, `${v} В, дәл солай болуы керек.`), bad }
    if (part === 'switch') return { short: `${v} В`, full: bad ? t(`После ключа ${v} В вместо ${n}.`, `Қосқыштан кейін ${n} орнына ${v} В.`) : t(`После ключа ${v} В. Ток проходит.`, `Қосқыштан кейін ${v} В. Ток өтіп тұр.`), bad }
    if (part === 'motor') return { short: `${v} А`, full: bad ? t(`Мотор берёт ${v} А вместо ${n}.`, `Мотор ${n} орнына ${v} А алып тұр.`) : t(`Мотор берёт ${v} А. Нагрузка обычная.`, `Мотор ${v} А алып тұр. Жүктеме қалыпты.`), bad }
    if (part === 'belt') return { short: bad ? t('стоит', 'тұр') : `${v} ${t('м/с', 'м/с')}`, full: bad ? t(`Лента стоит, а должна идти ${n} м/с.`, `Таспа тұр, ал ${n} м/с жүруі керек.`) : t(`Лента идёт ${v} м/с, как положено.`, `Таспа ${v} м/с жүріп тұр, солай болуы керек.`), bad }
    if (part === 'sensor') return { short: `${v} см`, full: bad ? t(`Коробка ${n} см, а датчик видит ${v}.`, `Қорап ${n} см, ал датчик ${v} деп көріп тұр.`) : t(`Коробка ${n} см, датчик видит ${v}.`, `Қорап ${n} см, датчик те ${v} деп көріп тұр.`), bad }
    return { short: `${v} см`, full: bad ? t(`Стоит порог ${v} см, а по заданию ${n}.`, `Шек ${v} см тұр, ал тапсырма бойынша ${n}.`) : t(`Порог ${v} см, как в задании.`, `Шек ${v} см, тапсырмадағыдай.`), bad }
  }

  const landed = useRef<() => void>(() => undefined)
  function play(repaired: boolean, then: () => void) {
    const show = lineShow(task, repaired)
    setBusy(true); landed.current = () => { landed.current = () => undefined; setBusy(false); then() }
    if (!line.current || calm()) { if (show.ways) line.current?.rest(show.ways, show.limit); window.setTimeout(() => landed.current(), 500); return }
    line.current.look(null); line.current.play(show.ways, show.limit, show.seen)
    if (!show.ways) window.setTimeout(() => landed.current(), 1500)
  }
  useEffect(() => {
    let live = true
    if (loud && !noise.current) noise.current = lineSound()
    const first = () => play(false, () => undefined)
    void import('./sorting-line').then(({ sortingLine }) => {
      if (!live || !canvas.current) return
      line.current = sortingLine(canvas.current, {
        onDone: () => landed.current(), sound: () => noise.current,
        onPlaces: points => { for (const { place, x, y } of points) { const pin = pins.current[place]; if (pin) pin.style.translate = `${Math.round(x)}px ${Math.round(y)}px` } },
      }, { limitWord: t('порог', 'шек') })
      first()
    }).catch(() => { if (live) { setScene(false); first() } })
    return () => { live = false; landed.current = () => undefined; line.current?.dispose(); line.current = null; noise.current?.close(); noise.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one scene for one shift
  }, [])

  /** On a small scene the round targets overlap: the finger means the number closest to it, not the button that lies on top. */
  function nearest(part: Part, e: { detail: number; clientX: number; clientY: number }): Part {
    if (!e.detail) return part
    const far = (p: Part) => { const r = pins.current[p]?.getBoundingClientRect(); return r?.width ? Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY) : Infinity }
    return parts.reduce((best, p) => far(p) < far(best) ? p : best, part)
  }
  function choose(part: Part) { setAt(part); setSay(''); if (!busy) line.current?.look(part) }
  function measure(part: Part) { spend(LINE.measure); setRead([...read, part]); setSay(reading(part).full) }
  function repair(part: Part) {
    const used = [...swapped, part], after = left - LINE.repair, good = part === task.fault
    spend(LINE.repair); setSwapped(used); setSay(t('Запускаю линию…', 'Желіні іске қосып жатырмын…'))
    if (good) setFixed(true)
    play(good, () => {
      if (!good) { setSay(t(`Не помогло. ${seen}`, `Көмектеспеді. ${seen}`)); return }
      const review = reviewSearch(task.fault, read, used), intime = after >= 0
      onEnd({
        lesson: review.kind === 'guessed' ? 'line-guessed' : review.kind === 'needless' ? trouble === 'still' ? 'line-early' : 'line-working' : review.kind === 'walked' ? 'line-walked' : 'line-clean',
        intime, title: intime ? t('Машина ушла вовремя', 'Көлік уақытында кетті') : t('Линия работает, но машина уже ушла', 'Желі жұмыс істеп тұр, бірақ көлік кетіп қалды'),
        story: intime ? t(`Причина: ${names[task.fault].toLowerCase()}. Все шесть коробок легли в свои лотки.`, `Себебі: ${names[task.fault].toLowerCase()}. Алты қораптың бәрі өз науасына түсті.`)
          : t(`Причина: ${names[task.fault].toLowerCase()}. Заказы уедут завтра, и клиентам придётся звонить.`, `Себебі: ${names[task.fault].toLowerCase()}. Тапсырыстар ертең кетеді, клиенттерге қоңырау шалуға тура келеді.`),
        facts: [{ what: t('Замеров', 'Өлшеу'), much: String(read.length) }, { what: t('Ремонтов', 'Жөндеу'), much: String(used.length) }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, after)) }],
        trick: review.kind === 'guessed' ? t('Ты менял детали наугад. На складе это дорого: замер стоит 3 минуты, а лишняя замена 6 минут и деталь.', 'Бөлшектерді болжап ауыстырдың. Қоймада бұл қымбат: өлшеу 3 минут, ал артық ауыстыру 6 минут пен бір бөлшек.')
          : review.kind === 'needless' ? trouble === 'still' ? t(`Линия стояла, значит дело в питании или движении. Датчик, порог и плиту проверять было рано: лишних замеров ${review.count}.`, `Желі тұрды, демек мәселе қуатта не қозғалыста. Датчикті, шекті, плитаны тексеру ерте еді: артық өлшеу ${review.count}.`)
            : t(`Лента ехала, значит батарея, ключ и мотор были исправны. Эти замеры (${review.count}) можно было не делать. Опытный наладчик сначала смотрит, что уже работает.`, `Таспа жүріп тұрды, демек батарея, қосқыш, мотор дұрыс еді. Бұл өлшеулерді (${review.count}) жасамауға да болатын. Тәжірибелі баптаушы алдымен не жұмыс істеп тұрғанын қарайды.`)
          : review.kind === 'walked' ? t('Ты шёл по цепи от начала. Можно быстрее: начни с середины. Один замер после ключа сразу исключает половину причин.', 'Тізбекті басынан тексердің. Тезірек те болады: ортасынан баста. Қосқыштан кейінгі бір өлшеу себептердің жартысын бірден алып тастайды.')
          : t(`Ты нашёл причину за ${review.count === 1 ? 'один замер' : `${review.count} замера`} и не трогал исправное. Именно так ищут поломку опытные наладчики: каждый замер отсекает часть причин.`, `Себепті ${review.count} өлшеумен таптың, дұрыс бөлшектерге тиіспедің. Тәжірибелі баптаушы ақауды дәл осылай іздейді: әр өлшеу себептердің бір бөлігін алып тастайды.`),
      })
    })
  }
  const bad = Object.fromEntries(read.map(part => [part, reading(part).bad])), under = suspects(trouble, bad, swapped), free = under.length > 0 && !fixed
  const shown = at && read.includes(at) ? reading(at) : null
  return <div className="sl" data-line-shift={task.fault} data-busy={busy || undefined} data-fixed={fixed || undefined}>
    <Coach kk={lang === 'kk'} goal={goal} tip={busy || !free ? null : coachLine(t, { trouble, left: under, read, at, names })}/>
    <div className="sl-scene"><canvas ref={canvas} role="img" aria-label={t('Линия сортировки в 3D. Её можно поворачивать.', 'Сұрыптау желісі 3D-де. Оны бұруға болады.')}/>
      {scene ? parts.map(part => <button key={part} ref={node => { pins.current[part] = node }} type="button" className="sl-pin" data-n={parts.indexOf(part) + 1} data-out={free && !under.includes(part) || undefined} aria-label={names[part]} aria-pressed={at === part} data-pin={part} disabled={busy}
        data-read={read.includes(part) ? reading(part).bad ? 'bad' : 'ok' : undefined} onClick={e => choose(nearest(part, e))}/>) : <p>{t('3D здесь недоступно. Выбирай детали в цепи ниже.', 'Мұнда 3D қолжетімсіз. Бөлшектерді төмендегі тізбектен таңда.')}</p>}
      <button type="button" className="hl-sound" aria-pressed={loud} aria-label={loud ? t('Выключить звук линии', 'Желінің дыбысын өшіру') : t('Включить звук линии', 'Желінің дыбысын қосу')}
        onClick={() => { const on = !loud; setLoud(on); rememberSound(on); if (on && !noise.current) noise.current = lineSound(); noise.current?.set(on) }}><SoundMark on={loud}/></button></div>
    <div className="sl-desk">
      <p className="sl-seen">{seen}</p>
      <ol className="sl-chain" aria-label={t('Цепь линии от питания до лотков', 'Қуаттан науаға дейінгі желі тізбегі')}>{parts.map(part => { const known = read.includes(part) ? reading(part) : null; return <li key={part}>
        <button type="button" data-part={part} data-out={free && !under.includes(part) || undefined} aria-pressed={at === part} data-read={known ? known.bad ? 'bad' : 'ok' : undefined} disabled={busy} onClick={() => choose(part)}><i aria-hidden="true">{parts.indexOf(part) + 1}</i><span>{names[part]}</span>{known && <b>{known.short}</b>}<small>{jobs[part]}</small></button></li> })}</ol>
      <div className="sl-tool">{at ? <><h2>{names[at]}</h2>
        <div><button type="button" className="sh-main" data-measure disabled={busy || read.includes(at)} onClick={() => measure(at)}>{read.includes(at) ? t('Уже измерено', 'Өлшенді') : t('Измерить', 'Өлшеу')} <small>{LINE.measure} {t('мин', 'мин')}</small></button>
          <button type="button" data-repair disabled={busy || swapped.includes(at)} onClick={() => repair(at)}>{repairs[at]} <small>{LINE.repair} {t('мин', 'мин')}</small></button></div></>
        : <p>{busy ? t('Смотри, что происходит на линии.', 'Желіде не болып жатқанын қара.') : t('Выбери деталь на линии или в цепи.', 'Желіден не тізбектен бөлшекті таңда.')}</p>}
        <p className="sl-say" role="status" data-tone={shown && say === shown.full ? shown.bad ? 'no' : 'ok' : undefined}>{say}</p></div>
    </div>
  </div>
}
