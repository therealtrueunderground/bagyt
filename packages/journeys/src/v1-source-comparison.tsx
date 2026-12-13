import { useId, useRef, useState } from 'react'
import type { Language } from './model'
import { captionFor, excerpts } from './v1-reading'
import type { Detail, Selection } from './v1-reading'
import './v1-source-comparison.css'

const labels = {
  ru: {
    choose: 'Выбери стихотворение', original: 'Строки поэта', keep: 'Что оставить в подписи?',
    summary: 'Пересказ отрывка · редакция BAĞYT',
    why: 'Когда хватит подписи?',
    explanation: 'Для выбора рисунка достаточно узнать, что на нём. А чтобы прочесть отрывок со сцены, сверь слова и ритм с оригиналом. Даже точный пересказ нельзя выдавать за цитату.',
    next: 'Сравнить с другим стихотворением', source: 'Источник', check: 'Подчёркнуты выбранные детали.', plain: 'Осталось краткое описание пейзажа.'
  },
  kk: {
    choose: 'Өлеңді таңда', original: 'Өлең жолдары', keep: 'Сурет астындағы жазуда нені қалдырасың?',
    summary: 'Үзіндінің қысқаша мазмұны · BAĞYT редакциясы',
    why: 'Қысқа жазу қашан жеткілікті?',
    explanation: 'Суретті таңдау үшін онда не бейнеленгенін білу жеткілікті. Ал сахнада өлең оқығың келсе, сөзі мен ырғағын түпнұсқадан қара. Мазмұнын дәл жеткізсең де, оны дәйексөз деп ұсынуға болмайды.',
    next: 'Басқа өлеңмен салыстыру', source: 'Дереккөз', check: 'Таңдаған тұстарыңның асты сызылған.', plain: 'Көріністің қысқа сипаттамасы қалды.'
  }
}

const details: Detail[] = ['context', 'image']

// Both literary and museum captions distinguish context from figurative detail.
// Only the source supplies the labels and generates the preview.
export function ReadingChoices({legend, options, kept, change, hint}: {
  legend: string, options: Record<Detail,string>, kept: Selection,
  change: (next:Selection)=>void, hint: string
}) {
  return <fieldset>
    <legend>{legend}</legend>
    <div className="vr-options">
      {details.map(key => <label key={key}>
        <input type="checkbox" data-reading-detail={key} checked={kept[key]}
          onChange={event => change({...kept,[key]:event.currentTarget.checked})}/>
        {options[key]}
      </label>)}
    </div>
    <small>{hint}</small>
  </fieldset>
}

// The source language belongs to the work. A local UI language change must not
// rewrite the quotation, switch authors or reset the reader’s editorial choices.
export function SourceComparison({lang}: {lang: Language}) {
  const [source, setSource] = useState(lang)
  const [selections, setSelections] = useState<Record<Language, Selection>>({
    ru: {context:true, image:false}, kk: {context:true, image:false}
  })
  const title = useId()
  const chooser = useRef<HTMLDivElement>(null)
  const other = source === 'ru' ? 'kk' : 'ru'
  const t = labels[lang]
  const quote = excerpts[source]
  const kept = selections[source]
  return <section className="va-reading" aria-labelledby={title} data-reading={source}>
    <div ref={chooser} className="vr-authors" role="group" aria-label={t.choose}>
      {(['kk','ru'] as const).map(id => <button type="button" key={id} data-reading-work={id}
        aria-pressed={id === source} lang={id} onClick={() => setSource(id)}>
        {excerpts[id].author}
      </button>)}
    </div>
    <figure>
      <figcaption id={title}>{t.original} · <cite lang={source}>«{quote.title}»</cite></figcaption>
      <blockquote lang={source} cite={quote.url}>{quote.passage.map(({text,detail}, i) =>
        detail && kept[detail] ? <mark key={i} data-reading-mark={detail}>{text}</mark> : text)}</blockquote>
    </figure>
    <ReadingChoices legend={t.keep} kept={kept}
      options={{context:quote.labels.context[lang],image:quote.labels.image[lang]}}
      hint={kept.context||kept.image?t.check:t.plain}
      change={next=>setSelections(prev=>({...prev,[source]:next}))}/>
    <div className="vr-caption">
      <span>{t.summary}</span>
      <p role="status" aria-atomic="true" data-reading-caption="">{captionFor(source, lang, kept)}</p>
    </div>
    <details key={source} data-reading-check="">
      <summary>{quote.puzzle[lang]}</summary>
      <p>{quote.evidence[lang]}</p>
    </details>
    <details>
      <summary>{t.why}</summary>
      <p>{t.explanation}</p>
      <p>{quote.compare[lang]}</p>
      <button type="button" data-reading-compare="" onClick={() => {
        setSource(other)
        const button = chooser.current?.querySelector<HTMLButtonElement>('[data-reading-work="'+other+'"]')
        button?.focus({preventScroll:true})
        button?.scrollIntoView({block:'center'})
      }}>{t.next}</button>
    </details>
    <footer>{t.source}: <a rel="noopener noreferrer" target="_blank"
      href={quote.url}>{quote.edition[lang]}</a></footer>
  </section>
}
