import {useLayoutEffect,useRef,useState} from 'react'
import {readingCopy,type Guide,type GuideLanguage} from './guide-model'

const words = {
  ru:{heading:'Текст для чтения',lang:'Язык текста',stop:'Остановка',page:'Страница',
    noText:'Запиши хотя бы одну реплику и сохрани проект.',failed:'Не удалось открыть страницу.',
    back:'Назад',next:'Дальше',only:'На снимок попадёт только эта страница, без заметок и другой версии.'},
  kk:{heading:'Оқуға арналған мәтін',lang:'Мәтін тілі',stop:'Аялдама',page:'Бет',
    noText:'Кемінде бір сөйлем жазып, жобаны сақта.',failed:'Бет ашылмады.',
    back:'Артқа',next:'Алға',only:'Суретте осы бет қана көрінеді. Жазбаларың мен басқа тілдегі мәтін қосылмайды.'}
}
const font = '500 38px system-ui, sans-serif'
const perPage = 8

// Stage one spoken passage as a reading page, never editorial notes or private cues.
// Preserve paragraph breaks; hard-wrap long words by grapheme where supported.
function wrap(ctx:CanvasRenderingContext2D, text:string) {
  const lines:string[] = []
  const segments = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined,{granularity:'grapheme'}) : null
  for (const paragraph of text.split(/\r\n?|\n/u)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? line+' '+word : word
      if (ctx.measureText(next).width <= 856) { line = next; continue }
      if (line) lines.push(line)
      line = ''
      const letters = segments ? Array.from(segments.segment(word),s => s.segment) : Array.from(word)
      for (const letter of letters) {
        if (line && ctx.measureText(line+letter).width > 856) { lines.push(line); line = '' }
        line += letter
      }
    }
    lines.push(line)
  }
  return lines
}

export function paintReadingPage(ctx:CanvasRenderingContext2D,source:GuideLanguage,index:number,text:string,page:number){
  ctx.font = font
  const lines = wrap(ctx,text)
  const count = Math.ceil(lines.length/perPage)
  const current = lines.slice(page*perPage,(page+1)*perPage)
  ctx.fillStyle = '#f5f3ec'
  ctx.fillRect(0,0,960,560)
  ctx.fillStyle = '#214dcc'
  ctx.fillRect(52,40,48,6)
  ctx.font = '700 23px system-ui, sans-serif'
  ctx.fillText(words[source].stop+' '+(index+1),52,84)
  ctx.textAlign = 'right'
  ctx.fillText((source === 'kk' ? 'Қазақша' : 'Русский')+'   ·   '+(page+1)+' / '+count,908,84)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#172331'
  ctx.font = font
  current.forEach((row,i) => ctx.fillText(row,52,148+i*51,856))
  return {count,current}
}

function Page({lang,source,index,text}:{
  lang:GuideLanguage; source:GuideLanguage; index:number; text:string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [page,setPage] = useState(0)
  const [pages,setPages] = useState(0)
  const [spoken,setSpoken] = useState('')
  const t = words[lang]
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) { setPages(-1); return }
    const {count,current}=paintReadingPage(ctx,source,index,text,page)
    setPages(count)
    setSpoken(current.join('\n'))
  },[source,index,text,page])
  return <>
    {pages < 0 ? <p role="alert">{t.failed}</p> :
      <canvas ref={canvas} width={960} height={560} role="img" lang={source}
        aria-label={spoken} data-guide-canvas={pages > 0 && spoken.trim() ? 'live' : undefined}/>}
    {pages > 1 && <div className="vf-actions">
      <button className="v1-btn" type="button" disabled={!page} onClick={()=>setPage(page-1)}>{t.back}</button>
      <span aria-live="polite">{t.page} {page+1} / {pages}</span>
      <button className="v1-btn" type="button" disabled={page+1>=pages} onClick={()=>setPage(page+1)}>{t.next}</button>
    </div>}
  </>
}

export function ReadingCanvas({guide,lang}:{guide:Guide;lang:GuideLanguage}) {
  const t = words[lang]
  const [wanted,setWanted] = useState(lang)
  const [stop,setStop] = useState(0)
  const other = wanted==='ru'?'kk':'ru'
  const source = guide.stops.some(s=>s[wanted].trim()) ? wanted : other
  const lines = readingCopy(guide,source).lines
  const index = lines[stop] ? stop : lines.findIndex(Boolean)
  const text = lines[index]
  if (!text) return <p>{t.noText}</p>
  return <section className="vf-reading" aria-label={t.heading}>
    <div className="vf-actions">
      <label>{t.lang}<select value={source} onChange={e=>setWanted(e.target.value==='kk'?'kk':'ru')}>
        <option lang="ru" value="ru" disabled={!guide.stops.some(s=>s.ru.trim())}>Русский</option>
        <option lang="kk" value="kk" disabled={!guide.stops.some(s=>s.kk.trim())}>Қазақша</option>
      </select></label>
      <label>{t.stop}<select value={index} onChange={e=>setStop(Number(e.target.value))}>
        {lines.map((line,i)=>line && <option key={i} value={i}>{i+1}</option>)}
      </select></label>
    </div>
    <Page key={source+':'+index+':'+text} lang={lang} source={source} index={index} text={text}/>
    <p>{t.only}</p>
  </section>
}
