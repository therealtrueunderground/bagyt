import { useEffect, useRef, useState } from 'react'
import map from './media/lunar-lroc.jpg'
import { compareMoonPositions, lunarCycle, lunarLight, lunarSample } from './flagship-moon-model'
import type { Language } from './model'

const words = {
  ru:{ title:'Почему меняется форма Луны?', intro:'Луна остаётся шаром. С Земли мы видим разную часть её освещённой стороны.',
    step:'Доля цикла', new:'Новолуние', first:'Первая четверть', full:'Полнолуние', third:'Последняя четверть',
    percent:'Освещённая доля видимого диска', day:'сут.', save:'Запомнить для сравнения', forget:'Очистить сравнение',
    ask:'Найди две разные фазы с одинаковой освещённой долей. С какой стороны виден свет?',
    lighting:{dark:'В модели не видна освещённая часть.',whole:'В модели освещён весь диск.',right:'В модели светлая часть справа.',left:'В модели светлая часть слева.'},
    comparison:{same:'Это та же фаза. Выбери другое положение.',mirrored:'Доля одинаковая, но светлые стороны противоположны.',different:'Освещённые доли различаются.'},
    limit:'Модель показывает вид с севера в условной ориентации. Фазы не предсказываются по календарной дате. Затмения, наклон орбиты и покачивание видимого диска не моделируются.',
    source:'NASA · как увидеть фазы', material:'NASA SVS / LROC · Ernie Wright, Noah Petro', waiting:'Поверхность загружается, доля света уже рассчитана.',
    fallback:'Текстура недоступна. Доля света и форма по-прежнему вычисляются.'},
  kk:{ title:'Ай пішіні неге өзгереді?', intro:'Ай шар пішінін сақтайды. Жерден жарық түскен бөлігінің әртүрлі үлесін көреміз.',
    step:'Цикл үлесі', new:'Жаңа ай', first:'Бірінші ширек', full:'Толған ай', third:'Соңғы ширек',
    percent:'Көрінетін дискінің жарықтанған үлесі', day:'тәул.', save:'Салыстыру үшін белгілеу', forget:'Салыстыруды өшіру',
    ask:'Жарықтанған үлесі бірдей екі түрлі фазаны тап. Жарық қай жағынан көрінеді?',
    lighting:{dark:'Модельде жарық бөлігі көрінбейді.',whole:'Модельде диск түгел жарық.',right:'Модельде жарық бөлігі оң жақта.',left:'Модельде жарық бөлігі сол жақта.'},
    comparison:{same:'Бұл сол фаза. Басқа орынды таңда.',mirrored:'Жарықтанған үлес бірдей, бірақ жарық бөліктер қарама-қарсы жақта.',different:'Жарықтанған үлестер әртүрлі.'},
    limit:'Үлгіде солтүстіктен қараған шартты көрініс берілген. Фазалар күнтізбе бойынша болжанбайды. Тұтылу, орбита көлбеулігі және көрінетін дискінің тербелуі есептелмейді.',
    source:'NASA · Ай фазаларын бақылау', material:'NASA SVS / LROC · Ernie Wright, Noah Petro', waiting:'Бет жүктелуде, жарық үлесі есептелді.',
    fallback:'Бет суреті қолжетімсіз. Жарық үлесі мен пішіні бұрынғыдай есептеледі.'},
} as const
const phases = [['new',0],['first',25],['full',50],['third',75]] as const
const size = 256
type Texture = ImageData|false|undefined

export function FlagshipMoon({language}:{language:Language}) {
  const t=words[language]
  const [value,setValue]=useState(25)
  const [comparison,setComparison]=useState<number>()
  const [texture,setTexture]=useState<Texture>()
  const canvas=useRef<HTMLCanvasElement>(null)
  const light=lunarLight(value/100)
  const lit=(n:number)=>n===0||n===100?'dark':n===50?'whole':n<50?'right':'left'
  const pct=(x:number)=>Intl.NumberFormat(language,{style:'percent',maximumFractionDigits:1}).format(x)
  const days=(x:number)=>Intl.NumberFormat(language,{maximumFractionDigits:2}).format(x*lunarCycle/100)
  useEffect(()=>{
    let current=true
    const material=new Image()
    material.onload=()=>{
      if(!current)return
      try {
        const src=document.createElement('canvas')
        src.width=material.naturalWidth;src.height=material.naturalHeight
        const pixels=src.getContext('2d')
        if(!pixels){setTexture(false);return}
        pixels.drawImage(material,0,0)
        setTexture(pixels.getImageData(0,0,src.width,src.height))
      } catch {setTexture(false)}
    }
    material.onerror=()=>{if(current)setTexture(false)}
    material.src=map
    return ()=>{current=false}
  },[])
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d')
    if(!ctx)return
    const frame=requestAnimationFrame(()=>{
      const out=ctx.createImageData(size,size)
      for(let row=0;row<size;row++)for(let col=0;col<size;col++){
        const point=lunarSample((col+.5-size/2)/(size/2-3),(size/2-row-.5)/(size/2-3))
        if(!point)continue
        const {x,z,u,v}=point
        // A thin dusk fill makes the silhouette legible, never counted in
        // the reported illuminated fraction; the boundary follows the dot product.
        const strength=.042+.958*Math.pow(Math.max(0,light.x*x+light.z*z),.44)
        const i=(row*size+col)*4
        const sample=texture ? (Math.min(texture.height-1,Math.floor(v*texture.height))*texture.width+
          Math.min(texture.width-1,Math.floor(u*texture.width)))*4 : 0
        for(let c=0;c<3;c++)out.data[i+c]=(texture ? texture.data[sample+c]??145 : 150)*strength
        out.data[i+3]=255
      }
      ctx.putImageData(out,0,0)
    })
    return ()=>cancelAnimationFrame(frame)
  },[light.x,light.z,texture])
  return <section className="bs-moon" data-flagship-moon>
    <div className="bs-moon-scene">
      <canvas ref={canvas} width={size} height={size} aria-hidden="true"/>
      <p data-moon-light={light.illuminated.toFixed(6)} data-moon-side={lit(value)} aria-live="polite"><strong>{pct(light.illuminated)}</strong> {t.percent}. {t.lighting[lit(value)]}</p>
    </div>
    <div className="bs-moon-notes">
      <h3>{t.title}</h3><p>{t.intro}</p>
      <label>{t.step} · {days(value)} {t.day}
        <input type="range" min={0} max={100} value={value} onChange={e=>setValue(e.target.valueAsNumber)} data-moon-days/>
      </label>
      <div className="bs-moon-phases">
        {phases.map(([phase,at])=><button type="button" key={phase} className="v1-btn" data-moon-phase={phase} aria-pressed={value===at} onClick={()=>setValue(at)}>{t[phase]}</button>)}
      </div>
      {comparison!==undefined && <p data-moon-comparison={compareMoonPositions(comparison,value)} aria-live="polite">{days(comparison)} {t.day} · {pct(lunarLight(comparison/100).illuminated)} · {t.lighting[lit(comparison)]} ↔ {days(value)} {t.day} · {pct(light.illuminated)} · {t.lighting[lit(value)]} <strong>{t.comparison[compareMoonPositions(comparison,value)]}</strong></p>}
      <p>{t.ask}</p>
      <div className="bs-moon-phases">
        <button type="button" className="v1-btn" onClick={()=>setComparison(value)}>{t.save}</button>
        {comparison!==undefined && <button type="button" className="v1-btn" onClick={()=>setComparison(undefined)}>{t.forget}</button>}
      </div>
      <p><a href="#learn/moon-phases" data-moon-to-explanation>
        {language==='ru'?'Фаза или затмение? Открыть объяснение':'Фаза ма, тұтылу ма? Түсіндірмені ашу'}</a></p>
      {texture===undefined && <p role="status">{t.waiting}</p>}{texture===false && <p role="status">{t.fallback}</p>}
      <details><summary>{language==='ru'?'Границы модели и источники':'Үлгі шегі және дереккөздер'}</summary>
        <p>{t.limit}</p>
        <p><a href="https://science.nasa.gov/moon/daily-moon-guide/" target="_blank" rel="noreferrer">{t.source}</a> · <a href="https://svs.gsfc.nasa.gov/4720/" target="_blank" rel="noreferrer">{t.material}</a></p>
      </details>
      <details><summary>{language==='ru'?'Попробуй вне BAĞYT':'BAĞYT-тан тыс байқап көр'}</summary>
        <p>{language==='ru'?'Если вечером видна Луна, зарисуй освещённую часть и через несколько дней сравни с новым наброском. Если облачно, можно пропустить.':
          'Егер кешке Ай көрінсе, жарық бөлігін қағазға сал. Бірнеше күннен кейін жаңа нобаймен салыстыр. Бұлтты болса, өткізіп жіберуге болады.'}</p>
      </details>
      <p><a href="#home">{language==='ru'?'Вернуться к выбору':'Таңдау бетіне оралу'}</a></p>
    </div>
  </section>
}
