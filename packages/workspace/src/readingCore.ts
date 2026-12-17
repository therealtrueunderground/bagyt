import {readingEditionId} from './reading-edition.ts'

/** Reading storage uses normalized UTF-8 text, never live markup or remote resources. */
export type ReadingLocale = 'ru' | 'kk'
export type ReadingStorage = {
  get: (key: string) => Promise<string | null>
  set: (key: string, value: string) => Promise<void>
  update?: (key: string, transform: (previous: string | null) => string, options?:IDBTransactionOptions) => Promise<void>
}

export const trackNames = {
  personal: ['Личное чтение', 'Жеке оқу'],
  school: ['Школа', 'Мектеп'],
  college: ['Колледж', 'Колледж'],
  university: ['Университет', 'Университет'],
  teacher: ['Педагог', 'Педагог'],
  family: ['Династия', 'Әулет'],
  civil: ['Госслужащий', 'Мемлекеттік қызметші'],
  intellectual: ['Интеллектуал', 'Зияткер'],
  parasat: ['Parasat · вне конкурса', 'Parasat · конкурстан тыс'],
} as const
export type Track = keyof typeof trackNames
export const tracks = Object.keys(trackNames) as Track[]
export type ReadingImportMetadata={localFormat?:'html'|'epub';textlessParts?:number}
export type BookInfo = { id: string; title: string; author: string; language: string; track: Track } & ReadingImportMetadata
export type Page = { heading: string; text: string; chapter: number }
export type Book = BookInfo & { pages: Page[]; excerpt?: boolean }
export type BookPackage = {
  format: 'bagyt.reading/1'
  title: string
  author?: string
  language: string
  chapters: { title: string; text: string }[]
}
export const maxBookBytes = 12 * 1024 * 1024
export const shelfKey = 'bagyt.reading.v1.shelf'
export const bookKey = (id: string) => 'bagyt.reading.v1.body.' + id
const maxPages = 18000
export const maxReadingChapters = 3000
const pageSize = 1250
// UTF-8 TextDecoder rejects broken bytes, but JSON.parse also accepts escaped,
// isolated surrogates. Reject those without rejecting valid emoji pairs.
const badChars = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFD\uD800-\uDFFF]/u
const headingPattern = /^(?:(?:глава|часть|книга|том|пролог|эпилог|раздел|тарау|бөлім|кітап|алғысөз|соңғы сөз)(?:\s|[.:]|$)|(?:\d+[-. ]?|бірінші |екінші |үшінші |төртінші |бесінші |алтыншы |жетінші |сегізінші |тоғызыншы |оныншы )(?:тарау|бөлім)|[IVXLCDM]{1,10}[.]?$|#{1,4}\s+)/iu
const own = (obj: unknown): obj is Record<string, unknown> => !!obj && typeof obj === 'object' && !Array.isArray(obj)
const label = (s: unknown, len: number) =>
  typeof s === 'string' && !badChars.test(s) ? s.replace(/[\u202A-\u202E\u2066-\u2069]/gu, '').replace(/\s+/gu, ' ').trim().slice(0, len) : ''
function clean(text: string) {
  if (badChars.test(text)) throw new Error('encoding')
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
}

export function decodeReadingText(bytes:Uint8Array,limit=maxBookBytes):string{
  if(bytes.byteLength>limit)throw new Error('large')
  try{return clean(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}
  catch{throw new Error('encoding')}
}

export function readingLanguage(value:unknown):string|undefined{
  if(typeof value!=='string'||! /^[a-z]{2,8}(?:-[a-z0-9]{1,8}){0,5}$/i.test(value))return
  try{return Intl.getCanonicalLocales(value)[0]}catch{return undefined}
}

export function readingImportMetadata(source:Record<string,unknown>|ReadingImportMetadata):ReadingImportMetadata{
  if(source.localFormat==='html')return {localFormat:'html'}
  if(source.localFormat!=='epub')return {}
  const n=source.textlessParts
  return typeof n==='number'&&Number.isInteger(n)&&n>0&&n<=maxReadingChapters
    ?{localFormat:'epub',textlessParts:n}:{localFormat:'epub'}
}

/** Split long material on paragraph/word boundaries without splitting surrogate pairs. */
function paginate(chapters: BookPackage['chapters']): Page[] {
  const pages: Page[] = []
  chapters.forEach((part, chapter) => {
    const heading = label(part.title, 150) || String(chapter + 1)
    const body = clean(part.text)
    if (!body) throw new Error('blank')
    let offset = 0
    while (offset < body.length) {
      const stop = Math.min(body.length, offset + pageSize)
      let end = stop
      if (stop < body.length) {
        const segment = body.slice(offset, stop)
        const line = segment.lastIndexOf('\n')
        const word = segment.lastIndexOf(' ')
        if (line >= pageSize * 0.55) end = offset + line
        else if (word >= pageSize * 0.55) end = offset + word
        else if (/[\uD800-\uDBFF]/.test(body.charAt(stop - 1))) end -= 1
      }
      const text = body.slice(offset, end).trim()
      if (text) pages.push({ chapter, heading, text })
      if (pages.length > maxPages) throw new Error('large')
      offset = end
      while (offset < body.length && /\s/u.test(body.charAt(offset))) offset++
    }
  })
  if (!pages.length) throw new Error('blank')
  return pages
}

export function unpack(input: unknown): BookPackage {
  const language=own(input)?readingLanguage(input.language):undefined
  if (!own(input) || input.format !== 'bagyt.reading/1' || !label(input.title, 140)
    || !language
    || !Array.isArray(input.chapters) || input.chapters.length < 1 || input.chapters.length > maxReadingChapters) {
    throw new Error('format')
  }
  let size = 0
  const chapters = input.chapters.map((part: unknown) => {
    if (!own(part) || typeof part.text !== 'string' || !label(part.title, 150)) throw new Error('format')
    size += part.text.length
    if (size > maxBookBytes) throw new Error('large')
    const text = clean(part.text)
    if (!text) throw new Error('blank')
    return { title: label(part.title, 150), text }
  })
  return { format: 'bagyt.reading/1', title: label(input.title, 140), author: label(input.author, 100), language, chapters }
}

export function parseBook(name: string, bytes: Uint8Array, language: ReadingLocale): BookPackage {
  if (bytes.byteLength > maxBookBytes) throw new Error('large')
  if (!/\.(?:txt|md|json)$/i.test(name)) throw new Error('extension')
  const source=decodeReadingText(bytes)
  if (!source) throw new Error('blank')
  if (/\.json$/i.test(name)) {
    let data: unknown
    try { data = JSON.parse(source) } catch { throw new Error('format') }
    return unpack(data)
  }
  const title = label(name.replace(/\.[^.]+$/, ''), 140) || (language === 'kk' ? 'Кітап' : 'Книга')
  const chapters: BookPackage['chapters'] = []
  let lines: string[] = []
  let titles: string[] = []
  let volume = ''
  let part = ''
  function flush() {
    const text = lines.join('\n').trim()
    lines = []
    if (!text) return
    if (chapters.length >= maxReadingChapters) throw new Error('large')
    const heading = [...new Set([volume, part, ...titles].filter(Boolean))].join(' · ')
    chapters.push({ title: label(heading, 150) || title, text })
    titles = []
  }
  // Match whole lines, not sentences containing the word «глава».
  let lineCount = 0
  for (const match of source.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    if (++lineCount > 300000) throw new Error('large')
    const line = match[0].trim()
    if (line.length <= 120 && headingPattern.test(line)) {
      flush()
      const h = line.replace(/^#{1,4}\s+/, '')
      if (/^(том|книга|эпилог|кітап)(\s|[.:]|$)/iu.test(h)) { volume = h; part = '' }
      if (/^часть(?:\s|[.:]|$)|бөлім$/iu.test(h)) part = h
      titles.push(h)
      if (titles.length > 10) { lines.push(...titles); titles = [] }
    } else if (line || lines.length) lines.push(line)
  }
  if (titles.length && !lines.some(Boolean)) lines.push(...titles)
  flush()
  if (!chapters.length) throw new Error('blank')
  return { format: 'bagyt.reading/1', title, author: '', language, chapters }
}

export function makeBook(pack: BookPackage, id: string, track: Track = 'personal'): Book {
  return { id, title: pack.title, author: pack.author || '', language: pack.language, track, pages: paginate(pack.chapters) }
}

export function position(book: Book, index: number): number {
  return Math.max(0, Math.min(Number.isInteger(index) ? index : 0, book.pages.length - 1))
}

export function toc(book: Book) {
  return book.pages.flatMap((page, index) => page.chapter === book.pages[index - 1]?.chapter ? [] : [{ index, heading: page.heading }])
}

export const readingLeading = [1.45, 1.6, 1.72, 1.9, 2.1] as const
export const readingMeasures = [44, 54, 64, 74, 84] as const
export type TextHit = { index: number; start: number; end: number; continuation: number; preview: string }
export type SearchPage = { hits: TextHit[]; moreFrom: number | null }

/** Literal offline search. Never interpret a query as a regular expression.
 * One result per page, with bounded previews. The extra lookahead catches a
 * phrase on a page boundary without matching across different chapters. */
export function findPassages(book: Book, query: string, from = 0): SearchPage {
  const parts = query.slice(0, 120).trim().split(/\s+/u).filter(Boolean)
  const hits: TextHit[] = []
  if (!parts.length) return { hits, moreFrom: null }
  const escaped = parts.map(part => part.replace(/[.*+?^$()|[\]{}\\]/gu, '\\$&').replace(/[её]/giu, '[её]'))
  const match = new RegExp(escaped.join('\\s+'), 'iu')
  const begin = Number.isInteger(from) ? Math.max(0, from) : 0
  for (let index = begin; index < book.pages.length; index++) {
    const page = book.pages[index]
    if (!page) continue
    const next = book.pages[index + 1]
    const body = page.text
    const extended = next && next.chapter === page.chapter && parts.length > 1
      ? body + '\n' + next.text.slice(0, 240)
      : body
    const found = match.exec(extended)
    if (!found || found.index >= body.length) continue
    if (hits.length === 24) return { hits, moreFrom: index }
    const start = found.index
    const stop = start + found[0].length
    const preview = (start > 36 ? '…' : '') + extended.slice(Math.max(0, start - 36), stop + 48).replace(/\s+/gu, ' ')
      + (stop + 48 < extended.length ? '…' : '')
    hits.push({ index, start, end: Math.min(stop, body.length), continuation: Math.max(0, stop - body.length - 1), preview })
  }
  return { hits, moreFrom: null }
}

/** Highlight only the original characters; no HTML parsing or replacement. */
export function readingLines(text: string, index: number, hit: TextHit | null) {
  const active = hit && (index === hit.index || (index === hit.index + 1 && hit.continuation > 0))
  const start = active && index === hit.index ? hit.start : 0
  const stop = active ? (index === hit.index ? hit.end : hit.continuation) : 0
  return Array.from(text.matchAll(/[^\n]+/gu), line => {
    const value = line[0]
    const at = line.index ?? 0
    const before = Math.min(value.length, Math.max(0, start - at))
    const after = Math.min(value.length, Math.max(before, stop - at))
    return { before: value.slice(0, before), match: value.slice(before, after), after: value.slice(after) }
  })
}

export type Progress = { index: number; bookmarks: number[]; notes: Record<number, string>; edition?:string }
export function hasReadingMarks(p:Progress|undefined){
 return Boolean(p&&(p.index!==0||p.bookmarks.length||Object.keys(p.notes).length))
}
export type Shelf = {
  imports: BookInfo[]
  recent: string
  progress: Record<string, Progress>
  fontSize: number
  lineHeight: number
  measure: number
  paper: 'natural' | 'warm' | 'night'
  readerView?:'continuous'|'pages'
  typeface?:'serif'|'sans'
}
export const emptyProgress = (): Progress => ({ index: 0, bookmarks: [], notes: {} })
export const emptyShelf = (): Shelf => ({ imports: [], recent: '', progress: {}, fontSize: 20, lineHeight: 1.72, measure: 64, paper: 'natural' })
const userId = /^local-[a-z0-9-]{1,70}$/
const pageNum = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < maxPages

/** Unreadable state is a recoverable error, not permission to replace it with an empty shelf. */
export function readShelf(raw: string | null): Shelf {
  const shelf = emptyShelf()
  if (raw === null) return shelf
  const data: unknown = JSON.parse(raw)
  if (!own(data) || !Array.isArray(data.imports) || !own(data.progress)) throw new Error('shelf')
  const ids = new Set(['tolstoy', 'tolstoy-scene', 'letter-ru', 'letter-kk'])
  for (const item of data.imports as unknown[]) {
    const language=own(item)?readingLanguage(item.language):undefined
    if (!own(item) || typeof item.id !== 'string' || !userId.test(item.id) || ids.has(item.id)
      || !label(item.title, 140) || !language || !tracks.includes(item.track as Track)) throw new Error('shelf')
    ids.add(item.id)
    shelf.imports.push({id:item.id,title:label(item.title,140),author:label(item.author,100),language,track:item.track as Track,
      ...readingImportMetadata(item)})
  }
  if (typeof data.recent === 'string' && ids.has(data.recent)) shelf.recent = data.recent
  if (typeof data.fontSize === 'number' && Number.isInteger(data.fontSize) && data.fontSize >= 16 && data.fontSize <= 32) shelf.fontSize = data.fontSize
  shelf.lineHeight = readingLeading.find(item => item === data.lineHeight) ?? shelf.lineHeight
  shelf.measure = readingMeasures.find(item => item === data.measure) ?? shelf.measure
  if (data.paper === 'warm' || data.paper === 'night') shelf.paper = data.paper
  if(data.readerView==='continuous'||data.readerView==='pages')shelf.readerView=data.readerView
  if(data.typeface==='serif'||data.typeface==='sans')shelf.typeface=data.typeface
  for (const [id, value] of Object.entries(data.progress)) {
    if (!ids.has(id) || !own(value) || !pageNum(value.index) || !Array.isArray(value.bookmarks) || !own(value.notes)) throw new Error('shelf')
    const notes: Record<number, string> = {}
    for (const [k, v] of Object.entries(value.notes)) {
      // If a saved note is damaged, protect the entire original record. Dropping
      // or truncating it here would quietly discard data on the next good write.
      if (!pageNum(+k) || String(+k) !== k || typeof v !== 'string' || v.length > 4000) throw new Error('shelf-note')
      notes[+k] = v
    }
    if (!value.bookmarks.every(pageNum)) throw new Error('shelf-bookmark')
    if(value.edition!==undefined&&(typeof value.edition!=='string'||!readingEditionId.test(value.edition)))throw new Error('reading-edition-format')
    shelf.progress[id] = { index: value.index, bookmarks: [...new Set(value.bookmarks)], notes,
      ...(value.edition?{edition:value.edition}:{}) }
  }
  return shelf
}

export type ReadingDraft = { bookId:string; title:string; index:number; heading:string; text:string }
export function readingProgressBackup(saved:Shelf|null,working:Shelf,draft:ReadingDraft|null,savedSource:'storage'|'last-verified'|'unreadable'=saved?'storage':'unreadable'){
  // A backup never includes the contents of either a bundled or imported
  // book. Persisted state and what is still open in this view stay distinct.
  const copy = (value:Shelf) => ({
    recent:value.recent,
    books:value.imports.map(({id,title,language,localFormat})=>({id,title,language,...(localFormat?{localFormat}:{})})),
    progress:Object.fromEntries(Object.entries(value.progress).map(([id,p])=>[id,{
      index:p.index,bookmarks:[...p.bookmarks],notes:{...p.notes},...(p.edition?{edition:p.edition}:{}),
    }])),
  })
  return {
    format:'bagyt.reading-progress/1',
    saved:saved?copy(saved):null, savedSource,
    working:copy(working),
    draft:draft?{...draft}:null,
  } as const
}

/** Apply only edits made in this view. An unrelated action may not overwrite
 * notes added elsewhere, and a competing edit of the same note is not merged
 * by concatenation or by picking a winner. Edition metadata is additive:
 * an old bookmark or a competing edition can never be silently rebound. */
export function mergeReadingShelf(base: Shelf, next: Shelf, stored: Shelf): Shelf {
  const result: Shelf = { ...stored, progress: { ...stored.progress } }
  for (const key of ['recent', 'fontSize', 'lineHeight', 'measure', 'paper','readerView','typeface'] as const) {
    if (base[key] !== next[key]) Object.assign(result, { [key]: next[key] })
  }
  const known = new Set([...stored.imports, ...base.imports].map(item => item.id))
  result.imports = [...next.imports.filter(item => !known.has(item.id)), ...stored.imports]
  for (const [id, after] of Object.entries(next.progress)) {
    if (after === base.progress[id]) continue
    const before = base.progress[id] ?? emptyProgress()
    const live = stored.progress[id] ?? emptyProgress()
    if(before.edition&&before.edition!==after.edition||
      live.edition&&live.edition!==after.edition||
      before.edition&&stored.progress[id]&&!live.edition||
      !before.edition&&!live.edition&&after.edition&&JSON.stringify(before)!==JSON.stringify(live)){
      throw new Error('reading-edition-conflict')
    }
    const notes: Progress['notes'] = { ...live.notes }
    for (const key of new Set([...Object.keys(before.notes), ...Object.keys(after.notes)])) {
      const i = Number(key), a = before.notes[i], b = after.notes[i], c = live.notes[i]
      if (a === b) continue
      if (a !== c && b !== c) throw new Error('reading-note-conflict')
      if (b === undefined) delete notes[i]
      else notes[i] = b
    }
    const marks = new Set(live.bookmarks)
    const beforeMarks = new Set(before.bookmarks)
    const afterMarks = new Set(after.bookmarks)
    for (const i of beforeMarks) if (!afterMarks.has(i)) marks.delete(i)
    for (const i of afterMarks) if (!beforeMarks.has(i)) marks.add(i)
    result.progress[id] = {
      index: before.index !== after.index || !stored.progress[id] ? after.index : live.index,
      bookmarks: [...marks], notes,...(after.edition?{edition:after.edition}:{}),
    }
  }
  return result
}

export const taskNames = {
  rephrase: ['Пересказ', 'Өз сөзіңмен айт'],
  main: ['Главная мысль', 'Негізгі ой'],
  character: ['Поступок героя', 'Кейіпкер әрекеті'],
  grammar: ['Грамматика', 'Грамматика'],
  punctuation: ['Пунктуация', 'Тыныс белгілері'],
  lexicon: ['Лексика', 'Лексика'],
  opinion: ['Моё мнение', 'Менің пікірім'],
  evidence: ['Аргумент с цитатой', 'Дәйексөзбен дәлелдеу'],
} as const
export type Task = keyof typeof taskNames
export const tasks = Object.keys(taskNames) as Task[]
type Bi = readonly [string, string]
export function local(pair: Bi, locale: ReadingLocale) { return pair[locale === 'kk' ? 1 : 0] }

const prompts: Record<Task, Bi> = {
  rephrase: ['Перескажи этот отрывок своими словами. Что важно сохранить?', 'Үзіндіні өз сөзіңмен айт. Қай ойды сақтау маңызды?'],
  main: ['Что здесь главное? Подкрепи мысль одной деталью.', 'Мұндағы негізгі ой қандай? Бір дерекпен негізде.'],
  character: ['Что сделал герой и почему? Как его поступок повлиял на другого?', 'Кейіпкер не істеді және неліктен? Бұл әрекет басқа адамға қалай әсер етті?'],
  grammar: ['Выпиши один глагол и объясни, по чему ты определил его время.', 'Бір етістікті жазып, оның шағын қалай анықтағаныңды түсіндір.'],
  punctuation: ['Выбери знак препинания. Как иначе читалась бы фраза без него?', 'Бір тыныс белгісін таңда. Белгі болмаса, сөйлем қалай оқылар еді?'],
  lexicon: ['Выбери слово и предложи синоним. Изменится ли настроение?', 'Бір сөзді таңдап, синонимін ұсын. Мәтіннің көңіл күйі өзгере ме?'],
  opinion: ['В чём ты согласен или не согласен с героем? Объясни, почему.', 'Кейіпкермен қай тұста келісесің не келіспейсің? Себебін түсіндір.'],
  evidence: ['Сформулируй мысль и приведи в «кавычках» два или больше слов из отрывка. Как цитата её подтверждает?', 'Ойыңды айт. Үзіндіден кемінде екі сөзді «тырнақшаға» ал. Дәйексөз ойыңды қалай растайды?'],
}
const checks = {
  grammar: {
    prompt: ['В каком времени стоит глагол «говорил»? Ответь одним словом по-русски.', '«Говорил» етістігі қай шақта тұр? Орыс тілінде бір сөзбен жауап бер.'],
    valid: ['прошедшее', 'прошедшем', 'прошедшее время', 'в прошедшем времени', 'в прошедшем'],
    hint: ['Сравни «говорит», «говорил», «будет говорить». Когда происходит действие?', '«Говорит», «говорил», «будет говорить» тұлғаларын салыстыр. Әрекет қай кезде болды?'],
    why: ['Суффикс -л- указывает на прошедшее время.', '-л- жұрнағы өткен шақты білдіреді.'],
  },
  punctuation: {
    prompt: ['Какой знак стоит перед «как» в сравнении князя с актёром? Напиши знак или его название.', 'Князьді актермен салыстырғанда «как» сөзінің алдында қандай белгі тұр? Белгіні немесе атауын жаз.'],
    valid: [',', 'запятая', 'запятую', 'үтір'],
    hint: ['Найди границу между «лениво» и сравнением. Сделай там паузу.', '«Лениво» сөзінен кейінгі салыстыруды тап. Сол жерде кідіріс жаса.'],
    why: ['Запятая отделяет сопоставление с тем, как играет актёр.', 'Үтір актердің ойынымен салыстыруды бөліп тұр.'],
  },
  lexicon: {
    prompt: ['Выпиши слово, указывающее на противопоставление князя и Анны Павловны.', 'Князь бен Анна Павловнаны қарама-қарсы қоятын сөзді мәтіннен тап.'],
    valid: ['напротив'],
    hint: ['Ищи вводное слово во втором предложении между запятыми.', 'Екінші сөйлемдегі екі үтірдің арасындағы қыстырма сөзді тап.'],
    why: ['Это вводное слово подчёркивает контраст манер.', 'Қыстырма сөз екі адамның мінез айырмасын айқындайды.'],
  },
} as const
function objective(task: Task, scene: boolean) {
  return scene && (task === 'grammar' || task === 'punctuation' || task === 'lexicon') ? checks[task] : null
}
export function taskPrompt(task: Task, scene: boolean, locale: ReadingLocale) {
  return local(objective(task, scene)?.prompt ?? prompts[task], locale)
}
const normalized = (s: string) => s.normalize('NFC').toLowerCase().replace(/ё/g, 'е').replace(/\s+/gu, ' ').trim()
const words = (s: string) => normalized(s).match(/[\p{L}\p{M}]+/gu) ?? []
export type Feedback = { kind: 'retry' | 'correct' | 'review'; text: string }

/** A small, explicit concept rubric for two known passages, not a universal
 * language model. Never mark a personal interpretation as automatically correct.
 * Unknown selections fall through to quotation/copy checks and self-review. */
function checkReadingIdeas(task: Task, reply: string, source: string, locale: ReadingLocale): Feedback | undefined {
  if (task !== 'rephrase' && task !== 'main' && task !== 'character') return
  const review = (ru: string, kk: string): Feedback => ({ kind: 'review', text: locale === 'kk' ? kk : ru })
  const passage = normalized(source)
  if (passage.includes('князь василий говорил всегда лениво') && passage.includes('преисполнена оживления и порывов')) {
    const prince = /васил|княз|мужчин|бірінші адам/iu
    const anna = /анн[аыеуой]|шерер|павловн|собеседниц|хозяйк|әйел|екінші адам/iu
    const quiet = /ленив|медл|вял|нетороп|скук|без интерес|неохот|бесстраст|равнодуш|спокой|нехот|нарочит|привыч|выучен|заучен|актер|сыгран|роль|асықпай|баяу|жайбарақат|енжар|зауықсыз|жаттап|құлықсыз|сылбыр/iu
    const lively = /ожив|энерг|бодр|пыл|эмоци|возбужд|порыв|жив[аоуы]|увлеч|воодушев|взволнов|страст|пылк|востор|жігер|белсенді|ширақ|қызу|құштар|көтеріңкі|жандана|жанданып|көңілді/iu
    const clauses = reply.split(/\s*(?:[,.!?:;—]|\s(?:а|но|тогда как|ал|бірақ)\s)\s*/u)
    const reversed = clauses.some(s => prince.test(s) && !anna.test(s) && lively.test(s) && !quiet.test(s))
      && clauses.some(s => anna.test(s) && !prince.test(s) && quiet.test(s) && !lively.test(s))
    if (reversed) return review('Похоже, черты собеседников поменялись местами. Сверь, кого автор сравнивает с актёром, а кого описывает после «напротив».',
      'Кейіпкерлердің сипаттары ауысқан сияқты. Автор кімді актермен салыстырды, ал «напротив» сөзінен кейін кімді сипаттады?')
    if (quiet.test(reply) && lively.test(reply)) return review(
      'В ответе есть два разных настроения. Сверь, верно ли они отнесены к героям. Что добавляет сравнение с актёром?',
      'Жауапта екі түрлі көңіл күй бар. Оларды дұрыс кейіпкерлермен байланыстырдың ба? Актермен салыстыру нені аңғартады?')
    if (quiet.test(reply) || lively.test(reply)) return review(
      'Один оттенок настроения уже назван. Покажи контраст: чем манера второго собеседника отличается от первой?',
      'Көңіл күйдің бір сипаты аталды. Екі кейіпкердің сөйлеу мәнеріндегі айырманы көрсет.')
    return review('Сравни две манеры говорить. Что изменится в пересказе, если убрать слово «напротив»?',
      'Екі адамның сөйлеу мәнерін салыстыр. «Напротив» сөзін алып тастасаң, мазмұндама қалай өзгереді?')
  }
  if ((passage.includes('не желтое') && passage.includes('третий ящик')) ||
      (passage.includes('сары емес') && passage.includes('үшінші жәшік'))) {
    const reason = /[жс]елт|син[еияю]|цвет|опозна|неизвест|ошиб|без мар|не распозн|бесцвет|сары|көк|түс|таным|белгісіз|қате/iu.test(reply)
    const change = /трет|ящик|дополнит|отдельн|уточн|провер|переадрес|үшінш|жәшік|бөлек|қосымша|нақтыла|тексер/iu.test(reply)
    if (reason && change) return review('Есть и признак сортировки, и изменение системы. Объясняет ли твоя фраза, куда раньше попадало письмо без марки?',
      'Сұрыптау белгісі мен жүйедегі өзгеріс аталған. Маркасы жоқ хат бұрын қайда түскені түсінікті ме?')
    return review(change ? 'Ты описал изменение. Какой результат опыта понадобился, чтобы герои его придумали?' : 'Как герои изменили сортировку, когда проверили два конверта?',
      change ? 'Өзгерісті сипаттадың. Оған тәжірибенің қай нәтижесі себеп болды?' : 'Екі хатқалтаны тексерген соң кейіпкерлер сұрыптауды қалай өзгертті?')
  }
}

/** Closed linguistic questions have exact answers. Open writing gets formative feedback only. */
export function assess(task: Task, answer: string, source: string, scene: boolean, locale: ReadingLocale): Feedback {
  const result = (kind: Feedback['kind'], ru: string, kk: string): Feedback => ({ kind, text: locale === 'kk' ? kk : ru })
  const reply = normalized(answer)
  if (!reply) return result('retry', 'Сначала напиши свой ответ.', 'Алдымен өз жауабыңды жаз.')
  const quiz = objective(task, scene)
  if (quiz) {
    const candidate = reply === ',' ? reply : reply.replace(/^[«“"]|[»”"!.?]+$/gu, '')
    return quiz.valid.some(word => word === candidate)
      ? result('correct', 'Верно. ' + quiz.why[0], 'Дұрыс. ' + quiz.why[1])
      : result('retry', quiz.hint[0], quiz.hint[1])
  }
  const quote = /[«“"]([^»”"\n]{2,500})[»”"]/u.exec(reply)
  const cited = quote?.[1]?.trim() ?? ''
  const commentary = reply.replace(/[«“"][^»”"\n]*[»”"]/gu, ' ')
  if (task === 'evidence' && words(cited).length < 2) return result('retry', 'Добавь короткую цитату в «кавычках» из выбранного текста.', 'Таңдалған мәтіннен «тырнақшаға» алынған қысқа дәйексөз қос.')
  if (task === 'evidence' && !normalized(source).includes(cited)) return result('retry', 'Этой цитаты в выбранном тексте нет. Сверь слова и знаки.', 'Бұл дәйексөз таңдалған мәтінде жоқ. Сөздер мен белгілерді тексер.')
  const ownWords = words(commentary)
  if (ownWords.length < 5 || new Set(ownWords).size < 4) return result('retry', 'Добавь своё объяснение: хотя бы пять слов, не считая цитаты.', 'Дәйексөзден бөлек кемінде бес сөзбен өз ойыңды түсіндір.')
  if (words(source).join(' ').includes(ownWords.join(' '))) return result('retry', 'Пока это дословный фрагмент. Скажи иначе: как ты понял эту мысль?', 'Әзірге мәтінді қайталадың. Бұл ойды өзің қалай түсіндің?')
  const ideas = checkReadingIdeas(task, commentary, source, locale)
  if (ideas) return ideas
  if (task === 'evidence') return result('review', 'Цитата найдена. Сверь сам: ты объяснил связь между ней и своим выводом?', 'Дәйексөз табылды. Өзің тексер: оны тұжырымыңмен қалай байланыстырдың?')
  if (task === 'opinion' && !/(потому|так как|поэтому|ведь|из-за|например|өйткені|себебі|сондықтан|мысалы)/u.test(reply)) {
    return result('review', 'Что подтверждает твоё мнение? Проверь, есть ли в ответе причина или пример.', 'Пікірің нені негізге алған? Жауабыңда себеп не мысал бар ма?')
  }
  return result('review', 'Это не дословная копия. Теперь сравни с текстом: сохранились ли смысл и важные детали?', 'Бұл сөзбе-сөз көшірме емес. Мәтінмен салыстыр: мағынасы мен маңызды тұстары сақталды ма?')
}

const glossary: [string, string, string][] = [
  ['пиеса пиесы пиесе пиесу пьеса пьесы пьесе пьесу', '«Пиеса» — старое написание слова «пьеса»: произведение для театра.', '«Пиеса» — «пьеса» сөзінің ескі жазылуы. Сахнаға арналған шығарма.'],
  ['порыв порывов порывы порывом екпін', 'Здесь: внезапное сильное чувство, желание действовать.', 'Кенет пайда болған күшті сезім, әрекет етуге деген құлшыныс.'],
  ['преисполнена преисполнен преисполнены', 'Наполнена чем-то очень сильно, до избытка.', 'Бір сезімге әбден толған.'],
  ['напротив', 'Здесь значит «в противоположность сказанному», а не «на другой стороне».', 'Бұл жерде «керісінше» деген мағынада.'],
  ['оживление оживления оживлением жігер', 'Бодрость, заметный интерес к разговору или делу.', 'Әңгімеге не іске деген белсенділік, ықылас.'],
  ['князь князя князю князем', 'Здесь: дворянский титул и человек, который его носит.', 'Мұнда: ақсүйектік атақ және сол атақты иеленген адам.'],
  ['лениво ленивый', 'Вяло, словно без желания прикладывать усилия.', 'Асықпай, зауқы соқпай.'],
  ['фрейлина фрейлины', 'Придворная дама, состоявшая при императрице или принцессе.', 'Патшайымның не ханшайымның жанында қызмет еткен сарай ханымы.'],
  ['мундир мундире мундира', 'Форменная одежда, по которой узнавали службу человека.', 'Адамның қызметін білдіретін арнайы киім.'],
  ['салон салона салоне', 'Здесь: круг людей, регулярно встречающихся для беседы.', 'Мұнда: сұхбаттасу үшін үнемі бас қосатын орта.'],
  ['гостиная гостиной гостиную', 'Комната в доме, где принимают гостей.', 'Үйдегі қонақ қабылдайтын бөлме.'],
  ['датчик датчика датчику датчиком датчигі сезгіш', 'Устройство, которое замечает изменение и передаёт сигнал.', 'Өзгерісті байқап, белгі беретін құрылғы.'],
  ['конвейер конвейера конвейере таспа таспаның таспамен', 'Линия, которая переносит предметы от одного места к другому.', 'Заттарды бір жерден екінші жерге тасымалдайтын желі.'],
  ['штемпель штемпеля мөр мөрі', 'Оттиск, например с датой и местом отправления письма.', 'Мысалы, хаттың қай жерде және қашан жіберілгенін көрсететін таңба.'],
  ['адресат адресата алушы алушыны', 'Тот, кому предназначено письмо.', 'Хат жолданған адам.'],
]
const expressions: [string, string, string][] = [
  ['как заведенные часы', 'По привычке, автоматически, без искреннего участия. В этой сцене так описана светская любезность князя.', 'Әдетпен, автоматты түрде, шын ықылассыз. Бұл көріністе князьдің сыпайылығы осылай сипатталған.'],
  ['мой верный раб', 'В разговоре это светская формула преданности, а не буквальное описание положения человека.', 'Бұл әңгімеде адалдықты білдіретін сыпайы тіркес, адамның жағдайын тура мағынада сипаттамайды.'],
  ['eh bien', 'Французское начало реплики. По тону оно может означать «ну что ж» или «итак».', 'Французша сөз бастау тіркесі. Дауыс ырғағына қарай «ал енді» немесе «сонымен» дегенге жақын.'],
  ['роль старой пиесы', 'Отсылка к роли в знакомой пьесе: слова произносятся так, будто давно выучены.', 'Бұрыннан таныс пьесадағы рөлге ұқсату: сөз баяғыда жатталғандай естіледі.'],
  ['уточнить адрес', 'Здесь это подпись на ящике для писем, которые нельзя уверенно отнести к одной из двух групп.', 'Екі топтың біріне сенімді түрде жатқызу мүмкін емес хаттарға арналған жәшіктің атауы.'],
  ['мекенжайын нақтылау', 'Надпись: «уточнить адрес». Письмо не отправляют наугад.', 'Хатты кездейсоқ бағытқа жібермей, алдымен кімге арналғанын анықтау керек.'],
]
export function explain(input: string, locale: ReadingLocale) {
  const key = normalized(input).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
  const entry = expressions.find(row => row[0] === key) ?? glossary.find(row => row[0].split(' ').includes(key))
  return entry?.[locale === 'kk' ? 2 : 1]
}
