/**
 * Short YouTube explanations shown as a CS50-style mini player (Web only).
 * Every interval was checked against the video's Russian transcript; the
 * player starts and stops exactly on these seconds.
 */
export type ClipText = { ru: string; kk: string }
export type LessonClip = { youtubeId: string; start: number; end: number; title: ClipText; channel: string }
export type ClipPlace = 'virtual-circuit' | 'reading-evidence' | 'intelligence-matrix' | 'space-delta-v'

const w = (ru: string, kk: string): ClipText => ({ ru, kk })

const clips: Record<ClipPlace, readonly LessonClip[]> = {
  'virtual-circuit': [
    { youtubeId: 'uDQwKtkXV-0', start: 124, end: 272, channel: 'Hi Dev! – Электроника',
      title: w('Сопротивление и закон Ома: I = U / R', 'Кедергі және Ом заңы: I = U / R') },
  ],
  'reading-evidence': [
    { youtubeId: 'sjKGiMaSmwE', start: 128, end: 223, channel: 'Amal Mansour',
      title: w('Главное и лишнее: четыре вопроса к тексту', 'Негізгісі мен артығы: мәтінге төрт сұрақ') },
    { youtubeId: 'sjKGiMaSmwE', start: 223, end: 243, channel: 'Amal Mansour',
      title: w('Закрой текст и перескажи по заметкам', 'Мәтінді жауып, жазбалар бойынша айт') },
  ],
  'intelligence-matrix': [
    { youtubeId: 'gMsQWoVG3Ao', start: 210, end: 468, channel: '3Blue1Brown Русский',
      title: w('Матрица: куда уходят базисные векторы', 'Матрица: базистік векторлар қайда барады') },
    { youtubeId: 'fvQ013dZb9c', start: 20, end: 220, channel: '3Blue1Brown Русский',
      title: w('Определитель: во сколько раз меняется площадь', 'Анықтауыш: аудан неше есе өзгереді') },
  ],
  'space-delta-v': [
    { youtubeId: 'WjLL65hg8kY', start: 64, end: 221, channel: 'ODRON · Космос',
      title: w('Запас Δv и формула Циолковского', 'Δv қоры және Циолковский формуласы') },
  ],
}

/** One rule per lesson, shown in a frame under the video; the full theory folds away. */
const keys: Partial<Record<ClipPlace, { rule: ClipText; note: ClipText }>> = {
  'virtual-circuit': {
    rule: w('I = U / R', 'I = U / R'),
    note: w('Ток равен напряжению, делённому на сопротивление. Ключ разомкнут — пути нет, и тока нет.',
      'Ток кернеуді кедергіге бөлгенге тең. Кілт ажыратылса — жол жоқ, ток та жоқ.'),
  },
  'reading-evidence': {
    rule: w('Событие + причина, своими словами', 'Оқиға + себеп, өз сөзіңмен'),
    note: w('Закрой текст, перескажи главное, затем сверь: не добавил ли ничего от себя.',
      'Мәтінді жауып, негізгісін айт, кейін салыстыр: өзіңнен ештеңе қоспадың ба.'),
  },
}

export const lessonKey = (place: string) => Object.hasOwn(keys, place) ? keys[place as ClipPlace] : undefined

export const clipsFor = (place: string): readonly LessonClip[] =>
  Object.hasOwn(clips, place) ? clips[place as ClipPlace] : []

export const clipPlaces = Object.keys(clips) as ClipPlace[]

export const stamp = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

/** "2 мин 28 с" — the same abbreviations read correctly in Russian and Kazakh. */
export function clipLength(clip: LessonClip) {
  const s = clip.end - clip.start, m = Math.floor(s / 60), r = s % 60
  return m ? `${m} мин${r ? ` ${r} с` : ''}` : `${r} с`
}

/** Privacy-enhanced embed that plays only the checked interval. */
export function clipEmbed(clip: LessonClip, locale: 'ru' | 'kk', autoplay: boolean) {
  if (!/^[\w-]{11}$/.test(clip.youtubeId) || !Number.isInteger(clip.start) || !Number.isInteger(clip.end) || clip.start < 0 || clip.end <= clip.start)
    throw new RangeError('Invalid clip')
  const url = new URL('https://www.youtube-nocookie.com/embed/' + clip.youtubeId)
  url.search = new URLSearchParams({ start: String(clip.start), end: String(clip.end), autoplay: autoplay ? '1' : '0',
    rel: '0', playsinline: '1', modestbranding: '1', cc_load_policy: '1', hl: locale }).toString()
  return url.href
}
