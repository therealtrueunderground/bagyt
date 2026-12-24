/** The robot programmer's shift: the camera was turned at night, so its arrows point somewhere else on the table. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { RobotScene } from './robot-scene'
import { ROBOT, area, cameraTurn, compass, matrixOf, onTable, parked, taken, type Turn, type Way } from './shift-model'
import type { WorkProps } from './shift'
import { coachRobot } from './shift-coach'
import { Coach } from './shift-kit'

const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const signed = (n: number) => String(n).replace('-', '−')
const ways: readonly Way[] = [0, 1, 2, 3]

/** A square of cells with two arrows and three nuts. The camera draws its own arrows to the right and up; on the table they lie the way they were turned, and dashed circles show where the hand will go. */
function Cells({ label, x, y, nuts, hand }: { label: string; x: readonly [number, number]; y: readonly [number, number]; nuts: readonly (readonly [number, number])[]; hand?: readonly (readonly [number, number])[] }) {
  const arrow = ([a, b]: readonly [number, number], paint: string) => <g transform={`rotate(${Math.atan2(-b, a) * 180 / Math.PI})`} stroke={paint} fill={paint}><path d="M0 0H1.2" strokeWidth=".13"/><path d="M1.5 0 1.15 -.2V.2z" stroke="none"/></g>
  const nut = (x: number, y: number) => Array.from({ length: 6 }, (_, i) => `${(x + Math.cos(i * Math.PI / 3) * .34).toFixed(3)},${(-y + Math.sin(i * Math.PI / 3) * .34).toFixed(3)}`).join(' ')
  return <svg viewBox="-2.75 -2.75 5.5 5.5" role="img" aria-label={label}>
    <rect x="-2.75" y="-2.75" width="5.5" height="5.5" fill="var(--b-n-950)"/>
    {[-2, -1, 0, 1, 2].map(i => <path key={i} d={`M-2.5 ${i}H2.5M${i} -2.5V2.5`} stroke="var(--b-n-700)" strokeWidth={i ? .025 : .05}/>)}
    {nuts.map(([a, b]) => <g key={`${a} ${b}`}><polygon points={nut(a, b)} fill="#d9b04a"/><circle cx={a} cy={-b} r=".16" fill="var(--b-n-950)"/></g>)}
    {arrow(x, 'var(--b-blue-300)')}{arrow(y, 'var(--b-orange-300)')}
    {hand?.map(([a, b], i) => { const on = nuts.some(([p, q]) => p === a && q === b); return <circle key={i} cx={a} cy={-b} r=".55" fill="none" stroke={on ? '#6fe0b0' : '#fff'} strokeWidth=".08" {...(!on && { strokeDasharray: '.2 .14' })}/> })}
  </svg>
}

export function RobotShift({ lang, goal, round, left, spend, onEnd }: WorkProps) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const truth = useMemo(() => cameraTurn(round), [round]), nuts = useMemo(() => parked.map(p => onTable(truth, p)), [truth])
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<RobotScene | null>(null)
  const [turn, setTurn] = useState<Turn>({ x: 0, y: 1 }), [busy, setBusy] = useState(false), [runs, setRuns] = useState(0), [say, setSay] = useState(''), [has3d, setHas3d] = useState(true)
  const flat = area(turn) === 0, m = matrixOf(turn), latest = useRef(turn); latest.current = turn
  const names: Record<Way, string> = { 0: t('вправо', 'оңға'), 1: t('вдаль', 'алысқа'), 2: t('влево', 'солға'), 3: t('к себе', 'өзіме қарай') }, marks = ['→', '↑', '←', '↓'] as const
  useEffect(() => {
    let live = true
    void import('./robot-scene').then(({ robotScene }) => { if (!live || !canvas.current) return; scene.current = robotScene(canvas.current); scene.current.reset(nuts); scene.current.aim(compass[latest.current.x]!, compass[latest.current.y]!) }).catch(() => { if (live) setHas3d(false) })
    return () => { live = false; scene.current?.dispose(); scene.current = null }
  }, [nuts])
  useEffect(() => { scene.current?.aim(compass[turn.x]!, compass[turn.y]!) }, [turn])

  function run() {
    const after = left - ROBOT.run, count = runs + 1, hits = taken(truth, turn), good = hits.every(Boolean)
    spend(ROBOT.run); setRuns(count); setBusy(true); setSay(t('Робот пошёл по твоей матрице…', 'Робот сенің матрицаң бойынша кетті…'))
    const end = () => {
      setBusy(false)
      if (good) { finish(after >= 0, count); return }
      if (after <= 0) { finish(false, count, true); return }
      const got = hits.filter(Boolean).length; scene.current?.reset(nuts)
      setSay(got ? t(`Взял ${got} из 3. Одна стрелка, похоже, стоит верно. Проверь вторую.`, `3 бөлшектің ${got}-ін алды. Бір жебе дұрыс тұрған сияқты. Екіншісін тексер.`) : t('Мимо всех трёх. Найди на картинке камеры одну гайку и ту же гайку на столе: куда надо идти от центра там и тут?', 'Үшеуі де мимо. Камера суретінен бір сомынды, содан соң үстелден соны тап: ортадан мұнда және анда қай жаққа жүру керек?'))
    }
    if (!scene.current || calm()) { window.setTimeout(end, 500); return }
    // On a phone the arm is above the arrows, out of sight.
    canvas.current?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    scene.current.run(parked.map(p => onTable(turn, p)), (index, took) => setSay(took ? t(`Деталь ${index + 1}: взял.`, `${index + 1}-бөлшек: алды.`) : t(`Деталь ${index + 1}: схватил пустоту.`, `${index + 1}-бөлшек: ауаны қармады.`)), end)
  }
  function finish(intime: boolean, count: number, failed = false) {
    const mirror = area(truth) < 0
    onEnd({
      lesson: failed || count > 2 ? 'robot-lost' : 'robot-clean',
      intime, stamp: failed ? t('Не настроен', 'Бапталмады') : undefined,
      title: failed ? t('Смена кончилась, робот стоит', 'Ауысым бітті, робот тұр') : intime ? t('Робот снова берёт детали', 'Робот бөлшектерді қайта алып жатыр') : t('Робот настроен, но линия ждала', 'Робот бапталды, бірақ желі күтіп қалды'),
      story: failed ? t('Камеру придётся настраивать следующей смене.', 'Камераны келесі ауысым баптайтын болады.') : t(`Стрелка X камеры на столе смотрит ${names[truth.x]}, стрелка Y ${names[truth.y]}.`, `Камераның X жебесі үстелде ${names[truth.x]}, Y жебесі ${names[truth.y]} қарайды.`),
      facts: [{ what: t('Проб', 'Сынақ'), much: String(count) }, { what: t('Матрица', 'Матрица'), much: matrixOf(truth).map(row => row.map(signed).join(' ')).join(' | ') }, { what: t('Осталось минут', 'Қалған минут'), much: String(Math.max(0, left - ROBOT.run)) }],
      trick: `${t('Матрицу не нужно угадывать целиком. Её первый столбец показывает, куда приехал конец стрелки X, второй: куда приехал конец стрелки Y. Найди две стрелки, и робот сам пересчитает любую точку.', 'Матрицаны тұтас болжаудың керегі жоқ. Оның бірінші бағаны X жебесінің ұшы қайда барғанын, екіншісі Y жебесінің ұшы қайда барғанын көрсетеді. Екі жебені тапсаң, робот кез келген нүктені өзі есептейді.')}${mirror ? ' ' + t('Определитель равен −1: камера показывает стол ещё и в зеркале.', 'Анықтауышы −1: камера үстелді айнадағыдай көрсетіп тұр.') : ''}`,
    })
  }
  const pick = (axis: 'x' | 'y') => <fieldset className="sr-axis" data-axis={axis}><legend>{axis === 'x' ? t('Синяя стрелка X', 'Көк X жебесі') : t('Оранжевая стрелка Y', 'Қызғылт сары Y жебесі')}</legend>
    <div>{ways.map(way => <button key={way} type="button" data-way={way} aria-pressed={turn[axis] === way} aria-label={names[way]} title={names[way]} disabled={busy} onClick={() => { setTurn({ ...turn, [axis]: way }); setSay('') }}>{marks[way]}</button>)}</div></fieldset>
  return <div className="sl sr" data-robot-shift={`${truth.x}${truth.y}`} data-busy={busy || undefined}>
    <Coach kk={lang === 'kk'} goal={goal} tip={busy ? null : coachRobot(t, taken(truth, turn))}/>
    <div className="sl-scene"><canvas ref={canvas} role="img" aria-label={t('Робот над столом с тремя гайками', 'Үш сомын жатқан үстел үстіндегі робот')}/>
      {!has3d && <p>{t(`3D здесь недоступно. Гайки на столе лежат в клетках: ${nuts.map(([x, y]) => `(${signed(x)}; ${signed(y)})`).join(', ')}.`, `Мұнда 3D қолжетімсіз. Сомындар үстелдің мына торкөздерінде: ${nuts.map(([x, y]) => `(${signed(x)}; ${signed(y)})`).join(', ')}.`)}</p>}</div>
    <div className="sl-desk">
      <p className="sl-seen">{t('Камеру повернули, поэтому её «вправо» и «вверх» на столе смотрят в другие стороны. Поверни стрелки, и кружки покажут, куда пойдёт рука.', 'Камераны бұрып қойған, сондықтан оның «оңға» мен «жоғары» дегені үстелде басқа жаққа қарайды. Жебелерді бұр, шеңберлер қолдың қайда баратынын көрсетеді.')}</p>
      <div className="sr-work" data-coach-view><figure><Cells x={[1, 0]} y={[0, 1]} nuts={parked} label={t('Картинка камеры: гайки в точках (2; 1), (−1; 1) и (0; −2)', 'Камера суреті: сомындар (2; 1), (−1; 1) және (0; −2) нүктелерінде')}/><figcaption>{t('Так видит камера', 'Камера осылай көреді')}</figcaption></figure>
        <figure data-robot-plan={taken(truth, turn).filter(Boolean).length}><Cells x={compass[turn.x]!} y={compass[turn.y]!} nuts={nuts} hand={parked.map(p => onTable(turn, p))} label={t(`Стол сверху. Кружков на гайках: ${taken(truth, turn).filter(Boolean).length} из 3`, `Үстел жоғарыдан. Сомын үстіндегі шеңбер: 3-тен ${taken(truth, turn).filter(Boolean).length}`)}/><figcaption>{t('Стол сверху', 'Үстел жоғарыдан')}</figcaption></figure>
        <div>{pick('x')}{pick('y')}<p className="sr-matrix" aria-label={t('Матрица робота', 'Робот матрицасы')}><span>{signed(m[0][0])}</span><span>{signed(m[0][1])}</span><span>{signed(m[1][0])}</span><span>{signed(m[1][1])}</span></p></div></div>
      <div className="sl-tool"><div><button type="button" className="sh-main" data-robot-run disabled={busy || flat} onClick={run}>{t('Пустить робота', 'Роботты іске қосу')} <small>{ROBOT.run} {t('мин', 'мин')}</small></button></div>
        <p className="sl-say" role="status">{flat ? t('Обе стрелки лежат на одной линии: стол сплющится в полоску. Поверни одну из них.', 'Екі жебе бір сызықта жатыр: үстел жолаққа жаншылады. Біреуін бұр.') : say}</p></div>
    </div>
  </div>
}
