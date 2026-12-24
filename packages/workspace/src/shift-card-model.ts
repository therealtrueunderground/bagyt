/** A card for parents: what was tried, how it felt and what to ask in the evening. No marks, no lateness, no names. */
import { cityOf } from './kz-map-model.ts'
import { rows, w, type Both, type Lang } from './shift-list.ts'
import { shiftIds, type Feel, type ShiftId, type ShiftRecord } from './shift-model.ts'

/** Questions a parent can ask without knowing the job. Whoever did the shift can answer them. */
export const asks: Readonly<Record<ShiftId, Both>> = {
  line: w('Как найти сломанную деталь, если нельзя менять всё подряд?', 'Бәрін қатарынан ауыстыруға болмаса, бұзылған бөлшекті қалай табуға болады?'),
  moon: w('Зачем при посадке на Луну нужен запас высоты?', 'Айға қонғанда биіктік қоры не үшін керек?'),
  apples: w('Почему камера путала яблоки?', 'Камера алмаларды неге шатастырды?'),
  news: w('Мне переслали новость. Как проверить, что она правдива?', 'Маған бір жаңалық жіберді. Оның рас екенін қалай тексеруге болады?'),
  robot: w('Почему робот хватал пустоту?', 'Робот неге ауаны қармады?'),
  lamps: w('Погасла вся гирлянда. С какой лампы начать проверку?', 'Гирлянда түгел сөніп қалды. Тексеруді қай шамнан бастау керек?'),
  sumo: w('Почему робот сам съезжал с ринга?', 'Робот рингтен неге өзі шығып кетті?'),
  leak: w('Можно ли без спроса искать дыры на чужом сайте?', 'Бөтен сайттың осал жерін рұқсатсыз іздеуге бола ма?'),
  bug: w('Как описать ошибку, чтобы другой человек увидел то же самое?', 'Қатені басқа адам да дәл солай көретіндей қалай сипаттау керек?'),
  cut: w('Как из четырёх прутков вышло тринадцать деталей?', 'Төрт шыбықтан он үш бөлшек қалай шықты?'),
}
export const always = w('А что удивило сильнее всего?', 'Ең қатты не таңғалдырды?')
const felt: Readonly<Record<Feel, Both>> = { more: w('хочется ещё', 'тағы істегім келеді'), fine: w('может быть', 'мүмкін'), no: w('не моё', 'маған емес') }
const order: readonly (Feel | undefined)[] = ['more', 'fine', undefined, 'no']

type Records = Partial<Record<ShiftId, ShiftRecord>>
/** What was liked comes first, and among equals the latest. */
export const tried = (records: Records) => shiftIds.filter(id => records[id]).sort((a, b) => order.indexOf(records[a]!.feel) - order.indexOf(records[b]!.feel) || records[b]!.day - records[a]!.day)
export const MOST = 4

export type Card = { title: string; lead: string; rows: { id: ShiftId; role: string; place: string; felt: string; feel: Feel | undefined }[]; ask: string; questions: string[]; cities: readonly string[] }
export function cardOf(records: Records, chosen: readonly ShiftId[], lang: Lang): Card {
  const ids = tried(records).filter(id => chosen.includes(id)).slice(0, MOST), t = (both: Both) => both[lang]
  return {
    title: t(w('Мои смены', 'Менің ауысымдарым')), lead: t(w('Пробую разные профессии в BAĞYT', 'BAĞYT-та түрлі мамандықты байқап жүрмін')),
    rows: ids.map(id => ({ id, role: t(rows[id].role), place: t(rows[id].place), feel: records[id]!.feel, felt: records[id]!.feel ? t(felt[records[id]!.feel!]) : '' })),
    ask: t(w('Спроси меня вечером', 'Кешке менен сұра')), questions: [...ids.slice(0, 2).map(id => t(asks[id])), t(always)], cities: [...new Set(ids.map(id => cityOf[id]))],
  }
}
export const cardText = (card: Card) => [card.title + '. ' + card.lead + '.', '', ...card.rows.map(row => `• ${row.role} (${row.place})${row.felt ? ': ' + row.felt : ''}`), '', card.ask + ':', ...card.questions.map(q => '— ' + q)].join('\n')
