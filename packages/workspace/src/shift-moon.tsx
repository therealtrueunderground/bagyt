/** The landing engineer's shift: rehearse on the simulator as long as there is time, then land for real, once. */
import { useEffect, useRef, useState } from 'react'
import type { MoonScene } from './moon-scene'
import { MOON, descent, type Descent } from './shift-model'
import type { WorkProps } from './shift'
import { coachMoon } from './shift-coach'
import { Coach } from './shift-kit'

const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const heights = Array.from({ length: 81 }, (_, i) => 600 + i * 10)
/** The lowest height that works when every instrument is exact. */
const edge = heights.find(h => descent(h).end === 'soft')!

export function MoonShift({ lang, goal, left, spend, onEnd }: WorkProps) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, one = (n: number) => n.toFixed(1).replace('.', ',')
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<MoonScene | null>(null), dials = useRef<HTMLDListElement>(null)
  const [ignite, setIgnite] = useState(700), [busy, setBusy] = useState<'try' | 'real' | null>(null), [tries, setTries] = useState<{ h: number; flight: Descent }[]>([]), [has3d, setHas3d] = useState(true)
  useEffect(() => {
    let live = true
    void import('./moon-scene').then(({ moonScene }) => { if (live && canvas.current) scene.current = moonScene(canvas.current) }).catch(() => { if (live) setHas3d(false) })
    return () => { live = false; scene.current?.dispose(); scene.current = null }
  }, [])
  const show = (h: number, v: number, fuel: number) => { const cells = dials.current?.querySelectorAll('dd'); if (!cells) return; cells[0]!.textContent = `${Math.round(h)} ${t('м', 'м')}`; cells[1]!.textContent = `${one(v)} ${t('м/с', 'м/с')}`; cells[2]!.textContent = `${Math.round(fuel)} ${t('с', 'с')}` }
  function fly(real: boolean) {
    const flight = descent(ignite, real ? MOON.error : 0), { track } = flight; let spent = 0, seen = 0
    setBusy(real ? 'real' : 'try'); if (!real) spend(MOON.rehearse)
    const finish = () => { show(0, flight.speed, flight.fuel); window.setTimeout(() => { setBusy(null); if (real) report(flight); else setTries(old => [{ h: ignite, flight }, ...old].slice(0, 7)) }, real ? 2300 : 700) }
    if (!scene.current || calm()) { finish(); return }
    // The flight on the screen is faster than the real one, and the numbers belong to the same moment.
    scene.current.fly(flight, real ? 13 : 7.5, index => { for (; seen < index; seen++) spent += track[seen]!.burn * (track[seen + 1]!.t - track[seen]!.t); show(track[index]!.h, track[index]!.v, MOON.fuel - spent) }, finish)
  }
  function report(flight: Descent) {
    const ok = flight.end === 'soft', spare = ignite - edge
    onEnd({
      lesson: ok ? 'moon-soft' : flight.end === 'dry' ? 'moon-dry' : spare >= 0 ? 'moon-exact' : 'moon-low',
      intime: ok, stamp: ok ? undefined : t('Авария', 'Апат'),
      title: ok ? t('Есть посадка', 'Қондық') : flight.end === 'dry' ? t('Топливо кончилось над поверхностью', 'Отын жерге жетпей таусылды') : t('Удар о поверхность', 'Бетке соғылдық'),
      story: ok ? t(`Касание на скорости ${one(flight.speed)} м/с. Топлива осталось на ${Math.round(flight.fuel)} с полной тяги.`, `Бетке ${one(flight.speed)} м/с жылдамдықпен қондық. Толық тартымға ${Math.round(flight.fuel)} с отын қалды.`)
        : flight.end === 'dry' ? t(`Двигатель включился рано, корабль долго висел и упал на скорости ${one(flight.speed)} м/с.`, `Қозғалтқыш ерте қосылып, кеме ұзақ қалықтады да, ${one(flight.speed)} м/с жылдамдықпен құлады.`)
        : t(`Скорость при ударе ${one(flight.speed)} м/с. Высотомер показывал на ${MOON.error} м больше, чем было.`, `Соғылу жылдамдығы ${one(flight.speed)} м/с. Биіктік өлшегіш шын мәннен ${MOON.error} м артық көрсетті.`),
      facts: [{ what: t('Включение, м', 'Қосылу, м'), much: String(ignite) }, { what: t('Репетиций', 'Дайындық'), much: String(tries.length) }, { what: t('Скорость касания, м/с', 'Қону жылдамдығы, м/с'), much: one(flight.speed) }],
      trick: ok ? t(`Расчёт давал ${edge} м, а ты взял на ${spare} м больше. Это называется запас. Его закладывают на ошибку приборов, но не больше, чем позволяет топливо.`, `Есеп ${edge} м берген еді, сен ${spare} м артық алдың. Мұны қор дейді. Ол аспап қатесіне қалдырылады, бірақ отын жететіннен артық болмауы керек.`)
        : flight.end === 'dry' ? t('Большой запас тоже опасен: каждая лишняя секунда над Луной тратит топливо. Ищи высоту, где хватает и на ошибку прибора, и на посадку.', 'Тым үлкен қор да қауіпті: Ай үстіндегі әр артық секунд отын жұмсайды. Аспап қатесіне де, қонуға да жететін биіктікті ізде.')
        : spare >= 0 ? t(`Расчёт был верный, но без запаса. На симуляторе ${ignite} м хватало, а настоящий высотомер ошибся на ${MOON.error} м. Инженеры прибавляют возможную ошибку к расчёту заранее.`, `Есеп дұрыс еді, бірақ қоры жоқ. Симуляторда ${ignite} м жеткен, ал нағыз биіктік өлшегіш ${MOON.error} м қателесті. Инженерлер мүмкін қатені есепке алдын ала қосады.`)
        : t(`Не хватило высоты. Чтобы погасить скорость 75 м/с, этому двигателю нужно почти ${Math.round(edge / 100) * 100} м.`, `Биіктік жетпеді. 75 м/с жылдамдықты басу үшін бұл қозғалтқышқа ${Math.round(edge / 100) * 100} м-ге жуық керек.`),
    })
  }
  const told = (f: Descent) => f.end === 'soft' ? t(`сели, ${one(f.speed)} м/с`, `қондық, ${one(f.speed)} м/с`) : f.end === 'dry' ? t('кончилось топливо', 'отын таусылды') : t(`удар ${one(f.speed)} м/с`, `соғылу ${one(f.speed)} м/с`)
  return <div className="sl sm" data-moon-shift data-busy={busy ?? undefined}>
    <Coach kk={lang === 'kk'} goal={goal} tip={busy ? null : coachMoon(t, { tries: tries.map(x => ({ h: x.h, end: x.flight.end })), ignite, left })}/>
    <div className="sl-scene sm-scene"><canvas ref={canvas} role="img" aria-label={t('Посадочный корабль над поверхностью Луны', 'Ай бетінің үстіндегі қону кемесі')}/>
      {!has3d && <p>{t('3D здесь недоступно. Результат каждой попытки появится в журнале.', 'Мұнда 3D қолжетімсіз. Әр әрекеттің нәтижесі журналда шығады.')}</p>}
      <dl ref={dials} aria-hidden="true"><div><dt>{t('Высота', 'Биіктік')}</dt><dd>{MOON.height} м</dd></div><div><dt>{t('Скорость', 'Жылдамдық')}</dt><dd>{MOON.speed},0 м/с</dd></div><div><dt>{t('Топливо', 'Отын')}</dt><dd>{MOON.fuel} с</dd></div></dl></div>
    <div className="sl-desk">
      <p className="sl-seen">{t(`Симулятор считает высотомер точным. Настоящий может ошибиться на ${MOON.error} м.`, `Симулятор биіктік өлшегішті дәл деп есептейді. Нағызы ${MOON.error} м қателесуі мүмкін.`)}</p>
      <div className="sm-choose"><label className="hl-slider" htmlFor="sm-height">{t('Включить двигатель на высоте', 'Қозғалтқышты мына биіктікте қосу')}<output>{ignite} м</output></label>
      <input id="sm-height" type="range" min={600} max={1400} step={10} value={ignite} disabled={!!busy} aria-valuetext={`${ignite} м`} onChange={e => setIgnite(+e.currentTarget.value)}/>
        <div className="sm-marks" aria-hidden="true">{tries.map((row, i) => <i key={tries.length - i} data-end={row.flight.end} style={{ insetInlineStart: `${(row.h - 600) / 8}%` }}/>)}</div>
        <div className="sm-step"><button type="button" data-moon-step="-10" disabled={!!busy || ignite <= 600} aria-label={t('Ниже на 10 метров', '10 метрге төмен')} onClick={() => setIgnite(ignite - 10)}>−10 м</button><p><span data-end="hard">{t('удар', 'соққы')}</span><span data-end="soft">{t('сели', 'қондық')}</span><span data-end="dry">{t('нет топлива', 'отын жоқ')}</span></p><button type="button" data-moon-step="10" disabled={!!busy || ignite >= 1400} aria-label={t('Выше на 10 метров', '10 метрге жоғары')} onClick={() => setIgnite(ignite + 10)}>+10 м</button></div></div>
      <div className="sl-tool"><div><button type="button" data-moon-try disabled={!!busy || left < MOON.rehearse} onClick={() => fly(false)}>{t('Проверить на симуляторе', 'Симуляторда тексеру')} <small>{MOON.rehearse} {t('мин', 'мин')}</small></button>
        <button type="button" className="sh-main" data-moon-land disabled={!!busy} onClick={() => fly(true)}>{t('Сажать по-настоящему', 'Шынымен қондыру')}</button></div>
        <p className="sl-say" role="status">{busy === 'try' ? t('Идёт репетиция…', 'Дайындық жүріп жатыр…') : busy === 'real' ? t('Настоящая посадка. Второй попытки не будет.', 'Нағыз қону. Екінші мүмкіндік болмайды.') : left < MOON.rehearse ? t('Время репетиций вышло. Пора садиться.', 'Дайындық уақыты бітті. Қонатын кез келді.') : ''}</p></div>
      {tries.length > 0 && <table className="sm-log"><caption>{t('Журнал репетиций', 'Дайындық журналы')}</caption><tbody>{tries.map((row, i) => <tr key={tries.length - i} data-end={row.flight.end}><th scope="row">{row.h} м</th><td>{told(row.flight)}</td><td>{row.flight.end === 'soft' ? t(`топлива ${Math.round(row.flight.fuel)} с`, `отын ${Math.round(row.flight.fuel)} с`) : ''}</td></tr>)}</tbody></table>}
      {has3d && <p className="sm-place">{t('Долина Таурус-Литтров. Рельеф построен по измерениям NASA, Земля показана вдвое крупнее, чем видна оттуда.', 'Таурус-Литтров аңғары. Бедері NASA өлшемдері бойынша жасалған, Жер ол жақтан көрінетінінен екі есе үлкен көрсетілген.')}</p>}
    </div>
  </div>
}
