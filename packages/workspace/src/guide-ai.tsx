import { useEffect, useId, useRef, useState } from 'react'
import { Bars } from './bars'
import { SnowField } from './winter'
import { useGuideChat } from './guide-chat'
import { answerFor, initialTurn } from './guide-core'
import type { GuideContext } from './guide-core'
import { aiPresets, aiTopic } from './guide-ai-core'
import type { GuideAiBridge } from './guide-ai-core'

const labels = {
  ru: {
    title: 'Bagyt AI', subtitle: 'Направляет к ответу', clear: 'Новый чат',
    hello: 'Привет! Я Bagyt AI. Готовый ответ не скажу, но помогу найти к нему путь.',
    try: 'Попробуй спросить', placeholder: 'Спроси Bagyt AI…', send: 'Отправить',
    typing: 'Bagyt AI думает', you: 'Ты', sees: 'Видит задание и твой ответ',
  },
  kk: {
    title: 'Bagyt AI', subtitle: 'Жауапқа бағыттайды', clear: 'Жаңа чат',
    hello: 'Сәлем! Мен Bagyt AI. Дайын жауапты айтпаймын, бірақ оған жол табуға көмектесемін.',
    try: 'Сұрап көр', placeholder: 'Bagyt AI-дан сұра…', send: 'Жіберу',
    typing: 'Bagyt AI ойланып жатыр', you: 'Сен', sees: 'Тапсырма мен жауабыңды көреді',
  },
}

export function GuideAiChat({ bridge, context }: { bridge: GuideAiBridge; context: GuideContext }) {
  const t = labels[context.locale]
  const inputId = useId()
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const topic = aiTopic(context.section, typeof window === 'undefined' ? '' : window.location.hash)
  const presets = aiPresets(context.locale, topic, context.work)

  const { status, messages, pending, ask: send, clear } = useGuideChat(bridge, context, topic)
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, pending])

  async function ask(question: string) {
    if (!question.trim() || pending) return
    setDraft('')
    await send(question, text => ({ text: context.work?.slip ?? answerFor(context, initialTurn(context, text)) }))
  }

  const asked = new Set(messages.filter(m => m.role === 'user').map(m => m.text))
  return <section className="bg-ai" data-testid="guide-ai" lang={context.locale}
    data-ai-state={status === undefined ? 'checking' : status.configured ? 'on' : 'off'}>
    <header className="bg-ai__head wn-night"><SnowField most={26}/>
      <span className="bg-ai__avatar"><Bars pose="head" size={26}/></span>
      <div>
        <strong>{t.title}</strong>
        <small data-ai-sees={context.work ? 'task' : undefined}>{context.work ? t.sees : t.subtitle}</small>
      </div>
      {messages.length > 0 && <div className="bg-ai__head-actions">
        <button type="button" onClick={() => {
          clear()
          // This button disappears with the messages; keep the keyboard inside the chat.
          composer.current?.focus()
        }} data-testid="guide-ai-clear" aria-label={t.clear} title={t.clear}>
          <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>}
    </header>
    <div className="bg-ai__log" ref={log} role="log" aria-live="polite" data-testid="guide-ai-log">
      <div className="bg-ai__msg bg-ai__msg--bot"><span className="bg-ai__avatar"><Bars pose="head" size={26}/></span>
        <p className="bg-ai__bubble">{t.hello}</p></div>
      {messages.map(m => <div key={m.id} className={'bg-ai__msg bg-ai__msg--' + (m.role === 'user' ? 'me' : 'bot')}
        data-testid={m.role === 'user' ? 'guide-ai-question' : 'guide-ai-reply'} data-local={m.local || undefined}>
        {m.role === 'assistant' && <span className="bg-ai__avatar"><Bars pose="head" size={26}/></span>}
        <div className="bg-ai__bubble">
          <span className="bg-ai__who">{m.role === 'user' ? t.you : t.title}</span>
          <p>{m.text}</p>
        </div>
      </div>)}
      {pending && <div className="bg-ai__msg bg-ai__msg--bot" data-testid="guide-ai-typing">
        <span className="bg-ai__avatar"><Bars pose="head" size={26}/></span>
        <p className="bg-ai__bubble bg-ai__typing" aria-label={t.typing}><i /><i /><i /></p></div>}
    </div>
    <div className="bg-ai__chips" aria-label={t.try}>
      {messages.length === 0 && <small>{t.try}</small>}
      {presets.map((q, i) => asked.has(q) ? null : <button type="button" key={q} disabled={pending} data-testid={'guide-ai-preset-' + (i + 1)}
        onClick={() => void ask(q)}>{q}</button>)}
    </div>
    <form className="bg-ai__composer" onSubmit={e => { e.preventDefault(); void ask(draft) }}>
      <label htmlFor={inputId} className="bg-ai__sr">{t.placeholder}</label>
      <textarea id={inputId} ref={composer} rows={1} maxLength={500} value={draft} placeholder={t.placeholder}
        data-testid="guide-ai-input" onChange={e => setDraft(e.currentTarget.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(draft) } }} />
      <button type="submit" className="bg-ai__send" disabled={!draft.trim() || pending} aria-label={t.send} title={t.send}
        data-testid="guide-ai-send">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
      </button>
    </form>
  </section>
}
