/** The first page of the site: a board of working shifts, one of them told by its own clock, and the road that leads on from there. */
import type { CSSProperties } from 'react'
import { Bars } from '../../../packages/workspace/src/bars'
import { ShiftBoard } from '../../../packages/workspace/src/shift-board'
import { places, rows } from '../../../packages/workspace/src/shift-list'
import broken from './media/line-broken.webp'
import found from './media/line-found.webp'
import works from './media/line-works.webp'
import type { Destination, Language } from './links'
import './home.css'

type Go = (route: Destination) => string | null

const words = {
  ru: {
    title: 'Твоё это или нет? Проверь на смене',
    lead: `${places.ru}, и везде что-то уже случилось. Каждое решение стоит минут, а последствия видно сразу. Без регистрации, прямо в браузере.`,
    story: 'Одна смена по часам', who: 'Наладчик, склад в Алматы. Машина с заказами уходит в 14:50.', left: (n: number) => `до машины ${n} мин`,
    frames: [
      ['Коробки падают на пол', 'Лента едет, датчик измеряет, а в лотках пусто. Что проверить первым?'],
      ['Плита не двигается', 'Порог верный. Плита получает команду, но колёса стоят. На два замера ушло шесть минут.'],
      ['Машина ушла вовремя', 'Плита починена, шесть коробок едут каждая в свой лоток. В запасе осталось 18 минут.'],
    ],
    alt: ['Линия сортировки: коробки лежат на полу мимо двух пустых лотков', 'Плита линии крупно, на ней красная метка неисправности', 'Та же линия: коробки лежат в зелёном и оранжевом лотках'],
    try: 'Выйти на эту смену',
    road: 'Понравилось? Вот куда с этим идти', name: 'BAĞYT значит «направление».',
    roadText: 'После каждой смены показываем, где этому учатся в Казахстане: колледж с кодом специальности, вуз, TUMO. Мы не вместо них. Мы до них, чтобы выбирать, уже попробовав.',
    after: 'Указатели для наладчика. У каждой смены свои.',
  },
  kk: {
    title: 'Бұл саған келе ме? Ауысымда тексер',
    lead: `${places.kk}, әрқайсысында бірдеңе болып қойған. Әр шешім уақыт алады, ал салдары бірден көрінеді. Тіркелусіз, тікелей браузерде.`,
    story: 'Бір ауысым сағат бойынша', who: 'Баптаушы, Алматыдағы қойма. Тапсырыс тиелген көлік 14:50-де кетеді.', left: (n: number) => `көлікке дейін ${n} мин`,
    frames: [
      ['Қораптар еденге түсіп жатыр', 'Лента жүріп тұр, датчик өлшеп тұр, ал науалар бос. Алдымен нені тексересің?'],
      ['Плита қозғалмайды', 'Шек дұрыс. Плитаға команда келеді, бірақ дөңгелектері тұр. Екі өлшеуге алты минут кетті.'],
      ['Көлік уақытында кетті', 'Плита жөнделді, алты қорап өз науасына барады. Тағы 18 минут қалды.'],
    ],
    alt: ['Сұрыптау желісі: қораптар екі бос науаның жанында еденде жатыр', 'Желі плитасы жақыннан, үстінде қызыл ақау белгісі', 'Сол желі: қораптар жасыл және қызғылт сары науаларда жатыр'],
    try: 'Осы ауысымға шығу',
    road: 'Ұнады ма? Енді қайда баруға болады', name: 'Аты айтып тұр: бағыт.',
    roadText: 'Әр ауысымнан кейін бұл іске Қазақстанда қайда үйрететінін көрсетеміз: мамандық коды бар колледж, ЖОО, TUMO. Біз олардың орнын баспаймыз. Біз олардан бұрынбыз: алдымен байқап көр, содан кейін таңда.',
    after: 'Бұл баптаушының бағыттары. Әр ауысымның өз бағыттары бар.',
  },
} as const

/** Minutes of the shift, the same scale the application shows while a person works. */
const Scale = ({ all, left }: { all: number; left: number }) =>
  <span className="hs-scale" aria-hidden="true">{Array.from({ length: all }, (_, i) => <i key={i} data-gone={i < all - left || undefined}/>)}</span>

export function Shifts({ lang, go }: { lang: Language; go: Go }) {
  const t = words[lang]
  return <ShiftBoard lang={lang} page title={t.title} lead={t.lead} aside={<Bars pose="engineer" size={208}/>} link={to => go(`shift/${to}`) ?? '#'}/>
}

export function OneShift({ lang, go }: { lang: Language; go: Go }) {
  const t = words[lang], pictures = [broken, found, works], times = ['14:20', '14:26', '14:32'], left = [30, 24, 18], href = go('shift/line')
  return <section className="hs frame" aria-labelledby="one-shift">
    <header><h2 id="one-shift">{t.story}</h2><p>{t.who}</p></header>
    <ol>{t.frames.map(([title, text], i) => <li key={title}>
      <p className="hs-time"><time dateTime={times[i]}>{times[i]}</time> <span>{t.left(left[i]!)}</span></p><Scale all={rows.line.minutes} left={left[i]!}/>
      <img src={pictures[i]} width="960" height="816" alt={t.alt[i]} loading="lazy" decoding="async"/>
      <h3>{title}</h3><p>{text}</p></li>)}</ol>
    {href && <a className="action" href={href} referrerPolicy="no-referrer" data-site-web-action>{t.try}</a>}
  </section>
}

/** Road signs of the kind that stand along Kazakhstan's highways. */
export function RoadOn({ lang }: { lang: Language }) {
  const t = words[lang]
  return <section className="hr" aria-labelledby="road-on"><div className="frame">
    <div className="hr-text"><h2 id="road-on">{t.road}</h2><p>{t.roadText}</p><p className="hr-name">{t.name}</p></div>
    <div className="hr-post"><ul aria-label={t.after}>{rows.line.next.map((way, i) => <li key={way.href + way.name.ru} style={{ '--side': i % 2 } as CSSProperties} data-left={i % 2 ? '' : undefined}>
      <a href={way.href} target="_blank" rel="noreferrer"><strong>{way.name[lang]}</strong><span>{way.note[lang]}</span></a></li>)}</ul><Bars pose="point" size={176}/></div>
  </div></section>
}
