import { invoke } from '@tauri-apps/api/core'

type Status = { configured: boolean; model: string }
type Message = { role: 'user' | 'assistant'; text: string }

/**
 * Desktop Bagyt AI bridge. The OpenAI key stays in the native host (OPENAI_API_KEY
 * from the project's .env); rejections are short codes such as 'auth' or 'network'.
 */
export function nativeGuideAi(call = invoke) {
  return {
    status: () => call<Status>('ai_status'),
    ask: (request: { instructions: string; messages: Message[] }) => call<string>('ai_ask', { request }),
  }
}
