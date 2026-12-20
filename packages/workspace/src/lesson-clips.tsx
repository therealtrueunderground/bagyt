import { useState } from 'react'
import { clipEmbed, clipLength, clipsFor, lessonKey, stamp } from './lesson-clips-data'
import './lesson-clips.css'

type Locale = 'ru' | 'kk'

/** Web build only: Desktop and Mobile run inside Tauri and keep their own text-first lessons. */
const isWeb = (platform?: string) => platform ? platform === 'web'
  : typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window)

/** The lesson's single rule in a frame (Coursera-style "key idea"). */
export function LessonKey({ place, locale }: { place: string; locale: Locale }) {
  const key = lessonKey(place)
  if (!key) return null
  return <div className="bg-key" data-lesson-key={place}>
    <strong>{key.rule[locale]}</strong>
    <p>{key.note[locale]}</p>
  </div>
}

export const hasLessonKey = (place: string) => !!lessonKey(place)

/**
 * CS50-style mini player: the first clip is ready on screen with its cover; one
 * click loads YouTube (privacy-enhanced mode) and plays only the checked interval.
 */
export function LessonClips(props: { place: string; locale: Locale; platform?: string }) {
  // Keyed by place: a new lesson or lab never inherits the previous player state.
  return <ClipPlayer key={props.place} {...props}/>
}

function ClipPlayer({ place, locale, platform }: { place: string; locale: Locale; platform?: string }) {
  const clips = clipsFor(place)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  if (!clips.length || !isWeb(platform)) return null
  const clip = clips[index]!
  const title = clip.title[locale]
  const range = stamp(clip.start) + '–' + stamp(clip.end)
  const ru = locale === 'ru'
  return <section className="bg-clip" data-lesson-clip={place} aria-label={(ru ? 'Видео: ' : 'Бейне: ') + title}>
    <div className="bg-clip__frame">
      {playing
        ? <iframe key={clip.youtubeId + clip.start} src={clipEmbed(clip, locale, true)} title={title + ' · YouTube'}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen data-lesson-clip-player/>
        : <button type="button" className="bg-clip__cover" onClick={() => setPlaying(true)} data-lesson-clip-play
            style={{ backgroundImage: `url(https://i.ytimg.com/vi/${clip.youtubeId}/hqdefault.jpg)` }}>
            <span className="bg-clip__play" aria-hidden="true"/>
            <span className="bg-clip__label"><strong>{title}</strong><small>{range} · {clipLength(clip)}</small></span>
          </button>}
    </div>
    {clips.length > 1 && <ol className="bg-clip__chapters">
      {clips.map((c, i) => <li key={c.youtubeId + c.start}>
        <button type="button" aria-current={i === index || undefined} data-lesson-clip-chapter={i}
          onClick={() => { setIndex(i); setPlaying(true) }}>
          <time>{stamp(c.start)}</time><span>{c.title[locale]}</span><small>{clipLength(c)}</small>
        </button>
      </li>)}
    </ol>}
    {clips.length === 1 && <p className="bg-clip__caption">{title} · {clipLength(clip)}</p>}
    <p className="bg-clip__source">{clip.channel} · YouTube · {range}</p>
  </section>
}
