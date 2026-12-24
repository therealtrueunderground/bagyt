// Browser support is checked for each language. No cloud speech fallback.
export type GuideSpeechLanguage = 'ru-RU' | 'kk-KZ'
export type DictationSetup = 'checking' | 'available' | 'downloadable' | 'downloading' | 'unavailable'
type Options = { langs: GuideSpeechLanguage[]; processLocally: true }
interface LocalRecognition {
  lang: string
  processLocally: boolean
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}
export interface RecognitionEngine {
  new(): LocalRecognition
  available?(options: Options): Promise<string>
  install?(options: Options): Promise<boolean>
}
type SpeechWindow = Window & { SpeechRecognition?: RecognitionEngine; webkitSpeechRecognition?: RecognitionEngine }

/**
 * Android WebView offers the interface but has nothing behind it: one question about a language
 * ends the renderer, and the whole application closes with it. That is our own Android application
 * and every page opened inside a messenger. Chrome itself has no "Version/4.0" in its name.
 */
export const androidWebView = (agent: string) => /Android/.test(agent) && /; wv\)|Version\/\d+\.\d+ Chrome\//.test(agent)

export function browserRecognition(): RecognitionEngine | undefined {
  if (typeof window === 'undefined' || !window.isSecureContext || androidWebView(navigator.userAgent)) return undefined
  try {
    const host = window as SpeechWindow
    return host.SpeechRecognition ?? host.webkitSpeechRecognition
  } catch { return undefined }
}

export async function dictationStatus(engine: RecognitionEngine | undefined, language: GuideSpeechLanguage): Promise<DictationSetup> {
  try {
    if (!engine?.available || !('processLocally' in engine.prototype)) return 'unavailable'
    const result = await engine.available({ langs: [language], processLocally: true })
    if (result === 'available') return result
    if ((result === 'downloadable' || result === 'downloading') && engine.install) return result
  } catch {
    // Permissions Policy, unsupported BCP-47 tag, or speech service disabled.
  }
  return 'unavailable'
}

export async function prepareDictation(engine: RecognitionEngine | undefined, language: GuideSpeechLanguage): Promise<DictationSetup> {
  try {
    if (!engine?.install || !('processLocally' in engine.prototype)) return 'unavailable'
    if (await engine.install({ langs: [language], processLocally: true })) return dictationStatus(engine, language)
  } catch {
    // No remote fallback even if install or permissions fail.
  }
  return 'unavailable'
}

export function localVoice(voices: readonly SpeechSynthesisVoice[], language: GuideSpeechLanguage) {
  const candidates = voices.filter(voice => voice.localService && voice.lang.toLowerCase().split(/[-_]/)[0] === language.slice(0, 2))
  return candidates.find(voice => voice.lang.toLowerCase().replace('_', '-') === language.toLowerCase()) ?? candidates[0]
}

export type SpeechFailure = 'permission' | 'unavailable' | 'empty' | 'failed'
export function dictate(
  engine: RecognitionEngine | undefined, language: GuideSpeechLanguage,
  accept: (transcript: string) => void, fail: (reason: SpeechFailure) => void,
  /** Words that are still being recognised, for a field that fills up while the learner speaks. */
  partial?: (transcript: string) => void,
): () => void {
  if (!engine || !('processLocally' in engine.prototype)) {
    fail('unavailable')
    return () => {}
  }
  try {
    const speech = new engine()
    speech.lang = language
    speech.processLocally = true
    if (!speech.processLocally) {
      fail('unavailable')
      return () => {}
    }
    speech.continuous = false
    speech.interimResults = !!partial
    let live = true, heard = ''
    const finish = () => {
      if (!live) return
      live = false
      speech.onresult = speech.onerror = speech.onend = null
      try { speech.abort() } catch { /* already stopped */ }
    }
    speech.onresult = event => {
      if (!live) return
      const text = (partial ? Array.from(event.results, row => row[0]?.transcript ?? '').join(' ').replace(/\s+/g, ' ') : event.results[0]?.[0]?.transcript)?.trim()
      if (partial && !event.results[event.results.length - 1]?.isFinal) {
        heard = (text ?? '').slice(0, 500)
        if (heard) partial(heard)
        return
      }
      finish()
      if (text) accept(text.slice(0, 500))
      else fail('empty')
    }
    speech.onerror = ({ error }) => {
      if (!live) return
      finish()
      if (error === 'not-allowed' || error === 'audio-capture') fail('permission')
      else if (error === 'no-speech') fail('empty')
      else if (error === 'service-not-allowed' || error === 'language-not-supported') fail('unavailable')
      else fail('failed')
    }
    speech.onend = () => {
      if (!live) return
      finish()
      if (heard) accept(heard)
      else fail('empty')
    }
    try {
      speech.start()
    } catch {
      finish()
      fail('failed')
    }
    return finish
  } catch {
    fail('unavailable')
    return () => {}
  }
}
