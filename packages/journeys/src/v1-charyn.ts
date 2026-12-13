import type { Language } from './model'
import type { Selection } from './v1-reading'

// kk_review_pending. Display is a bilingual editorial paraphrase. Source identifiers,
// never URLs, translated prose or untrusted markup, are carried into a project.
const pair = (ru: string, kk: string) => ({ru, kk})
export const questions = {
  park: pair('Когда приняли решение создать парк?', 'Парк құру туралы шешім қашан қабылданды?'),
  reserve: pair('Когда Чарын стал биосферным резерватом ЮНЕСКО?', 'Шарын қашан ЮНЕСКО-ның биосфералық резерваты болды?'),
  photo: pair('Когда опубликовали фотографию?', 'Фотосурет қашан жарияланды?'),
  visitors: pair('Когда парк принял первых гостей?', 'Парк алғашқы қонақтарын қашан қабылдады?')
}
export const sources = {
  decree: {
    year: 2004, answers: 'park',
    name: pair('Постановление № 213', '№ 213 қаулы'),
    fact: pair('23 февраля 2004 года Правительство Казахстана постановило создать учреждение «Чарынский государственный национальный природный парк».',
      '2004 жылғы 23 ақпанда Қазақстан Үкіметі «Шарын мемлекеттік ұлттық табиғи паркі» мекемесін құру туралы қаулы қабылдады.'),
    limit: pair('Решение о создании учреждения не датирует первую экскурсию.',
      'Мекеме құру туралы шешімде алғашқы экскурсия күні көрсетілмеген.')
  },
  unesco: {
    year: 2018, answers: 'reserve',
    name: pair('ЮНЕСКО · «Человек и биосфера»', 'ЮНЕСКО · «Адам және биосфера»'),
    fact: pair('В карточке ЮНЕСКО указан 2018 год номинации. Министерство экологии Казахстана подтверждает: тогда Чарын вошёл в сеть биосферных резерватов ЮНЕСКО.',
      'ЮНЕСКО дерегіне сүйенсек, Шарынның кандидатурасы 2018 жылы ұсынылған. Қазақстанның Экология министрлігі сол жылы Шарынның ЮНЕСКО биосфералық резерваттар желісіне енгенін растайды.'),
    limit: pair('Биосферный резерват и объект Всемирного наследия — разные статусы. Эта запись подтверждает только первый.',
      'Биосфералық резерват пен Дүниежүзілік мұра нысаны екі бөлек мәртебе. Бұл жазба тек біріншісін растайды.')
  },
  photo: {
    year: 2019, answers: 'photo',
    name: pair('Фото · kalpaktravel', 'Фото · kalpaktravel'),
    fact: pair('В карточке Wikimedia Commons датой публикации фотографии kalpaktravel указано 2 июля 2019 года.',
      'Wikimedia Commons дерегінде kalpaktravel фотосуретінің жарияланған күні 2019 жылғы 2 шілде деп көрсетілген.'),
    limit: pair('Дата публикации не доказывает, когда нажали кнопку камеры или когда образовался каньон.',
      'Жарияланған күн суреттің қашан түсірілгенін де, шатқалдың қашан пайда болғанын да дәлелдемейді.')
  }
} as const

export type SourceId = keyof typeof sources
export type CharynRole = 'historian' | 'curator'
export type CharynRecord = {
  v: 1
  role: CharynRole
  question: keyof typeof questions
  documents: Record<SourceId, boolean>
  kept: Selection
}
export const sourceIds = Object.keys(sources) as SourceId[]
export const questionIds = Object.keys(questions) as CharynRecord['question'][]

export function startHistory(role: CharynRole): CharynRecord {
  return {v:1,role,question:'park',documents:{decree:false,unesco:false,photo:false},kept:{context:true,image:false}}
}

function flags(value: unknown, keys: readonly string[]) {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every(key=>Object.hasOwn(value,key) && typeof (value as Record<string,unknown>)[key] === 'boolean')
}

export function isCharynRecord(value: unknown): value is CharynRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 5) return false
  const record = value as Partial<CharynRecord>
  return ['v','role','question','documents','kept'].every(key=>Object.hasOwn(record,key)) &&
    record.v === 1 && (record.role === 'historian' || record.role === 'curator') &&
    questionIds.some(key => key === record.question) &&
    flags(record.documents,sourceIds) && flags(record.kept,['context','image'])
}

export function charynReport({question,documents,kept}: CharynRecord, lang: Language) {
  const selected = sourceIds.filter(id=>documents[id])
  const witness = selected.find(id=>sources[id].answers === question)
  const title = questions[question]
  const evidence = witness ? sources[witness].fact : question === 'visitors'
    ? pair('В этих материалах нет даты первого визита. Нужен, например, журнал посещений, который вели с самого начала.',
      'Бұл деректерде алғашқы келушілердің келген күні жоқ. Мысалы, алғашқы күннен бастап жүргізілген келушілер журналы қажет.')
    : pair('Выбранные материалы пока не дают ответа. Какой источник стоит добавить?',
      'Таңдалған деректер әзірге жауап бермейді. Қай дереккөзді қосар едің?')
  const limitation = witness ? sources[witness].limit : undefined
  const caption = pair(
    (kept.context ? 'В Чарынском каньоне дорога' : 'Дорога') + ' петляет между скалами.' +
      (kept.image ? ' Выступы скал похожи на башни.' : ''),
    (kept.context ? 'Шарын шатқалында жол' : 'Жол') + ' жартастардың арасымен ирелеңдеп өтеді.' +
      (kept.image ? ' Жартастардың шығыңқы тұстары мұнараға ұқсайды.' : ''))
  const script = (locale: Language) => [title[locale], evidence[locale], limitation?.[locale]].filter(Boolean).join(' ')
  return {
    selected, witness, evidence, limitation, caption,
    stops:[
      {title:pair('Проверка даты','Жылды тексеру')[lang],ru:script('ru'),kk:script('kk')},
      {title:pair('Подпись к снимку','Сурет астындағы жазу')[lang],...caption}
    ]
  }
}
