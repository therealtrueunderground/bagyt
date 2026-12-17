import {useState} from 'react'
import type {RefObject} from 'react'
import {readingChapterItems} from './reading-catalog'
import type {ReaderChapter} from './reading-catalog'
import type {ReadingLocale} from './readingCore'

export function ReadingFolio({kind}:{kind:'shelf'|'classic'|'letter'|'personal'}){
 return <svg className="bgr-folio-art" viewBox="0 0 180 136" fill="none" aria-hidden="true" focusable="false">
  <path d="M13 118h154M23 110V25m134 85V25" stroke="currentColor" opacity=".23" strokeDasharray="3 4"/>
  {kind==='shelf'?<>
   <path d="M90 26c-16-13-40-15-67-8v84c24-5 47-3 67 10 20-13 43-15 67-10V18c-27-7-51-5-67 8Z" fill="var(--bgr-folio-fill)" stroke="currentColor" strokeWidth="2"/>
   <path d="M90 26v86M34 39c15-2 28-1 43 6m-43 8c15-2 28-1 43 6m-43 8c15-2 28-1 43 6m26-18c16-7 29-8 43-6m-43 16c16-7 29-8 43-6" stroke="currentColor" strokeWidth="1.1"/>
   <path d="M127 17v61l-8-5-8 5V17" fill="currentColor" opacity=".25"/>
   <circle cx="127" cy="95" r="3" fill="currentColor"/>
  </>:kind==='classic'?<>
   <path d="M56 17h73v95H49V25a8 8 0 0 1 7-8Z" fill="var(--bgr-folio-fill)" stroke="currentColor" strokeWidth="1.8"/>
   <path d="M57 17v95m9-73h52M66 91h52" stroke="currentColor" strokeWidth="1.3"/>
   <path d="M91 46c-2 10-9 15-17 17 9 3 15 8 17 17 3-9 9-14 18-17-9-2-15-8-18-17Z" stroke="currentColor" strokeWidth="1.6"/>
  </>:kind==='letter'?<>
   <path d="m38 39 98-6 5 66-98 6Z" fill="var(--bgr-folio-fill)" stroke="currentColor" strokeWidth="1.8"/>
   <path d="m39 42 49 31 47-37M44 103l35-31m20 0 41 25" stroke="currentColor" strokeWidth="1.4"/>
   <path d="M88 77c-4-1-8-4-7-9 1-5 6-7 11-5 5 2 6 7 4 11-1 3-5 4-8 3Z" fill="currentColor" opacity=".6"/>
  </>:<>
   <path d="M55 20h55l16 16v79H55Z" fill="var(--bgr-folio-fill)" stroke="currentColor" strokeWidth="1.8"/>
   <path d="M109 20v17h17M67 53h46m-46 14h34M67 81h46m-46 14h23" stroke="currentColor" strokeWidth="1.3"/>
   <path d="m48 31-7 1v70" stroke="currentColor" strokeWidth="1.3" opacity=".5"/>
  </>}
 </svg>
}

export function ReadingChapterFinder({locale,entries,page,input,onChoose}:{
 locale:ReadingLocale;entries:readonly ReaderChapter[];page:number;input:RefObject<HTMLInputElement|null>;onChoose:(index:number)=>void
}){
 const t=(ru:string,kk:string)=>locale==='kk'?kk:ru
 const [query,setQuery]=useState('')
 const result=readingChapterItems(entries,page,query)
 return <div className="bgr-chapter-finder">
  <label>{t('По названию или номеру в книге','Атауы не кітаптағы нөмірі бойынша')}
   <input ref={input} type="search" data-testid="reading-chapter-query" maxLength={120} value={query}
    onChange={e=>setQuery(e.currentTarget.value)}/>
  </label>
  <p role="status" className="bgr-caption" data-reading-chapter-count>
   {result.filtered?t('Найдено глав','Табылған тарау')+': '+result.matches:t('Ближайшие главы','Жақын тараулар')+' · '+result.chapterCount}
  </p>
  {!result.entries.length&&<p>{t('Ничего не найдено. Попробуй короткое название или порядковый номер.','Ештеңе табылмады. Қысқа атауды не реттік нөмірін жазып көр.')}</p>}
  {result.matches>result.entries.length&&<p>{t('Уточни поиск, чтобы увидеть нужную главу.','Қажет тарауды көру үшін іздеуді нақтыла.')}</p>}
  <ol className="bgr-chapter-results">
   {result.entries.map(entry=>{
    const prefix=entry.ordinal+'. '
    const heading=entry.heading.startsWith(prefix)?entry.heading.slice(prefix.length):entry.heading
    return <li key={entry.index}>
     <button type="button" data-reading-chapter-destination={entry.index} aria-current={entry.current?'location':undefined}
      aria-label={prefix+heading} onClick={()=>onChoose(entry.index)}>
      <span className="bgr-chapter-number" aria-hidden="true">{entry.ordinal}</span>
      <span data-reading-chapter-label>{heading}</span>
     </button>
    </li>
   })}
  </ol>
 </div>
}
