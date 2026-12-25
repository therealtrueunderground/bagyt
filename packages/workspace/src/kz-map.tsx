/** Kazakhstan at night. A shift that is done lights its city; a press on a city shows who is waiting there. */
import { useId, useState, type CSSProperties, type MouseEvent } from 'react'
import { MAP, land, regions, rivers, spots, water } from './kz-map-shape'
import { cityNames, cityOf, litCities, shiftsAt, stopOf, stops, streets, type City, type Stop } from './kz-map-model'
import { store } from './shift-board'
import { rows, type Lang } from './shift-list'
import { shiftIds, type ShiftId } from './shift-model'
import moon from './media/home/moon.webp'
import './kz-map.css'

const moonAt = [318, 512] as const
const at = (stop: Stop) => { const all = stop.cities.map(city => spots[city]); return [all.reduce((sum, p) => sum + p[0], 0) / all.length, all.reduce((sum, p) => sum + p[1], 0) / all.length] as const }

function Night({ lit, fresh }: { lit: readonly City[]; fresh?: City | undefined }) {
  const id = useId(), [x, y] = spots.baikonur, flown = lit.includes('baikonur')
  return <svg viewBox={`0 0 ${MAP.width} ${MAP.height}`} aria-hidden="true">
    <defs><radialGradient id={id + 'g'}><stop offset="0" stopColor="#ffd58a" stopOpacity=".95"/><stop offset=".22" stopColor="#ffb14a" stopOpacity=".5"/><stop offset="1" stopColor="#ff9a2e" stopOpacity="0"/></radialGradient>
      {/* The sea goes on beyond the picture, so it melts away at the edge. */}
      <linearGradient id={id + 'x'}><stop offset="0" stopColor="#000"/><stop offset=".09" stopColor="#fff"/></linearGradient><linearGradient id={id + 'y'} x2="0" y2="1"><stop offset=".82" stopOpacity="0"/><stop offset="1"/></linearGradient>
      <mask id={id + 'm'} maskUnits="userSpaceOnUse" x="0" y="0" width={MAP.width} height={MAP.height}><rect width={MAP.width} height={MAP.height} fill={`url(#${id}x)`}/><rect width="250" height={MAP.height} fill={`url(#${id}y)`}/></mask></defs>
    <path className="km-land" d={land}/>
    <path className="km-regions" d={regions.join('')}/>
    <path className="km-rivers" d={rivers}/><path className="km-water" d={water} mask={`url(#${id}m)`}/><path className="km-edge" d={land}/>
    <path className="km-flight" data-on={flown || undefined} d={`M${x} ${y}C${x - 6} ${y + 74} ${moonAt[0] + 66} ${moonAt[1] - 8} ${moonAt[0] + 34} ${moonAt[1]}`}/>
    <image href={moon} x={moonAt[0] - 32} y={moonAt[1] - 32} width="64" height="64" opacity={flown ? 1 : .55}/>
    {lit.map(city => <g key={city} className="km-lit" data-fresh={city === fresh || undefined} transform={`translate(${spots[city].join(' ')})`}>
      <circle className="km-glow" r="62" fill={`url(#${id}g)`}/>{streets(city).map(([dx, dy, r], i) => <circle key={i} className="km-lamp" cx={dx} cy={dy} r={r} style={{ '--i': i } as CSSProperties}/>)}</g>)}
  </svg>
}

const lights = () => { const records = store().read(); return litCities(id => Boolean(records[id])) }

/** The map above the board: choose a city and see its shifts. */
export function CityMap({ lang }: { lang: Lang }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const [records] = useState(() => store().read()), lit = litCities(id => Boolean(records[id])), next = shiftIds.find(id => !records[id])
  const [picked, pick] = useState<Stop>(() => stopOf(next ?? 'line')), here = shiftsAt(picked), left = here.filter(id => !records[id]).length
  // On a phone two cities stand closer than a finger is wide, so the nearest one answers, not a small button.
  const nearest = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * MAP.width, y = (e.clientY - box.top) / box.height * MAP.height
    const far = (stop: Stop) => { const [a, b] = stop.id === 'baikonur' && y > 440 ? moonAt : at(stop); return Math.hypot(a - x, b - y) }
    pick([...stops].sort((a, b) => far(a) - far(b))[0]!)
  }
  return <section className="km" data-city-map={picked.id} aria-label={t('Карта смен', 'Ауысымдар картасы')}>
    <div className="km-map" onClick={nearest}><Night lit={lit}/>
      {stops.map(stop => { const [x, y] = at(stop), on = stop.cities.some(city => lit.includes(city)); return <button key={stop.id} type="button" data-city={stop.id} data-side={stop.side} data-lit={on || undefined} aria-pressed={stop === picked}
        style={{ '--x': stop.hang ?? x / MAP.width * 100, insetInlineStart: `${x / MAP.width * 100}%`, insetBlockStart: `${y / MAP.height * 100}%` } as CSSProperties} onClick={e => { e.stopPropagation(); pick(stop) }}><i aria-hidden="true"/><span>{stop.name[lang]}</span></button> })}
    </div>
    <div className="km-panel" aria-live="polite">
      <h2>{picked.name[lang]}</h2>
      <p>{left === 0 ? t('Смены сданы, огни горят.', 'Ауысымдар тапсырылды, шамдар жанып тұр.') : picked.cities.every(city => lit.includes(city)) ? t('Огни уже горят, но тут ждёт ещё одна смена.', 'Шамдар жанып тұр, бірақ мұнда тағы бір ауысым күтіп тұр.') : t('Сдай смену, и здесь загорятся огни.', 'Ауысымды тапсырсаң, мұнда шамдар жанады.')}</p>
      <ul>{here.map(id => <li key={id}><a href={'#shift/' + id} data-map-shift={id}><strong>{rows[id].news[lang]}</strong><span>{rows[id].role[lang]}{records[id] ? t(' · сдана', ' · тапсырылды') : ''}</span><i aria-hidden="true">→</i></a></li>)}</ul>
      <p className="km-count" data-lit-count={lit.length}>{t(`Горят огни: ${lit.length} из 8`, `Шамы жанған қалалар: ${lit.length}/8`)}</p>
    </div>
  </section>
}

/** Shown once, right after the shift that lit a new city. */
export function CityLit({ id, lang }: { id: ShiftId; lang: Lang }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru, [lit] = useState(lights), city = cityOf[id], name = cityNames[city][lang]
  return <section className="km km-new" data-city-lit={city}><div className="km-map"><Night lit={lit} fresh={city}/></div>
    <div className="km-panel"><h2>{t(`${name}: огни горят`, `${name}: шамдар жанды`)}</h2><p>{lit.length === 1 ? t('Это твой первый огонь на карте. Осталось ещё семь городов.', 'Бұл картадағы алғашқы шамың. Тағы жеті қала қалды.') : lit.length === 8 ? t('Это был последний город. Теперь светится вся карта.', 'Бұл соңғы қала еді. Енді бүкіл карта жарқырап тұр.') : t(`Горят уже ${lit.length} из 8. Следующий город ждёт.`, `Шамы жанған қалалар: ${lit.length}/8. Келесі қала күтіп тұр.`)}</p><a href="#shift">{t('Открыть карту', 'Картаны ашу')}</a></div></section>
}
