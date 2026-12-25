import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Bars } from './bars'
import type { BarsPose } from './bars'
import { SnowField, useWinter } from './winter'
import { aiTopic } from './guide-ai-core'
import type { GuideAiBridge } from './guide-ai-core'
import type { GuideContext } from './guide-core'
import { useGuideChat } from './guide-chat'
import { freeReply, moreReply, quickQuestions, quickReply } from './guide-phone-core'
import type { PhoneReply, QuickQuestion } from './guide-phone-core'
import { browserRecognition, dictate, dictationStatus, localVoice, prepareDictation } from './guide-voice'
import type { GuideSpeechLanguage, SpeechFailure } from './guide-voice'
import './guide-phone.css'

const labels = {
  ru: {
    close: 'Свернуть Bagyt AI', clear: 'Новый разговор', lesson: 'Сейчас открыт урок', sees: 'Вижу задание и твой ответ',
    hello: 'Привет! Готовый ответ не скажу, но к нему приведу.', wrong: 'Ответ пока не подошёл. Давай найдём, где он свернул не туда.',
    listening: 'Слушаю тебя', thinking: 'Думаю', ask: 'Спроси голосом или текстом', placeholder: 'Твой вопрос', send: 'Отправить',
    mic: 'Спросить голосом', stop: 'Закончить запись', you: 'Ты', quick: 'Быстрые вопросы', step: (n: number) => 'Подсказка ' + n + ' из 3', reply: 'Bagyt AI', card: 'Подсказка',
    model: { model: 'Показать на модели', example: 'Открыть пример' }, more: 'Ещё подсказка', open: 'Открыть урок', say: 'Прочитать вслух', quiet: 'Остановить чтение',
    live: 'Говори. Отправишь сам, когда проверишь текст.', loading: 'Загружаю язык для распознавания речи. Пока можно писать.', ready: 'Проверь текст и отправь.',
    permission: 'Нет доступа к микрофону. Разреши его в настройках или напиши вопрос.', unavailable: 'Здесь голосовой ввод не работает. Напиши вопрос, я отвечу так же.',
    empty: 'Ничего не расслышал. Нажми на микрофон и скажи ещё раз.', failed: 'Запись прервалась. Попробуй ещё раз или напиши.', noVoice: 'На этом устройстве нет русского голоса.',
  },
  kk: {
    close: 'Bagyt AI терезесін жию', clear: 'Жаңа әңгіме', lesson: 'Қазір ашық тұрған сабақ', sees: 'Тапсырма мен жауабыңды көріп тұрмын',
    hello: 'Сәлем! Дайын жауапты айтпаймын, бірақ оған жеткіземін.', wrong: 'Жауабың әзірге сәйкес келмеді. Қай жерде жаңылғанын бірге табайық.',
    listening: 'Тыңдап тұрмын', thinking: 'Ойланып жатырмын', ask: 'Дауыспен не жазып сұра', placeholder: 'Сұрағың', send: 'Жіберу',
    mic: 'Дауыспен сұрау', stop: 'Жазуды аяқтау', you: 'Сен', quick: 'Жылдам сұрақтар', step: (n: number) => 'Кеңес ' + n + '/3', reply: 'Bagyt AI', card: 'Кеңес',
    model: { model: 'Модельден көрсету', example: 'Мысалды ашу' }, more: 'Тағы бір кеңес', open: 'Сабақты ашу', say: 'Дауыстап оқу', quiet: 'Оқуды тоқтату',
    live: 'Айта бер. Мәтінді тексерген соң өзің жібересің.', loading: 'Сөйлеуді тануға керек тіл жүктеліп жатыр. Әзірге жаза аласың.', ready: 'Мәтінді тексеріп, жібер.',
    permission: 'Микрофонға рұқсат жоқ. Баптаулардан рұқсат бер немесе сұрағыңды жаз.', unavailable: 'Мұнда дауыспен енгізу жұмыс істемейді. Сұрағыңды жаз, дәл солай жауап беремін.',
    empty: 'Ештеңе естілмеді. Микрофонды басып, қайта айтып көр.', failed: 'Жазу үзіліп қалды. Қайта байқап көр немесе жаз.', noVoice: 'Бұл құрылғыда қазақша дауыс жоқ.',
  },
}

type Mood = 'greet' | 'wrong' | 'listen' | 'think' | 'answer'
const poseOf: Record<Mood, BarsPose> = { greet: 'wave', wrong: 'point', listen: 'head', think: 'think', answer: 'point' }

/** Where the eyes are in each picture: centre and radii of the whole eye with its outline. */
type Eyes = { box: number; fur: string; at: readonly (readonly [number, number, number, number])[] }
const eyes: Record<'plain' | 'cold', Partial<Record<BarsPose, Eyes>>> = {
  plain: {
    wave: { box: 448, fur: '#aabcca', at: [[203, 124, 31, 32], [301, 117, 28, 32]] },
    point: { box: 448, fur: '#aabcca', at: [[203, 124, 31, 32], [299, 117, 28, 32]] },
    think: { box: 448, fur: '#aabcca', at: [[245, 124, 31, 32], [342, 117, 27, 31]] },
    head: { box: 448, fur: '#8fa7b8', at: [[129, 255, 51, 54], [318, 255, 51, 54]] },
  },
  cold: {
    wave: { box: 448, fur: '#aabcca', at: [[204, 128, 31, 32], [301, 120, 27, 31]] },
    point: { box: 448, fur: '#aabcca', at: [[203, 128, 31, 32], [298, 121, 27, 31]] },
    think: { box: 448, fur: '#aabbca', at: [[121, 115, 28, 31], [212, 130, 32, 32]] },
    head: { box: 416, fur: '#aabcca', at: [[148, 210, 45, 46], [293, 198, 36, 44]] },
  },
}

/** Барс with a blink and a breath. The picture stays the one that was approved, the lids are laid over it. */
function LiveBars({ mood }: { mood: Mood }) {
  const cold = useWinter(), pose = poseOf[mood], look = eyes[cold ? 'cold' : 'plain'][pose]
  return <span className="gp-bars" data-mood={mood} aria-hidden="true">
    <span className="gp-bars__body" key={pose}>
      <Bars pose={pose} size={240}/>
      {look && <svg className="gp-bars__lids" viewBox={`0 0 ${look.box} ${look.box}`}>
        {look.at.map(([x, y, rx, ry]) => <g key={x}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={look.fur}/>
          <path d={`M${x - rx * .8} ${y + ry * .1}Q${x} ${y + ry * .75} ${x + rx * .8} ${y + ry * .1}`} fill="none" stroke="#1c304c" strokeWidth={rx * .2} strokeLinecap="round"/>
        </g>)}
      </svg>}
    </span>
  </span>
}

const Icon = ({ d, size = 22 }: { d: string; size?: number }) => <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d}/></svg>
const icons = {
  down: 'm5 9 7 7 7-7', plus: 'M12 5v14M5 12h14', send: 'M12 19V5M5 12l7-7 7 7', next: 'm9 5 7 7-7 7', stop: 'M8 8h8v8H8z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7',
  say: 'M4 9.5v5h3.5L12 18.5v-13L7.500 9.500H4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  slip: 'M12 8v5M12 16.500v.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', start: 'M5 21V4M5 5h12l-2.500 4L17 13H5',
  model: 'M12 3l8 4.500v9L12 21l-8-4.500v-9L12 3ZM4 7.500l8 4.500 8-4.500M12 12v9',
  stuck: 'M9.500 18h5M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.100 1 2.100h5c0-1 .4-1.600 1-2.100A6 6 0 0 0 12 3Z',
  purpose: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.500 8.500l-2 5-5 2 2-5 5-2Z', check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12.300l2.800 2.700L16 9.500',
}

type Notice = SpeechFailure | 'live' | 'loading' | 'ready' | 'noVoice' | ''
/** Dictation and reading aloud. Nothing is asked of the browser before the learner presses a button: some of them close the page. */
function usePhoneVoice(language: GuideSpeechLanguage, write: (text: string) => void) {
  const usable = typeof window !== 'undefined' && window.isSecureContext && !/HeadlessChrome|HeadlessShell/i.test(navigator.userAgent)
  // Reading the name is safe everywhere. What stands behind it is asked only after a press.
  const able = usable && !!browserRecognition()
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState<number>()
  const [notice, setNotice] = useState<Notice>('')
  const halt = useRef<(() => void) | undefined>(undefined)
  const speech = useRef<SpeechSynthesisUtterance | undefined>(undefined)
  const run = useRef(0)

  function hush() {
    run.current++
    halt.current?.()
    halt.current = undefined
    const active = speech.current
    if (!active) return
    active.onend = active.onerror = null
    speech.current = undefined
    try { window.speechSynthesis.cancel() } catch { /* service went away */ }
  }
  function stop(next: Notice = '') {
    hush()
    setListening(false)
    setSpeaking(undefined)
    setNotice(next)
  }
  useEffect(() => hush, [])

  async function listen() {
    stop()
    const mine = run.current, engine = usable ? browserRecognition() : undefined
    let state = engine ? await dictationStatus(engine, language) : 'unavailable'
    if (mine !== run.current) return
    if (state === 'downloadable' || state === 'downloading') {
      setNotice('loading')
      state = await prepareDictation(engine, language)
      if (mine !== run.current) return
    }
    if (state !== 'available') { setNotice('unavailable'); return }
    setListening(true)
    setNotice('live')
    halt.current = dictate(engine, language, text => { setListening(false); setNotice('ready'); write(text) },
      reason => { setListening(false); setNotice(reason) }, write)
  }

  async function speak(id: number, text: string) {
    const again = speaking === id
    stop()
    if (again) return
    const mine = run.current
    try {
      const service = window.speechSynthesis
      let voice = localVoice(service.getVoices(), language)
      // The first list is often empty and comes a moment later.
      for (let i = 0; !voice && i < 6; i++) {
        await new Promise(resolve => setTimeout(resolve, 120))
        if (mine !== run.current) return
        voice = localVoice(service.getVoices(), language)
      }
      if (!voice) { setNotice('noVoice'); return }
      const next = new SpeechSynthesisUtterance(text)
      next.voice = voice
      next.lang = language
      next.onend = next.onerror = () => { if (speech.current === next) { speech.current = undefined; setSpeaking(undefined) } }
      speech.current = next
      setSpeaking(id)
      service.speak(next)
    } catch { setSpeaking(undefined); setNotice('noVoice') }
  }
  return { able, listening, speaking, notice, listen, speak, stop }
}

export interface GuidePhoneProps {
  context: GuideContext
  bridge?: GuideAiBridge | undefined
  titleId: string
  active: boolean
  /** Little height is left: the keyboard is open or the phone lies on its side. */
  short: boolean
  /** The text is set so large that only a few words fit in a line. */
  large: boolean
  onClose: () => void
}

/** Bagyt AI over the whole screen of a phone. */
export function GuidePhone({ context, bridge, titleId, active, short, large, onClose }: GuidePhoneProps) {
  const t = labels[context.locale]
  const inputId = useId()
  const [draft, setDraft] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const spoken = useRef('')
  const topic = aiTopic(context.section, typeof window === 'undefined' ? '' : window.location.hash)
  const chat = useGuideChat<PhoneReply>(bridge, context, topic)
  const { messages, pending } = chat
  const voice = usePhoneVoice(context.locale === 'kk' ? 'kk-KZ' : 'ru-RU', text => setDraft((spoken.current + ' ' + text).trim().slice(0, 500)))
  const talking = messages.length > 0 || pending
  const wrong = context.work?.status === 'incorrect'
  const mood: Mood = voice.listening ? 'listen' : pending ? 'think' : messages.length ? 'answer' : wrong ? 'wrong' : 'greet'
  const quick = quickQuestions(context)
  const asked = new Set(messages.filter(m => m.role === 'user').map(m => m.text))
  const last = messages.at(-1)

  useEffect(() => { if (!active) voice.stop() }, [active])
  // The field grows with the text: `field-sizing` is unknown to the WebView of older phones.
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.blockSize = 'auto'
    // An empty field keeps one line even when its placeholder would need two.
    if (el.value) el.style.blockSize = Math.min(el.scrollHeight, 132) + 'px'
    else el.style.blockSize = ''
    if (voice.listening) el.scrollTop = el.scrollHeight
  }, [draft, short, large, voice.listening])
  // An answer is read from its beginning, together with the question above it.
  useEffect(() => {
    const box = scroller.current, rows = box?.querySelectorAll<HTMLElement>('.gp-row')
    if (!box || !rows?.length) return
    const target = rows[Math.max(0, rows.length - (last?.role === 'assistant' ? 2 : 1))]!
    const stage = short || large ? 0 : box.querySelector<HTMLElement>('.gp-stage')?.offsetHeight ?? 0
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    box.scrollTo({ top: target.offsetTop - stage - 14, behavior: calm ? 'auto' : 'smooth' })
  }, [messages.length, pending])

  function ask(question: string, prepared: (question: string) => PhoneReply) {
    if (!question.trim() || pending) return
    voice.stop()
    void chat.ask(question, prepared)
  }
  function send() {
    if (!draft.trim() || pending) return
    ask(draft, text => {
      const chosen = quick.find(q => q.text === text)
      return chosen ? quickReply(context, chosen) : freeReply(context, text)
    })
    setDraft('')
  }
  const choose = (q: QuickQuestion) => ask(q.text, () => quickReply(context, q))
  function listen() {
    if (voice.listening) { voice.stop(draft.trim() ? 'ready' : ''); return }
    spoken.current = draft.trim()
    void voice.listen()
  }
  function showModel() {
    onClose()
    // The dialog gives the focus back first, then the lesson takes it to the model.
    setTimeout(() => window.dispatchEvent(new Event('bagyt:lesson-model')), 60)
  }
  const modelName = t.model[context.lessonModel ?? 'model']

  return <section className="gp" lang={context.locale} data-testid="guide-ai" data-talking={talking || undefined} data-short={short || undefined} data-large={large || undefined} data-mood={mood}
    data-ai-state={chat.status === undefined ? 'checking' : chat.status.configured ? 'on' : 'off'}>
    <header className="gp-head">
      <strong id={titleId}>Bagyt AI</strong>
      {messages.length > 0 && <button type="button" data-testid="guide-ai-clear" aria-label={t.clear} title={t.clear}
        onClick={() => { voice.stop(); chat.clear(); scroller.current?.scrollTo({ top: 0 }); field.current?.focus({ preventScroll: true }) }}><Icon d={icons.plus}/></button>}
      <button type="button" data-testid="guide-close" aria-label={t.close} title={t.close} onClick={onClose}><Icon d={icons.down}/></button>
    </header>
    <div className="gp-scroll" ref={scroller}>
      <div className="gp-stage wn-night"><SnowField drift most={34}/>
        <LiveBars mood={mood}/>
        <p className="gp-say" key={mood} role="status">{mood === 'greet' ? t.hello : mood === 'wrong' ? t.wrong : mood === 'listen' ? t.listening : mood === 'think' ? t.thinking : context.lesson}
          {(mood === 'listen' || mood === 'think') && <span className="gp-dots" aria-hidden="true"><i/><i/><i/></span>}</p>
      </div>
      <div className="gp-sheet">
        {!talking && <>
          {context.lesson && <div className="gp-here">
            <small>{context.work ? t.sees : t.lesson}</small>
            <strong>{context.lesson}</strong>
          </div>}
          <ul className="gp-quick" aria-label={t.quick}>
            {quick.map((q, i) => <li key={q.id}><button type="button" data-testid={'guide-ai-preset-' + (i + 1)} data-kind={q.id} disabled={pending} onClick={() => choose(q)}>
              <i><Icon d={icons[q.id as keyof typeof icons]} size={20}/></i><span>{q.text}</span><Icon d={icons.next} size={18}/></button></li>)}
            {context.lessonModel && <li><button type="button" data-testid="guide-model" data-kind="model" onClick={showModel}>
              <i><Icon d={icons.model} size={20}/></i><span>{modelName}</span><Icon d={icons.next} size={18}/></button></li>}
          </ul>
        </>}
        <div className="gp-log" role="log" aria-live="polite" data-testid="guide-ai-log">
          {messages.map(m => m.role === 'user'
            ? <div className="gp-row gp-row--me" key={m.id} data-testid="guide-ai-question"><p><span className="gp-sr">{t.you}: </span>{m.text}</p></div>
            : <article className="gp-row gp-card" key={m.id} data-testid="guide-ai-reply" data-local={m.local || undefined}>
              <header>
                <strong>{m.prepared?.turn ? t.step(m.prepared.turn.stage + 1) : m.local ? t.card : t.reply}</strong>
                {m.prepared?.turn && <span className="gp-steps" aria-hidden="true">{[0, 1, 2].map(n => <i key={n} data-on={n <= m.prepared!.turn!.stage || undefined}/>)}</span>}
                <button type="button" aria-pressed={voice.speaking === m.id} aria-label={voice.speaking === m.id ? t.quiet : t.say} title={voice.speaking === m.id ? t.quiet : t.say}
                  data-testid="guide-say" onClick={() => void voice.speak(m.id, m.text)}><Icon d={voice.speaking === m.id ? icons.stop : icons.say} size={20}/></button>
              </header>
              <p>{m.text}</p>
              {m.prepared?.lessons?.map(lesson => <a className="gp-lesson" key={lesson.id} href={'#learn/' + lesson.id} data-testid="guide-learning-link" onClick={onClose}>
                <span><small>{lesson.course}</small><strong>{lesson.title}</strong></span><b>{t.open}<Icon d={icons.next} size={16}/></b></a>)}
              {m === last && (m.prepared ? m.prepared.model : context.lessonModel) && <div className="gp-actions">
                {context.lessonModel && <button type="button" className="gp-main" data-testid="guide-model" onClick={showModel}>{modelName}</button>}
                {m.prepared?.turn && m.prepared.turn.stage < 2 && <button type="button" data-testid="guide-next" onClick={() => {
                  const next = moreReply(context, m.prepared!.turn!)
                  voice.stop()
                  if (next) chat.tell(next)
                }}>{t.more}</button>}
              </div>}
            </article>)}
          {pending && <div className="gp-row gp-wait" data-testid="guide-ai-typing" aria-hidden="true"><i/><i/><i/></div>}
        </div>
      </div>
    </div>
    <form className="gp-foot" data-mute={!voice.able || undefined} onSubmit={event => { event.preventDefault(); send() }}>
      {talking && <div className="gp-chips" aria-label={t.quick}>{quick.map((q, i) => asked.has(q.text) ? null : <button type="button" key={q.id}
        data-testid={'guide-ai-preset-' + (i + 1)} disabled={pending} onClick={() => choose(q)}>{q.text}</button>)}</div>}
      <p className="gp-notice" role="status" data-tone={voice.notice}>{voice.notice && t[voice.notice]}</p>
      <div className="gp-field" data-live={voice.listening || undefined}>
        <label className="gp-sr" htmlFor={inputId}>{voice.able ? t.ask : t.placeholder}</label>
        <textarea id={inputId} ref={field} rows={1} maxLength={500} value={draft} placeholder={voice.listening ? t.listening + '…' : t.placeholder} readOnly={voice.listening}
          enterKeyHint="send" autoComplete="off" data-testid="guide-ai-input" onChange={event => setDraft(event.currentTarget.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!voice.listening) send() } }}/>
        <button type="submit" className="gp-send" data-testid="guide-ai-send" aria-label={t.send} title={t.send} disabled={!draft.trim() || pending || voice.listening}><Icon d={icons.send}/></button>
      </div>
      {/* A button that can only say no is not shown: our Android application has no recognition yet. */}
      {voice.able && <button type="button" className="gp-mic" data-testid="guide-mic" aria-pressed={voice.listening} aria-label={voice.listening ? t.stop : t.mic} title={voice.listening ? t.stop : t.mic}
        disabled={pending} onClick={listen}>{voice.listening ? <span className="gp-wave" aria-hidden="true"><i/><i/><i/><i/></span> : <Icon d={icons.mic} size={28}/>}</button>}
    </form>
  </section>
}
