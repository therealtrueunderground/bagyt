/** The electrician's shift: one burnt lamp of sixteen, a live wire and a concert in twenty-five minutes. */
import { useEffect, useRef, useState } from 'react'
import { reaches, search, useful } from './garland.mjs'
import type { LampsScene } from './lamps-scene'
import { lampAt, lampNumbers } from './lamps-shape'
import { WIRE, burntLamp, reviewWire } from './shift-model'
import type { WorkProps } from './shift'
import { coachLamps } from './shift-coach'
import { Coach } from './shift-kit'

const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
/** The wire of the plan runs through the middle of every cell, the way it runs over the stage. */
const snake = 'M0 .5H3.5Q3.9 .5 3.9 1T3.5 1.5H.5Q.1 1.5 .1 2T.5 2.5H3.5Q3.9 2.5 3.9 3T3.5 3.5H.5'

export function LampsShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, burnt = burntLamp(round), minutes = (n: number) => `${n} ${t('мин', 'мин')}`
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<LampsScene | null>(null), alive = useRef(true), pick = useRef<(lamp: number) => void>(() => undefined)
  const [has3d, setHas3d] = useState(true), [at, setAt] = useState<number | null>(null), [measured, setMeasured] = useState<readonly number[]>([]), [swapped, setSwapped] = useState<readonly number[]>([])
  const [live, setLive] = useState(true), [busy, setBusy] = useState(false), [lit, setLit] = useState(false), [say, setSay] = useState<{ text: string; tone?: 'ok' | 'no' }>({ text: '' })
  useEffect(() => {
    alive.current = true
    void import('./lamps-scene').then(({ lampsScene }) => { if (alive.current && canvas.current) scene.current = lampsScene(canvas.current, lamp => pick.current(lamp), [t('НЕ ВКЛЮЧАТЬ!', 'ҚОСПА!'), t('Работают люди', 'Адамдар жұмыс істеп жатыр')], calm()) }).catch(() => { if (alive.current) setHas3d(false) })
    return () => { alive.current = false; scene.current?.dispose(); scene.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one scene for one shift
  }, [])

  const after = (ms: number, then: () => void) => window.setTimeout(() => { if (alive.current) then() }, ms)
  function go(lamp: number, work: 'measure' | 'swap', then: () => void) {
    setBusy(true); const done = () => { setBusy(false); then() }
    if (!scene.current) after(300, done); else scene.current.visit(lamp, work, done)
  }
  function choose(lamp: number) { if (busy || lit) return; setAt(lamp); setSay({ text: '' }); scene.current?.choose(lamp) }
  pick.current = choose
  function measure(lamp: number) {
    const known = !useful(search(burnt, measured), lamp), yes = reaches(burnt, lamp)
    spend(WIRE.measure); setSay({ text: t('Поднимаюсь к проводу…', 'Сымға көтеріліп барамын…') })
    go(lamp, 'measure', () => {
      setMeasured([...measured, lamp]); scene.current?.mark(lamp, yes)
      setSay({ tone: yes ? 'ok' : 'no', text: (yes ? t(`За лампой ${lamp} есть ${WIRE.volts} В: сюда напряжение доходит.`, `${lamp}-шамнан кейін ${WIRE.volts} В бар: кернеу осы жерге жетеді.`) : t(`За лампой ${lamp} пусто, 0 В: сюда напряжение не доходит.`, `${lamp}-шамнан кейін 0 В: кернеу бұл жерге жетпейді.`)) + (known ? ' ' + t('Это уже следовало из того, что известно.', 'Мұны алдыңғы өлшеулерден-ақ білуге болатын еді.') : '') })
    })
  }
  function swap(lamp: number) {
    if (live) { setBusy(true); setSay({ tone: 'no', text: t('Щёлкнула защита. Провод был под напряжением!', 'Қорғаныс сарт етті. Сымда кернеу бар еді!') }); scene.current?.power(false); after(1400, () => finish('live', left, swapped)); return }
    spend(WIRE.swap); setSay({ text: t(`Меняю лампу ${lamp}…`, `${lamp}-шамды ауыстырып жатырмын…`) })
    go(lamp, 'swap', () => { setSwapped([...swapped, lamp]); setSay({ text: t(`Новая лампа ${lamp} на месте. Включи автомат и проверь.`, `Жаңа ${lamp}-шам орнында. Автоматты қосып, тексер.`) }) })
  }
  function toggle() {
    const next = !live, now = left - (next ? WIRE.on : WIRE.off); spend(next ? WIRE.on : WIRE.off); setLive(next); scene.current?.power(next)
    if (!next) { setSay({ text: t('Автомат выключен, плакат висит, указатель показывает 0 В. Теперь лампу можно менять.', 'Автомат өшірілді, плакат ілулі, кернеу көрсеткішінде 0 В. Енді шамды ауыстыруға болады.') }); return }
    if (!swapped.includes(burnt)) { setSay(swapped.length ? { tone: 'no', text: t(`Гирлянда не загорелась. Лампа ${swapped.at(-1)} была целой.`, `Гирлянда жанбады. ${swapped.at(-1)}-шам бүтін екен.`) } : { text: t('Автомат включён. Можно мерить.', 'Автомат қосылды. Өлшеуге болады.') }); return }
    setLit(true); setBusy(true); setSay({ tone: 'ok', text: t('Горит!', 'Жанды!') }); const end = () => finish('done', now, swapped)
    if (!scene.current || calm()) { scene.current?.shine(() => undefined); after(900, end) } else scene.current.shine(end)
  }
  function finish(how: 'live' | 'done', rest: number, changed: readonly number[]) {
    const kept = [{ what: t('Замеров', 'Өлшеу'), much: String(measured.length) }, { what: t('Ламп заменено', 'Ауыстырылған шам'), much: String(changed.length) }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, rest)) }]
    if (how === 'live') {
      onEnd({ lesson: 'lamps-live', intime: false, stamp: t('Снят с работ', 'Жұмыстан шеттетілді'), title: t('Защита сработала раньше беды', 'Қорғаныс апаттан бұрын іске қосылды'),
        story: t('Ты взялся за лампу под напряжением 220 В. Автоматика успела отключить ток, но мастер снял тебя с подъёмника. Гирлянду чинит другой электрик.', '220 В кернеу тұрған шамға қол салдың. Автоматика токты өшіріп үлгерді, бірақ шебер сені көтергіштен түсірді. Гирлянданы басқа электрик жөндеп жатыр.'), facts: kept,
        trick: t('Тёмная гирлянда не значит безопасная: до сгоревшей лампы в проводе всё те же 220 В. Поэтому сначала выключают автомат, вешают плакат и проверяют указателем, что напряжения нет. И только потом берутся за лампу.', 'Қараңғы гирлянда қауіпсіз деген сөз емес: күйген шамға дейін сымда сол 220 В тұр. Сондықтан алдымен автоматты өшіріп, плакат іліп, кернеу көрсеткішімен кернеудің жоқтығын тексереді. Содан кейін ғана шамға қол тигізеді.') })
      return
    }
    const review = reviewWire(burnt, measured, changed), intime = rest >= 0, { kind, count } = review
    onEnd({
      lesson: kind === 'halves' ? 'lamps-clean' : `lamps-${kind}`, intime, title: intime ? t('Оркестр вышел под огни', 'Оркестр жарқыраған гирлянда астында өнер көрсетті') : t('Гирлянда горит, но концерт начался в темноте', 'Гирлянда жанды, бірақ концерт қараңғыда басталды'),
      story: intime ? t(`Перегорела лампа ${burnt}. До неё напряжение доходило, после неё уже нет, поэтому погасли все шестнадцать.`, `${burnt}-шам күйіп кеткен. Кернеу оған дейін жетіп тұрды, одан кейін жоқ, сондықтан он алтысы да сөнді.`)
        : t(`Перегорела лампа ${burnt}. Первые песни играли при свете телефонов.`, `${burnt}-шам күйіп кеткен. Алғашқы әндер телефон жарығымен ойналды.`), facts: kept,
      trick: kind === 'guessed' ? t('Ты менял лампы наугад. Каждая попытка стоит шести минут: выключить, заменить, включить. Замер стоит трёх и ничего не портит.', 'Шамдарды тұспалдап ауыстырдың. Әр әрекет алты минут алады: өшіру, ауыстыру, қосу. Ал өлшеу үш минут, әрі ештеңені бүлдірмейді.')
        : kind === 'needless' ? t(`Ответ некоторых замеров был известен заранее, таких ${count}. Если за лампой 8 есть напряжение, то и до неё всё цело. Мерь только там, где ещё не знаешь.`, `Кейбір өлшеудің жауабы алдын ала белгілі еді, ондай өлшеу саны: ${count}. 8-шамнан кейін кернеу болса, оған дейінгінің бәрі бүтін. Тек әлі білмейтін жерді өлше.`)
        : kind === 'steps' ? t(`Ты нашёл лампу, замеров: ${count}. Можно быстрее: мерь посередине того, что осталось. 16, 8, 4, 2, 1: четырёх замеров хватит всегда.`, `Шамды таптың, өлшеу саны: ${count}. Тезірек те болады: қалғанның ортасынан өлше. 16, 8, 4, 2, 1: төрт өлшеу әрқашан жетеді.`)
        : kind === 'luck' ? t(`Ты нашёл лампу, замеров: ${count}. В этот раз повезло с местом. А если каждый раз делить остаток пополам, четырёх замеров хватит при любой поломке.`, `Шамды таптың, өлшеу саны: ${count}. Бұл жолы жолың болды. Ал қалғанын әр жолы қақ бөлсең, кез келген ақауға төрт өлшеу жетеді.`)
        : t('Четыре замера, и каждый отбрасывал половину ламп: 16, 8, 4, 2, 1. Так же ищут обрыв в длинном кабеле и ошибку в программе.', 'Төрт өлшеу, әрқайсысы шамдардың жартысын алып тастады: 16, 8, 4, 2, 1. Ұзын кабельдің үзілген жерін де, бағдарламадағы қатені де осылай іздейді.'),
    })
  }
  const last = measured.at(-1), volts = lit ? `${WIRE.volts} В` : !live ? '0 В' : last === undefined ? '– – –' : reaches(burnt, last) ? `${WIRE.volts} В` : '0 В'
  const span = search(burnt, measured)
  return <div className="sl sg" data-lamps-shift={burnt} data-live={live || undefined} data-lit={lit || undefined} data-busy={busy || undefined}>
    <Coach kk={lang === 'kk'} goal={goal} tip={busy || lit ? null : coachLamps(t, { burnt, measured, swapped, live, at })}/>
    <div className="sl-scene sg-scene"><canvas ref={canvas} role="img" aria-label={t('Сцена в парке вечером. Над ней гирлянда из 16 ламп, рядом подъёмник с электриком.', 'Кешкі саябақтағы сахна. Үстінде 16 шамнан тұратын гирлянда, жанында электрик тұрған көтергіш.')}/>
      {!has3d && <p>{t('3D здесь недоступно. Вся гирлянда есть на схеме ниже.', 'Мұнда 3D қолжетімсіз. Бүкіл гирлянда төмендегі сызбада бар.')}</p>}</div>
    <div className="sl-desk">
      <p className="sl-seen">{lit ? t('Гирлянда горит.', 'Гирлянда жанып тұр.') : t('Все 16 ламп на одном проводе. Перегорела одна, тёмные все.', '16 шамның бәрі бір сымда. Біреуі күйген, бәрі қараңғы.')}</p>
      <div className="sg-tools"><p className="sg-meter" ><span>{t('Тестер', 'Тестер')}</span><output>{volts}</output></p>
        <button type="button" className="sg-switch" data-lamps-power={live ? 'on' : 'off'} disabled={busy || lit} onClick={toggle}><i aria-hidden="true"/><span><b>{live ? t('Автомат включён', 'Автомат қосулы') : t('Автомат выключен', 'Автомат өшірулі')}</b><span>{live ? t('Выключить и повесить плакат', 'Өшіріп, плакат ілу') : t('Снять плакат и включить', 'Плакатты алып, қосу')} <small>{minutes(live ? WIRE.off : WIRE.on)}</small></span></span></button></div>
      <div className="sg-plan"><svg viewBox="0 0 4 4" preserveAspectRatio="none" aria-hidden="true"><path d={snake}/></svg>
        <ol aria-label={t('Гирлянда по порядку от автомата', 'Автоматтан бастап ретімен гирлянда')}>{lampNumbers.map(n => { const { row, way } = lampAt(n), known = measured.includes(n), yes = reaches(burnt, n); return <li key={n} style={{ gridRow: row + 1, gridColumn: way > 0 ? (n - 1) % 4 + 1 : 4 - (n - 1) % 4 }} data-way={way}>
          <button type="button" data-lamp={n} data-out={!lit && (n < span.from || n > span.to) || undefined} aria-pressed={at === n} data-read={known ? yes ? 'ok' : 'no' : undefined} data-new={swapped.includes(n) || undefined} disabled={busy || lit} onClick={() => choose(n)}
            aria-label={t(`Лампа ${n}`, `${n}-шам`) + (known ? t(`, за ней ${yes ? WIRE.volts : 0} В`, `, одан кейін ${yes ? WIRE.volts : 0} В`) : '') + (swapped.includes(n) ? t(', новая', ', жаңа') : '')}><i aria-hidden="true"/><span>{n}</span>{known && <b>{yes ? WIRE.volts : 0} В</b>}</button></li> })}</ol></div>
      <div className="sl-tool">{at && !lit ? <><h2>{t(`Лампа ${at}`, `${at}-шам`)}</h2>
        <div><button type="button" className="sh-main" data-lamps-measure disabled={busy || !live || measured.includes(at)} onClick={() => measure(at)}>{measured.includes(at) ? t('Уже измерено', 'Өлшенді') : t('Измерить', 'Өлшеу')} <small>{minutes(WIRE.measure)}</small></button>
          <button type="button" data-lamps-swap disabled={busy || swapped.includes(at)} onClick={() => swap(at)}>{swapped.includes(at) ? t('Уже новая', 'Жаңа қойылды') : t('Заменить', 'Ауыстыру')} <small>{minutes(WIRE.swap)}</small></button></div>
        {!live && !busy && !measured.includes(at) && <p className="sg-hint">{t('Без напряжения мерить нечего: автомат выключен.', 'Кернеусіз өлшейтін ештеңе жоқ: автомат өшірулі.')}</p>}</>
        : !lit && <p>{t('Выбери лампу. Тестер покажет, доходит ли напряжение до провода за ней.', 'Шамды таңда. Тестер одан кейінгі сымға кернеу жететінін көрсетеді.')}</p>}
        <p className="sl-say" role="status" data-tone={say.tone}>{say.text}</p></div>
    </div>
  </div>
}
