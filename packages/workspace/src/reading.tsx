import { useEffect, useLayoutEffect, useId, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { loadWarAndPeace } from './reading-classic'
import { classics, featured, sources } from './readingBooks'
import {PublicationDetails,PublicationLabel} from './reading-publication-view'
import { browserReadingStorage } from './readingStorage'
import { readReadingReceipt,writeReadingReceipt } from './reading-receipt'
import { ProjectTransfer } from './project-transfer'
import {readingEdition} from './reading-edition'
import {matchesReadingPublication} from './reading-publication'
import {ReadingFlow} from './reading-flow'
import {readingShelfItems} from './reading-catalog'
import {ReadingChapterFinder,ReadingFolio} from './reading-editorial'
import {
  assess, bookKey, emptyProgress, emptyShelf, explain, local, makeBook, maxBookBytes,
  position, readShelf, shelfKey, taskNames, taskPrompt, tasks, toc, trackNames, tracks, unpack, readingImportMetadata,
  readingLeading, readingMeasures, findPassages, readingLines, mergeReadingShelf, readingProgressBackup, hasReadingMarks,
} from './readingCore'
import type {
  Book, BookInfo, BookPackage, Feedback, Progress, ReadingImportMetadata, ReadingLocale, ReadingStorage, Shelf, Task, Track, TextHit,
} from './readingCore'
import './reading.css'

export type ReadingLabProps = {
  locale: ReadingLocale
  storage?: ReadingStorage
  initialBook?: 'tolstoy' | 'recent'
  onOpenLesson?: (id: 'reading-evidence') => void
  onDirty?: ((value: boolean) => void) | undefined
  onGuideContext?: (value: {
    selected?: string; goal?: string; issue?: string; taskId?: string; tools?: readonly string[]
    assessed?: boolean; excerpt?: string
  }) => void
}
type StringPair = (ru: string, kk: string) => string
const lang = (locale: ReadingLocale): StringPair => (ru, kk) => locale === 'kk' ? kk : ru
type Panel = 'none' | 'notes' | 'practice' | 'words' | 'marks' | 'settings' | 'source' | 'search' | 'contents'
type ReadingStatus = 'ready' | 'saving' | 'saved' | 'warning' | 'conflict'
type ReadingPlace={item:HTMLElement;offset:number;ratio:boolean;flow:HTMLElement|null}
type EditionGate={info:BookInfo;book:Book;edition:string;previous:Progress;reason:'legacy'|'changed'|'coordinates';pack?:BookPackage}

const importFailures = {
  large: ['Книга превышает предел формата: 4 МиБ на HTML, 12 МиБ на файл и выбранный распакованный текст EPUB.', 'Кітап пішім шегінен асты: HTML үшін 4 МиБ, файл мен EPUB-тан алынатын мәтін үшін 12 МиБ.'],
  format: ['Нужен пакет bagyt.reading/1 с названием, языком и главами.', 'Атауы, тілі және тараулары бар bagyt.reading/1 бумасы қажет.'],
  encoding: ['Нужен текст UTF-8, а не двоичный файл. Проверь кодировку.', 'UTF-8 мәтіні қажет. Файлдың кодталуын тексер.'],
  blank: ['В файле или главе нет текста.', 'Файлда не тарауда мәтін жоқ.'],
  extension: ['Поддерживаются TXT, MD, JSON, HTML и текстовый EPUB.', 'TXT, MD, JSON, HTML және мәтіндік EPUB пішімдері қолданылады.'],
  'pdf-format':['PDF не импортируется: текст и разметка могут потеряться. Открой PDF отдельно или добавь правомерную версию HTML или EPUB.',
    'PDF жүктелмейді: мәтін мен бет пішімі жоғалуы мүмкін. PDF-ті бөлек аш немесе заңды HTML не EPUB нұсқасын қос.'],
  'epub-archive':['Архив EPUB повреждён или имеет неподдерживаемую структуру. Ничего не добавлено.',
    'EPUB мұрағаты бүлінген немесе құрылымы қолдау таппайды. Ештеңе қосылмады.'],
  'epub-structure':['Не удалось подтвердить структуру EPUB и порядок его глав. Ничего не добавлено.',
    'EPUB құрылымы мен тарау реті расталмады. Ештеңе қосылмады.'],
  'epub-layout':['Фиксированная разметка или нетекстовая глава не поддерживается. Нужен EPUB с обычным изменяемым текстом.',
    'Бекітілген бет пішімі немесе мәтінсіз тарау қолдау таппайды. Еркін беттелетін мәтіндік EPUB қажет.'],
  'epub-protected':['EPUB содержит защищённые ресурсы. Защита не снимается; нужен доступный файл без неё.',
    'EPUB ішінде қорғалған файлдар бар. Қорғаныс алынбайды; қорғалмаған файл қажет.'],
  'epub-missing-text':['В EPUB отсутствует необходимая глава или служебный текст. Неполная книга не сохранена.',
    'EPUB ішінде қажет тарау немесе қызметтік мәтін жоқ. Толық емес кітап сақталмады.'],
  'epub-compression':['Способ сжатия EPUB не поддерживается. Ничего не добавлено.',
    'EPUB-ты сығу тәсілі қолдау таппайды. Ештеңе қосылмады.'],
  'epub-runtime':['Это приложение не может распаковать данный EPUB. Используй поддерживаемый браузер или локальный HTML.',
    'Бұл қолданба осы EPUB файлын аша алмайды. Қолдау көрсетілетін браузерді не жергілікті HTML файлын пайдалан.'],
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

export function ReadingLab({ locale, storage = browserReadingStorage, onGuideContext, initialBook, onOpenLesson, onDirty }: ReadingLabProps) {
  const t = lang(locale)
  const [shelf, setShelf] = useState<Shelf>(emptyShelf)
  const shelfNow = useRef(shelf)
  const adapter = useRef(storage)
  const [ready, setReady] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const [missingSource,setMissingSource]=useState<{copy:Shelf;reason:'missing'|'unreadable'}|null>(null)
  const [restoring,setRestoring]=useState(false)
  const [receiptFailed,setReceiptFailed]=useState(false)
  const [busy, setBusy] = useState(false)
  const [editionGate,setEditionGate]=useState<EditionGate|null>(null);
  const gateFocus=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{if(editionGate)gateFocus.current?.focus();},[editionGate]);
  const [backupOpening,setBackupOpening]=useState(false)
  const [backup,setBackup]=useState<string|null>(null)
  const backupTrigger=useRef<HTMLButtonElement|null>(null)
  const returnFromBackup=useRef(false)
  useLayoutEffect(()=>{
    if(backup!==null||!returnFromBackup.current)return
    returnFromBackup.current=false
    if(backupTrigger.current?.isConnected)backupTrigger.current.focus({preventScroll:true})
  },[backup])
  const [notice, setNotice] = useState('')
  const [status, setStatus] = useState<ReadingStatus>('ready')
  const writes = useRef(Promise.resolve(true))
  const accepted = useRef(shelf)
  const lastVerified = useRef<Shelf|null>(null)
  const pendingNote = useRef(false)
  const lastWrite = useRef(0)
  const [book, setBook] = useState<Book | null>(null)
  const [flowJump,setFlowJump]=useState(0)
  const continuous=shelf.readerView==='continuous'
  const loadedNovel = useRef<Book | null>(null)
  const [filter, setFilter] = useState<Track | 'all'>('all')
  const [shelfQuery,setShelfQuery]=useState('')
  const shelfSearch=useRef<HTMLInputElement>(null)
  const shelfImport=useRef<HTMLInputElement>(null)
  const chapterSearch=useRef<HTMLInputElement>(null)
  const catalogueId=useId()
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
  const [leaving, setLeaving] = useState(false)
  const exitPending = useRef(false)
  const [noteStatus, setNoteStatus] = useState(false)
  const article = useRef<HTMLElement>(null)
  const libraryTitle = useRef<HTMLHeadingElement>(null)
  const [expanded, setExpanded] = useState(false)
  const dock = useRef<HTMLElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<HTMLButtonElement | null>(null)
  const pane = useRef<HTMLElement>(null)
  const toolsId = useId()
  const anchor = useRef<ReadingPlace|null>(null)
  const closingPlace=useRef<ReadingPlace|null>(null)
  // Reflow when type size or the inspector changes must not send the reader
  // back to the top of a long page. Retain the first visible paragraph.
  function keepPlace() {
    if (panel !== 'none') return
    const flow=excerptRoot.current?.closest<HTMLElement>('.bgr-flow')??null
    const edge=flow?.getBoundingClientRect().top??dock.current?.getBoundingClientRect().bottom??0
    const item = Array.from(excerptRoot.current?.querySelectorAll('p') ?? [])
      .find(p => p.getBoundingClientRect().bottom > edge)
    if (!item) return
    const bounds = item.getBoundingClientRect()
    const delta = bounds.top - edge
    anchor.current={item,offset:delta<0?delta/Math.max(1,bounds.height):delta,ratio:delta<0,flow}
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
  const marked = progress.bookmarks.includes(index)
  const scene = book?.id === 'tolstoy-scene'
  const isNovel = book?.id === 'tolstoy'
  const tolstoyBook = scene || isNovel
  const definition = explain(word, locale)
  const mode = panel === 'practice' ? task : panel==='contents' ? 'none' : panel
  const isRetry = feedback?.kind === 'retry'
  const openBookId = book?.id ?? ''
  const dirty = !!book && (draft.trim() !== (progress.notes[index] ?? '') || pendingNote.current || status === 'conflict' || status === 'warning')
  useEffect(() => onDirty?.(dirty), [dirty, onDirty])

  useEffect(() => {
    let disposed = false
    const hydrate = async () => {
      try {
        const record = await adapter.current.get(shelfKey)
        const receipt=record===null?readReadingReceipt():null
        const restored = receipt??readShelf(record)
        if (!disposed) {
          shelfNow.current = restored; accepted.current = restored; lastVerified.current = record===null?receipt:restored
          if(receipt){setMissingSource({copy:receipt,reason:'missing'});setReadOnly(true);}
          else if(record!==null)setReceiptFailed(!writeReadingReceipt(restored))
          setShelf(restored)
        }
      } catch {
        if (!disposed) {
          setReadOnly(true)
          const receipt=readReadingReceipt()
          if(receipt){
            shelfNow.current=receipt;accepted.current=receipt;lastVerified.current=receipt
            setShelf(receipt);setMissingSource({copy:receipt,reason:'unreadable'})
          }
        }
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
    if (openBookId&&!continuous&&panel!=='settings') {
      article.current?.focus({ preventScroll: true })
      const target = article.current?.querySelector('mark')
      if (target) target.scrollIntoView({ block: 'center' })
      else article.current?.scrollIntoView?.({ block: 'start' })
    }
  }, [index, openBookId, activeHit,continuous])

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
    const target = panel === 'search' ? searchInput.current : panel==='contents' ? chapterSearch.current : side
    target?.focus({ preventScroll: true })
    const bounds = side.getBoundingClientRect()
    const bottom = dock.current?.getBoundingClientRect().bottom ?? 0
    if (bounds.top < bottom - 1 || bounds.top > window.innerHeight * .6) {
      side.scrollIntoView({ block: 'start' })
    }
  }, [panel])

  useLayoutEffect(()=>{
    const place=closingPlace.current
    closingPlace.current=null
    if(panel!=='none'||!place?.item.isConnected)return
    // Restore reflow at the close commit, before the next navigation can
    // change the page. A deferred frame could otherwise undo a newer jump.
    const {top,height}=place.item.getBoundingClientRect()
    const edge=place.flow?.getBoundingClientRect().top??dock.current?.getBoundingClientRect().bottom??0
    const offset=place.ratio?place.offset*height:place.offset
    if(place.flow)place.flow.scrollTop+=top-edge-offset
    else window.scrollBy(0,top-edge-offset)
  },[panel])

  function closePanel() {
    closingPlace.current=anchor.current
    anchor.current=null
    setPanel('none')
    const origin = returnTo.current
    if (origin?.isConnected) origin.focus({ preventScroll: true })
    else article.current?.focus({ preventScroll: true })
  }

  // Serialize local intent and merge it atomically with the latest stored shelf.
  // Keep the last committed local baseline on failure so retries cannot drop
  // edits made while the earlier write was pending.
  function remember(next: Shelf) {
    if (book) {
      const before = shelfNow.current.progress[book.id]?.notes ?? {}
      const after = next.progress[book.id]?.notes ?? {}
      if (Object.keys({...before,...after}).some(key => before[+key] !== after[+key])) pendingNote.current = true
    }
    shelfNow.current = next
    setShelf(next)
    if (readOnly) return Promise.resolve(false)
    const seq = ++lastWrite.current
    setStatus('saving')
    writes.current = writes.current.then(async () => {
      try {
        const store = adapter.current
        let committed:Shelf|null=null
        const transform = (raw: string | null) => {
          committed=mergeReadingShelf(accepted.current, next, readShelf(raw))
          return JSON.stringify(committed)
        }
        if (store.update) await store.update(shelfKey, transform, {durability:'strict'})
        else await store.set(shelfKey, transform(await store.get(shelfKey)))
        if(committed!==null){
          lastVerified.current=committed
          setReceiptFailed(!writeReadingReceipt(committed))
        }
        accepted.current = next
        if (lastWrite.current === seq) { pendingNote.current = false; setStatus('saved') }
        return true
      } catch (error) {
        if (lastWrite.current === seq) setStatus(error instanceof Error && ['reading-note-conflict','reading-edition-conflict'].includes(error.message) ? 'conflict' : 'warning')
        return false
      }
    })
    return writes.current
  }
  function writeProgress(next: Progress) {
    if (!book) return Promise.resolve(false)
    const s = shelfNow.current
    return remember({ ...s, recent: book.id, progress: { ...s.progress, [book.id]: next } })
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
    closingPlace.current=null
    const nextIndex = position(book, next)
    if(continuous)setFlowJump(n=>n+1)
    const updated = preserveDraft()
    writeProgress({ ...updated, index: nextIndex })
    setActiveHit(hit ?? (activeHit?.continuation && nextIndex === activeHit.index + 1 ? activeHit : null))
    resetPage(updated.notes[nextIndex] ?? '')
  }
  function followScroll(i:number){
    if(!continuous||!book||i===index||panel!=='none'||dirty||leaving||window.getSelection()?.isCollapsed===false)return
    const nextIndex=position(book,i),s=shelfNow.current,known=s.progress[book.id]
    if(!known||!known.edition)return
    // Moving the viewport changes only reading position, never the selected
    // note text or its page anchor. An open/dirty note keeps its own anchor.
    void writeProgress({...known,index:nextIndex})
    setDraft(known.notes[nextIndex]??'');setSelection('');setActiveHit(null)
  }
  function preserveDraft(): Progress {
    const notes = { ...progress.notes }
    if (draft.trim()) notes[index] = draft.trim()
    else delete notes[index]
    return { ...progress, notes }
  }
  // Prevent an edit from arriving after the saved snapshot was taken but
  // before the reader is unmounted. Do not discard anything on failed commit.
  async function navigateFromReader(action: () => void) {
    if (exitPending.current) return
    exitPending.current = true
    setLeaving(true)
    try {
      if (dirty && !readOnly && !await writeProgress(preserveDraft())) {
        requestAnimationFrame(() => pane.current?.querySelector('textarea')?.focus())
        return
      }
      if (!readOnly) onDirty?.(false)
      action()
    } finally {
      exitPending.current = false
      setLeaving(false)
    }
  }
  async function exportReading(trigger:HTMLButtonElement) {
    if(backupOpening||exitPending.current)return
    backupTrigger.current=trigger
    const working=shelfNow.current
    const typed=book&&page&&dirty?{bookId:book.id,title:book.title,index,heading:page.heading,text:draft}:null
    setBackupOpening(true)
    try {
      // Get the committed value from the origin's storage, not the optimistic
      // shelf: a failed write must not appear in the archive as confirmed.
      let saved:Shelf|null=null,source:'storage'|'last-verified'|'unreadable'='unreadable'
      try {
        if(status==='warning'||missingSource){
          // Do not reopen a failing database just to make a local copy. The
          // last confirmed buffer is already available without touching disk.
          saved=lastVerified.current
          if(saved)source='last-verified'
        }else{
          const raw=await adapter.current.get(shelfKey)
          if(raw!==null){saved=readShelf(raw);source='storage'}
        }
      }catch{
        // A storage fault may block reads too. A previously successful
        // read/commit is reliable evidence, but it may no longer be the head.
        saved=lastVerified.current
        if(saved)source='last-verified'
      }
      setBackup(JSON.stringify(readingProgressBackup(saved,working,typed,source),null,2))
    }finally{setBackupOpening(false)}
  }
  async function restoreReceipt() {
    const store=adapter.current
    if(!missingSource||!store.update||dirty||restoring)return
    setRestoring(true)
    try{
      const original=missingSource.copy
      const openEdition=book?shelfNow.current.progress[book.id]?.edition:undefined
      await store.update(shelfKey,previous=>{
        if(previous!==null)throw new Error('Reading source is no longer empty')
        return JSON.stringify(original)
      },{durability:'strict'})
      lastVerified.current=original;accepted.current=original;shelfNow.current=original
      setReceiptFailed(!writeReadingReceipt(original))
      setShelf(original);setMissingSource(null);setReadOnly(false);setStatus('saved')
      if(book){
        const restored=original.progress[book.id]
        if(!restored||!openEdition||blockedEdition(book,openEdition,restored)){
          setBook(null);clearSearch();resetPage('')
          setNotice(t('Копия восстановлена. Открой книгу снова, чтобы проверить соответствие отметок изданию.',
            'Көшірме қалпына келді. Белгілердің басылымға сәйкестігін тексеру үшін кітапты қайта аш.'))
          return
        }
        resetPage(restored.notes[position(book,restored.index)]??'')
      }
      setNotice('')
    }catch{
      setNotice(t('Не удалось восстановить копию. Текущая запись не заменена. Можно скачать резервные данные.',
        'Көшірме қалпына келмеді. Ағымдағы жазба ауыстырылған жоқ. Сақтық көшірмені алуға болады.'))
    }finally{setRestoring(false)}
  }
  const backupButton=(label:string)=><button type="button" data-testid="reading-copy-progress"
    disabled={backupOpening||leaving} aria-haspopup="dialog" onClick={e=>void exportReading(e.currentTarget)}>{label}</button>
  function leave() {
    void navigateFromReader(() => {
      setBook(null)
      clearSearch()
      setNotice('')
      resetPage('')
      requestAnimationFrame(() => libraryTitle.current?.focus())
    })
  }
  async function start(target:Book,edition:string,extra?:BookInfo,confirm=false) {
    const s=shelfNow.current,last=s.progress[target.id]??emptyProgress()
    const current=position(target,last.index)
    const imports=extra?[extra,...s.imports]:s.imports
    const next={...s,recent:target.id,imports,progress:{...s.progress,[target.id]:{...last,index:current,edition}}}
    const writing=remember(next)
    // An explicit bind is not authoritative until its guarded write completes.
    if(confirm&&!await writing){
      if(shelfNow.current===next){shelfNow.current=s;setShelf(s)}
      return false
    }
    setEditionGate(null);setBook(target);clearSearch();resetPage(last.notes[current]??'');setNotice('')
    return true
  }
  async function sourceBook(info:BookInfo):Promise<{book:Book;pack?:BookPackage}>{
    const instant=classics.find(item=>item.id===info.id)
    if(instant)return {book:instant}
    if(info.id==='tolstoy'){
      if(!loadedNovel.current){
        const full=await loadWarAndPeace()
        if(full.chapters.length!==360)throw new Error('edition')
        loadedNovel.current=makeBook(full,featured.id,'parasat')
      }
      return {book:loadedNovel.current}
    }
    const raw=await adapter.current.get(bookKey(info.id))
    if(!raw)throw new Error('missing')
    const pack=unpack(JSON.parse(raw))
    return {book:{...makeBook(pack,info.id,info.track),...readingImportMetadata(info)},pack}
  }
  async function checkedEdition(book:Book){
    const edition=await readingEdition(book)
    if(!matchesReadingPublication(book,edition))throw new Error('publication-unverified')
    return edition
  }
  function editionError(info:BookInfo,error:unknown){
    const code=error instanceof Error?error.message:''
    setNotice(code==='publication-unverified'
      ?t('Встроенный текст не совпал с заявленным изданием. Он не открыт, прежние отметки сохранены. Сверенный источник указан в каталоге.',
        'Кірістірілген мәтін көрсетілген басылымға сәйкес келмеді. Мәтін ашылмады, бұрынғы белгілер сақталды. Тексерілген дереккөз каталогта көрсетілген.')
      :code==='edition-unavailable'
      ?t('Не удалось сверить редакцию на этом устройстве. Прежние отметки не тронуты.','Бұл құрылғыда басылымды салыстыра алмадық. Бұрынғы белгілер өзгерген жоқ.')
      :code==='missing'
      ?t('Именно это издание не найдено. Другая копия не подставлена, отметки сохранены.','Дәл осы басылым табылмады. Басқа көшірме қойылған жоқ, белгілер сақталды.')
      :info.id==='tolstoy'
      ?t('Не удалось открыть встроенные тома. Попробуй обновить браузер, открыть учебную сцену ниже или импортировать свой файл.',
        'Кірістірілген томдар ашылмады. Браузерді жаңарт, төмендегі оқу үзіндісін аш немесе өз файлыңды жүкте.')
      :t('Не удалось прочитать сохранённую книгу. Исходные данные не изменены.','Сақталған кітап ашылмады. Бастапқы деректер өзгерген жоқ.'))
  }
  function blockedEdition(book:Book,edition:string,old:Progress|undefined):EditionGate['reason']|null{
    if(old?.edition&&old.edition!==edition)return 'changed'
    if(old&&(old.index>=book.pages.length||old.bookmarks.some(i=>i>=book.pages.length)||
      Object.keys(old.notes).some(i=>Number(i)>=book.pages.length)))return 'coordinates'
    return old&&!old.edition&&hasReadingMarks(old)?'legacy':null
  }
  async function open(info:BookInfo) {
    if(busy)return
    setBusy(true);setNotice('');setEditionGate(null)
    try{
      const source=await sourceBook(info),edition=await checkedEdition(source.book),previous=shelfNow.current.progress[info.id];
      const reason=blockedEdition(source.book,edition,previous);
      if(reason&&previous){setEditionGate({info,...source,edition,previous,reason});return}
      await start(source.book,edition)
    }catch(error){editionError(info,error)}
    finally{setBusy(false)}
  }
  async function importEdition(pack:BookPackage,track:Track,metadata:ReadingImportMetadata={}) {
    const id='local-'+(globalThis.crypto?.randomUUID?.()??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)))
    const imported={...makeBook(pack,id,track),...readingImportMetadata(metadata)},edition=await readingEdition(imported)
    const {title,author,language}=imported
    // Store the body once; a replacement always has a separate identity.
    await adapter.current.set(bookKey(id),JSON.stringify(pack))
    await start(imported,edition,{id,title,author,track,language,...readingImportMetadata(metadata)})
    setShelfQuery('')
  }
  async function decideEdition(copy:boolean){
    const expected=editionGate
    if(!expected||busy||readOnly||!copy&&expected.reason!=='legacy'||copy&&!expected.pack)return
    setBusy(true);setNotice('')
    try{
      const latest=await sourceBook(expected.info),edition=await checkedEdition(latest.book),previous=shelfNow.current.progress[expected.info.id];
      if(expected.edition!==edition||JSON.stringify(previous)!==JSON.stringify(expected.previous)){
        if(previous)setEditionGate({info:expected.info,...latest,edition,previous,
          reason:edition!==expected.edition?'changed':blockedEdition(latest.book,edition,previous)??'changed'})
        else setEditionGate(null)
        setNotice(t('Текст или отметки изменились после проверки. Сверь редакцию ещё раз.','Тексеруден кейін мәтін не белгілер өзгерді. Басылымды қайта салыстыр.'))
        return
      }
      if(copy&&latest.pack)await importEdition(latest.pack,expected.info.track,expected.info)
      else if(!copy&&blockedEdition(latest.book,edition,previous)==='legacy')await start(latest.book,edition,undefined,true)
    }catch(error){editionError(expected.info,error)}
    finally{setBusy(false)}
  }
  async function importFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.currentTarget.files?.[0]
    event.currentTarget.value=''
    if(!file||busy||readOnly)return
    setBusy(true);setNotice('')
    try{
      if(file.size>maxBookBytes)throw new Error('large')
      const {importReadingText}=await import('./reading-import')
      const {pack,metadata}=await importReadingText(file.name,new Uint8Array(await file.arrayBuffer()),language)
      await importEdition(pack,filter==='all'?'personal':filter,metadata)
    }catch(err){
      const key=err instanceof Error?err.message:''
      setNotice(!Object.hasOwn(importFailures,key)
        ?key==='edition-unavailable'?t('Проверка редакции недоступна. Новый файл не добавлен.','Басылымды тексеру қолжетімсіз. Жаңа файл қосылған жоқ.')
         :t('Не удалось сохранить книгу. Проверь доступ к хранилищу и свободное место.',
          'Кітап сақталмады. Жадқа қолжетімділікті және бос орынды тексер.')
        :local(importFailures[key as keyof typeof importFailures],locale))
    }finally{setBusy(false)}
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
    void navigateFromReader(() => onOpenLesson?.('reading-evidence'))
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
      {icon === 'type' ? <svg className="bgr-aa" aria-hidden="true" focusable="false" viewBox="0 0 22 22"
          width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 17 6 5l4 12M3.4 13h5.2m11.4 4v-4.8C20 10 18.7 9 16.8 9c-1.4 0-2.8.6-3.6 1.4M20 13c-4-.5-7 .5-7 2.2 0 1.4 1.2 2.2 2.6 2.2 1.7 0 3.1-.8 4.4-2.2"/>
        </svg> : icon === 'search' ?
        <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/>
        </svg> : title}
    </button>
  }
  if (!ready) return <section className="bgr" role="status">{t('Открываем библиотеку…', 'Кітапхана ашылып жатыр…')}</section>

  function showPage(pageIndex:number){
    if(!book)return null
    const item=book.pages[pageIndex];if(!item)return null
    const here=pageIndex===index
    const lines=readingLines(item.text,pageIndex,activeHit)
    return <article className="bgr-page" ref={here?article:undefined}
     tabIndex={here?0:undefined} data-testid={here?'reading-text':undefined} lang={book.language}
     onMouseUp={here?capture:undefined} onKeyUp={here?capture:undefined} onTouchEnd={here?capture:undefined}
     onKeyDown={here&&!continuous?e=>{
      if(e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||!window.getSelection()?.isCollapsed)return
      if(e.key==='ArrowRight'&&index<book.pages.length-1){e.preventDefault();goTo(index+1)}
      if(e.key==='ArrowLeft'&&index>0){e.preventDefault();goTo(index-1)}
     }:undefined} style={{fontSize:shelf.fontSize,lineHeight:shelf.lineHeight}}>
     <h3 className={continuous?'bgr-flow-heading':'bgr-folio-heading'}>{continuous?<>{item.heading}<small>{pageIndex+1}</small></>:item.heading}</h3>
     <div ref={here?excerptRoot:undefined} className="bgr-prose" style={{maxWidth:shelf.measure+'ch'}}>
      {lines.map((line,i)=><p key={i}>{line.before}{line.match&&<mark>{line.match}</mark>}{line.after}</p>)}
     </div>
    </article>
  }

  const allBooks: BookInfo[] = [featured, ...classics.filter(item => !item.excerpt), ...shelf.imports]
  const visibleBooks=readingShelfItems(allBooks,filter,shelfQuery,locale,shelf.recent)
  const savedNotePages = Object.keys(progress.notes).map(Number)
  const locationMarks = [...new Set([...progress.bookmarks, ...savedNotePages])].sort((a, b) => a - b)
  const excerpt = selection || page?.text || ''
  return <section className="bgr" data-testid="reading-root" lang={locale} data-paper={shelf.paper} data-reading-typeface={shelf.typeface??'serif'} data-reading-save={status}
    onKeyDown={e => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey ||
        (e.target instanceof Element && e.target.closest('dialog[open]'))) return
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
    {backup!==null&&<ProjectTransfer lang={locale} document={backup} decode={raw=>raw} onImport={()=>{}}
      fileName="bagyt-reading-progress.json" close={()=>{
        returnFromBackup.current=true;setBackup(null)
      }} exportLabels={{
       title:t('Копия закладок и заметок','Бетбелгілер мен жазбалар көшірмесі'),
       description:t('Копия содержит место чтения, закладки и заметки без текста книг. Черновик показан отдельно. Если хранилище не прочиталось, последняя подтверждённая версия помечена в копии.',
        'Көшірмеде кітап мәтінінсіз оқу орны, бетбелгілер мен жазбалар бар. Нобай бөлек көрсетіледі. Сақтау орны оқылмаса, соңғы расталған нұсқа көшірмеде белгіленеді.'),
       field:t('Данные чтения JSON','JSON оқу деректері'),
      }}/>}
    {missingSource&&<div className="bgr-warning" role="alert" data-reading-receipt>
      <p>{missingSource.reason==='missing'?t('Основная запись не найдена.','Негізгі жазба табылмады.'):
       t('Основная запись не открылась.','Негізгі жазба ашылмады.')} {t(
        'Показана последняя подтверждённая локальная копия. Восстановление возможно, только если место основной записи пусто.',
        'Соңғы расталған жергілікті көшірме көрсетілді. Негізгі жазбаның орны бос болса ғана қалпына келеді.')}</p>
      <div className="bgr-row">
       <button type="button" data-reading-restore-receipt disabled={dirty||restoring||!adapter.current.update}
        onClick={()=>void restoreReceipt()}>{t('Восстановить копию','Көшірмені қалпына келтіру')}</button>
       {backupButton(t('Скачать копию записей','Жазбалар көшірмесін алу'))}
      </div>
      {dirty&&<p>{t('Сначала забери копию нового черновика. Он не входит в подтверждённую версию.',
       'Әуелі жаңа нобайдың көшірмесін ал. Ол расталған нұсқаға кірмейді.')}</p>}
    </div>}
    {readOnly&&!missingSource&&<div className="bgr-warning" role="alert"><p>{t(
      'Прежние данные не открылись. Они не заменены. Перед выходом можно забрать копию новых записей.',
      'Бұрынғы деректер ашылмады және ауыстырылған жоқ. Шықпас бұрын жаңа жазбалардың көшірмесін алуға болады.',
    )}</p>{backupButton(t('Скачать копию записей','Жазбалар көшірмесін алу'))}</div>}
    {receiptFailed&&!readOnly&&status==='saved'&&<div className="bgr-warning" role="status"><p>{t(
      'Основная запись сохранена. Малая резервная копия не обновилась.',
      'Негізгі жазба сақталды. Шағын сақтық көшірме жаңартылмады.',
    )}</p>{backupButton(t('Скачать копию записей','Жазбалар көшірмесін алу'))}</div>}
    {status === 'conflict' && <div className="bgr-warning" role="alert"><p>{t(
      'Заметки или их привязка уже изменились в другой вкладке. Подтверждённые данные не перезаписаны. Забери свою копию, прежде чем уйти.',
      'Жазбалар не олардың басылыммен байланысы басқа қойындыда өзгерген. Расталған деректер ауыстырылған жоқ. Шықпас бұрын өз көшірмеңді ал.',
    )}</p>{backupButton(t('Скачать обе версии','Екі нұсқасын алу'))}</div>}
    {status === 'warning' && <div className="bgr-warning" role="alert">
      <p>{t('Изменения пока не сохранены на устройстве.', 'Өзгерістер құрылғыда әзірге сақталмады.')}</p>
      <div className="bgr-row"><button type="button" data-reading-retry onClick={() => remember(shelfNow.current)}>{t('Повторить', 'Қайталау')}</button>
       {backupButton(t('Скачать копию записей','Жазбалар көшірмесін алу'))}</div>
    </div>}
    {notice && <p className="bgr-warning" role="alert" data-testid="reading-notice">{notice}</p>}
    {editionGate&&<section className="bgr-warning bgr-edition-gate" tabIndex={-1} ref={gateFocus} aria-labelledby="reading-edition-title" data-reading-edition-gate={editionGate.reason}>
      <h2 id="reading-edition-title">{t('Отметки и редакция','Белгілер мен басылым')}</h2>
      <p><bdi>{editionGate.book.title}</bdi> · {t('Страница прежнего чтения','Бұрын оқылған бет')} {editionGate.previous.index+1}</p>
      <p>{editionGate.reason==='legacy'
       ?t('Ранние отметки не содержат номера редакции. Сверь заголовок и начало страницы, прежде чем связать их с этим текстом.',
        'Бұрынғы белгілерде басылым нұсқасы жоқ. Оларды осы мәтінмен байланыстырмас бұрын бет тақырыбы мен басын салыстыр.')
       :editionGate.reason==='coordinates'
       ?t('Часть прежних страниц не найдена в этом экземпляре. Не переносим отметки на соседние страницы.',
        'Бұрынғы беттердің бір бөлігі осы көшірмеден табылмады. Белгілер көрші бетке көшірілмейді.')
       :t('Текст или его разбивка на страницы отличаются. Прежние закладки, место чтения и записи не перенесены.',
        'Мәтін не оның беттелуі өзгеше. Бұрынғы бетбелгілер, оқу орны мен жазбалар көшірілген жоқ.')}</p>
      {editionGate.reason==='legacy'&&editionGate.book.pages[editionGate.previous.index]&&
       <details><summary>{t('Начало страницы в открываемой редакции','Ашылатын басылымдағы беттің басы')}</summary>
        <p>{editionGate.book.pages[editionGate.previous.index]?.heading}</p>
        <p>{editionGate.book.pages[editionGate.previous.index]?.text.slice(0,160)}</p>
       </details>}
      <div className="bgr-row">
       {editionGate.reason==='legacy'&&<button type="button" data-reading-confirm-edition disabled={busy||readOnly}
        onClick={()=>void decideEdition(false)}>{t('Это то же издание: связать отметки','Бұл сол басылым: белгілерді байланыстыру')}</button>}
       {editionGate.pack&&<button type="button" data-reading-new-edition-copy disabled={busy||readOnly}
        onClick={()=>void decideEdition(true)}>{t('Открыть отдельным экземпляром','Бөлек көшірме ретінде ашу')}</button>}
       {backupButton(t('Скачать прежние отметки','Бұрынғы белгілерді алу'))}
       <button type="button" data-reading-cancel-edition disabled={busy} onClick={()=>{setEditionGate(null);libraryTitle.current?.focus({preventScroll:true});}}>{t('Не менять отметки','Белгілерді өзгертпеу')}</button>
      </div>
    </section>}

    {!book || !page ? <div className="bgr-library" aria-busy={busy}>
      <header className="bgr-library-hero">
        <div className="bgr-library-intro">
          <p className="bgr-library-kicker">{t('Читальный зал BAĞYT','BAĞYT оқу залы')}</p>
          <h1 ref={libraryTitle} tabIndex={-1}>{t('Библиотека', 'Кітапхана')}</h1>
          <p>{t('Вернись к знакомой главе, выбери другую книгу или открой свой текст.',
             'Таныс тарауға орал, басқа кітап таңда немесе өз мәтініңді аш.')}</p>
          <div className="bgr-library-links">
            <button type="button" data-testid="reading-focus-library-search" onClick={()=>shelfSearch.current?.focus()}>
             {t('Найти книгу','Кітап табу')}</button>
            <button type="button" data-testid="reading-focus-import" disabled={busy||readOnly} onClick={()=>shelfImport.current?.focus()}>
             {t('Добавить свою','Өз кітабыңды қосу')}</button>
          </div>
        </div>
        <div className="bgr-library-illustration"><ReadingFolio kind="shelf"/></div>
      </header>
      <div className="bgr-library-controls">
        <label>{t('По названию, автору или подборке','Атауы, авторы немесе топтамасы бойынша')}
          <input type="search" data-testid="reading-library-search" ref={shelfSearch} maxLength={120}
           value={shelfQuery} onChange={e=>setShelfQuery(e.currentTarget.value)}/>
        </label>
        <label>{t('Мои подборки', 'Менің топтамаларым')}
          <select value={filter} onChange={e => setFilter(e.target.value as Track | 'all')} data-testid="reading-filter">
            <option value="all">{t('Все книги', 'Барлық кітап')}</option>
            {tracks.map(key => <option key={key} value={key}>{local(trackNames[key], locale)}</option>)}
          </select>
        </label>
      </div>
      {busy && <p role="status">{t('Открываем книгу…', 'Кітап ашылып жатыр…')}</p>}
      <section className="bgr-library-catalogue" aria-labelledby={catalogueId}>
       <div className="bgr-library-count">
        <h2 id={catalogueId}>{t('Книги на полке','Сөредегі кітаптар')}</h2>
        <p role="status" data-testid="reading-library-count">{t('Показано','Көрсетілді')}: {visibleBooks.length} / {allBooks.length}</p>
       </div>
       <div className="bgr-library-grid">
      {visibleBooks.map((item,ordinal) => {
        const prev = shelf.progress[item.id]
        const resume = Boolean(prev && item.id === shelf.recent)
        const novel = item.id === 'tolstoy'
        const isImport = item.id.startsWith('local-')
        return <article key={item.id} className="bgr-entry" data-reading-book={item.id}
          data-reading-featured={ordinal===0||undefined} data-recent={item.id === shelf.recent} data-reading-recent={resume||undefined}>
          <div className="bgr-book-illustration" data-kind={isImport?'personal':novel?'classic':'letter'}>
            <ReadingFolio kind={isImport?'personal':novel?'classic':'letter'}/>
          </div>
          <div className="bgr-entry-copy">
            {resume&&<span className="bgr-continue-label">{t('Последнее чтение','Соңғы оқылған кітап')}</span>}
            <span className="bgr-label">
              {item.language.toUpperCase()} · <PublicationLabel book={item} locale={locale}/>
            </span>
            <h3 lang={item.language}>{item.title}</h3>
            {item.author && <p lang={item.language}>{item.author}</p>}
            {novel && <p>{local(trackNames.parasat,locale)} · {t('4 тома и эпилог · 360 глав', '4 том және эпилог · 360 тарау')}</p>}
            <details className="bgr-book-source" data-reading-book-source={item.id}>
              <summary>{t('Издание и права','Басылым мен құқықтар')}</summary>
              <PublicationDetails book={item} locale={locale}/>
            </details>
            {isImport&&shelf.imports.some(other=>other.id!==item.id&&other.title===item.title)&&
              <small data-reading-copy-id={item.id}>{t('Отдельная копия','Бөлек көшірме')} · {item.id.slice(-6)}</small>}
            {prev && <small>{t('Страница ', 'Бет ')}{prev.index + 1}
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
       </div>
       {!visibleBooks.length&&<div className="bgr-library-empty" data-reading-library-empty>
        <p>{shelfQuery.trim()?t('Не найдено ни одной книги. Попробуй часть названия или фамилию автора.',
           'Бір де бір кітап табылмады. Атаудың бөлігін не автордың тегін жазып көр.'):
          t('В этой подборке пока нет книг.','Бұл топтамада әзірге кітап жоқ.')}</p>
        <button type="button" data-testid="reading-reset-library" onClick={()=>{
         setShelfQuery('');setFilter('all');shelfSearch.current?.focus({preventScroll:true});
        }}>{t('Показать все книги','Барлық кітапты көрсету')}</button>
       </div>}
      </section>
      <fieldset className="bgr-import" disabled={busy || readOnly}>
        <legend>{t('Добавить книгу', 'Кітап қосу')}</legend>
        <div className="bgr-row">
          <label>{t('Язык, если в файле не указан', 'Файлда тіл көрсетілмесе')}
            <select value={language} onChange={e => setLanguage(e.target.value as ReadingLocale)}>
              <option value="ru">Русский</option><option value="kk">Қазақша</option>
            </select>
          </label>
          <label>{t('Файл на устройстве', 'Құрылғыдағы файл')}
            <input ref={shelfImport} type="file" accept=".txt,.md,.json,.html,.htm,.xhtml,.epub" data-testid="reading-import" onChange={e => void importFile(e)} />
          </label>
        </div>
        <small>{t('TXT, MD, JSON, HTML или текстовый EPUB без защиты. HTML/EPUB создают отдельную текстовую копию без исходной вёрстки, изображений, активного содержимого и сетевых загрузок. Оригинальный файл не меняется. Копия остаётся на устройстве.',
          'TXT, MD, JSON, HTML немесе қорғалмаған мәтіндік EPUB. HTML және EPUB бастапқы бет пішімін, суреттерді не белсенді мазмұнды қоспай, интернетке шықпай бөлек мәтін көшірмесін жасайды. Түпнұсқа файл өзгермейді. Көшірме құрылғыда қалады.')}</small>
        <details>
          <summary>{t('Формат книги', 'Кітап пішімі')}</summary>
          <p>{t('В тексте начинай строку с «Глава 1» или «# Заголовок». Для точного оглавления подойдёт JSON:',
            'Мәтіндегі жолды «1-тарау» не «# Тақырып» деп баста. Нақты мазмұн үшін JSON пішімін қолдан:')}</p>
          <code>{JSON.stringify({ format: 'bagyt.reading/1', title: t('Книга', 'Кітап'), language: locale,
            chapters: [{ title: t('Глава 1', '1-тарау'), text: t('Мой текст…', 'Менің мәтінім…') }] })}</code>
        </details>
      </fieldset>
      <div className="bgr-library-foot">
        {onOpenLesson && <button type="button" className="bgr-link" data-testid="reading-language-lesson"
          onClick={lesson}>{t('Русский язык · Чтение и пересказ', 'Орыс тілі · Оқу және мазмұндау')}</button>}
        {!readOnly&&!receiptFailed&&status!=='warning'&&status!=='conflict'&&
          backupButton(t('Копия заметок и закладок','Жазбалар мен бетбелгілер көшірмесі'))}
      </div>
      <Nation locale={locale} />
    </div> : <div className="bgr-reader" inert={leaving||undefined} aria-busy={leaving||undefined} data-reading-edition={progress.edition} data-reading-view={continuous?'continuous':'pages'}>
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
          <small><PublicationLabel book={book} locale={locale}/> · {index + 1}/{book.pages.length}</small>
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
          aria-label={t('Ещё: инструменты чтения', 'Тағы: оқу құралдары')} title={t('Инструменты чтения', 'Оқу құралдары')}
          aria-controls={toolsId} onClick={() => {
            if (!expanded) {
              if (panel !== 'none') setPanel('none')
              if ((dock.current?.getBoundingClientRect().top ?? 0) > window.innerHeight / 4) {
                dock.current?.scrollIntoView({ block: 'start' })
              }
            }
            setExpanded(!expanded)
          }}><span className="bgr-more-label">{t('Ещё', 'Тағы')}</span>
          <svg className="bgr-more-icon" aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 22 22" fill="currentColor">
            <circle cx="4" cy="11" r="1.8"/><circle cx="11" cy="11" r="1.8"/><circle cx="18" cy="11" r="1.8"/>
          </svg>
        </button>
        <div className="bgr-tools" id={toolsId} hidden={!expanded} role="group"
          aria-label={t('Инструменты чтения', 'Оқу құралдары')}>
          {panelButton('words', t('Словарь', 'Сөздік'))}
          {panelButton('notes', t('Заметка', 'Жазба'))}
          {panelButton('marks', t('Мои места', 'Белгілерім') + ' · ' + locationMarks.length)}
          {panelButton('contents', t('Найти главу','Тарауды табу'))}
          {panelButton('practice', t('Самопроверка', 'Өзіңді тексер'))}
          {panelButton('source', t('Об издании', 'Басылым туралы'))}
        </div>
      </header>
      {panel === 'settings' && <aside ref={pane} tabIndex={-1} aria-label={t('Вид', 'Көрініс')} className="bgr-panel bgr-options">
        <label>{t('Режим чтения','Оқу режимі')}
          <select data-testid="reading-view-mode" value={continuous?'continuous':'pages'}
            onChange={e=>remember({...shelfNow.current,readerView:e.target.value==='continuous'?'continuous':'pages'})}>
            <option value="pages">{t('По страницам','Бет бойынша')}</option>
            <option value="continuous">{t('Непрерывно','Үздіксіз')}</option>
          </select>
        </label>
        <label>{t('Шрифт','Қаріп түрі')}
          <select data-testid="reading-typeface" value={shelf.typeface??'serif'}
            onChange={e=>remember({...shelfNow.current,typeface:e.target.value==='sans'?'sans':'serif'})}>
            <option value="serif">{t('С засечками','Кертікті қаріп')}</option>
            <option value="sans">{t('Без засечек','Кертіксіз қаріп')}</option>
          </select>
        </label>
        <label>{t('Размер букв', 'Қаріп өлшемі')}
          <select data-testid="reading-size" value={shelf.fontSize} onChange={e => remember({ ...shelfNow.current, fontSize: Number(e.target.value) })}>
            {[16, 18, 20, 22, 24, 28, 32].map(px => <option key={px} value={px}>{px} px</option>)}
          </select>
        </label>
        <label>{t('Межстрочный интервал', 'Жол аралығы')}
          <select data-testid="reading-spacing" value={shelf.lineHeight}
            onChange={e => remember({ ...shelfNow.current, lineHeight: Number(e.target.value) })}>
            {readingLeading.map(n => <option key={n} value={n}>{n.toLocaleString(locale==='kk'?'kk-KZ':'ru-RU')} ×</option>)}
          </select>
        </label>
        <label>{t('Ширина строки', 'Жол ені')}
          <select data-testid="reading-width" value={shelf.measure}
            onChange={e => remember({ ...shelfNow.current, measure: Number(e.target.value) })}>
            {readingMeasures.map(n => <option key={n} value={n}>{n} {t('знаков', 'таңба')}</option>)}
          </select>
        </label>
        <label>{t('Страница', 'Бет түсі')}
          <select data-testid="reading-paper" value={shelf.paper} onChange={e => remember({ ...shelfNow.current, paper: e.target.value as Shelf['paper'] })}>
            <option value="natural">{t('Как в приложении', 'Қолданбадағыдай')}</option>
            <option value="warm">{t('Бумага', 'Қағаз')}</option>
            <option value="night">{t('Ночь', 'Түн')}</option>
          </select>
        </label>
        <button type="button" onClick={closePanel}>{t('Готово', 'Дайын')}</button>
      </aside>}
      {panel === 'source' && <aside ref={pane} tabIndex={-1} className="bgr-panel" aria-label={t('Об издании', 'Басылым туралы')} data-testid="reading-edition-details">
        <PublicationDetails book={book} locale={locale}/>
        <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
      </aside>}
      <div className={'bgr-layout' + (['marks', 'practice', 'words', 'notes', 'search', 'contents'].includes(panel) ? ' bgr-split' : '')}>
        <div className="bgr-center">
          {selection && <div className="bgr-row bgr-select" data-testid="reading-selection">
            <small>{t('Фрагмент', 'Үзінді')}: {selection.slice(0, 55)}{selection.length > 55 ? '…' : ''}</small>
            <button type="button" onClick={e => { keepPlace(); returnTo.current = e.currentTarget; setPanel('words') }}>{t('Объяснить', 'Түсіндіру')}</button>
            <button type="button" data-testid="reading-excerpt-practice" onClick={e => { keepPlace(); returnTo.current = e.currentTarget; setPanel('practice') }}>{t('Задание к отрывку', 'Үзіндіге тапсырма')}</button>
            <button type="button" data-testid="reading-clear-selection" onClick={clearSelection}>{t('Вся страница', 'Бүкіл бет')}</button>
          </div>}
          {continuous?<ReadingFlow key={book.id} total={book.pages.length} index={index} jump={flowJump}
           locked={panel!=='none'||dirty||leaving} locale={locale} renderPage={showPage} onVisible={followScroll} onNavigate={goTo}/>:showPage(index)}
          {continuous&&panel==='notes'&&<p className="bgr-caption" data-flow-note-anchor>
           {t('Пока редактор открыт, запись остаётся на странице', 'Өңдегіш ашық тұрғанда жазба осы бетте қалады:')} {index+1}.
          </p>}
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
            <span role="status">{status === 'saved' ? t('Прочитанное место сохранено. ', 'Оқу орны сақталды. ')
              : status === 'saving' ? t('Сохраняем место чтения… ', 'Оқу орны сақталып жатыр… ') : ''}</span>
            {t('Выдели слово или отрывок для словаря и заданий.', 'Сөздік пен тапсырмалар үшін сөзді не үзіндіні белгіле.')}
          </small>
        </div>

        {panel==='contents'&&<aside className="bgr-panel" ref={pane} tabIndex={-1} aria-labelledby={toolsId+'-contents'}>
          <div className="bgr-head"><h3 id={toolsId+'-contents'}>{t('Главы книги','Кітап тараулары')}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту','Мәтінге')}</button>
          </div>
          <ReadingChapterFinder key={book.id} locale={locale} entries={contents} page={index}
            input={chapterSearch} onChoose={next=>next===index?closePanel():goTo(next)}/>
        </aside>}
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

        {panel === 'notes' && <aside className="bgr-panel" ref={pane} tabIndex={-1} aria-labelledby="reading-note-heading">
          <div className="bgr-head"><h3 id="reading-note-heading">{t('Заметка к странице', 'Бетке жазба')} {index + 1}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          <p className="bgr-note-context" data-reading-note-context>
            <strong lang={book.language}>{book.title}</strong>
            <span lang={book.language} data-reading-note-chapter>{page.heading}</span>
          </p>
          {selection&&<blockquote lang={book.language}>{selection}</blockquote>}
          <label>{t('Какую деталь хочется запомнить?', 'Қай тұсты есте сақтағың келеді?')}
            <textarea rows={6} maxLength={4000} data-testid="reading-note" value={draft}
              onChange={e => { if (!exitPending.current) { setDraft(e.target.value); setNoteStatus(false) } }} />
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
          {!readOnly&&!missingSource&&status!=='warning'&&status!=='conflict'&&!receiptFailed&&
            backupButton(t('Копия всех заметок и закладок','Барлық жазба мен бетбелгінің көшірмесі'))}
        </aside>}
        {panel === 'marks' && <aside className="bgr-panel" ref={pane} tabIndex={-1}>
          <div className="bgr-head"><h3>{t('Закладки и заметки', 'Бетбелгілер мен жазбалар')}</h3>
            <button type="button" onClick={closePanel}>{t('К тексту', 'Мәтінге')}</button>
          </div>
          {!readOnly&&!receiptFailed&&status!=='warning'&&status!=='conflict'&&backupButton(t('Копия заметок и закладок','Жазбалар мен бетбелгілер көшірмесі'))}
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
            {(tolstoyBook ? ['пиесы', 'порывов', 'напротив', 'преисполнена', 'фрейлина', 'Eh bien', 'как заведённые часы']
              : book.language.split('-')[0] === 'kk' ? ['таспа', 'мөр', 'алушы'] : ['датчик', 'конвейер', 'адресат'])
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
