import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { loadWarAndPeace } from './reading-classic'
import { classics, featured, sources, tolstoySources } from './readingBooks'
import { browserReadingStorage } from './readingStorage'
import {
  assess, bookKey, emptyProgress, emptyShelf, explain, local, makeBook, maxBookBytes, parseBook,
  position, readShelf, shelfKey, taskNames, taskPrompt, tasks, toc, trackNames, tracks, unpack,
  readingLeading, readingMeasures, findPassages, readingLines,
} from './readingCore'
import type {
  Book, BookInfo, Feedback, Progress, ReadingLocale, ReadingStorage, Shelf, Task, Track, TextHit,
} from './readingCore'
import './reading.css'

export type ReadingLabProps = {
  locale: ReadingLocale
  storage?: ReadingStorage
  initialBook?: 'tolstoy' | 'recent'
  onOpenLesson?: (id: 'reading-evidence') => void
  onGuideContext?: (value: {
    selected?: string; goal?: string; issue?: string; taskId?: string; tools?: readonly string[]
    assessed?: boolean; excerpt?: string
  }) => void
}
type StringPair = (ru: string, kk: string) => string
const lang = (locale: ReadingLocale): StringPair => (ru, kk) => locale === 'kk' ? kk : ru
type Panel = 'none' | 'notes' | 'practice' | 'words' | 'marks' | 'settings' | 'source' | 'search'
type ReadingStatus = 'ready' | 'saving' | 'saved' | 'warning'

const importFailures = {
  large: ['Книга слишком велика. Раздели её на части до 12 МиБ.', 'Кітап тым үлкен. Оны 12 МиБ-тан аспайтын бөліктерге бөл.'],
  format: ['Нужен пакет bagyt.reading/1 с названием, языком и главами.', 'Атауы, тілі және тараулары бар bagyt.reading/1 бумасы қажет.'],
  encoding: ['Нужен текст UTF-8, а не двоичный файл. Проверь кодировку.', 'UTF-8 мәтіні қажет. Файлдың кодталуын тексер.'],
  blank: ['В файле или главе нет текста.', 'Файлда не тарауда мәтін жоқ.'],
  extension: ['Поддерживаются .txt, .md и .json.', '.txt, .md және .json пішімдері қолданылады.'],
} as const

function Nation({ locale }: { locale: ReadingLocale }) {
  const t = lang(locale)
  return <details className="bgr-info">
    <summary>Кітап оқитын ұлт · Читающая нация</summary>
    <p>{t(
      'В Казахстане развитие привычки читать и цифровых библиотек закреплено Указом № 1279 от 16 мая 2026 года. Общественный фонд «Кітап оқитын ұлт – Читающая нация» проводит республиканский марафон на казахском и русском языках.',
      'Қазақстанда кітап оқу дағдысын қалыптастыру және цифрлық кітапханаларды дамыту 2026 жылғы 16 мамырдағы № 1279 Жарлықта көзделген. «Кітап оқитын ұлт – Читающая нация» қоғамдық қоры қазақ және орыс тілдерінде республикалық марафон өткізеді.',
    )}</p>
    <p>{t(
      'В марафоне семь конкурсных направлений. «Война и мир» указана отдельно, в русскоязычной подборке Parasat вне конкурса, а не в школьном списке. Отзыв участник пишет сам. Заметки из BAĞYT никуда не отправляются.',
      'Марафонда жеті конкурстық бағыт бар. «Война и мир» мектеп тізімінде емес, конкурстан тыс Parasat бағытының орыс тіліндегі топтамасында. Пікірді қатысушы өзі жазады. BAĞYT жазбаларды ешқайда жібермейді.',
    )}</p>
    <p>{t('BAĞYT — самостоятельный проект, не государственный сервис и не официальный партнёр марафона.',
      'BAĞYT — тәуелсіз жоба. Ол мемлекеттік қызмет те, марафонның ресми серіктесі де емес.')}</p>
    <div className="bgr-row">
      <a href={sources.project} target="_blank" rel="noreferrer">{t('Сайт марафона', 'Марафон сайты')}</a>
      <a href={sources.catalogue} target="_blank" rel="noreferrer">{t('Подборки книг', 'Кітап топтамалары')}</a>
      <a href={sources.faq} target="_blank" rel="noreferrer">{t('Правила участия', 'Қатысу ережелері')}</a>
      <a href={sources.decree} target="_blank" rel="noreferrer">{t('Указ № 1279', '№ 1279 Жарлық')}</a>
    </div>
  </details>
}

function Edition({ locale }: { locale: ReadingLocale }) {
  const t = lang(locale)
  return <div className="bgr-info">
    <h3>{t('Об издании', 'Басылым туралы')}</h3>
    <p>{t('Л. Н. Толстой. «Война и мир». Полное собрание сочинений в 90 томах, т. 9–12. Авторский текст — общественное достояние.',
      'Л. Н. Толстой. «Война и мир». 90 томдық толық шығармалар жинағы, 9–12-томдар. Авторлық мәтін — қоғамдық игілік.')}</p>
    <p>{t('Электронная подготовка: участники русской Викитеки. Для чтения в BAĞYT изменены разметка и пагинация, таблица передана текстом, убраны иллюстрации и сноски. Французские реплики оставлены в оригинале.',
      'Электрондық нұсқаны орысша Викитека қатысушылары әзірледі. BAĞYT мәтінді қайта беттеп, кестені мәтінге айналдырды, суреттер мен сілтемелерді алып тастады. Французша сөздер түпнұсқада сақталған.')}</p>
    <div className="bgr-row">
      <a href={sources.edition} target="_blank" rel="noreferrer">{t('Викитека · оглавление', 'Викитека · мазмұн')}</a>
      {tolstoySources.map(part => <a key={part.url} href={part.url} target="_blank" rel="noreferrer">{part.part}</a>)}
      <a href={sources.licence} target="_blank" rel="noreferrer">CC BY-SA 4.0</a>
    </div>
    <small>{t('Лицензия относится к электронной редакции и её адаптации. Ссылки открываются в интернете.',
      'Лицензия электрондық редакция мен бейімделген мәтінге қатысты. Сілтемелер интернетте ашылады.')}</small>
  </div>
}

function practicePrompt(task: Task, scene: boolean, locale: ReadingLocale) {
  if (scene && task === 'character') return lang(locale)(
    'Как ведут себя собеседники? Что сравнение князя с актёром говорит о его манере общаться?',
    'Екі адам өзін қалай ұстайды? Князьді актермен салыстыру оның сөйлеу мәнерін қалай көрсетеді?',
  )
  return taskPrompt(task, scene, locale)
}

function groupChapters(contents: ReturnType<typeof toc>) {
  const groups: { title: string; entries: { chapter: number; index: number; heading: string }[] }[] = []
  contents.forEach(({ index, heading }, chapter) => {
    const title = heading.split(' · ').slice(0, 2).join(' · ')
    const last = groups.at(-1)
    if (last && last.title === title) last.entries.push({ chapter, index, heading })
    else groups.push({ title, entries: [{ chapter, index, heading }] })
  })
  return groups
}

export function ReadingLab({ locale, storage = browserReadingStorage, onGuideContext, initialBook, onOpenLesson }: ReadingLabProps) {
  const t = lang(locale)
  const [shelf, setShelf] = useState<Shelf>(emptyShelf)
  const shelfNow = useRef(shelf)
  const adapter = useRef(storage)
  const [ready, setReady] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [status, setStatus] = useState<ReadingStatus>('ready')
  const writes = useRef(Promise.resolve())
  const lastWrite = useRef(0)
  const [book, setBook] = useState<Book | null>(null)
  const loadedNovel = useRef<Book | null>(null)
  const [filter, setFilter] = useState<Track | 'all'>('all')
  const [language, setLanguage] = useState<ReadingLocale>(locale)
  const [panel, setPanel] = useState<Panel>('none')
  const [task, setTask] = useState<Task>('rephrase')
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [selection, setSelection] = useState('')
  const [word, setWord] = useState('')
  const [query, setQuery] = useState('')
  const [find, setFind] = useState({ query: '', pages: [0] })
  const [activeHit, setActiveHit] = useState<TextHit | null>(null)
  const firstBook = useRef(initialBook)
  const searchInput = useRef<HTMLInputElement>(null)
  const excerptRoot = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState('')
  const [noteStatus, setNoteStatus] = useState(false)
  const article = useRef<HTMLElement>(null)
  const libraryTitle = useRef<HTMLHeadingElement>(null)
  const [expanded, setExpanded] = useState(false)
  const dock = useRef<HTMLElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLButtonElement | null>(null)
  const pane = useRef<HTMLElement>(null)
  const toolsId = useId()
  const anchor = useRef<{ item: HTMLElement; offset: number; ratio: boolean } | null>(null)
  // Reflow when type size or the inspector changes must not send the reader
  // back to the top of a long page. Retain the first visible paragraph.
  function keepPlace() {
    if (panel !== 'none') return
    const edge = dock.current?.getBoundingClientRect().bottom ?? 0
    const item = Array.from(excerptRoot.current?.querySelectorAll('p') ?? [])
      .find(p => p.getBoundingClientRect().bottom > edge)
    if (!item) return
    const bounds = item.getBoundingClientRect()
    const delta = bounds.top - edge
    anchor.current = { item, offset: delta < 0 ? delta / Math.max(1, bounds.height) : delta, ratio: delta < 0 }
  }

  const guide = useRef(onGuideContext)
  guide.current = onGuideContext
  const progress = book ? shelf.progress[book.id] ?? emptyProgress() : emptyProgress()
  const index = book ? position(book, progress.index) : 0
  const page = book?.pages[index]
  const contents = useMemo(() => book ? toc(book) : [], [book])
  const grouped = useMemo(() => book?.id === 'tolstoy' ? groupChapters(contents) : [], [book, contents])
  const matches = useMemo(() => book && find.query
    ? findPassages(book, find.query, find.pages.at(-1)) : null, [book, find])
  const pageLines = useMemo(() => readingLines(page?.text ?? '', index, activeHit), [page, index, activeHit])
  const marked = progress.bookmarks.includes(index)
  const scene = book?.id === 'tolstoy-scene'
  const isNovel = book?.id === 'tolstoy'
  const hasSource = scene || isNovel
  const definition = explain(word, locale)
  const mode = panel === 'practice' ? task : panel
  const isRetry = feedback?.kind === 'retry'
  const openBookId = book?.id ?? ''

  useEffect(() => {
    let disposed = false
    const hydrate = async () => {
      try {
        const restored = readShelf(await adapter.current.get(shelfKey))
        if (!disposed) { shelfNow.current = restored; setShelf(restored) }
      } catch {
        if (!disposed) setReadOnly(true)
      } finally {
        if (!disposed) setReady(true)
      }
    }
    void hydrate()
    return () => { disposed = true }
  }, [])

  useEffect(() => {
    if (!ready || !firstBook.current) return
    const startId = firstBook.current === 'tolstoy' ? featured.id : shelfNow.current.recent
    firstBook.current = undefined
    const item = [featured, ...classics, ...shelfNow.current.imports].find(it => it.id === startId)
    if (item) void open(item)
  }, [ready])

  useEffect(() => {
    const say = lang(locale)
    // Only bundled editions can expose their location or a deliberate selection.
    const edition = book && (book.id === featured.id || classics.includes(book)) ? book : null
    guide.current?.({
      selected: !openBookId ? say('Библиотека', 'Кітапхана') : edition && page
        ? [edition.title, page.heading, (index + 1) + '/' + edition.pages.length].join(' · ')
        : say('Чтение книги', 'Кітап оқу'),
      goal: panel === 'practice' ? practicePrompt(task, scene, locale) : panel === 'words'
        ? say('Понять слово по контексту', 'Сөзді мәнмәтін арқылы түсіну')
        : say('Заметить деталь и сформулировать свою мысль', 'Маңызды тұсты байқап, өз ойыңды айту'),
      taskId: 'reading.' + mode,
      assessed: panel === 'practice',
      // Imported material, notes, filenames and answers stay inside Reading.
      // Only public excerpts deliberately selected by the reader are exposed.
      excerpt: edition && selection ? Array.from(selection).slice(0, 160).join('') : '',
      issue: isRetry ? say('Нужна подсказка, не готовый ответ', 'Дайын жауап емес, бағыт керек') : '',
      tools: [say('Закладки', 'Бетбелгілер'), say('Словарь', 'Сөздік'), say('Самопроверка', 'Өзіңді тексер')],
    })
  }, [locale, mode, book, page, index, openBookId, panel, task, scene, isRetry, selection])

  useEffect(() => {
    if (openBookId) {
      article.current?.focus({ preventScroll: true })
      const target = article.current?.querySelector('mark')
      if (target) target.scrollIntoView({ block: 'center' })
      else article.current?.scrollIntoView?.({ block: 'start' })
    }
  }, [index, openBookId, activeHit])

  useEffect(() => {
    if (!openBookId) return
    // selectionchange also fires when touch selection handles move, after
    // touchend, and when using the keyboard with caret browsing enabled.
    const changed = () => capture()
    document.addEventListener('selectionchange', changed)
    return () => document.removeEventListener('selectionchange', changed)
  }, [openBookId, index])

  useEffect(() => {
    if (!expanded) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !dock.current?.contains(event.target)) setExpanded(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [expanded])

  useEffect(() => {
    const side = pane.current
    if (!side || panel === 'none') return
    const target = panel === 'search' ? searchInput.current : side
    target?.focus({ preventScroll: true })
    const bounds = side.getBoundingClientRect()
    const bottom = dock.current?.getBoundingClientRect().bottom ?? 0
    if (bounds.top < bottom - 1 || bounds.top > window.innerHeight * .6) {
      side.scrollIntoView({ block: 'start' })
    }
  }, [panel])

  function closePanel() {
    const place = anchor.current
    anchor.current = null
    setPanel('none')
    requestAnimationFrame(() => {
      if (!place?.item.isConnected) return
      const { top, height } = place.item.getBoundingClientRect()
      const edge = dock.current?.getBoundingClientRect().bottom ?? 0
      const offset = place.ratio ? place.offset * height : place.offset
      window.scrollBy(0, top - edge - offset)
    })
    const origin = returnTo.current
    if (origin?.isConnected) origin.focus({ preventScroll: true })
    else article.current?.focus({ preventScroll: true })
  }

  // Queue complete snapshots so a slower write cannot replace newer progress.
  function remember(next: Shelf) {
    shelfNow.current = next
    setShelf(next)
    if (readOnly) return
    const seq = ++lastWrite.current
    setStatus('saving')
    writes.current = writes.current.then(async () => {
      try {
        await adapter.current.set(shelfKey, JSON.stringify(next))
        if (lastWrite.current === seq) setStatus('saved')
      } catch {
        if (lastWrite.current === seq) setStatus('warning')
      }
    })
  }
  function writeProgress(next: Progress) {
    if (!book) return
    const s = shelfNow.current
    remember({ ...s, recent: book.id, progress: { ...s.progress, [book.id]: next } })
  }
  function resetPage(note: string) {
    setExpanded(false)
    anchor.current = null
    setSelection('')
    setWord('')
    setAnswer('')
    setFeedback(null)
    setTask('rephrase')
    setPanel('none')
    setDraft(note)
    setNoteStatus(false)
  }
  function goTo(next: number, hit: TextHit | null = null) {
    if (!book) return
    const nextIndex = position(book, next)
    const updated = preserveDraft()
    writeProgress({ ...updated, index: nextIndex })
    setActiveHit(hit ?? (activeHit?.continuation && nextIndex === activeHit.index + 1 ? activeHit : null))
    resetPage(updated.notes[nextIndex] ?? '')
  }
  function preserveDraft(): Progress {
    const notes = { ...progress.notes }
    if (draft.trim()) notes[index] = draft.trim()
    else delete notes[index]
    return { ...progress, notes }
  }
  function leave() {
    if (draft.trim() !== (progress.notes[index] ?? '')) writeProgress(preserveDraft())
    setBook(null)
    clearSearch()
    setNotice('')
    resetPage('')
    requestAnimationFrame(() => libraryTitle.current?.focus())
  }
  function start(target: Book, extra?: BookInfo) {
    const s = shelfNow.current
    const last = s.progress[target.id] ?? emptyProgress()
    const current = position(target, last.index)
    const imports = extra ? [extra, ...s.imports] : s.imports
    remember({ ...s, recent: target.id, imports, progress: { ...s.progress, [target.id]: { ...last, index: current } } })
    setBook(target)
    clearSearch()
    resetPage(last.notes[current] ?? '')
    setNotice('')
  }
  async function open(info: BookInfo) {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      const instant = classics.find(item => item.id === info.id)
      if (instant) start(instant)
      else if (info.id === 'tolstoy') {
        if (!loadedNovel.current) {
          const full = await loadWarAndPeace()
          if (full.chapters.length !== 360) throw new Error('edition')
          loadedNovel.current = makeBook(full, featured.id, 'parasat')
        }
        start(loadedNovel.current)
      } else {
        const raw = await adapter.current.get(bookKey(info.id))
        if (!raw) throw new Error('missing')
        start(makeBook(unpack(JSON.parse(raw)), info.id, info.track))
      }
    } catch {
      setNotice(info.id === 'tolstoy'
        ? t('Не удалось открыть встроенные тома. Попробуй обновить браузер, открыть учебную сцену ниже или импортировать свой файл.',
          'Кірістірілген томдар ашылмады. Браузерді жаңарт, төмендегі оқу үзіндісін аш немесе өз файлыңды жүкте.')
        : t('Не удалось прочитать сохранённую книгу. Исходные данные не изменены.',
          'Сақталған кітап ашылмады. Бастапқы деректер өзгерген жоқ.'))
    } finally { setBusy(false) }
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || busy || readOnly) return
    setBusy(true)
    setNotice('')
    try {
      if (file.size > maxBookBytes) throw new Error('large')
      const pack = parseBook(file.name, new Uint8Array(await file.arrayBuffer()), language)
      const id = 'local-' + (globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)))
      const imported = makeBook(pack, id, filter === 'all' ? 'personal' : filter)
      const { title, author, track } = imported
      // Store the book once; progress updates never rewrite the full text.
      await adapter.current.set(bookKey(id), JSON.stringify(pack))
      start(imported, { id, title, author, track, language: imported.language })
    } catch (err) {
      const key = err instanceof Error ? err.message : ''
      setNotice(Object.prototype.hasOwnProperty.call(importFailures, key)
        ? local(importFailures[key as keyof typeof importFailures], locale)
        : t('Не удалось сохранить книгу. Проверь доступ к хранилищу и свободное место.',
          'Кітап сақталмады. Жадқа қолжетімділікті және бос орынды тексер.'))
    } finally { setBusy(false) }
  }
  function capture() {
    const selected = window.getSelection()
    if (!selected || selected.isCollapsed || !excerptRoot.current?.contains(selected.anchorNode) ||
      !excerptRoot.current.contains(selected.focusNode)) return
    const snippet = Array.from(selected.toString().trim()).slice(0, 800).join('')
    if (!snippet) return
    setSelection(snippet)
    setWord(snippet.length <= 64 && explain(snippet, locale) ? snippet : snippet.split(/\s+/u)[0]?.slice(0, 64) || '')
    setFeedback(null)
  }
  function clearSearch() {
    setQuery('')
    setFind({ query: '', pages: [0] })
    setActiveHit(null)
  }
  function clearSelection() {
    window.getSelection()?.removeAllRanges()
    setSelection('')
    setWord('')
    setFeedback(null)
  }
  function lesson() {
    if (book && draft.trim() !== (progress.notes[index] ?? '')) writeProgress(preserveDraft())
    onOpenLesson?.('reading-evidence')
  }
  function panelButton(id: Panel, title: string, icon?: 'type' | 'search') {
    return <button type="button" data-testid={'reading-' + id} aria-pressed={panel === id}
      aria-label={title} title={title} key={id} onClick={e => {
        keepPlace()
        returnTo.current = expanded ? more.current : e.currentTarget
        setExpanded(false)
        if (panel === id) closePanel()
        else setPanel(id)
      }}>
      {icon === 'type' ? <span className="bgr-aa" aria-hidden="true">Aa</span> : icon === 'search' ?
        <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/>
        </svg> : title}
    </button>
  }
  if (!ready) return <section className="bgr" role="status">{t('Открываем библиотеку…', 'Кітапхана ашылып жатыр…')}</section>

  const allBooks: BookInfo[] = [featured, ...classics.filter(item => !item.excerpt), ...shelf.imports]
  const visibleBooks = allBooks.filter(item => filter === 'all' || item.track === filter)
    .sort((a, b) => Number(b.id === shelf.recent) - Number(a.id === shelf.recent))
  const savedNotePages = Object.keys(progress.notes).map(Number)
  const locationMarks = [...new Set([...progress.bookmarks, ...savedNotePages])].sort((a, b) => a - b)
  const excerpt = selection || page?.text || ''
  return <section className="bgr" data-testid="reading-root" lang={locale} data-paper={shelf.paper}
    onKeyDown={e => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'Escape' && (expanded || panel !== 'none')) {
        e.preventDefault()
        e.stopPropagation()
        if (expanded) {
          setExpanded(false)
          more.current?.focus({ preventScroll: true })
        } else closePanel()
      }
    }}
    aria-label={t('BAĞYT · Чтение', 'BAĞYT · Оқу')}>
    {readOnly && <p className="bgr-warning" role="alert">{t(
      'Прежние данные не открылись. Чтобы не повредить их, новые записи доступны только до выхода из раздела.',
      'Бұрынғы деректер ашылмады. Оларды қорғау үшін жаңа жазбалар тек осы бөлімнен шыққанша сақталады.',
    )}</p>}
    {status === 'warning' && <p className="bgr-warning" role="alert">
      {t('Изменения пока не сохранены на устройстве.', 'Өзгерістер құрылғыда әзірге сақталмады.')}
      <button type="button" onClick={() => remember(shelfNow.current)}>{t('Повторить', 'Қайталау')}</button>
    </p>}
    {notice && <p className="bgr-warning" role="alert">{notice}</p>}

    {!book || !page ? <div className="bgr-library" aria-busy={busy}>
      <header className="bgr-head">
        <div>
          <h1 ref={libraryTitle} tabIndex={-1}>{t('Библиотека', 'Кітапхана')}</h1>
        </div>
        <label>{t('Мои подборки', 'Менің топтамаларым')}
          <select value={filter} onChange={e => setFilter(e.target.value as Track | 'all')} data-testid="reading-filter">
            <option value="all">{t('Все книги', 'Барлық кітап')}</option>
            {tracks.map(key => <option key={key} value={key}>{local(trackNames[key], locale)}</option>)}
          </select>
        </label>
      </header>
      {busy && <p role="status">{t('Открываем книгу…', 'Кітап ашылып жатыр…')}</p>}
      {visibleBooks.map(item => {
        const prev = shelf.progress[item.id]
        const novel = item.id === 'tolstoy'
        const isImport = item.id.startsWith('local-')
        return <article key={item.id} className="bgr-entry" data-recent={item.id === shelf.recent}>
          <div className="bgr-entry-copy">
            <span className="bgr-label">
              {item.language.toUpperCase()} · {novel ? local(trackNames.parasat, locale)
                : isImport ? t('Мой файл', 'Менің файлым') : t('Рассказ · 3 главы', 'Әңгіме · 3 тарау')}
            </span>
            <h3 lang={item.language}>{item.title}</h3>
            {item.author && <p lang={item.language}>{item.author}</p>}
            {novel && <p>{t('4 тома и эпилог · 360 глав · оригинал с французскими репликами',
              '4 том және эпилог · 360 тарау · французша сөздері сақталған түпнұсқа')}</p>}
            {prev && <small>{item.id === shelf.recent ? t('Читали последней · ', 'Соңғы оқылған кітап · ') : ''}
              {t('Страница ', 'Бет ')}{prev.index + 1}
              {prev.bookmarks.length > 0 && ' · ' + t('Закладки: ', 'Бетбелгілер: ') + prev.bookmarks.length}</small>}
            {isImport && <label>{t('Личная подборка', 'Жеке топтама')}
              <select value={item.track} disabled={busy} onChange={e => {
                const next = e.target.value as Track
                const s = shelfNow.current
                remember({ ...s, imports: s.imports.map(it => it.id === item.id ? { ...it, track: next } : it) })
              }}>
                {tracks.map(key => <option key={key} value={key}>{local(trackNames[key], locale)}</option>)}
              </select>
            </label>}
          </div>
          <div className="bgr-actions">
            <button type="button" className={item === visibleBooks[0] ? 'bgr-primary' : undefined}
              aria-label={(prev ? t('Продолжить чтение', 'Әрі қарай оқу') : novel ? t('Открыть полный текст', 'Толық мәтінді ашу') : t('Читать', 'Оқу')) + ': ' + item.title}
              data-testid={'reading-open-' + item.id}
              disabled={busy} onClick={() => void open(item)}>
              {prev ? t('Продолжить чтение', 'Әрі қарай оқу') : novel ? t('Открыть полный текст', 'Толық мәтінді ашу') : t('Читать', 'Оқу')}
            </button>
            {novel && <button type="button" data-testid="reading-open-scene" disabled={busy} onClick={() => {
              const lesson = classics.find(it => it.excerpt)
              if (lesson) void open(lesson)
            }}>{t('Учебная сцена · язык', 'Оқу үзіндісі · тіл')}</button>}
          </div>
        </article>
      })}
      {!visibleBooks.length && <p>{t('В этой подборке пока нет книг. Импортируй свою или выбери другую подборку.',
        'Бұл топтамада әзірге кітап жоқ. Кітабыңды жүкте немесе басқа топтаманы таңда.')}</p>}
      <fieldset className="bgr-import" disabled={busy || readOnly}>
        <legend>{t('Добавить книгу', 'Кітап қосу')}</legend>
        <div className="bgr-row">
          <label>{t('Язык TXT / MD', 'TXT / MD тілі')}
            <select value={language} onChange={e => setLanguage(e.target.value as ReadingLocale)}>
              <option value="ru">Русский</option><option value="kk">Қазақша</option>
            </select>
          </label>
          <label>{t('Файл на устройстве', 'Құрылғыдағы файл')}
            <input type="file" accept=".txt,.md,.json" data-testid="reading-import" onChange={e => void importFile(e)} />
          </label>
        </div>
        <small>{t('TXT, MD (только текст) или JSON · UTF-8 · до 12 МиБ. Импорт остаётся на этом устройстве. Личные подборки не меняют официальный список.',
          'TXT, MD (тек мәтін) не JSON · UTF-8 · 12 МиБ-қа дейін. Кітап құрылғыда қалады. Жеке топтамалар ресми тізімді өзгертпейді.')}</small>
        <details>
          <summary>{t('Формат книги', 'Кітап пішімі')}</summary>
          <p>{t('В тексте начинай строку с «Глава 1» или «# Заголовок». Для точного оглавления подойдёт JSON:',
            'Мәтіндегі жолды «1-тарау» не «# Тақырып» деп баста. Нақты мазмұн үшін JSON пішімін қолдан:')}</p>
          <code>{JSON.stringify({ format: 'bagyt.reading/1', title: t('Книга', 'Кітап'), language: locale,
            chapters: [{ title: t('Глава 1', '1-тарау'), text: t('Мой текст…', 'Менің мәтінім…') }] })}</code>
        </details>
      </fieldset>
      {onOpenLesson && <button type="button" className="bgr-link" data-testid="reading-language-lesson"
        onClick={lesson}>{t('Русский язык · Чтение и пересказ', 'Орыс тілі · Оқу және мазмұндау')}</button>}
      <Nation locale={locale} />
      <details><summary>{t('Источники · Война и мир', 'Дереккөздер · Война и мир')}</summary><Edition locale={locale} /></details>
    </div> : <div className="bgr-reader">
      <header className="bgr-dock" ref={dock}>
        <button type="button" data-testid="reading-library" onClick={leave}
          aria-label={t('К библиотеке', 'Кітапханаға')} title={t('К библиотеке', 'Кітапханаға')}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 12H4m7-7-7 7 7 7"/>
          </svg>
          <span>{t('Библиотека', 'Кітапхана')}</span>
        </button>
        <div className="bgr-title">
          <h1 lang={book.language} title={book.title}>{book.title}</h1>
          <small>{scene ? t('Учебный отрывок', 'Оқу үзіндісі')
            : isNovel ? t('Полный текст', 'Толық мәтін') : book.language.toUpperCase()} · {index + 1}/{book.pages.length}</small>
        </div>
        <label className="bgr-chapters">
          <span className="bgr-sr">{t('Оглавление', 'Мазмұны')}</span>
          <span className="bgr-compact" aria-hidden="true">{isNovel ? page.heading
            .replace('Том ', 'Т.').replace('Часть ', 'Ч.').replace('Глава ', 'Гл.') : page.heading}</span>
          <select value={page.chapter} title={page.heading} data-testid="reading-chapter"
            onChange={e => goTo(contents[Number(e.target.value)]?.index ?? 0)}>
            {isNovel ? grouped.map(group => <optgroup label={group.title} key={group.title}>
              {group.entries.map(entry => <option value={entry.chapter} key={entry.index}>{entry.heading}</option>)}
            </optgroup>) : contents.map((entry, n) => <option value={n} key={entry.index}>{entry.heading}</option>)}
          </select>
        </label>
        {panelButton('settings', t('Вид', 'Көрініс'), 'type')}
        <button type="button" aria-pressed={marked} data-testid="reading-bookmark"
          aria-label={marked ? t('Убрать закладку', 'Бетбелгіні алып тастау') : t('Заложить страницу', 'Бетбелгі қою')}
          title={marked ? t('Убрать закладку', 'Бетбелгіні алып тастау') : t('Заложить страницу', 'Бетбелгі қою')}
          onClick={() => writeProgress({ ...progress,
            bookmarks: marked ? progress.bookmarks.filter(i => i !== index) : [...progress.bookmarks, index] })}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill={marked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8">
            <path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-4.5Z"/>
          </svg>
        </button>
        {panelButton('search', activeHit ? t('К результатам поиска', 'Іздеу нәтижелеріне') : t('Поиск', 'Іздеу'), 'search')}
        <button ref={more} type="button" data-testid="reading-more" aria-expanded={expanded}
          aria-label={t('Ещё: инструменты чтения', 'Тағы: оқу құралдары')}
          aria-controls={toolsId} onClick={() => {
            if (!expanded) {
              if (panel !== 'none') setPanel('none')
              if ((dock.current?.getBoundingClientRect().top ?? 0) > window.innerHeight / 4) {
                dock.current?.scrollIntoView({ block: 'start' })
              }
            }
            setExpanded(!expanded)
          }}>{t('Ещё', 'Тағы')}</button>
        <div className="bgr-tools" id={toolsId} hidden={!expanded} role="group"
          aria-label={t('Инструменты чтения', 'Оқу құралдары')}>
          {panelButton('words', t('Словарь', 'Сөздік'))}
          {panelButton('notes', t('Заметка', 'Жазба'))}
          {panelButton('marks', t('Мои места', 'Белгілерім') + ' · ' + locationMarks.length)}
          {panelButton('practice', t('Самопроверка', 'Өзіңді тексер'))}
          {hasSource && panelButton('source', t('Об издании', 'Басылым туралы'))}
        </div>
      </header>
      {panel === 'settings' && <aside ref={pane} tabIndex={-1} aria-label={t('Вид', 'Көрініс')} className="bgr-panel bgr-options">
        <label>{t('Размер букв', 'Қаріп өлшемі')}
          <select data-testid="reading-size" value={shelf.fontSize} onChange={e => remember({ ...shelfNow.current, fontSize: Number(e.target.value) })}>
            {[16, 18, 20, 22, 24, 28, 32].map(px => <option key={px} value={px}>{px} px</option>)}
          </select>
        </label>
        <label>{t('Межстрочный интервал', 'Жол аралығы')}
          <select data-testid="reading-spacing" value={shelf.lineHeight}
            onChange={e => remember({ ...shelfNow.current, lineHeight: Number(e.target.value) })}>
            {readingLeading.map(n => <option key={n} value={n}>{n.toLocaleString('ru-RU')} ×</option>)}
          </select>
        </label>
        <label>{t('Ширина строки', 'Жол ені')}
          <select data-testid="reading-width" value={shelf.measure}
            onChange={e => remember({ ...shelfNow.current, measure: Number(e.target.value) })}>
            {readingMeasures.map(n => <option key={n} value={n}>{n} {t('знаков', 'таңба')}</option>)}
          </select>
        </label>
        <label>{t('Страница', 'Бет түсі')}
          <select value={shelf.paper} onChange={e => remember({ ...shelfNow.current, paper: e.target.value as Shelf['paper'] })}>
            <option value="natural">{t('Как в приложении', 'Қолданбадағыдай')}</option>
            <option value="warm">{t('Бумага', 'Қағаз')}</option>
            <option value="night">{t('Ночь', 'Түн')}</option>
          </select>
        </label>
        <button type="button" onClick={closePanel}>{t('Готово', 'Дайын')}</button>
      </aside>}
      {panel === 'source' && hasSource && <aside ref={pane} tabIndex={-1} className="bgr-panel" aria-label={t('Об издании', 'Басылым туралы')}>
        <Edition locale={locale} />
        <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
      </aside>}
      <div className={'bgr-layout' + (['marks', 'practice', 'words', 'notes', 'search'].includes(panel) ? ' bgr-split' : '')}>
        <div className="bgr-center">
          {selection && <div className="bgr-row bgr-select" data-testid="reading-selection">
            <small>{t('Фрагмент', 'Үзінді')}: {selection.slice(0, 55)}{selection.length > 55 ? '…' : ''}</small>
            <button type="button" onClick={e => { keepPlace(); returnTo.current = e.currentTarget; setPanel('words') }}>{t('Объяснить', 'Түсіндіру')}</button>
            <button type="button" data-testid="reading-excerpt-practice" onClick={e => { keepPlace(); returnTo.current = e.currentTarget; setPanel('practice') }}>{t('Задание к отрывку', 'Үзіндіге тапсырма')}</button>
            <button type="button" data-testid="reading-clear-selection" onClick={clearSelection}>{t('Вся страница', 'Бүкіл бет')}</button>
          </div>}
          <article className="bgr-page" ref={article} tabIndex={0} data-testid="reading-text" lang={book.language}
            onMouseUp={capture} onKeyUp={capture} onTouchEnd={capture}
            onKeyDown={e => {
              if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || !window.getSelection()?.isCollapsed) return
              if (e.key === 'ArrowRight' && index < book.pages.length - 1) { e.preventDefault(); goTo(index + 1) }
              if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); goTo(index - 1) }
            }} style={{ fontSize: shelf.fontSize, lineHeight: shelf.lineHeight }}>
            <h3 className="bgr-sr">{page.heading}</h3>
            <div ref={excerptRoot} className="bgr-prose" style={{ maxWidth: shelf.measure + 'ch' }}>
              {pageLines.map((line, i) => <p key={i}>{line.before}{line.match && <mark>{line.match}</mark>}{line.after}</p>)}
            </div>
          </article>
          <nav className="bgr-pager" aria-label={t('Листать книгу', 'Кітапты парақтау')}>
            <button type="button" data-testid="reading-prev" onClick={() => goTo(index - 1)} disabled={index === 0}>
              {t('Назад', 'Артқа')}</button>
            <div className="bgr-progress">
              <span aria-live="polite">{index + 1} / {book.pages.length}</span>
              <progress value={index + 1} max={book.pages.length} aria-label={t('Страницы', 'Беттер')} />
            </div>
            {index < book.pages.length - 1
              ? <button type="button" className="bgr-primary" data-testid="reading-next" onClick={() => goTo(index + 1)}>
                {page.chapter !== book.pages[index + 1]?.chapter ? t('Далее · глава', 'Келесі тарау') : t('Далее', 'Әрі қарай')}</button>
              : scene ? <button type="button" className="bgr-primary" disabled={busy} onClick={() => {
                if (draft.trim() !== (progress.notes[index] ?? '')) writeProgress(preserveDraft())
                void open(featured)
              }}>{t('К роману', 'Романға')}</button>
                : <button type="button" className="bgr-primary" onClick={leave}>{t('Завершить', 'Аяқтау')}</button>}
          </nav>
          <small className="bgr-caption">
            {status === 'saved' ? t('Прочитанное место сохранено. ', 'Оқу орны сақталды. ') : ''}
            {t('Выдели слово или отрывок для словаря и заданий.', 'Сөздік пен тапсырмалар үшін сөзді не үзіндіні белгіле.')}
          </small>
        </div>

        {panel === 'search' && <aside className="bgr-panel" ref={pane} tabIndex={-1}>
          <div className="bgr-head"><h3>{t('Найти в книге', 'Кітаптан табу')}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          <form className="bgr-find" role="search" onSubmit={e => {
            e.preventDefault()
            setFind({ query: query.trim(), pages: [0] })
            setActiveHit(null)
          }}>
            <label>{t('Слово или фраза', 'Сөз немесе тіркес')}
              <input ref={searchInput} type="search" value={query} autoComplete="off" maxLength={120}
                data-testid="reading-query" onChange={e => setQuery(e.target.value)} />
            </label>
            <button type="submit" className="bgr-primary" data-testid="reading-find" disabled={!query.trim()}>
              {t('Найти', 'Табу')}</button>
          </form>
          {matches && <div className="bgr-find">
            <small role="status">{matches.hits.length
              ? t('Страницы с «' + find.query + '». Первое совпадение на каждой странице.',
                '«' + find.query + '» табылған беттер. Әр беттегі алғашқы сәйкестік көрсетілді.')
              : t('Не найдено. Проверь написание или введи часть слова.', 'Табылмады. Жазылуын тексер немесе сөздің бір бөлігін енгіз.')}</small>
            <div className="bgr-locations">
              {matches.hits.map(hit => <button type="button" key={hit.index} className="bgr-place"
                data-testid="reading-result" onClick={() => goTo(hit.index, hit)}>
                <strong>{t('Стр. ', 'Бет ')}{hit.index + 1} · {book.pages[hit.index]?.heading}</strong>
                <span lang={book.language}>{hit.preview}</span>
              </button>)}
            </div>
            <div className="bgr-row">
              {find.pages.length > 1 && <button type="button" onClick={() => setFind({ ...find, pages: find.pages.slice(0, -1) })}>
                {t('Предыдущие', 'Алдыңғы нәтижелер')}</button>}
              {matches.moreFrom !== null && <button type="button" data-testid="reading-more-results"
                onClick={() => setFind({ ...find, pages: [...find.pages, matches.moreFrom ?? 0] })}>
                {t('Ещё результаты', 'Тағы нәтиже')}</button>}
              <button type="button" onClick={clearSearch}>{t('Очистить', 'Тазарту')}</button>
            </div>
          </div>}
        </aside>}

        {panel === 'notes' && <aside className="bgr-panel" ref={pane} tabIndex={-1}>
          <div className="bgr-head"><h3>{t('Заметка к странице', 'Бетке жазба')} {index + 1}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          <label>{t('Какую деталь хочется запомнить?', 'Қай тұсты есте сақтағың келеді?')}
            <textarea rows={6} maxLength={4000} data-testid="reading-note" value={draft}
              onChange={e => { setDraft(e.target.value); setNoteStatus(false) }} />
          </label>
          {selection && <button type="button" onClick={() => {
            setDraft((draft + (draft ? '\n' : '') + '«' + selection + '»').slice(0, 4000)); setNoteStatus(false)
          }}>{t('Добавить выделенное', 'Белгіленгенді қосу')}</button>}
          <button type="button" className="bgr-primary" data-testid="reading-save-note" onClick={() => {
            writeProgress(preserveDraft())
            setNoteStatus(true)
          }}>{draft.trim() || !progress.notes[index] ? t('Сохранить заметку', 'Жазбаны сақтау') : t('Удалить заметку', 'Жазбаны өшіру')}</button>
          {noteStatus && status === 'saved' && <p role="status">{draft.trim() ? t('Заметка сохранена', 'Жазба сақталды') : t('Заметка удалена', 'Жазба өшірілді')}</p>}
          <small>{t('Личная заметка. Не указывай адрес, телефон или другие личные данные.', 'Жеке жазба. Мекенжай, телефон не өзге дербес дерек жазба.')}</small>
        </aside>}
        {panel === 'marks' && <aside className="bgr-panel" ref={pane} tabIndex={-1}>
          <div className="bgr-head"><h3>{t('Закладки и заметки', 'Бетбелгілер мен жазбалар')}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          {!locationMarks.length && <p>{t('Заложи страницу или сохрани заметку, чтобы вернуться к ней.', 'Кейін оралу үшін бетбелгі қой не жазба сақта.')}</p>}
          <div className="bgr-locations">{locationMarks.map(n =>
            <button type="button" key={n} onClick={() => goTo(n)} className="bgr-place">
              <strong>{t('Стр. ', 'Бет ')}{n + 1} · {book.pages[n]?.heading}</strong>
              {progress.notes[n] && <span>{progress.notes[n]?.slice(0, 150)}</span>}
            </button>)}</div>
        </aside>}
        {panel === 'words' && <aside className="bgr-panel" ref={pane} tabIndex={-1}>
          <div className="bgr-head"><h3>{t('Словарь по тексту', 'Мәтін сөздігі')}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          <label>{t('Выдели слово или введи его', 'Сөзді белгіле не жаз')}
            <input type="text" data-testid="reading-word" value={word} maxLength={64} onChange={e => setWord(e.target.value)} />
          </label>
          {word && <p role="status">{definition ?? t('В местном словаре этого слова пока нет. Перечитай предложение и попробуй заменить слово знакомым.',
            'Жергілікті сөздікте әзірге бұл сөз жоқ. Сөйлемді қайта оқып, сөзді таныс сөзбен ауыстырып көр.')}</p>}
          <div className="bgr-row">
            {(hasSource ? ['пиесы', 'порывов', 'напротив', 'преисполнена', 'фрейлина', 'Eh bien', 'как заведённые часы']
              : book.language === 'kk' ? ['таспа', 'мөр', 'алушы'] : ['датчик', 'конвейер', 'адресат'])
              .map(term => <button type="button" key={term} onClick={() => setWord(term)}>{term}</button>)}
          </div>
          <small>{t('Небольшой словарь работает без интернета.', 'Шағын сөздік интернетсіз жұмыс істейді.')}</small>
        </aside>}
        {panel === 'practice' && <aside className="bgr-panel" ref={pane} tabIndex={-1}>
          <div className="bgr-head">
            <h3>{t('Проверь себя', 'Өзіңді тексер')}</h3>
            <button type="button" data-testid="reading-close-practice" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          <label>{t('Задание по выбору', 'Тапсырманы таңда')}
            <select data-testid="reading-task" value={task}
              onChange={e => { setTask(e.target.value as Task); setFeedback(null); setAnswer('') }}>
              {tasks.map(id => <option value={id} key={id}>{local(taskNames[id], locale)}</option>)}
            </select>
          </label>
          {selection && <blockquote data-testid="reading-excerpt" lang={book.language}>{selection}</blockquote>}
          <label>{practicePrompt(task, scene, locale)}
            <textarea rows={5} value={answer} maxLength={2400} data-testid="reading-answer"
              onChange={e => { setAnswer(e.target.value); setFeedback(null) }} />
          </label>
          <button type="button" className="bgr-primary" data-testid="reading-check"
            onClick={() => setFeedback(assess(task, answer, excerpt, scene, locale))}>
            {t('Проверить', 'Тексеру')}
          </button>
          {feedback && <p className="bgr-response" data-testid="reading-feedback" role="status" data-result={feedback.kind}>{feedback.text}</p>}
          <small>{t(
            'Это самопроверка, не отметка. Для отдельных отрывков есть смысловые ориентиры, для остальных — сверка цитат и формы ответа. Пиши самостоятельно, задания можно пропустить.',
            'Бұл өзіндік тексеру, баға емес. Кей үзінділерге мағыналық бағдар беріледі, қалғанында дәйексөз бен жауап құрылымы тексеріледі. Өзің жаз, тапсырманы өткізуге болады.',
          )}</small>
          {onOpenLesson && <button type="button" data-testid="reading-back-lesson" onClick={lesson}>
            {t('К уроку по пересказу', 'Мазмұндау сабағына')}</button>}
          {isNovel && <button type="button" data-testid="reading-scene" disabled={busy} onClick={() => {
            const lesson = classics.find(it => it.excerpt)
            if (draft.trim() !== (progress.notes[index] ?? '')) writeProgress(preserveDraft())
            if (lesson) void open(lesson)
          }}>{t('К языковым заданиям по сцене', 'Үзінді бойынша тіл тапсырмалары')}</button>}
        </aside>}
      </div>
    </div>}
  </section>
}
