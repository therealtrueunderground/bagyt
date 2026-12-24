/** The board of departures: every row is a working situation that is waiting for somebody. The application and the public site show the same one. */
import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { hm, places, rows, w, type Both, type Lang } from './shift-list'
import { shiftIds, shiftStore, type Feel, type ShiftId } from './shift-model'
import { SnowField } from './winter'
import './shift-board.css'

const shelf = () => { try { return globalThis.localStorage } catch { return { getItem: () => null, setItem: () => { throw new Error('no storage') } } } }
export const store = () => shiftStore(shelf())
export const feelings: Record<Feel, Both> = { more: w('Хочу', 'Иә, қалаймын'), fine: w('Может быть', 'Мүмкін'), no: w('Не моё', 'Маған емес') }

/** Every digit hangs on its own flap, the way station boards do it. */
function Flaps({ time, row }: { time: string; row: number }) {
  return <time dateTime={time} aria-label={time}>{[...time].map((sign, i) => <i key={i} aria-hidden="true" data-dot={sign === ':' || undefined} style={{ '--turn': row * 3 + i } as CSSProperties}>{sign}</i>)}</time>
}

export function ShiftBoard({ lang, page = false, title, lead, aside, map, link = id => '#shift/' + id }: {
  lang: Lang; page?: boolean; title?: string; lead?: string; aside?: ReactNode; map?: ReactNode; link?: (to: ShiftId | 'diary') => string
}) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const records = useMemo(() => store().read(), []), Title = page ? 'h1' : 'h2', done = shiftIds.filter(id => records[id]).length
  return <section className="sb wn-night" aria-labelledby="sb-title" data-shift-board><SnowField drift/>
    <div className="sb-inner">
      <header><div><Title id="sb-title">{title ?? t('Выйди на смену', 'Ауысымға шық')}</Title>
        <p>{lead ?? t(`${places.ru}, и везде что-то уже случилось. Попробуй несколько минут чужой работы и пойми, твоё это или нет.`, `${places.kk}, әрқайсысында бірдеңе болып қойған. Басқаның жұмысын бірнеше минут істеп көр де, саған келе ме, жоқ па, түсін.`)}</p></div>{aside}</header>{map}
      <ol>{shiftIds.map((id, i) => { const s = rows[id], record = records[id]; return <li key={id}><a href={link(id)} data-shift={id}>
        <Flaps time={hm(s.from)} row={i}/><span className="sb-what"><strong>{s.news[lang]}</strong><span>{s.place[lang]}</span></span><span className="sb-role">{s.role[lang]}</span>
        <span className="sb-state" data-done={record ? '' : undefined}>{record ? record.feel ? feelings[record.feel][lang] : t('Смена сдана', 'Ауысым тапсырылды') : t('Ждёт тебя', 'Сені күтіп тұр')}</span></a></li> })}</ol>
      {done > 0 && <p className="sb-diary"><a href={link('diary')}>{t(`Дневник проб: ${done} из ${shiftIds.length}`, `Сынақ күнделігі: ${done}/${shiftIds.length}`)} <span aria-hidden="true">→</span></a></p>}
    </div>
  </section>
}
