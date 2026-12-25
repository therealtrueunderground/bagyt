/** What to do now and why, for every shift. It follows what the person has already done and teaches the method; the answer stays on the screen for them to read. No DOM. */
import type { Bout, Hall, Setup, Surface } from './sumo-model'
import { RING, RULES, ourPush, stopping, weightOf } from './sumo-model.ts'
import { spare, type Fault, type Phone, type Step } from './bug-model.ts'
import { CUT, exchange, free, type Order, type Place, type Plan } from './cut-model.ts'
import { search } from './garland.mjs'
import type { Spot, Work } from './leak-model'
import { MOON, belt, claims, judge, neighbours, parts, ruling, type Claim, type Descent, type Mark, type Paper, type Part, type Photo, type Trouble } from './shift-model.ts'

export type T = (ru: string, kk: string) => string
/** `at` finds the controls of this step inside the working place. */
export type Tip = { n: number; of: number; act: string; why: string; at: string }
const comma = (n: number, digits = 1) => String(+n.toFixed(digits)).replace('.', ',')

/* ---------- The sorting line ---------- */
/** Parts that can still be broken after everything that has been seen and measured. */
export function suspects(trouble: Trouble, bad: Partial<Record<Part, boolean>>, swapped: readonly Part[]): Part[] {
  let left = trouble === 'still' ? parts.slice(0, 4) : parts.slice(4)
  for (const part of parts) {
    if (bad[part] === undefined || !left.includes(part)) continue
    // The current runs through the first four one after another; the last three are checked each on its own.
    if (trouble === 'still') { const i = parts.indexOf(part); left = left.filter(p => bad[part] ? parts.indexOf(p) <= i : parts.indexOf(p) > i) }
    else left = bad[part] ? [part] : left.filter(p => p !== part)
  }
  return left.filter(p => !swapped.includes(p))
}
export function coachLine(t: T, s: { trouble: Trouble; left: readonly Part[]; read: readonly Part[]; at: Part | null; names: Record<Part, string> }): Tip {
  const { left, at, names } = s, still = s.trouble === 'still', list = left.map(p => names[p].toLowerCase()).join(', ')
  if (left.length === 1) {
    const part = left[0]!
    return { n: 3, of: 3, act: t(`Почини: ${names[part].toLowerCase()}`, `Жөнде: ${names[part].toLowerCase()}`), why: t('Остальное уже проверено или исправно. Причина осталась одна.', 'Қалғаны тексерілді немесе дұрыс. Бір ғана себеп қалды.'), at: at === part ? '[data-repair]' : `.sl-chain [data-part="${part}"]` }
  }
  if (at && left.includes(at) && !s.read.includes(at)) return { n: 2, of: 3, act: t(`Нажми «Измерить»: ${names[at].toLowerCase()}`, `«Өлшеу» батырмасын бас: ${names[at].toLowerCase()}`), why: t('Замер стоит 3 минуты, ремонт наугад 6. Сначала узнай, потом чини.', 'Өлшеу 3 минут, болжап жөндеу 6 минут алады. Алдымен біл, кейін жөнде.'), at: '[data-measure]' }
  const middle = left[Math.floor((left.length - 1) / 2)]!
  return { n: 1, of: 3, act: still ? t(`Выбери деталь посередине: ${names[middle].toLowerCase()}`, `Ортадағы бөлшекті таңда: ${names[middle].toLowerCase()}`) : t('Выбери одну из подсвеченных деталей', 'Белгіленген бөлшектердің бірін таңда'),
    why: s.read.length ? t(`Под подозрением остались: ${list}.`, `Күдікті болып қалғаны: ${list}.`) : still ? t('Лента стоит, значит до неё не доходит ток. Замер посередине сразу отбросит половину причин.', 'Таспа тоқтап тұр, демек оған ток жетпейді. Ортасынан өлшесең, себептердің жартысы бірден жоққа шығады.')
      : t('Лента едет, значит питание и мотор исправны. Ошибается тот, кто меряет, решает или поворачивает.', 'Таспа жүріп тұр, демек қуат пен мотор дұрыс. Өлшейтін, шешетін немесе бұратын бөлшек қателесіп тұр.'),
    at: still ? `.sl-chain [data-part="${middle}"]` : left.map(p => `.sl-chain [data-part="${p}"]`).join(',') }
}

/* ---------- The Moon ---------- */
export function coachMoon(t: T, s: { tries: readonly { h: number; end: Descent['end'] }[]; ignite: number; left: number }): Tip {
  const of = 3, heights = (end: Descent['end']) => s.tries.filter(x => x.end === end).map(x => x.h), soft = heights('soft'), low = Math.max(0, ...heights('hard')), high = Math.min(9999, ...heights('dry'))
  const attempt = '[data-moon-try]', slider = '.sm-choose', land = '[data-moon-land]'
  if (soft.length) {
    const s0 = Math.min(...soft), from = s0 + 20, to = s0 + 30
    return s.ignite >= from && s.ignite <= to ? { n: 3, of, act: t('Сажай по-настоящему', 'Енді шынымен қондыр'), why: t(`${s0} м проверено, и сверху есть запас на ошибку прибора.`, `${s0} м тексерілді, аспаптың қатесіне де қор бар.`), at: land }
      : { n: 3, of, act: t(`Поставь ${from}–${to} м`, `${from}–${to} м қой`), why: t(`На ${s0} м мы сели, но настоящий высотомер может ошибиться на ${MOON.error} м. Прибавь эту ошибку заранее.`, `${s0} м-де қондық, бірақ нағыз биіктік өлшегіш ${MOON.error} м-ге қателесуі мүмкін. Сол қатені алдын ала қос.`), at: slider }
  }
  if (s.left < MOON.rehearse) return { n: 3, of, act: t('Сажай по-настоящему', 'Енді шынымен қондыр'), why: t('Время репетиций вышло.', 'Дайындық уақыты бітті.'), at: land }
  if (!s.tries.length) return { n: 1, of, act: t('Нажми «Проверить на симуляторе»', '«Симуляторда тексеру» батырмасын бас'), why: t('Репетиция ничего не ломает. Она покажет, хватит ли такой высоты, чтобы затормозить.', 'Дайындық ештеңені бүлдірмейді. Тежеуге осы биіктік жете ме, соны көрсетеді.'), at: attempt }
  if (s.ignite <= low) return { n: 2, of, act: t(`Подними высоту: больше ${low} м`, `Биіктікті арттыр: ${low} м-ден жоғары`), why: t(`С ${low} м корабль разбился: не хватило пути, чтобы затормозить.${high < 9999 ? ` А с ${high} м кончилось топливо.` : ''}`, `${low} м-де қосқанда кеме соғылды: тежеуге жол жетпеді.${high < 9999 ? ` Ал ${high} м-де отын таусылды.` : ''}`), at: slider }
  if (s.ignite >= high) return { n: 2, of, act: t(`Опусти высоту: меньше ${high} м`, `Биіктікті азайт: ${high} м-ден төмен`), why: t(`С ${high} м двигатель работал слишком долго, и топливо кончилось.${low ? ` А с ${low} м не хватило пути.` : ''}`, `${high} м-де қозғалтқыш тым ұзақ істеп, отын таусылды.${low ? ` Ал ${low} м-де жол жетпеді.` : ''}`), at: slider }
  return { n: 2, of, act: t(`Проверь ${s.ignite} м на симуляторе`, `${s.ignite} м-ді симуляторда тексер`), why: high < 9999 && low ? t(`Нужная высота между ${low} и ${high} м. Каждая проба сужает этот промежуток.`, `Керек биіктік ${low} мен ${high} м арасында. Әр сынақ бұл аралықты тарылтады.`) : t('Если снова удар, поднимай выше. Если кончится топливо, опускай.', 'Тағы соғылса, биіктікті арттыр. Отын таусылса, азайт.'), at: attempt }
}

/* ---------- Apples ---------- */
export function coachApples(t: T, s: { model: readonly Photo[]; album: readonly Photo[]; checked: readonly string[]; asked: string | null; open: string | null; own: (id: string) => boolean; goal: number }): Tip {
  const of = 4, wrong = belt.filter(a => judge(s.album, a) !== a.truth), asked = wrong.find(a => a.id === s.asked), photo = s.album.find(p => p.id === s.open)
  if (belt.length - wrong.length >= s.goal) return { n: 4, of, act: t('Нажми «Обучить заново»', '«Қайта оқыту» батырмасын бас'), why: t('Примеры исправлены, но камера об этом ещё не знает.', 'Мысалдар түзетілді, бірақ камера мұны әлі білмейді.'), at: '[data-apple-train]' }
  if (photo && s.own(photo.id) && !s.checked.includes(photo.id)) return { n: 3, of, act: t('Нажми «Измерить сахар»', '«Қантын өлшеу» батырмасын бас'), why: t('Сахар скажет правду: в спелом около 13 %, в зелёном около 8 %. Неверная подпись исправится сама.', 'Қант шындықты айтады: піскенінде шамамен 13 %, көгінде 8 %. Қате жазу өзі түзеледі.'), at: '[data-apple-check]' }
  if (asked) {
    const near = new Set(neighbours(s.model, asked).map(p => p.id)), lie = s.album.some(p => near.has(p.id) && p.label !== p.truth)
    return lie ? { n: 2, of, act: t('Найди обведённое фото с неверной подписью', 'Қоршалған фотолардан жазуы қатесін тап'), why: t('Камера сравнила яблоко с этими тремя фото. Посмотри, где подпись не похожа на само яблоко.', 'Камера алманы осы үш фотомен салыстырды. Қай жазу алманың өзіне сай келмейтінін қара.'), at: '.sa-album [data-near]' }
      : { n: 3, of, act: t('Досними такие яблоки в саду', 'Бақта осындай алмаларды фотоға түсір'), why: t('Подписи у обведённых фото верные, но яблоки там другого цвета. Таких, как это, камера ещё не видела.', 'Қоршалған фотолардың жазуы дұрыс, бірақ алмалардың түсі басқа. Мұндайды камера әлі көрмеген.'), at: '.sa-more' }
  }
  return { n: 1, of, act: t('Нажми на яблоко в красном круге', 'Қызыл шеңбердегі алманы бас'), why: t('Красный круг: здесь камера ошиблась. Она покажет, на какие фото опиралась.', 'Қызыл шеңбер: камера осында қателесті. Ол қай фотоларға сүйенгенін көрсетеді.'), at: wrong.map(a => `[data-apple="${a.id}"]`).join(',') }
}

/* ---------- The newsroom ---------- */
export function coachNews(t: T, s: { read: readonly Paper[]; marks: Partial<Record<Claim, Mark>>; left: number; cost: number }): Tip {
  const of = 3, number = (c: Claim) => claims.indexOf(c) + 1, proved = (c: Claim) => s.read.includes(ruling[c].paper), time = s.left >= s.cost
  const decide = claims.find(c => !s.marks[c] && (proved(c) || !time)), look = time && claims.find(c => !proved(c))
  if (decide) return { n: 2, of, act: t(`Реши, что делать с утверждением ${number(decide)}`, `${number(decide)}-тұжырыммен не істейтініңді шеш`), why: proved(decide) ? t('Документ появился прямо под ним. Совпадает: печатать. Расходится: исправить или убрать.', 'Құжат дәл астында шықты. Сәйкес келсе, бас. Келмесе, түзет немесе алып таста.') : t('Читать больше некогда. Чего не можешь доказать, то лучше убрать.', 'Оқуға уақыт жоқ. Дәлелдей алмайтын нәрсені алып тастаған дұрыс.'), at: `[data-claim="${decide}"]` }
  if (look) return { n: 1, of, act: t(`Найди документ для утверждения ${number(look)}`, `${number(look)}-тұжырымға құжат тап`), why: t('Верь тому, кто знает из первых рук: закон, карточка объекта, автор снимка. Число лайков ничего не доказывает.', 'Алғашқы дереккөзге сен: заңға, нысан карточкасына, сурет авторына. Лайк саны ештеңе дәлелдемейді.'), at: '.sn-desk ul' }
  return { n: 3, of, act: t('Отправь заметку в печать', 'Мақаланы басуға жібер'), why: t('По каждому утверждению есть решение.', 'Әр тұжырым бойынша шешім бар.'), at: '[data-news-publish]' }
}

/* ---------- The robot ---------- */
/** `hits`: which of the three circles on the plan of the table already lie on a nut. */
export function coachRobot(t: T, hits: readonly boolean[]): Tip {
  if (!hits[2]) return { n: 1, of: 3, act: t('Поверни оранжевую стрелку', 'Қызғылт сары жебені бұр'), why: t('У камеры одна гайка лежит ровно позади оранжевой стрелки, через две клетки. На столе должно стать так же.', 'Камерада бір сомын қызғылт сары жебенің дәл артында, екі торкөз жерде жатыр. Үстелде де солай болуы керек.'), at: '[data-axis="y"]' }
  if (!hits[0]) return { n: 2, of: 3, act: t('Поверни синюю стрелку', 'Көк жебені бұр'), why: t('Один кружок уже на гайке. Остальные два сдвинет синяя стрелка.', 'Бір шеңбер сомынның үстінде. Қалған екеуін көк жебе жылжытады.'), at: '[data-axis="x"]' }
  return { n: 3, of: 3, act: t('Пусти робота', 'Роботты іске қос'), why: t('Все кружки лежат на гайках: рука пойдёт туда, где детали.', 'Барлық шеңбер сомындардың үстінде: қол бөлшек жатқан жерге барады.'), at: '[data-robot-run]' }
}

/* ---------- The garland ---------- */
export function coachLamps(t: T, s: { burnt: number; measured: readonly number[]; swapped: readonly number[]; live: boolean; at: number | null }): Tip {
  const of = 4, { from, to } = search(s.burnt, s.measured) as { from: number; to: number }, power = '[data-lamps-power]'
  if (from === to) {
    if (s.swapped.includes(from)) return { n: 4, of, act: t('Включи автомат', 'Автоматты қос'), why: t('Новая лампа на месте. Проверь, горит ли гирлянда.', 'Жаңа шам орнында. Гирлянда жана ма, тексер.'), at: power }
    if (s.live) return { n: 2, of, act: t('Выключи автомат', 'Автоматты өшір'), why: t(`Перегорела лампа ${from}. В проводе до неё 220 В: менять под напряжением нельзя.`, `${from}-шам күйген. Оған дейінгі сымда 220 В бар: кернеу тұрғанда ауыстыруға болмайды.`), at: power }
    return s.at === from ? { n: 3, of, act: t(`Замени лампу ${from}`, `${from}-шамды ауыстыр`), why: t('Автомат выключен, теперь это безопасно.', 'Автомат өшірулі, енді қауіпсіз.'), at: '[data-lamps-swap]' }
      : { n: 3, of, act: t(`Выбери лампу ${from}`, `${from}-шамды таңда`), why: t('Замеры указали на неё одну.', 'Өлшеулер тек осыны көрсетті.'), at: `[data-lamp="${from}"]` }
  }
  if (!s.live) return { n: 1, of, act: t('Включи автомат', 'Автоматты қос'), why: t('Перегоревшая лампа ещё не найдена, а без напряжения мерить нечего.', 'Күйген шам әлі табылған жоқ, ал кернеусіз өлшейтін ештеңе жоқ.'), at: power }
  if (s.at !== null && s.at >= from && s.at < to) return { n: 1, of, act: t('Нажми «Измерить»', '«Өлшеу» батырмасын бас'), why: t(`Есть напряжение за лампой ${s.at}: всё до неё целое. Нет: поломка до неё или в ней.`, `${s.at}-шамнан кейін кернеу болса, оған дейінгі бәрі бүтін. Болмаса, ақау сол шамда не оған дейін.`), at: '[data-lamps-measure]' }
  const middle = Math.floor((from + to) / 2)
  return { n: 1, of, act: t(`Выбери лампу посередине: ${middle}`, `Ортадағы шамды таңда: ${middle}`), why: s.measured.length ? t(`Поломка среди ламп ${from}–${to}. Остальные уже отпали.`, `Ақау ${from}–${to} шамдардың арасында. Қалғаны жоққа шықты.`) : t('Провод один: за перегоревшей лампой напряжение пропадает. Замер в середине сразу отбросит половину.', 'Сым біреу: күйген шамнан кейін кернеу жоғалады. Ортасынан өлшесең, жартысы бірден жоққа шығады.'), at: `[data-lamp="${middle}"]` }
}

/* ---------- The sumo robot ---------- */
export function coachSumo(t: T, s: { read: readonly Surface[]; hall: Hall; setup: Setup; last: { bout: Bout; same: boolean } | null; push: number }): Tip {
  const of = 4, { read, hall, setup, last } = s, rule = (key: string) => `[data-rule="${key}"]`
  if (!read.includes('white')) return { n: 1, of, act: t('Измерь белую линию', 'Ақ сызықты өлше'), why: t('Белая линия это край ринга. Робот узнаёт её по числу датчика, а в этом зале оно другое.', 'Ақ сызық рингтің шетін білдіреді. Робот оны датчик саны арқылы таниды, ал бұл залда ол басқа.'), at: '[data-sumo-read="white"]' }
  if (!read.includes('strip')) return { n: 1, of, act: t('Измерь коричневую полоску', 'Қоңыр жолақты өлше'), why: t('Она в центре ринга. Робот не должен принять её за край.', 'Ол рингтің ортасында. Робот оны шет деп ойламауы керек.'), at: '[data-sumo-read="strip"]' }
  if (setup.limit < hall.white + 30 || setup.limit > hall.strip - 30) return { n: 2, of, act: t(`Поставь порог между ${hall.white} и ${hall.strip}`, `Шекті ${hall.white} мен ${hall.strip} арасына қой`), why: t('Ниже порога робот видит край. Белая линия должна попасть под порог, а полоска нет.', 'Шектен төмен болса, робот шетті көреді. Ақ сызық шектен төмен, жолақ жоғары болуы керек.'), at: rule('limit') }
  const lost = last && !last.bout.won ? last.bout : null, trial = (why: string): Tip => ({ n: 3, of, act: t('Нажми «Проба на ринге»', '«Рингте сынау» батырмасын бас'), why, at: '[data-sumo-trial]' })
  if (weightOf(setup) > RULES.grams) return { n: 3, of, act: t('Убавь груз', 'Жүкті азайт'), why: t(`Робот весит ${weightOf(setup)} г, а по правилам можно до ${RULES.grams} г.`, `Робот ${weightOf(setup)} г, ал ереже бойынша ${RULES.grams} грамға дейін болады.`), at: rule('ballast') }
  if (!last) return trial(t('Порог готов. Проба покажет, что ещё мешает.', 'Шек дайын. Тағы не кедергі екенін сынақ көрсетеді.'))
  if (last.same && last.bout.won) return { n: 4, of, act: t('Сдай робота и выходи на бой', 'Роботты тапсырып, жекпе-жекке шық'), why: t('Проба выиграна. Во время боя настройки менять нельзя.', 'Сынақ жеңіспен бітті. Жекпе-жек кезінде баптауды өзгертуге болмайды.'), at: '[data-sumo-fight]' }
  if (lost && stopping(setup.speed) >= RING.line) return { n: 3, of, act: t('Сбавь скорость', 'Жылдамдықты азайт'), why: t(`Робот тормозит ${comma(stopping(setup.speed) * 100)} см, а линия шириной ${comma(RING.line * 100)} см. Он проезжает её насквозь.`, `Робот ${comma(stopping(setup.speed) * 100)} см жүріп барып тоқтайды, ал сызықтың ені ${comma(RING.line * 100)} см. Ол сызықтан өтіп кетеді.`), at: rule('speed') }
  if (lost && setup.turn < 135) return { n: 3, of, act: t('Увеличь поворот до 135–165°', 'Бұрылуды 135–165°-қа жеткіз'), why: t('После линии робот должен развернуться к центру, иначе подставит борт.', 'Сызықтан кейін робот ортаға бұрылуы керек, әйтпесе бүйірін ашып береді.'), at: rule('turn') }
  if (lost && ourPush(setup) <= s.push) return { n: 3, of, act: t('Добавь груз и поставь его над колёсами', 'Жүк қосып, оны дөңгелек үстіне қой'), why: t(`Соперник толкает на ${comma(s.push)} Н, Барс на ${comma(ourPush(setup))} Н. Груз прижимает колёса, и они не скользят.`, `Қарсылас ${comma(s.push)} Н, Барс ${comma(ourPush(setup))} Н күшпен итереді. Жүк дөңгелекті басып, тайғанатпайды.`), at: rule('ballast') }
  return last.same ? { n: 3, of, act: t('Измени одну настройку', 'Бір баптауды өзгерт'), why: t('Прочитай, что случилось на ринге, и поправь только это.', 'Рингте не болғанын оқып, тек соны түзет.'), at: '[data-rule]' } : trial(t('Настройка изменилась. Проверь, помогло ли.', 'Баптау өзгерді. Көмектескенін тексер.'))
}

/* ---------- The diary ---------- */
export function coachLeak(t: T, s: { list: readonly Spot[]; work: Record<Spot, Work>; spot: Spot }): Tip {
  const of = 4, now = s.work[s.spot], next = s.list.find(x => s.work[x].seen !== 'shut')
  if (now.seen === 'open') return { n: 2, of, act: t('Выбери, как закрыть дыру', 'Осал жерді қалай жабатыныңды таңда'), why: t('Красная строка кода пустила чужого. Хорошая правка убирает причину, плохая только прячет её.', 'Бөтенді кодтың қызыл жолы кіргізді. Жақсы түзету себебін жояды, нашары тек жасырады.'), at: '.se-fix' }
  if (now.fix && now.seen === null) return { n: 3, of, act: t('Повтори ту же попытку', 'Сол әрекетті қайтала'), why: t('Только так видно, закрылась ли дыра на самом деле.', 'Осал жердің шынымен жабылғаны осылай ғана көрінеді.'), at: '[data-leak-try]' }
  if (now.seen === null) return { n: 1, of, act: t('Попробуй войти как чужой', 'Бөтен адам болып кіріп көр'), why: t('Нажми кнопку с действием. Сервер ответит, пустил он тебя или нет.', 'Әрекет жазылған батырманы бас. Сервер кіргізген-кіргізбегенін айтады.'), at: '[data-leak-try]' }
  if (next) return { n: 1, of, act: t('Здесь держит. Перейди к следующему месту', 'Мұнда берік. Келесі жерге өт'), why: t('Непроверенное место может оказаться открытым.', 'Тексерілмеген жер ашық болып шығуы мүмкін.'), at: `[data-leak="${next}"]` }
  return { n: 4, of, act: t('Открой дневник для школы', 'Күнделікті мектепке аш'), why: t('Все пять мест проверены и держат.', 'Бес жердің бәрі тексерілді, берік тұр.'), at: '[data-leak-open]' }
}

/* ---------- The ticket application ---------- */
export function coachBug(t: T, s: { fault: Fault; phone: Phone; stage: 'hunt' | 'report' | 'play'; list: readonly Step[]; runs: number; said: boolean; proved: boolean }): Tip {
  const of = 4, first = s.runs < 2
  if (s.stage === 'report') {
    if (spare(s.fault, s.list) > 0 && !s.proved) return { n: 3, of, act: t('Вычеркни лишние шаги', 'Артық қадамдарды сызып таста'), why: t('Лишний тот шаг, без которого ошибка всё равно появится. Короткую запись проще повторить.', 'Қадамды сызып тастағанда да қате шықса, ол артық. Қысқа жазбаны қайталау оңай.'), at: '.sq-tape' }
    if (!s.said) return { n: 3, of, act: t('Отметь, что ждали и что вышло', 'Не күтілгенін және не шыққанын белгіле'), why: t('Разработчику нужны два факта, которые можно сравнить.', 'Әзірлеушіге салыстыруға болатын екі дерек керек.'), at: '.sq-say' }
    return s.proved ? { n: 4, of, act: t('Отправь отчёт разработчику', 'Есепті әзірлеушіге жібер'), why: t('Чистый телефон повторил ошибку, значит повторит и Санжар.', 'Таза телефон қатені қайталады, демек Санжар да қайталайды.'), at: '[data-bug-send]' }
      : { n: 4, of, act: t('Прогони запись на чистом телефоне', 'Жазбаны таза телефонда өткіз'), why: t('Проверь сам, что по этим шагам ошибка появляется.', 'Осы қадамдармен қате шығатынын өзің тексер.'), at: '[data-bug-replay]' }
  }
  if (s.phone.screen === 'done') return { n: 2, of, act: t('Сверь билет с тем, что заказывал', 'Билетті тапсырысыңмен салыстыр'), why: t('Не сходится сумма или время: жми «Вот она, ошибка». Сходится: начни с чистого и измени порядок.', 'Сома не уақыт сәйкес келмесе, «Міне, қате» дегенді бас. Келсе, басынан бастап, ретін өзгерт.'), at: '[data-bug-caught],[data-bug-again]' }
  const clue = { discount: first ? t('Гульнар ехала с сыном по школьным билетам. Закажи то же самое.', 'Гүлнар ұлы екеуі оқушы билетімен жүрген. Дәл сондай билетке тапсырыс бер.') : t('Сначала нажми «Школьный», а второго пассажира добавь после. Порядок важен.', 'Алдымен «Оқушы» дегенді бас, екінші жолаушыны содан кейін қос. Реті маңызды.'),
    double: first ? t('Ерлан дошёл до оплаты и ещё раз всё проверил. Как он это сделал?', 'Ерлан төлемге жетіп, бәрін тағы бір рет тексерген. Ол мұны қалай істеді?') : t('Дойди до оплаты, вернись кнопкой «Назад» и снова иди платить.', 'Төлемге жет, «Артқа» батырмасымен қайт та, қайтадан төлеуге өт.'),
    hour: first ? t('Сауле брала поздний автобус, а бабушке удобнее другой язык.', 'Сәуле билетті кешкі автобусқа алған, ал әжесіне басқа тіл ыңғайлы.') : t('Выбери 23:40 и только потом смени язык. Порядок важен.', '23:40-ты таңда, тілді содан кейін ғана ауыстыр. Реті маңызды.') }[s.fault]
  return { n: 1, of, act: t('Купи билет так, как в жалобе', 'Билетті шағымдағыдай сатып ал'), why: clue, at: '.sq-phone' }
}

/* ---------- The cutting plan ---------- */
export type Hint = { from: number; to: { piece: number } | { bar: number } }
/** The next press that leads to four bars: either the spare part fits already, or two parts have to change places first. */
export function nextExchange(plan: Plan, kerf: number): Hint | null {
  const last = plan[CUT.stock]?.[0]; if (plan.length !== CUT.stock + 1 || plan[CUT.stock]!.length !== 1 || !last) return null
  const home = (p: Plan) => p.slice(0, CUT.stock).findIndex(row => free([...row, last], kerf) >= 0), now = home(plan)
  if (now >= 0) return { from: last.id, to: { bar: now } }
  for (let a = 0; a < CUT.stock; a++) for (let c = a + 1; c < CUT.stock; c++) for (const p of plan[a]!) for (const q of plan[c]!) { const next = p.mm !== q.mm && exchange(plan, p.id, { piece: q.id }, kerf).plan; if (next && home(next) >= 0) return { from: p.id, to: { piece: q.id } } }
  return null
}
export function coachCut(t: T, s: { tested: boolean; kerf: number; order: Order; place: Place; plan: Plan; stale: boolean; held: number | null; metres: (mm: number) => string }): Tip {
  const of = 5, { plan } = s
  if (!s.tested) return { n: 1, of, act: t('Сделай пробный рез', 'Сынақ кесу жаса'), why: t('Диск превращает часть металла в пыль. Узнай сколько, иначе детали выйдут короче.', 'Диск металдың бір бөлігін шаңға айналдырады. Қаншасы кететінін біл, әйтпесе бөлшек қысқа шығады.'), at: '[data-cut-test]' }
  if (s.kerf !== CUT.kerf) return { n: 2, of, act: t('Впиши ширину реза', 'Кесу енін енгіз'), why: t('Было 1000 мм, осталось 560 и 437 мм. Сколько пропало, такая и ширина реза.', '1000 мм еді, 560 пен 437 мм қалды. Қанша жоғалса, кесу ені сонша.'), at: '.ct-kerf' }
  if (!plan.length || s.stale || plan.length > CUT.stock && !nextExchange(plan, s.kerf)) {
    if (s.order !== 'long') return { n: 3, of, act: t('Выбери «длинные первыми»', '«Ұзындары алдымен» дегенді таңда'), why: t('Как камни и песок в банке: сначала крупное, мелочь потом займёт остатки.', 'Банкадағы тас пен құм сияқты: алдымен ірісі, ұсағы кейін бос жерді толтырады.'), at: '[data-cut-order="long"]' }
    if (s.place !== 'tight') return { n: 3, of, act: t('Выбери «где останется меньше места»', '«Орын ең аз қалатын жерге» дегенді таңда'), why: t('Так отходы собираются в маленькие хвосты, а большой кусок остаётся целым.', 'Сонда қалдық ұсақ болып, үлкен кесек бүтін қалады.'), at: '[data-cut-place="tight"]' }
    return { n: 3, of, act: t('Нажми «Прогнать программу»', '«Бағдарламаны жүргізу» батырмасын бас'), why: t('Она разложит детали по пруткам на экране. Металл пока цел.', 'Ол бөлшектерді экранда шыбықтарға бөледі. Металл әзірге бүтін.'), at: '[data-cut-run]' }
  }
  if (plan.length <= CUT.stock) return { n: 5, of, act: t('Пусти пилу', 'Араны қос'), why: t('Все детали уместились в четыре прутка, ширина реза учтена.', 'Барлық бөлшек төрт шыбыққа сыйды, кесу ені ескерілді.'), at: '[data-cut-launch]' }
  const hint = nextExchange(plan, s.kerf)!, last = plan[CUT.stock]![0]!, size = (id: number) => s.metres(plan.flat().find(p => p.id === id)!.mm), target = 'bar' in hint.to ? `[data-free="${hint.to.bar}"]` : `[data-piece="${hint.to.piece}"]`, start = `[data-piece="${hint.from}"]`
  const why = 'bar' in hint.to ? t('Место для неё освободилось.', 'Оған орын босады.') : t(`Лишней детали ${s.metres(last.mm)} м нужен один большой остаток. Обмен соберёт маленькие остатки вместе.`, `Артық ${s.metres(last.mm)} м бөлшекке бір үлкен бос орын керек. Ауыстыру ұсақ қалдықтарды біріктіреді.`)
  if (s.held === null) return { n: 4, of, act: 'bar' in hint.to ? t(`Нажми деталь ${size(hint.from)} из пятого прутка`, `Бесінші шыбықтағы ${size(hint.from)} бөлшекті бас`) : t(`Поменяй местами ${size(hint.from)} и ${size(hint.to.piece)}`, `${size(hint.from)} мен ${size(hint.to.piece)} орнын ауыстыр`), why, at: 'bar' in hint.to ? start : `${start},${target}` }
  if (s.held === hint.from) return { n: 4, of, act: 'bar' in hint.to ? t(`Нажми свободное место в прутке ${hint.to.bar + 1}`, `${hint.to.bar + 1}-шыбықтағы бос орынды бас`) : t(`Теперь нажми ${size(hint.to.piece)}`, `Енді ${size(hint.to.piece)} бөлшекті бас`), why, at: target }
  if ('piece' in hint.to && s.held === hint.to.piece) return { n: 4, of, act: t(`Теперь нажми ${size(hint.from)}`, `Енді ${size(hint.from)} бөлшекті бас`), why, at: start }
  return { n: 4, of, act: t('Нажми выбранную деталь ещё раз, чтобы отпустить', 'Таңдалған бөлшекті босату үшін қайта бас'), why, at: `[data-piece="${s.held}"]` }
}
