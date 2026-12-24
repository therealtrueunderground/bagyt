/** The five shifts as the board shows them, and where each of them leads. No React here: the public site reads the same rows. */
import { APPLES, LINE, MOON, NEWS, ROBOT, type ShiftId } from './shift-model.ts'

export type Lang = 'ru' | 'kk'
export type Both = Readonly<Record<Lang, string>>
export const w = (ru: string, kk: string): Both => ({ ru, kk })
/** Minutes since midnight as a clock shows them. */
export const hm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const clock = (hours: number, minutes: number) => hours * 60 + minutes

export type Direction = { name: Both; note: Both; href: string }
export type ShiftRow = {
  from: number; minutes: number; place: Both; news: Both; role: Both; pose: 'engineer' | 'astronaut' | 'programmer' | 'read'
  /** Where a person from Kazakhstan can learn this job. Every address was opened and checked. */
  next: Direction[]
}
const tumo = (direction: Both): Direction => ({ name: w('TUMO Astana', 'TUMO Astana'), note: w(`Бесплатно, 12–18 лет, очно в Астане. Направление «${direction.ru}».`, `Тегін, 12–18 жас, Астанада бетпе-бет. «${direction.kk}» бағыты.`), href: 'https://astana.tumo.kz/' })
const classifier = 'https://adilet.zan.kz/rus/docs/V1800017564', groups = 'https://adilet.zan.kz/rus/docs/G25HN000589/links'

export const rows: Record<ShiftId, ShiftRow> = {
  line: {
    from: clock(14, 20), minutes: LINE.time, pose: 'engineer', place: w('Склад, Алматы', 'Қойма, Алматы'), news: w('Линия сортировки сломалась', 'Сұрыптау желісі бұзылды'), role: w('Наладчик', 'Баптаушы'),
    next: [
      { name: w('Колледж: «Мехатроника»', 'Колледж: «Мехатроника»'), note: w('Код 07140300. После 9 или 11 класса.', 'Коды 07140300. 9 не 11-сыныптан кейін.'), href: classifier },
      { name: w('Вуз: «Электротехника и автоматизация»', 'ЖОО: «Электротехника және автоматтандыру»'), note: w('Группа B063. Математика и физика на ЕНТ.', 'B063 тобы. ҰБТ-да математика мен физика.'), href: groups },
      tumo(w('Робототехника', 'Робототехника')),
    ],
  },
  moon: {
    from: clock(6, 5), minutes: MOON.time, pose: 'astronaut', place: w('Орбита Луны', 'Ай орбитасы'), news: w('До посадки 8 минут', 'Қонуға 8 минут қалды'), role: w('Инженер посадки', 'Қону инженері'),
    next: [
      { name: w('Вуз: «Космическая техника и технологии»', 'ЖОО: «Ғарыш техникасы және технологиялары»'), note: w('Группа B067. Есть в КазНУ, ЕНУ, Satbayev University и АУЭС.', 'B067 тобы. ҚазҰУ, ЕҰУ, Satbayev University және АЭжБУ-да бар.'), href: 'https://univision.kz/edu-program/group/B067-vozdushnyy-transport-i-tehnologii.html' },
      { name: w('Космическая мастерская BAĞYT', 'BAĞYT ғарыш шеберханасы'), note: w('Собери ракету и долети до Луны сам.', 'Зымыранды өзің құрастырып, Айға ұш.'), href: '#studio/space' },
      { name: w('Урок: сколько топлива нужно ракете', 'Сабақ: зымыранға қанша отын керек'), note: w('Откуда берутся эти числа.', 'Бұл сандар қайдан шығады.'), href: '#learn' },
    ],
  },
  apples: {
    from: clock(9, 40), minutes: APPLES.time, pose: 'programmer', place: w('Яблоневый сад, Талгар', 'Алма бағы, Талғар'), news: w('Камера путает яблоки', 'Камера алмаларды шатастырып тұр'), role: w('Инженер данных', 'Деректер инженері'),
    next: [
      tumo(w('Генеративный ИИ', 'Генеративті ЖИ')),
      { name: w('Вуз: «Информационные технологии»', 'ЖОО: «Ақпараттық технологиялар»'), note: w('Группа B057.', 'B057 тобы.'), href: groups },
      { name: w('Лаборатория ИИ в BAĞYT', 'BAĞYT ЖИ зертханасы'), note: w('Собери свою модель и проверь её на новых данных.', 'Өз моделіңді құрастырып, жаңа деректерде тексер.'), href: '#studio/intelligence' },
    ],
  },
  news: {
    from: clock(18, 50), minutes: NEWS.time, pose: 'read', place: w('Редакция, Астана', 'Редакция, Астана'), news: w('Новость выходит через 10 минут', 'Жаңалық 10 минуттан кейін шығады'), role: w('Фактчекер', 'Фактчекер'),
    next: [
      { name: w('Factcheck.kz', 'Factcheck.kz'), note: w('Первый проект по проверке фактов в Центральной Азии. Разборы на русском и казахском.', 'Орталық Азиядағы алғашқы фактчекинг жобасы. Талдаулар қазақ және орыс тілдерінде.'), href: 'https://factcheck.kz/' },
      { name: w('Вуз: «Журналистика и репортёрское дело»', 'ЖОО: «Журналистика және репортер ісі»'), note: w('Группа B042. Творческий экзамен.', 'B042 тобы. Шығармашылық емтихан.'), href: groups },
      { name: w('Источники о Чарыне в BAĞYT', 'BAĞYT-тағы Шарын дереккөздері'), note: w('Те же документы целиком.', 'Сол құжаттардың толық нұсқасы.'), href: '#atlas/charyn' },
    ],
  },
  robot: {
    from: clock(11, 15), minutes: ROBOT.time, pose: 'programmer', place: w('Цех, Караганда', 'Цех, Қарағанды'), news: w('Робот хватает пустоту', 'Робот ауаны қармап тұр'), role: w('Программист робота', 'Робот бағдарламашысы'),
    next: [
      tumo(w('Программирование', 'Бағдарламалау')),
      { name: w('Вуз: «Электротехника и автоматизация»', 'ЖОО: «Электротехника және автоматтандыру»'), note: w('Группа B063.', 'B063 тобы.'), href: groups },
      { name: w('Лаборатория матриц в BAĞYT', 'BAĞYT матрица зертханасы'), note: w('Поверни, отрази и растяни целую картинку.', 'Тұтас суретті бұр, айналдыр, соз.'), href: '#learn/matrix-shapes' },
    ],
  },
}
