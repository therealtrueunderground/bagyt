import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Bars } from './bars'
import { SnowField, SnowGlobe, useWinter } from './winter'
import { isResearchGuide, researchGuideLink, researchGuideVersion } from './guide-research'
import { currentGuideTool, makeGuideRegistry } from './guide-capabilities'
import { registeredModules } from './workspace-modules'
import { careerLesson } from './learning-catalog.mjs'
import { knowledgeNode } from './knowledge-network'
import { answerFor, guideTitle, initialTurn, movesFor, nextTurn, recommend } from './guide-core'
import type { GuideAdapter, GuideContext, GuideIntent, GuideMove, GuideTurn } from './guide-core'
import { browserRecognition, dictate, dictationStatus, localVoice, prepareDictation } from './guide-voice'
import type { DictationSetup, GuideSpeechLanguage, SpeechFailure } from './guide-voice'
import './contest-guide.css'
import { GuideAiChat } from './guide-ai'
import type { GuideAiBridge } from './guide-ai-core'
import './guide-ai.css'
import { GuidePhone } from './guide-phone'

export interface ContestGuideProps extends GuideContext {
  hasShelf?: boolean
  adapter?: GuideAdapter | undefined
  onFollowLocalLink?: (()=>void) | undefined
  /** The floating shell keeps this component mounted while minimized. */
  active?: boolean | undefined
  /** Bagyt AI bridge (Desktop host or local Web launcher); absent on Mobile. */
  ai?: GuideAiBridge | undefined
  /** The whole screen of a phone, with a header of its own. */
  phone?: { titleId: string; short: boolean; large: boolean; onClose: () => void } | undefined
}

export interface FloatingGuideProps extends Omit<ContestGuideProps, 'active' | 'phone'> {
  /** On a phone and in a desktop document the launcher stands in the header: there it cannot cover the work. */
  surface?: 'web' | 'studio' | 'mobile' | 'document' | undefined
  /** Set --bagyt-guide-dock on the existing Studio layout, in pixels. */
  onDockChange?: ((width: number) => void) | undefined
}

const labels = {
  ru: {
    open: 'Открыть Bagyt AI', close: 'Свернуть Bagyt AI', excerpt: 'Выделено', lesson: 'Урок',
    project: 'Проект', resize: 'Ширина Bagyt AI',
    consent: 'Разрешить модели выбрать тип подсказки. Передаются только язык, категории темы и вопроса, шаг, признаки выбора и ошибки.',
    lookup: 'Справка', history: 'Предыдущие подсказки', clear: 'Очистить чат',
    checkVoice: 'Проверить голосовой ввод и озвучку', checking: 'Проверяю поддержку голоса…',
    model: 'Тип подсказки выбран моделью', selected: 'Выбрано', goal: 'Цель', tools: 'Инструменты',
    start: 'С чего начать?', problem: 'Не получается', purpose: 'Зачем это?', check: 'Как проверить?',
    hint: 'Ещё подсказка', verify: 'Как проверить себя', reset: 'Задать другой вопрос',
    scope: 'На чём основана подсказка', write: 'Написать вопрос',
    question: 'Твой вопрос', placeholder: 'Что сравнить?', send: 'Спросить',
    step: ['Подсказка', 'Попробуй', 'Проверка'], fallback: 'Модель не ответила. Вот готовая подсказка.',
    about: 'Вопрос остаётся на устройстве. Bagyt AI помогает разобраться, но не решает задания за тебя.',
    voice: 'Голос на устройстве', mic: 'Продиктовать', stopMic: 'Отменить запись', voiceInput: 'Идёт запись. Текст можно исправить до отправки.',
    read: 'Озвучить', stop: 'Остановить', setup: 'Загрузить языковой пакет', loading: 'Подготовка языкового пакета…',
    noMic: 'Локальная диктовка для этого языка недоступна.', noVoice: 'Локальный голос для этого языка не найден.',
    noSpeech: 'Для этого языка нет локальной диктовки и озвучки. Можно писать.',
    permission: 'Микрофон недоступен. Проверь разрешение браузера или напиши вопрос.',
    unavailable: 'Локальное распознавание недоступно. Можно написать вопрос.',
    empty: 'Не удалось расслышать вопрос. Попробуй ещё раз или напиши его.',
    failed: 'Голосовой ввод остановлен. Напиши вопрос или попробуй ещё раз.',
    ttsFailed: 'Озвучка не запустилась. Подсказку можно прочитать.',
    transcript: 'Проверь текст и нажми «Спросить».', pending: 'Проверяю доступные подсказки…',
  },
  kk: {
    open: 'Bagyt AI ашу', close: 'Bagyt AI терезесін жию', excerpt: 'Белгіленген үзінді', lesson: 'Сабақ',
    project: 'Жоба', resize: 'Bagyt AI терезесінің ені',
    consent: 'Модельге кеңес түрін таңдауға рұқсат беру. Тек тіл, тақырып пен сұрақ санаты, қадам, таңдау мен қате бар-жоғы жіберіледі.',
    lookup: 'Анықтама', history: 'Алдыңғы кеңестер', clear: 'Чатты тазалау',
    checkVoice: 'Дауыспен енгізу мен дыбыстауды тексеру', checking: 'Дауыс мүмкіндіктерін тексеріп жатырмын…',
    model: 'Кеңес түрін модель таңдады', selected: 'Таңдалғаны', goal: 'Мақсат', tools: 'Құралдар',
    start: 'Неден бастаймын?', problem: 'Шықпай жатыр', purpose: 'Не үшін керек?', check: 'Қалай тексеремін?',
    hint: 'Тағы бір кеңес', verify: 'Өзіңді тексеру', reset: 'Басқа сұрақ қою',
    scope: 'Кеңес неге сүйенеді', write: 'Сұрақ жазу',
    question: 'Сұрағың', placeholder: 'Нені салыстырайын?', send: 'Сұрау',
    step: ['Кеңес', 'Байқап көр', 'Тексеру'], fallback: 'Модель жауап бермеді. Дайын кеңес берілді.',
    about: 'Сұрағың құрылғыда қалады. Bagyt AI тапсырманы түсіндіреді, бірақ сенің орныңа орындамайды.',
    voice: 'Құрылғыдағы дауыс', mic: 'Дауыспен енгізу', stopMic: 'Жазуды тоқтату', voiceInput: 'Дауыс жазылып жатыр. Жібермес бұрын мәтінді түзете аласың.',
    read: 'Дауыстап оқу', stop: 'Тоқтату', setup: 'Тіл бумасын жүктеу', loading: 'Тіл бумасы дайындалып жатыр…',
    noMic: 'Бұл тілде жергілікті дауыспен енгізу қолжетімсіз.', noVoice: 'Бұл тілге арналған жергілікті дауыс табылмады.',
    noSpeech: 'Бұл тілде жергілікті дауыс та, дауыспен енгізу де жоқ. Сұрағыңды жаза аласың.',
    permission: 'Микрофон қолжетімсіз. Браузер рұқсатын тексер немесе сұрағыңды жаз.',
    unavailable: 'Жергілікті дыбыс тану қолжетімсіз. Сұрағыңды жазуыңа болады.',
    empty: 'Сұрақ естілмеді. Қайта айтып көр немесе жаз.',
    failed: 'Дауыспен енгізу тоқтады. Сұрағыңды жаз немесе қайта байқап көр.',
    ttsFailed: 'Дыбыстау іске қосылмады. Кеңесті мәтіннен оқи аласың.',
    transcript: 'Мәтінді тексеріп, «Сұрау» түймесін бас.', pending: 'Қолжетімді кеңестерді тексеріп жатырмын…',
  },
}

function useLocalSpeech(
  language: GuideSpeechLanguage, acceptText: (text: string) => void,
) {
  // Some embedded/headless renderers crash on speech IPC even when the API
  // exists. Never probe Web Speech on mount, in an effect or on a timer.
  const canCheck = typeof window !== 'undefined' && window.isSecureContext &&
    !/HeadlessChrome|HeadlessShell/i.test(navigator.userAgent)
  const [status, setStatus] = useState<DictationSetup | 'idle'>(canCheck ? 'idle' : 'unavailable')
  const [voice, setVoice] = useState<SpeechSynthesisVoice | undefined>()
  const [speaking, setSpeaking] = useState(false)
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState<SpeechFailure | 'transcript' | 'ttsFailed' | ''>('')
  const recognition = useRef<(() => void) | undefined>(undefined)
  const utterance = useRef<SpeechSynthesisUtterance | undefined>(undefined)
  const alive = useRef(true)
  const installing = useRef(false)
  const removeVoiceListener = useRef<(() => void) | undefined>(undefined)

  function cancelAudio() {
    const active = utterance.current
    if (active) {
      active.onend = active.onerror = null
      utterance.current = undefined
      try { window.speechSynthesis.cancel() } catch { /* service went away */ }
    }
    recognition.current?.()
    recognition.current = undefined
  }

  function stop() {
    cancelAudio()
    setSpeaking(false)
    setListening(false)
    setNotice('')
  }

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      removeVoiceListener.current?.()
      cancelAudio()
    }
  }, [language])

  async function checkVoice() {
    if (!canCheck || status === 'checking' || installing.current) return
    setStatus('checking')
    try {
      removeVoiceListener.current?.()
      const synthesis = window.speechSynthesis
      const refresh = () => {
        if (alive.current && synthesis && typeof window.SpeechSynthesisUtterance === 'function') {
          setVoice(localVoice(synthesis.getVoices(), language))
        }
      }
      refresh()
      synthesis?.addEventListener?.('voiceschanged', refresh)
      removeVoiceListener.current = () => synthesis?.removeEventListener?.('voiceschanged', refresh)
    } catch { setVoice(undefined) }
    const next = typeof navigator.mediaDevices?.getUserMedia === 'function'
      ? await dictationStatus(browserRecognition(), language) : 'unavailable'
    if (alive.current) setStatus(next)
  }

  async function prepare() {
    if (status !== 'downloadable' || installing.current) return
    installing.current = true
    setStatus('downloading')
    const next = await prepareDictation(browserRecognition(), language)
    installing.current = false
    if (alive.current) setStatus(next)
  }

  function listen() {
    stop()
    if (listening || status !== 'available') return
    setListening(true)
    recognition.current = dictate(browserRecognition(), language, text => {
      setListening(false)
      setNotice('transcript')
      acceptText(text)
    }, reason => {
      setListening(false)
      setNotice(reason)
      if (reason === 'unavailable') setStatus('unavailable')
    })
  }

  function speak(text: string) {
    stop()
    if (speaking || !text || !voice) return
    try {
      const speech = new SpeechSynthesisUtterance(text)
      utterance.current = speech
      speech.voice = voice
      speech.lang = language
      speech.onend = speech.onerror = (event: Event) => {
        if (utterance.current !== speech) return
        utterance.current = undefined
        setSpeaking(false)
        if (event.type === 'error') setNotice('ttsFailed')
      }
      setSpeaking(true)
      window.speechSynthesis.speak(speech)
    } catch {
      setSpeaking(false)
      setNotice('ttsFailed')
    }
  }

  return { canCheck, status, voice, speaking, listening, notice, checkVoice, prepare, listen, speak, stop }
}

// This widget is always a sibling of the host, never the owner of a page,
// project or scene. Changing the active task only remounts the chat body.
function viewport() {
  if (typeof window === 'undefined') return { width: 360, height: 640, top: 0, left: 0 }
  const visual = window.visualViewport
  return {
    width: Math.max(1, Math.floor(visual?.width ?? window.innerWidth)),
    height: Math.max(1, Math.floor(visual?.height ?? window.innerHeight)),
    top: Math.floor(visual?.offsetTop ?? 0), left: Math.floor(visual?.offsetLeft ?? 0),
  }
}

/** The address names the lesson before its text is loaded. */
const lessonInAddress = () => typeof window === 'undefined' ? undefined : /^#learn\/([^/?]+)/.exec(window.location.hash)?.[1]

export function FloatingGuide({ onDockChange, surface = 'web', ...context }: FloatingGuideProps) {
  const t = labels[context.locale]
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(viewport)
  const dialogId = useId()
  const title = useId()
  const panel = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const callback = useRef(onDockChange)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const [dockTop, setDockTop] = useState(0)
  const [customWidth, setCustomWidth] = useState<number>()
  const inline = surface !== 'studio' && (surface === 'mobile' || surface === 'document' || isResearchGuide(context.section))
  const slot = surface === 'studio' || inline ? target : null
  const studioMode = surface === 'studio' || slot?.id === 'studio-guide-target'
  const docked = open && studioMode && view.width >= 1080 && view.height >= 540 && !!onDockChange
  const minWidth = 268
  const maxWidth = Math.min(420, view.width - 780)
  const defaultWidth = Math.max(288, Math.min(320, Math.floor(view.width * 0.21)))
  const reserve = docked ? Math.max(minWidth, Math.min(maxWidth, customWidth ?? defaultWidth)) : 0
  // Studio never overlays an interactive scene with a non-modal drawer.
  // If the host cannot provide a column, use a dismissible dialog instead.
  const winter = useWinter(), small = view.width < 832
  const compact = view.width < 760 || view.height < 540 || (studioMode && !docked)
  // Lessons are the first place with the phone look; the other screens keep the panel until it is approved.
  const phone = !studioMode && context.section === 'lesson' && !!(context.lesson || lessonInAddress()) && (view.width < 760 || view.height < 540)
  const gap = docked ? 0 : view.width < 400 || view.height < 540 ? 8 : 16
  const width = Math.max(1, Math.min(view.width - 2 * gap, docked ? reserve : 352))
  const maxHeight = Math.max(1, view.height - gap * 2 - (docked ? dockTop : 0))
  const style = {
    '--guide-left': (view.left + view.width - width - gap) + 'px',
    '--guide-width': width + 'px',
    '--guide-height': maxHeight + 'px',
    '--guide-bottom': (view.height + view.top - gap) + 'px',
    '--guide-right': (view.width + view.left - gap) + 'px',
    '--guide-view-top': view.top + 'px', '--guide-view-left': view.left + 'px',
    '--guide-view-width': view.width + 'px', '--guide-view-height': view.height + 'px',
  } as CSSProperties

  // Chrome may mount after this lazy widget. Listen only to its initial
  // registration and removal, never to every change in the interactive scene.
  useLayoutEffect(() => {
    if (surface !== 'studio' && !inline) { setTarget(null); return }
    const refresh = () => {
      const studioTarget = document.getElementById('studio-guide-target')
      const useStudio = surface === 'studio' || (isResearchGuide(context.section) && !!studioTarget?.closest('[data-studio-frame]'))
      setTarget((useStudio ? studioTarget : null) ?? document.getElementById('compact-guide-target'))
    }
    refresh()
    window.addEventListener('bagyt:guide-target', refresh)
    return () => window.removeEventListener('bagyt:guide-target', refresh)
  }, [surface, context.section, inline])
  useLayoutEffect(() => {
    if (!slot || !docked) { setDockTop(0); return }
    // The workbench itself reserves the edge column. Only offset the dock
    // vertically if the toolbar spans that reserved column too.
    const chrome = slot.closest('[data-studio-chrome]') ?? slot
    const measure = () => {
      const bounds = chrome.getBoundingClientRect()
      const shared = bounds.right > view.left + view.width - reserve + 1
      setDockTop(shared ? Math.max(0, Math.ceil(bounds.bottom - view.top)) : 0)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(chrome)
    return () => observer.disconnect()
  }, [slot, docked, view, reserve])
  function resizeDock(value: number) {
    setCustomWidth(Math.round(Math.max(minWidth, Math.min(maxWidth, value))))
  }

  useEffect(() => {
    const update = () => setView(viewport())
    const visual = window.visualViewport
    window.addEventListener('resize', update)
    visual?.addEventListener('resize', update)
    visual?.addEventListener('scroll', update)
    update()
    return () => {
      window.removeEventListener('resize', update)
      visual?.removeEventListener('resize', update)
      visual?.removeEventListener('scroll', update)
    }
  }, [])

  useLayoutEffect(() => { callback.current = onDockChange }, [onDockChange])
  useLayoutEffect(() => {
    callback.current?.(reserve)
  }, [reserve])
  useLayoutEffect(() => () => { callback.current?.(0) }, [])

  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    if (!open) {
      if (el.open) {
        el.close()
        trigger.current?.focus({ preventScroll: true })
      }
      return
    }
    const active = document.activeElement
    const focused = active instanceof HTMLElement && el.contains(active) ? active : null
    if (el.open) el.close()
    if (compact && typeof el.showModal === 'function') el.showModal()
    else el.show()
    const target = focused ?? el.querySelector<HTMLElement>('[data-testid="guide-close"]')
    target?.focus({ preventScroll: true })
    if (!focused) el.scrollTop = 0
  }, [open, compact])

  useLayoutEffect(() => {
    const el = panel.current
    if (!open || !el || !el.contains(document.activeElement)) return
    const focused = document.activeElement as HTMLElement
    const form = focused.closest<HTMLFormElement>('.bg-guide__form')
    const target = form && form.offsetHeight + 82 < el.clientHeight ? form : focused
    const rect = target.getBoundingClientRect()
    const bounds = el.getBoundingClientRect()
    const sticky = el.querySelector<HTMLElement>('.bg-floating-guide__head')?.offsetHeight ?? 0
    if (rect.bottom > bounds.bottom - 12 || rect.top < bounds.top + sticky) {
      target.scrollIntoView({ block: 'nearest' })
    }
  }, [open, view, gap])

  const toggle = <button type="button" className={slot ? 'bg-guide-toggle' : 'bg-floating-guide__trigger'} ref={trigger}
      aria-label={open ? t.close : t.open} title={open ? t.close : t.open}
      aria-controls={dialogId} aria-haspopup="dialog" aria-expanded={open}
      data-testid="guide-toggle" hidden={!slot && open} onClick={() => setOpen(value => !value)}>
      {slot && winter && slot.id === 'compact-guide-target' ? <SnowGlobe size={38}><Bars pose="head" size={34}/></SnowGlobe> : slot ? <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 18H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 4v-4Z" />
        <path d="M7 9h10M7 13h6" />
      </svg> : winter ? <SnowGlobe size={small ? 46 : 66}><Bars pose="head" size={58}/></SnowGlobe> : <Bars pose="head" size={52}/>}
      <span>Bagyt AI</span>
    </button>
  return <div className="bg-floating-guide" data-guide-docked={docked} data-surface={surface}
    data-testid="floating-guide" lang={context.locale} style={style}>
    {slot ? createPortal(toggle, slot) : toggle}
    {docked && <div className="bg-floating-guide__resize" role="separator" tabIndex={0}
      aria-label={t.resize} aria-orientation="vertical" aria-controls={dialogId}
      aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={reserve}
      data-testid="guide-resize" onDoubleClick={() => setCustomWidth(undefined)}
      onPointerDown={event => {
        if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeDock(view.left + view.width - event.clientX)
      }}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft') resizeDock(reserve + 16)
        else if (event.key === 'ArrowRight') resizeDock(reserve - 16)
        else if (event.key === 'Home') resizeDock(minWidth)
        else if (event.key === 'End') resizeDock(maxWidth)
        else if (event.key === 'Escape') setOpen(false)
        else return
        event.stopPropagation()
        event.preventDefault()
      }} />}
    <dialog ref={panel} id={dialogId} className="bg-floating-guide__panel"
      aria-labelledby={title} data-testid="guide-panel" data-phone={phone || undefined}
      onCancel={event => { event.preventDefault(); setOpen(false) }}
      onKeyDown={event => {
        event.stopPropagation()
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault()
          setOpen(false)
        }
      }}
      onKeyUp={event => event.stopPropagation()}>
      {!phone && <header className="bg-floating-guide__head" data-night={!context.ai && !studioMode || undefined}>
        {!context.ai && !studioMode && <SnowField most={22}/>}
        <h2 id={title}>Bagyt AI</h2>
        <button type="button" aria-label={t.close} data-testid="guide-close"
          title={t.close} onClick={() => setOpen(false)}>
          <svg aria-hidden="true" width="20" height="20" fill="none" viewBox="0 0 24 24">
            <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </header>}
      <ContestGuide {...context} active={open} onFollowLocalLink={()=>setOpen(false)}
        phone={phone ? { titleId: title, short: view.height < 560, large: view.width < 17 * parseFloat(getComputedStyle(document.documentElement).fontSize), onClose: () => setOpen(false) } : undefined} />
    </dialog>
  </div>
}

export function ContestGuide(props: ContestGuideProps) {
  // Studio routes are only mounted when the host has a project shelf.
  const registry=useMemo(()=>props.client&&props.hasShelf
    ?makeGuideRegistry(props.client,registeredModules.values(),careerLesson,knowledgeNode):undefined,
    [props.client,props.hasShelf])
  // Clamp local display context even if the host accidentally passes a book.
  const context = {
    ...props,registry,
    excerpt: props.excerpt?.trim().slice(0, 160),
    diagnostic: props.diagnostic?.trim().slice(0, 180),
    issue: props.issue?.trim().slice(0, 180),
    selected: props.selected?.trim().slice(0, 140),
    project: props.project?.trim().slice(0, 100),
    goal: props.goal?.trim().slice(0, 220),
    lesson: props.lesson?.trim().slice(0, 140),
  }
  // Never carry a draft, selection, previous turn or voice between projects.
  const key = JSON.stringify([context.locale, context.section, context.projectId, context.localSlot, context.taskId,
    context.lesson, context.assessed, context.client, context.hasShelf])
  // Opened early, the helper must not lose a half-written question when the lesson arrives.
  if (props.phone) return <GuidePhone key={context.locale + (lessonInAddress() ?? context.taskId)} context={context} bridge={props.ai} active={props.active !== false} {...props.phone} />
  if (!props.ai) return <GuideSession key={key} {...context} />
  return <GuideTabs key={key} bridge={props.ai} context={context} />
}

function GuideTabs({ bridge, context }: { bridge: GuideAiBridge; context: ContestGuideProps }) {
  const [tab, setTab] = useState<'ai' | 'hints'>('ai')
  const ru = context.locale === 'ru'
  const ids = useId()
  // Both panels stay mounted so switching never loses a conversation.
  return <div className="bg-guide-shell">
    <div className="bg-guide-tabs" role="tablist" aria-label="Bagyt AI">
      <button type="button" role="tab" id={ids + 'ai'} aria-selected={tab === 'ai'} aria-controls={ids + 'ai-panel'}
        data-testid="guide-tab-ai" onClick={() => setTab('ai')}>Bagyt AI</button>
      <button type="button" role="tab" id={ids + 'hints'} aria-selected={tab === 'hints'} aria-controls={ids + 'hints-panel'}
        data-testid="guide-tab-hints" onClick={() => setTab('hints')}>{ru ? 'Подсказки' : 'Кеңестер'}</button>
    </div>
    <div role="tabpanel" id={ids + 'ai-panel'} aria-labelledby={ids + 'ai'} hidden={tab !== 'ai'}>
      <GuideAiChat bridge={bridge} context={context} />
    </div>
    <div role="tabpanel" id={ids + 'hints-panel'} aria-labelledby={ids + 'hints'} hidden={tab !== 'hints'}>
      <GuideSession {...context} />
    </div>
  </div>
}

function GuideSession(context: ContestGuideProps) {
  const t = labels[context.locale]
  const heading = useId()
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState('')
  const [asked, setAsked] = useState('')
  const [history, setHistory] = useState<Array<{ question: string; reply: string }>>([])
  const [allowModel, setAllowModel] = useState(false)
  const [turn, setTurn] = useState<GuideTurn | undefined>()
  const [move, setMove] = useState<GuideMove | undefined>()
  const [modelState, setModelState] = useState<'local' | 'pending' | 'ready' | 'fallback'>('local')
  const adapterRequest = useRef<AbortController | undefined>(undefined)
  const replyBox = useRef<HTMLElement>(null)
  const answer = turn ? answerFor(context, turn, move) : ''
  const tool=currentGuideTool(context,false)
  const active=tool?context.registry?.get(tool):undefined
  const feature=turn?.feature?context.registry?.get(turn.feature):undefined
  const nextLink=feature?.learn??(turn&&!turn.feature&&!turn.unverified&&!turn.reference?researchGuideLink(context,turn.intent==='diagnose'):undefined)
  const audio = useLocalSpeech(context.locale === 'kk' ? 'kk-KZ' : 'ru-RU', text => {
    setDraft(value => (value.trim() ? value.trim() + ' ' + text : text).slice(0, 500))
    input.current?.focus()
  })

  // Changing an object, page or diagnostic should not erase a half-written
  // question. Cancel stale work, and bind the next question to the new focus.
  const focus = JSON.stringify([context.selected, context.selectionKind, context.issue,
    context.goal, context.diagnostic, context.excerpt, context.attempts, context.research])
  const previousFocus = useRef(focus)
  useLayoutEffect(() => {
    if (focus === previousFocus.current) return
    previousFocus.current = focus
    audio.stop()
    adapterRequest.current?.abort()
    setAsked('')
    setHistory([])
    setTurn(undefined)
    setMove(undefined)
    setModelState('local')
    setAllowModel(false)
  }, [focus])
  useEffect(() => () => { adapterRequest.current?.abort() }, [])
  useEffect(() => {
    if (context.active !== false) return
    audio.stop()
    adapterRequest.current?.abort()
    setModelState(state => state === 'pending' ? 'local' : state)
  }, [context.active])
  useEffect(() => {
    if (!turn || context.active === false) return
    const target = input.current === document.activeElement ? input.current : replyBox.current
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [turn, context.active])
  useEffect(() => {
    if (!allowModel || !context.adapter) {
      adapterRequest.current?.abort()
      setMove(undefined)
      setModelState('local')
    }
  }, [context.adapter, allowModel])

  function run(next: GuideTurn) {
    audio.stop()
    adapterRequest.current?.abort()
    setTurn(next)
    setMove(undefined)
    setModelState('local')
    if (!allowModel || !context.adapter || next.intent === 'author' || movesFor(next).length < 2) return
    const controller = new AbortController()
    adapterRequest.current = controller
    setModelState('pending')
    const id = window.setTimeout(() => {
      controller.abort()
      setModelState('fallback')
    }, 3500)
    controller.signal.addEventListener('abort', () => window.clearTimeout(id), { once: true })
    void recommend(context, next, context.adapter, controller.signal).then(result => {
      window.clearTimeout(id)
      if (controller.signal.aborted) return
      setMove(result)
      setModelState(result ? 'ready' : 'fallback')
    })
  }

  function ask(question: string, intent?: GuideIntent) {
    const text = question.trim()
    if (!text) return
    if (asked && answer) setHistory(items => [...items.slice(-3), { question: asked, reply: answer }])
    setAsked(text)
    if (!intent) setDraft('')
    if (turn && !turn.feature && !turn.reference && !turn.unverified && turn.stage < 2 && /^(ещ[её]|дальше|продолжи|следующая подсказка|тағы|жалғастыр)[.!? ]*$/i.test(text)) {
      run(nextTurn(turn))
    } else {
      run(initialTurn(context, text, intent))
    }
  }

  function reset() {
    audio.stop()
    adapterRequest.current?.abort()
    setAsked('')
    setDraft('')
    setHistory([])
    setTurn(undefined)
    setMove(undefined)
    setModelState('local')
    input.current?.focus()
  }

  return (
    <section className="bg-guide" lang={context.locale} aria-labelledby={heading} data-testid="contest-guide"
      data-guide-registry={context.registry?researchGuideVersion:undefined} data-guide-client={context.client}>
      <div className="bg-guide__context" data-testid="guide-context">
        {modelState === 'ready' && <span className="bg-guide__mode">{t.model}</span>}
        <h3 id={heading}>{context.lesson ? t.lesson + ': ' + context.lesson : guideTitle(context)}</h3>
        {active && <p data-testid="guide-active" data-guide-tool={active.id}>{active.label[context.locale]}</p>}
        {context.project && <p data-testid="guide-project"><strong>{t.project}:</strong> <bdi>{context.project}</bdi></p>}
        {context.excerpt && <blockquote data-testid="guide-excerpt"><strong>{t.excerpt}:</strong> {context.excerpt}</blockquote>}
        {context.selected && <p data-testid="guide-selection"><strong>{t.selected}:</strong> <bdi>{context.selected}</bdi></p>}
        <button type="button" className="bg-guide__write" data-testid="guide-write" onClick={()=>{
          const field=input.current
          field?.focus({preventScroll:true})
          field?.form?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
        }}>{t.write}<span aria-hidden="true">↓</span></button>
      </div>
      <div className="bg-guide__actions bg-guide__prompts">
        <button type="button" onClick={() => ask(t.start, 'plan')} data-testid="guide-start">{t.start}</button>
        <button type="button" onClick={() => ask(t.problem, 'diagnose')} data-testid="guide-problem">{t.problem}</button>
        <button type="button" onClick={() => ask(t.purpose, 'purpose')}>{t.purpose}</button>
        <button type="button" onClick={() => ask(t.check, 'reflect')}>{t.check}</button>
      </div>
      {history.length > 0 && <details className="bg-guide__history">
        <summary>{t.history} ({history.length})</summary>
        {history.map((item, i) => <article key={i}><p className="bg-guide__asked">{item.question}</p><p>{item.reply}</p></article>)}
      </details>}
      <div role="status" aria-live="polite" aria-atomic="true">
        {turn && <article className="bg-guide__reply" ref={replyBox}>
          <p className="bg-guide__asked">{asked}</p>
          <strong>{turn.feature || turn.reference || turn.unverified ? t.lookup : t.step[turn.stage] + ' · ' + (turn.stage + 1) + '/3'}</strong>
          <p data-testid="guide-reply" data-guide-unverified={turn.unverified}>{answer}</p>
          {modelState === 'pending' && <small>{t.pending}</small>}
          {modelState === 'fallback' && <small>{t.fallback}</small>}
        </article>}
      </div>
      {feature&&feature.module!==active?.module&&<p><a data-testid="guide-feature-link" href={feature.open.href}
        onClick={context.onFollowLocalLink}>{context.locale==='ru'?'Открыть: ':'Ашу: '}{feature.open[context.locale]}</a></p>}
      {nextLink&&<p><a data-testid="guide-learning-link" onClick={context.onFollowLocalLink} href={nextLink.href}>{nextLink[context.locale]}</a></p>}
      {turn && <div className="bg-guide__actions">
        {!turn.feature && !turn.reference && !turn.unverified && turn.stage < 2 && <button type="button" className="bg-guide__primary"
          onClick={() => run(nextTurn(turn))} data-testid="guide-next">{turn.stage === 0 ? t.hint : t.verify}</button>}
        <button type="button" onClick={reset} data-testid="guide-reset">{t.clear}</button>
        {audio.voice && <button type="button" onClick={() => audio.speak(answer)}
          aria-pressed={audio.speaking} data-testid="guide-say">{audio.speaking ? t.stop : t.read}</button>}
      </div>}
      <form className="bg-guide__form" onSubmit={event => {
        event.preventDefault(); ask(draft); input.current?.focus({preventScroll: true})
      }}>
        <label htmlFor={inputId}>{t.question}</label>
        <div className="bg-guide__composer">
          <input id={inputId} ref={input} data-testid="guide-input" placeholder={t.placeholder}
            onFocus={event => {
              if (context.active === true) event.currentTarget.form?.scrollIntoView({ block: 'nearest' })
            }}
            autoComplete="off" maxLength={500} value={draft} onChange={event => setDraft(event.currentTarget.value)} />
          <button type="submit" className="bg-guide__primary" data-testid="guide-send" disabled={!draft.trim()}>{t.send}</button>
        </div>
      </form>
      {(context.goal||!!context.tools?.length)&&<details className="bg-guide__history bg-guide__basis">
        <summary>{t.scope}</summary>
        {context.goal && <p><strong>{t.goal}:</strong> {context.goal.slice(0, 220)}</p>}
        {!!context.tools?.length && <p><strong>{t.tools}:</strong> {context.tools.slice(0, 6).map(tool => tool.slice(0, 38)).join(' · ')}</p>}
      </details>}
      {!!context.registry?.size&&!context.assessed&&<details className="bg-guide__history" data-testid="guide-tools">
        <summary>{context.locale==='ru'?'Инструменты Studio':'Studio құралдары'} ({context.registry.size})</summary>
        <div className="bg-guide__actions">
          {[...context.registry.values()].map(item=><button type="button" key={item.id} data-guide-entry={item.id}
            onClick={event=>{event.currentTarget.closest('details')!.open=false;ask(item.label[context.locale])}}>
            {item.label[context.locale]}</button>)}
        </div>
      </details>}
      <div className="bg-guide__speech" aria-label={t.voice} data-testid="guide-speech">
        {audio.status === 'available' && <button type="button" aria-pressed={audio.listening}
          onClick={audio.listen} data-testid="guide-mic">{audio.listening ? t.stopMic : t.mic}</button>}
        {audio.canCheck && (audio.status === 'idle' || audio.status === 'downloading' || audio.status === 'unavailable') &&
          <button type="button" data-testid="guide-check-voice" onClick={() => void audio.checkVoice()}>{t.checkVoice}</button>}
        {audio.status === 'downloadable' && <button type="button" data-testid="guide-install-language" onClick={() => void audio.prepare()}>{t.setup}</button>}
        <div role="status" aria-live="polite">
          {audio.listening && <small>{t.voiceInput}</small>}
          {audio.notice && <small>{t[audio.notice]}</small>}
          {audio.status === 'downloading' && <small>{t.loading}</small>}
          {audio.status === 'unavailable' && <small>{audio.voice ? t.noMic : t.noSpeech}</small>}
          {audio.status === 'checking' && <small>{t.checking}</small>}
          {audio.status !== 'idle' && audio.status !== 'checking' && audio.status !== 'unavailable' && !audio.voice && <small>{t.noVoice}</small>}
        </div>
      </div>
      {context.adapter && <label className="bg-guide__consent">
        <input type="checkbox" checked={allowModel} data-testid="guide-model-consent"
          onChange={event => setAllowModel(event.currentTarget.checked)} />
        {t.consent}
      </label>}
      <small className="bg-guide__about">{t.about}</small>
    </section>
  )
}
