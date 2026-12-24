// What Bagyt AI offers and answers on a phone. Pure logic: no page, no network, nothing is stored.
import { answerFor, initialTurn, nextTurn } from './guide-core.ts'
import type { GuideContext, GuideIntent, GuideLocale, GuideTurn } from './guide-core'
import { courses } from './learning-catalog.mjs'

export interface QuickQuestion { id: string; text: string; intent: GuideIntent; stage: 0 | 1 | 2 }
export interface LessonCard { id: string; title: string; course: string }
export interface PhoneReply {
  text: string
  /** A prepared hint has three steps, a reason for a wrong answer or a found lesson has none. */
  turn?: GuideTurn
  lessons?: readonly LessonCard[]
  /** The answer is about the lesson on screen, so its model can show the same thing. */
  model?: boolean
}

const words = {
  ru: {
    slip: 'Почему мой ответ не подошёл?', start: 'С чего начать?', startTask: 'С чего начать эту задачу?', stuck: 'Не получается, дай подсказку',
    purpose: 'Зачем это знать?', check: 'Как проверить себя?', checkTask: 'Как проверить ответ?',
    elsewhere: 'Ближе всего к твоему вопросу этот урок. Открой его: там можно всё попробовать самому.', several: 'К твоему вопросу подходят два урока. Выбери, с какого начать.',
    unknown: 'Готового ответа на этот вопрос у меня нет. Зато по этому уроку подскажу: ',
  },
  kk: {
    slip: 'Менің жауабым неге сәйкес келмеді?', start: 'Неден бастаймын?', startTask: 'Бұл есепті неден бастаймын?', stuck: 'Шықпай жатыр, кеңес берші',
    purpose: 'Мұны білу не үшін керек?', check: 'Өзімді қалай тексеремін?', checkTask: 'Жауабымды қалай тексеремін?',
    elsewhere: 'Сұрағыңа ең жақыны мына сабақ. Соны аш: онда бәрін өзің байқап көре аласың.', several: 'Сұрағыңа екі сабақ сәйкес келеді. Қайсысынан бастайтыныңды таңда.',
    unknown: 'Бұл сұраққа дайын жауабым жоқ. Бірақ осы сабақ бойынша кеңес берейін: ',
  },
}

/** Questions for what is on the screen: an explanation, a task, or an answer that was not accepted. */
export function quickQuestions(context: GuideContext): readonly QuickQuestion[] {
  const t = words[context.locale], task = context.work
  return [
    ...(task?.status === 'incorrect' ? [{ id: 'slip', text: t.slip, intent: 'diagnose', stage: 0 } as const] : []),
    { id: 'start', text: task ? t.startTask : t.start, intent: 'plan', stage: 0 },
    task ? { id: 'stuck', text: t.stuck, intent: 'diagnose', stage: 1 } : { id: 'purpose', text: t.purpose, intent: 'purpose', stage: 0 },
    { id: 'check', text: task ? t.checkTask : t.check, intent: 'reflect', stage: 2 },
  ]
}

const tokens = (text: string) => text.toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\d]+/gu) ?? []
// Question words and the verbs around them say nothing about the subject.
const empty = new Set(('почему зачем когда какой какая какие какое каких сколько можно нужно надо если чтобы этот этого этом это эта эти есть быть бывает бывают была были работает работают ' +
  'сделать делать выбрать понять узнать знать такое такой значит объясни расскажи помоги меня мне тебе твой свой только всегда или что как где кто чем для при про его она они ' +
  'неге қалай қандай қанша қашан керек бұл осы сол мен сен үшін деген деген емес бар жоқ болады болса айтшы түсіндір көмектес маған туралы және немесе').split(' '))
/** Two letters are too few to compare, but these two words are whole subjects in Kazakh. */
const whole: Record<string, string> = { ай: 'айдың', су: 'судың' }
/** Endings change in both languages, so words are compared by their beginning. */
const alike = (a: string, b: string) => {
  const need = Math.max(3, Math.min(a.length, b.length) - (Math.min(a.length, b.length) > 5 ? 2 : 1))
  let same = 0
  while (same < a.length && a[same] === b[same]) same++
  // Four letters are too few to forgive an ending: «гора» is not «горит».
  return same >= need && Math.abs(a.length - b.length) <= (Math.min(a.length, b.length) > 4 ? 4 : 0)
}

type Row = LessonCard & { title_: readonly string[]; text_: readonly string[] }
const shelves: Partial<Record<GuideLocale, readonly Row[]>> = {}
type Said = Partial<Record<GuideLocale, string>>
function shelf(locale: GuideLocale): readonly Row[] {
  return shelves[locale] ??= courses.flatMap(course => course.modules.flatMap(module => module.lessons.map(entry => {
    const lesson = entry as unknown as { id: string; title: Record<GuideLocale, string>; why?: Said; question?: Said; theory?: readonly Said[] }
    const title = lesson.title[locale]
    return {
      id: lesson.id, title, course: (course as unknown as { title: Record<GuideLocale, string> }).title[locale],
      title_: [...new Set(tokens(title))], text_: [...new Set(tokens([lesson.why, lesson.question, ...(lesson.theory ?? [])].map(part => part?.[locale] ?? '').join(' ')))],
    }
  })))
}

/** The lesson a question is about, two when it fits both, or nothing: a wrong lesson is worse than none. */
export function lessonsAbout(question: string, locale: GuideLocale): readonly LessonCard[] {
  const asked = [...new Set(tokens(question.slice(0, 500)).map(word => whole[word] ?? word))].filter(word => word.length > 2 && !empty.has(word))
  if (!asked.length) return []
  const rows = shelf(locale), score = new Map<Row, { sum: number; hits: number; title: boolean }>()
  for (const word of asked) {
    const titled = rows.filter(row => row.title_.some(other => alike(word, other)))
    const told = rows.filter(row => row.text_.some(other => alike(word, other)))
    // A word that stands in every tenth lesson does not point at any of them.
    const rare = (count: number) => count ? Math.log(rows.length / count) : 0
    for (const row of new Set([...titled, ...told])) {
      const was = score.get(row) ?? { sum: 0, hits: 0, title: false }, inTitle = titled.includes(row)
      score.set(row, { sum: was.sum + (inTitle ? 2 * rare(titled.length) : 0) + (told.includes(row) ? rare(told.length) : 0), hits: was.hits + 1, title: was.title || inTitle })
    }
  }
  // Two words of the question in one lesson say more than one word in two lessons.
  for (const s of score.values()) s.sum *= 1 + .15 * (s.hits - 1)
  const ranked = [...score].sort((a, b) => b[1].sum - a[1].sum), top = ranked[0]?.[1].sum ?? 0
  const near = ranked.filter(([, s]) => s.sum >= 5.5 && s.sum > top / 1.12 && (s.title || s.hits > 1))
  // Three lessons that fit equally well mean that the question names no lesson at all.
  return near.length > 2 ? [] : near.map(([{ id, title, course }]) => ({ id, title, course }))
}

const hint = (context: GuideContext, turn: GuideTurn): PhoneReply =>
  // The question "what do you already know?" stood before every hint and made them all look the same.
  ({ text: answerFor({ ...context, assessed: false }, turn), turn, model: true })

export function quickReply(context: GuideContext, quick: QuickQuestion): PhoneReply {
  if (quick.id === 'slip' && context.work?.slip) return { text: context.work.slip, model: true }
  return hint(context, { ...initialTurn(context, quick.text, quick.intent), stage: quick.stage })
}
export const moreReply = (context: GuideContext, turn: GuideTurn): PhoneReply | undefined => turn.stage < 2 ? hint(context, nextTurn(turn)) : undefined

/** A typed or spoken question. The words of the learner are only compared with the titles and texts of lessons. */
export function freeReply(context: GuideContext, question: string): PhoneReply {
  const about = lessonsAbout(question, context.locale), here = about.some(lesson => lesson.id === context.taskId), t = words[context.locale]
  if (about.length && !here) return { text: about.length > 1 ? t.several : t.elsewhere, lessons: about }
  const known = hint(context, initialTurn(context, question, 'plan'))
  return here ? known : { ...known, text: t.unknown + known.text }
}
