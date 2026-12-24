/** The shifts as the board shows them, and where each of them leads. No React here: the public site reads the same rows. */
import { BUG } from './bug-model.ts'
import { CUT } from './cut-model.ts'
import { LEAK } from './leak-model.ts'
import { SUMO } from './sumo-model.ts'
import { APPLES, LINE, MOON, NEWS, ROBOT, WIRE, shiftIds, type ShiftId } from './shift-model.ts'

export type Lang = 'ru' | 'kk'
export type Both = Readonly<Record<Lang, string>>
export const w = (ru: string, kk: string): Both => ({ ru, kk })
/** Minutes since midnight as a clock shows them. */
export const hm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
/** How many working places there are, in words: the board and the site begin with it. */
export const places: Both = ([['Пять', 'Бес'], ['Шесть', 'Алты'], ['Семь', 'Жеті'], ['Восемь', 'Сегіз'], ['Девять', 'Тоғыз'], ['Десять', 'Он']] as const).map(([ru, kk]) => w(`${ru} рабочих мест`, `${kk} жұмыс орны`))[shiftIds.length - 5]!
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
      { name: w('Урок: когда начать тормозить', 'Сабақ: тежеуді қашан бастау керек'), note: w('Откуда берётся высота включения двигателя.', 'Қозғалтқышты қосу биіктігі қайдан шығады.'), href: '#learn/braking-height' },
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
  lamps: {
    from: clock(18, 35), minutes: WIRE.time, pose: 'engineer', place: w('Парк, Усть-Каменогорск', 'Саябақ, Өскемен'), news: w('Гирлянда над сценой погасла', 'Сахна үстіндегі гирлянда сөніп қалды'), role: w('Электрик', 'Электрик'),
    next: [
      { name: w('Колледж: «Электрооборудование»', 'Колледж: «Электр жабдықтары»'), note: w('Код 07130100. Квалификации: электромонтёр, техник-электрик.', 'Коды 07130100. Біліктіліктері: электромонтер, техник-электрик.'), href: classifier },
      { name: w('Вуз: «Электротехника и энергетика»', 'ЖОО: «Электротехника және энергетика»'), note: w('Группа B062. Математика и физика на ЕНТ.', 'B062 тобы. ҰБТ-да математика мен физика.'), href: 'https://univision.kz/edu-program/group/B062-elektrotehnika-i-elektroenergetika.html' },
      { name: w('WorldSkills Kazakhstan: «Электромонтажные работы»', 'WorldSkills Kazakhstan: «Электр монтаждау жұмыстары»'), note: w('Чемпионат для студентов колледжей. Золото 2026 года у колледжа из Усть-Каменогорска.', 'Колледж студенттерінің чемпионаты. 2026 жылғы алтын Өскемен колледжінде.'), href: 'https://www.gov.kz/org/vko-bilim/press/news/details/1341073?lang=ru' },
    ],
  },
  sumo: {
    from: clock(12, 34), minutes: SUMO.time, pose: 'engineer', place: w('Турнир роботов, Атырау', 'Роботтар турнирі, Атырау'), news: w('Робот съезжает с ринга сам', 'Робот рингтен өзі шығып кетеді'), role: w('Тренер робота', 'Робот жаттықтырушысы'),
    next: [
      { name: w('Турнир по сумо роботов в Атырау', 'Атыраудағы роботтар сумосы турнирі'), note: w('Репортаж: как проходит настоящий турнир.', 'Репортаж: нағыз турнир қалай өтеді.'), href: 'https://pricom.kz/molodezh/v-atyrau-prohodit-respublikanskij-turnir-po-sumo-robotam.html' },
      tumo(w('Робототехника', 'Робототехника')),
      { name: w('Колледж: «Робототехника и встраиваемые системы»', 'Колледж: «Робототехника және кірістірілетін жүйелер»'), note: w('Код 07140400. Квалификация: техник мобильной робототехники.', 'Коды 07140400. Біліктілігі: мобильді робототехника технигі.'), href: classifier },
    ],
  },
  leak: {
    from: clock(7, 30), minutes: LEAK.time, pose: 'programmer', place: w('Школа, Шымкент', 'Мектеп, Шымкент'), news: w('Дневник открывается в 8:00', 'Күнделік 8:00-де ашылады'), role: w('Инженер по безопасности', 'Қауіпсіздік инженері'),
    next: [
      { name: w('Вуз: «Информационная безопасность»', 'ЖОО: «Ақпараттық қауіпсіздік»'), note: w('Группа B058. Математика и информатика на ЕНТ. Есть в Алматы, Астане, Атырау, Караганде.', 'B058 тобы. ҰБТ-да математика мен информатика. Алматыда, Астанада, Атырауда, Қарағандыда бар.'), href: 'https://univision.kz/edu-program/group/B058-informatsionnaya-bezopasnost.html' },
      { name: w('Колледж: «Системы информационной безопасности»', 'Колледж: «Ақпараттық қауіпсіздік жүйелері»'), note: w('Код 06120200. После 9 или 11 класса.', 'Коды 06120200. 9 не 11-сыныптан кейін.'), href: classifier },
      tumo(w('Программирование', 'Бағдарламалау')),
    ],
  },
  bug: {
    from: clock(16, 40), minutes: BUG.time, pose: 'read', place: w('IT-офис, Астана', 'IT-кеңсе, Астана'), news: w('Билет купили, деньги пропали', 'Билет алынды, ақша жоғалды'), role: w('Тестировщик', 'Тестілеуші'),
    next: [
      { name: w('Колледж: «Программное обеспечение»', 'Колледж: «Бағдарламалық қамтамасыз ету»'), note: w('Код 06130100. Квалификация: техник по сопровождению и тестированию ПО.', 'Коды 06130100. Біліктілігі: бағдарламалық қамтамасыз етуге қызмет көрсету және тестілеу технигі.'), href: classifier },
      { name: w('Профессиональный стандарт «Тестирование ПО»', '«Бағдарламалық қамтамасыз етуді тестілеу» кәсіби стандарты'), note: w('Что должен уметь тестировщик в Казахстане. Документ на русском.', 'Қазақстандағы тестілеуші не істей алуы керек. Құжат орыс тілінде.'), href: 'https://www.adilet.zan.kz/rus/docs/G25IPM00569' },
      tumo(w('Программирование', 'Бағдарламалау')),
    ],
  },
  cut: {
    from: clock(10, 6), minutes: CUT.time, pose: 'programmer', place: w('Металлоцех, Атырау', 'Металл цехы, Атырау'), news: w('Не хватает одного прутка', 'Бір шыбық жетпей тұр'), role: w('Программист раскроя', 'Пішу бағдарламашысы'),
    next: [
      { name: w('Вуз: «Информационные технологии»', 'ЖОО: «Ақпараттық технологиялар»'), note: w('Группа B057. Здесь учат алгоритмам.', 'B057 тобы. Алгоритмдерді осында үйретеді.'), href: groups },
      { name: w('Вуз: «Механика и металлообработка»', 'ЖОО: «Механика және металл өңдеу»'), note: w('Группа B064.', 'B064 тобы.'), href: groups },
      { name: w('Колледж: «Технология машиностроения»', 'Колледж: «Машина жасау технологиясы»'), note: w('Код 07150100. Одна из квалификаций: оператор станков с программным управлением.', 'Коды 07150100. Біліктіліктерінің бірі: бағдарламамен басқарылатын станок операторы.'), href: classifier },
    ],
  },
}
