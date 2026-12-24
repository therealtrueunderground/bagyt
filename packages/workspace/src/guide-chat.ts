import { useEffect, useRef, useState } from 'react'
import { useSchool } from './school-client.mjs'
import { aiConversation, aiFailure, aiInstructions } from './guide-ai-core'
import type { AiMessage, AiStatus, AiTopic, GuideAiBridge } from './guide-ai-core'
import type { GuideContext } from './guide-core'

/** Model replies are shown as plain text; drop the most common Markdown marks. */
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^#+\s*/gm, '')
  .replace(/\\[()[\]]/g, '').replace(/\\(?:cdot|times)/g, '×').replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 / $2').replace(/\\text\{([^{}]*)\}/g, '$1').trim()

/** The least a prepared answer needs. A look may add buttons of its own to it. */
export interface Prepared { text: string }
export type Bubble<T extends Prepared> = AiMessage & { id: number; local?: boolean; prepared?: T }

/**
 * One conversation with Bagyt AI: the model answers when there is a key and a connection,
 * otherwise the prepared answer of the page does. The two are never mixed up in the history.
 */
export function useGuideChat<T extends Prepared>(bridge: GuideAiBridge | undefined, context: GuideContext, topic: AiTopic) {
  const [status, setStatus] = useState<AiStatus | undefined>(bridge ? undefined : { configured: false, model: '' })
  const [messages, setMessages] = useState<Bubble<T>[]>([])
  const [pending, setPending] = useState(false)
  const alive = useRef(true)
  const nextId = useRef(1)
  const login = useSchool().user?.login
  useEffect(() => {
    alive.current = true
    bridge?.status().then(next => { if (alive.current) setStatus(next) },
      () => { if (alive.current) setStatus({ configured: false, model: '' }) })
    return () => { alive.current = false }
    // On a shared server the helper opens with an account, so ask again after signing in.
  }, [bridge, login])

  // Without a key or connection the chat still answers with the built-in guide hint.
  // The reason is logged for the person running the app, not shown to the learner.
  async function ask(question: string, prepared: (question: string) => T) {
    const text = question.trim().slice(0, 500)
    if (!text || pending) return
    const history: AiMessage[] = messages.filter(m => !m.local).map(({ role, text }) => ({ role, text }))
    setMessages(list => [...list, { id: nextId.current++, role: 'user', text }])
    setPending(true)
    let reply = ''
    if (bridge && status?.configured) {
      try {
        reply = plain(await bridge.ask({ instructions: aiInstructions(context, topic), messages: aiConversation(history, text) }))
      } catch (error) {
        console.warn('Bagyt AI: OpenAI недоступен (' + aiFailure(error) + '), ответ из локальных подсказок.')
      }
    } else {
      if (bridge) console.warn('Bagyt AI: нет OPENAI_API_KEY в .env, ответ из локальных подсказок.')
      await new Promise(resolve => setTimeout(resolve, 450))
    }
    if (!alive.current) return
    setPending(false)
    if (reply) setMessages(list => [...list, { id: nextId.current++, role: 'assistant', text: reply }])
    else tell(prepared(text))
  }
  /** A prepared answer that needs no question, like the next step of a hint. */
  function tell(prepared: T) {
    setMessages(list => [...list, { id: nextId.current++, role: 'assistant', text: prepared.text, local: true, prepared }])
  }
  return { status, messages, pending, ask, tell, clear: () => setMessages([]) }
}
