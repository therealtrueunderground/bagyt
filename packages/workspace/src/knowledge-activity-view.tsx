import {useState} from 'react'
import {archives,civicRoutes,civicOutcome,colorContrast,decodePractice,recordPractice,sourceOutcome} from './knowledge-activity'
import type {PracticeDraft,PracticeSnapshot,RouteAnswer,CivicDraft,PosterDraft,SourceDraft} from './knowledge-activity'
import type {ActivityId} from './knowledge-network'
import type {NotebookPage} from './knowledge-notebook'
import type {StudyLang} from './knowledge-core'

const acceptedInteger=(raw:string,min:number,max:number)=>raw!==''&&Number.isInteger(Number(raw))&&Number(raw)>=min&&Number(raw)<=max
function CNum({label,value,min,max,change,id,error,onValidity}:{label:string;value:number;min:number;max:number;change:(n:number)=>void;id:string;error:string;onValidity:(id:string,valid:boolean)=>void}){
 const [input,setInput]=useState<string|null>(null)
 const valid=input===null||acceptedInteger(input,min,max)
 return <label>{label}<input data-field={id} aria-invalid={!valid} type="number" value={input??value} step="1" min={min} max={max}
  onChange={e=>{const raw=e.target.value,ok=acceptedInteger(raw,min,max);setInput(raw);onValidity(id,ok);if(ok)change(Number(raw))}} onBlur={()=>{if(valid)setInput(null)}}/>{!valid&&<small role="status">{error} {min}–{max}.</small>}</label>
}
type Trans=(ru:string,kk:string)=>string
function Sources({d,patch,lang,t}:{d:SourceDraft;patch:(a:Partial<SourceDraft>)=>void;lang:StudyLang;t:Trans}){
 const a=archives[d.archive]
 return <div className="kp-lab-grid">
  <section className="kp-lab-primary">
   <label>{t('Учебный архив','Оқу мұрағаты')} <select data-field="archive" value={d.archive} onChange={e=>patch({archive:e.target.value==='1'?1:0,date:0,source:'',line:'',note:''})}>{archives.map((v,i)=><option key={i} value={i}>{v.title[lang]}</option>)}</select></label>
   <p className="kp-caption">{t('Все документы здесь написаны для упражнения. Это не факты о реальном учреждении.','Мұндағы құжаттар жаттығу үшін жазылған. Бұл нақты мекеме туралы дерек емес.')}</p>
   <ol className="kp-source-list">{a.documents.map(s=><li key={s.id} data-source={s.id}>
    <div><span>{s.id}</span><time>{s.date}</time></div><h3>{s.title[lang]}</h3><p>{s.body[lang]}</p>
    <label><input data-source-choice={s.id} checked={d.source===s.id} type="radio" name="selected-source" onChange={()=>patch({source:s.id})}/> {t('Основание подписи','Жазбаның негізі')}</label>
   </li>)}</ol>
  </section>
  <section className="kp-lab-inspector">
   <h3>{a.question[lang]}</h3><fieldset><legend>{t('Какую дату укажешь?','Қай күнді көрсетесің?')}</legend>
   {a.choices.map(n=><label key={n}><input data-date={n} checked={d.date===n} type="radio" name="event-date" onChange={()=>patch({date:n})}/> {n}</label>)}</fieldset>
   <label>{t('Твоя музейная подпись','Мұражай жазбаң')} <textarea data-field="line" maxLength={180} value={d.line} onChange={e=>patch({line:e.target.value})} placeholder={t('Что произошло? На какой документ ты опираешься?','Не болды? Қай құжатқа сүйенесің?')}/></label>
   <p className="kp-caption">{t('Проверка сверяет дату и свидетельство; качество подписи оцени по точности и понятности самостоятельно.','Тексеру күн мен айғақты салыстырады; жазбаның дәлдігі мен түсініктілігін өзің бағала.')}</p>
  </section>
 </div>
}
function Routes({d,patch,lang,t,onValidity}:{d:CivicDraft;patch:(a:Partial<CivicDraft>)=>void;lang:StudyLang;t:Trans;onValidity:(id:string,ok:boolean)=>void}){
 const {rows}=civicOutcome(d), longest=Math.max(1,...rows.map(r=>r.total))
 return <div className="kp-lab-grid">
  <section className="kp-lab-primary">
   <div className="kp-route-list">{rows.map(r=><div key={r.id} className={'kp-route '+(r.blocked?'kp-route-blocked':'')} data-route={r.id}>
    <label><input data-route-choice={r.id} checked={d.choice===r.id} type="radio" name="route-choice" onChange={()=>patch({choice:r.id})}/> <strong>{r.title[lang]}</strong></label>
    <div className="kp-route-track"><div className="kp-route-bars" style={{width:r.total/longest*100+'%'}} aria-hidden="true"><span style={{flex:r.walk}}/><span style={{flex:r.wait}}/><span style={{flex:r.ride}}/></div></div>
    <p><strong data-route-total={r.id}>{r.total}</strong> {t('мин','мин')} · {t('ходьба','жаяу')} {r.walk} + {t('ожидание','күту')} {r.wait} + {t('транспорт','көлік')} {r.ride}</p>
    <p className="kp-caption">{r.stepFree?t('Без ступеней','Баспалдақсыз'):t('Есть лестница','Баспалдақ бар')}{r.blocked?' · '+(r.blocked==='stairs'?t('не подходит по доступности','қолжетімділікке сай емес'):t('дольше лимита','уақыт шегінен асады')):''}</p>
   </div>)}</div>
   <label className="kp-none"><input data-route-choice="none" checked={d.choice==='none'} type="radio" name="route-choice" onChange={()=>patch({choice:'none'})}/> {t('Ни один маршрут не подходит','Бірде-бір маршрут жарамайды')}</label>
  </section>
  <section className="kp-lab-inspector">
   <h3>{t('Условия городской задачи','Қала тапсырмасының шарттары')}</h3>
   <label><input data-field="step-free" type="checkbox" checked={d.stepFree} onChange={e=>patch({stepFree:e.target.checked})}/> {t('Нужен путь без ступеней','Баспалдақсыз жол қажет')}</label>
   <CNum id="delay" onValidity={onValidity} label={t('Задержка у библиотеки, мин','Кітапхана маңындағы кідіріс, мин')} min={0} max={20} value={d.delay} change={delay=>patch({delay})} error={t('Не применено: введи целое число','Қолданылмады: бүтін сан енгіз')}/>
   <CNum id="budget" onValidity={onValidity} label={t('Максимум времени, мин','Ең көп уақыт, мин')} min={8} max={60} value={d.budget} change={budget=>patch({budget})} error={t('Не применено: введи целое число','Қолданылмады: бүтін сан енгіз')}/>
   <p className="kp-caption">{t('Это вымышленные маршруты. Из подходящих выбери самый быстрый; при одинаковом времени верен любой из двух.','Бұл ойдан шығарылған маршруттар. Жарамдылардың ең жылдамын таңда; уақыттары тең болса, екеуінің кез келгені дұрыс.')}</p>
  </section>
 </div>
}
function Poster({d,patch,t}:{d:PosterDraft;patch:(a:Partial<PosterDraft>)=>void;t:Trans}){
 const score=colorContrast(d.foreground,d.background)!
 return <div className="kp-lab-grid">
  <section className="kp-lab-primary">
   <figure className="kp-poster-stage">
    <div className={'kp-poster '+(d.compact?'kp-poster-small':'')} style={{color:d.foreground,backgroundColor:d.background}} data-poster-preview>
     <span>{t('Открытая мастерская','Ашық шеберхана')}</span><strong>{d.headline||t('Добавь заголовок','Тақырып енгіз')}</strong><p>{d.body||t('Какая деталь должна остаться заметной при уменьшении?','Кішірейткенде қай деталь көзге түсуі керек?')}</p>
    </div>
    <figcaption>{t('Превью · авторские текст и цвета; без изображений и сетевых ресурсов','Алдын ала көрініс · өз мәтінің мен түстерің; сурет пен желі жоқ')}</figcaption>
   </figure>
  </section>
  <section className="kp-lab-inspector">
   <h3>{t('Макет и контроль','Макет пен тексеру')}</h3>
   <label>{t('Заголовок','Тақырып')} <input data-field="headline" maxLength={65} value={d.headline} onChange={e=>patch({headline:e.target.value})}/></label>
   <label>{t('Основной текст','Негізгі мәтін')} <textarea data-field="body" maxLength={130} value={d.body} onChange={e=>patch({body:e.target.value})}/></label>
   <div className="kp-colors">
    <label>{t('Текст','Мәтін')} <input data-field="foreground" type="color" value={d.foreground} onChange={e=>patch({foreground:e.target.value})}/> <code>{d.foreground}</code></label>
    <label>{t('Фон','Фон')} <input data-field="background" type="color" value={d.background} onChange={e=>patch({background:e.target.value})}/> <code>{d.background}</code></label>
   </div>
   <label><input data-field="compact" type="checkbox" checked={d.compact} onChange={e=>patch({compact:e.target.checked})}/> {t('Показать миниатюру','Шағын көріністі көрсету')}</label>
   <output className="kp-ratio" data-contrast={score.toFixed(6)}>{score.toFixed(3)} : 1</output>
   <p className="kp-caption">{t('Порог упражнения для обычного текста — 4,5:1. Размер макета не меняет отношение цветов.','Кәдімгі мәтінге жаттығу шегі — 4,5:1. Макет өлшемі түс қатынасын өзгертпейді.')}</p>
  </section>
 </div>
}
function evaluate(d:PracticeDraft,t:Trans):{ok:boolean;text:string}{
 if(d.kind==='source-trace'){
  const status=sourceOutcome(d)
  const msg={
   pick:t('Выбери предполагаемую дату и документ, потом проверь.','Күн мен құжатты таңда, содан кейін тексер.'),
   date:t('Эта дата относится к другому событию. Найди явное указание на первое посещение или показ.','Бұл күн басқа оқиғаға тиесілі. Алғашқы келу не көрсетілімнің нақты белгісін ізде.'),
   evidence:t('Дата подходит, но выбранный документ не подтверждает событие напрямую. Сравни, что именно говорит каждый источник.','Күн жарайды, бірақ таңдалған құжат оқиғаны тікелей растамайды. Әр дереккөз нақты не айтатынын салыстыр.'),
   supported:t('Дата и свидетельство согласуются. Проверь границы вывода и допиши свою подпись.','Күн мен айғақ сәйкес. Қорытынды шегін тексеріп, өз жазбаңды толықтыр.'),
  }
  return {ok:status==='supported',text:msg[status]}
 }
 if(d.kind==='fair-route'){
  const {state,rows,answers}=civicOutcome(d),picked=rows.find(row=>row.id===d.choice)
  if(state==='pick')return {ok:false,text:t('Выбери маршрут или отметь, что подходящих нет.','Маршрутты таңда немесе жарамды нұсқа жоқ екенін белгіле.')}
  if(state==='supported')return {ok:true,text:answers[0]==='none'?t('При этих условиях ни один вариант не подходит. Зафиксируй, какое условие исключает каждый.','Бұл шартта ешбір нұсқа жарамайды. Әр нұсқаны алып тастайтын шартты жаз.'):t('Это самый быстрый из допустимых вариантов (или один из равных). Проверь решение при другой задержке.','Бұл жарамды нұсқалардың ең жылдамы (не тең нұсқалардың бірі). Басқа кідірісте шешімді тексер.')}
  if(picked?.blocked==='stairs')return {ok:false,text:t('Этот маршрут быстрее, но лестница нарушает обязательное условие. Сравни оставшиеся варианты.','Бұл жол жылдамырақ, бірақ баспалдақ міндетті шартты бұзады. Қалғандарын салыстыр.')}
  if(picked?.blocked==='budget')return {ok:false,text:t('Выбранный маршрут превышает лимит времени. Проверь сумму трёх частей.','Таңдалған жол уақыт шегінен асады. Үш бөліктің қосындысын тексер.')}
  return {ok:false,text:t('Есть более быстрый допустимый вариант. Сравни общее время, не отдельный отрезок.','Жылдамырақ жарамды нұсқа бар. Жеке бөлікті емес, жалпы уақытты салыстыр.')}
 }
 const yes=colorContrast(d.foreground,d.background)!>=4.5
 return {ok:yes,text:yes?t('Выбранная пара проходит порог 4,5:1 для обычного текста. Теперь проверь, что видно сначала при уменьшении.','Түс жұбы кәдімгі мәтін үшін 4,5:1 шегінен өтті. Енді шағын көріністе алдымен не байқалатынын тексер.'):t('Выбранная пара ниже 4,5:1. Измени текст или фон, сохрани остальные условия и сравни.','Түс жұбы 4,5:1 шегінен төмен. Мәтін не фон түсін өзгерт, қалған шартты сақтап салыстыр.')}
}
function snapshotHint(d:PracticeDraft,t:Trans,lang:StudyLang){
 if(d.kind==='source-trace')return (d.date||'—')+' · '+(d.source||'—')+' · '+(d.line||t('без подписи','жазбасыз'))
 if(d.kind==='fair-route')return (civicOutcome(d).rows.find(r=>r.id===d.choice)?.title[lang]??(d.choice==='none'?t('Ни один маршрут','Жарамды маршрут жоқ'):'—'))+' · '+t('задержка','кідіріс')+' '+d.delay+' · '+t('лимит','шек')+' '+d.budget
 return d.headline||'—'
}
function snapshotResult(s:PracticeSnapshot,t:Trans,lang:StudyLang){
 if(s.schema===1)return t('Ранее сохранены условия. Измерение не было записано.','Бұрын шарттар сақталған. Өлшем жазылмаған.')
 const m=s.measurement
 const checked=m.reviewed?'':t(' · проверка не открывалась',' · тексеру ашылмаған')
 if(m.model==='route-eligibility-v1')return m.rows.map(r=>{
  const label=civicRoutes.find(row=>row.id===r.id)?.title[lang]??r.id
  const unavailable=r.blocked==='stairs'?t('лестница','баспалдақ'):r.blocked==='budget'?t('дольше лимита','уақыт шегінен асады'):''
  return label+' '+r.total+' '+t('мин','мин')+(unavailable?' ('+unavailable+')':'')
 }).join(' · ')+checked
 if(m.model==='contrast-srgb-v1'){
  const n=new Intl.NumberFormat(lang==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:3,minimumFractionDigits:3})
  return t('Сохранённый контраст: ','Сақталған контраст: ')+n.format(m.ratio)+' : 1'+checked
 }
 return ({pick:t('Дата или источник не выбраны','Күн не дереккөз таңдалмаған'),
  date:t('Дата относится к другому событию','Күн басқа оқиғаға тиесілі'),
  evidence:t('Источник напрямую не подтверждает дату','Дереккөз күнді тікелей растамайды'),
  supported:t('Дата подтверждается выбранным свидетельством','Күнді таңдалған айғақ растайды')})[m.state]+checked
}
export function KnowledgeActivity({id,lang,page,changePage,invalidFields,onValidity,clearInvalid}:{
 id:ActivityId;lang:StudyLang;page:NotebookPage;changePage:(p:NotebookPage,intent?:string)=>boolean
 invalidFields:readonly string[];onValidity:(field:string,valid:boolean)=>void;clearInvalid:()=>void
}){
 const t:Trans=(ru,kk)=>lang==='ru'?ru:kk
 const {draft,snapshots:shelf}=page
 const [checked,setChecked]=useState(false),[status,setStatus]=useState('')
 const [title,setTitle]=useState(''),[selected,setSelected]=useState<string[]>([])
 const [inputsRevision,setInputsRevision]=useState(0)
 function change<T extends PracticeDraft>(p:Partial<T>,intent?:string){
  changePage({...page,draft:decodePractice({...draft,...p})},intent)
  if(Object.keys(p).some(key=>key!=='note'&&key!=='prediction'))setChecked(false)
  setStatus('')
 }
 function save(){
  if(!title.trim()||shelf.length>=8||invalidFields.length)return
  const n=recordPractice({id:globalThis.crypto?.randomUUID?.()??'kp'+Date.now(),title:title.trim(),date:new Date().toISOString()},draft,checked)
  if(changePage({...page,snapshots:[...shelf,n]})){setTitle('');setStatus('RECORDED')}
 }
 const result=checked&&invalidFields.length===0?evaluate(draft,t):null
 function validateField(field:string,valid:boolean){
  onValidity(field,valid)
  if(!valid){setChecked(false);setStatus('')}
 }
 const compared=shelf.filter(s=>selected.includes(s.id))
 const when=(date:string)=>new Intl.DateTimeFormat(lang==='ru'?'ru-RU':'kk-KZ',{dateStyle:'short',timeStyle:'short'}).format(new Date(date))
 return <section className="kp-lab" data-practice={id} aria-labelledby="kp-title">
  <header className="kp-lab-header"><div><span className="knowledge-eyebrow">{t('РАБОЧАЯ ТЕТРАДЬ','ЖҰМЫС ДӘПТЕРІ')}</span><h2 id="kp-title" tabIndex={-1}>{t('Проведи собственную пробу','Өз тәжірибеңді жаса')}</h2></div><p>{t('Не вводи личные данные.','Жеке дерек енгізбе.')}</p></header>
  {draft.kind==='source-trace'?<Sources lang={lang} t={t} d={draft} patch={p=>change<SourceDraft>(p)}/>
   :draft.kind==='fair-route'?<Routes key={inputsRevision} lang={lang} t={t} d={draft} onValidity={validateField} patch={p=>change<CivicDraft>(p)}/>
   :<Poster t={t} d={draft} patch={p=>change<PosterDraft>(p)}/>}
  <div className="kp-lab-taskbar">
   <label>{t('Мой прогноз перед проверкой','Тексеруге дейінгі болжамым')} <textarea data-field="prediction" maxLength={240} value={draft.prediction??''}
    onChange={e=>change({prediction:e.target.value},'knowledge-prediction')}
    placeholder={t('Какой результат ожидаю и почему?','Қандай нәтиже күтемін және неге?')}/></label>
   <button type="button" className="knowledge-button" data-practice-check disabled={invalidFields.length>0} onClick={()=>setChecked(true)}>{t('Проверить условия','Шарттарды тексеру')}</button>
   <div role="status" data-practice-result data-result={result?result.ok?'ok':'revise':undefined}>{result?.text}</div>
   {result?.ok&&draft.kind==='source-trace'&&<p className="kp-caption">{archives[draft.archive].limits[lang]}</p>}
   <label>{t('Мой вывод или ограничение','Қорытындым не шектеуім')} <textarea data-field="note" maxLength={400} value={draft.note} onChange={e=>{
    change({note:e.target.value},'knowledge-note')
   }}/></label>
   <div className="kp-save-row"><label>{t('Название снимка','Көшірме атауы')} <input data-field="snapshot-title" maxLength={60} value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <button type="button" className="knowledge-button subtle" data-practice-save disabled={!title.trim()||shelf.length>=8||invalidFields.length>0} onClick={save}>{t('Сохранить копию','Көшірмені сақтау')}</button></div>
   <p role="status" data-practice-save-status>{status==='RECORDED'?t('Снимок добавлен. Сохрани проект, чтобы закрепить его.','Көшірме қосылды. Оны сақтау үшін жобаны сақта.'):''}</p>
  </div>
  <details className="kp-snapshots" data-practice-journal open>
   <summary>{t('Снимки и сравнение','Көшірмелер және салыстыру')} · {shelf.length}/8</summary>
   {!shelf.length&&<p>{t('Сохрани две версии и выбери их для сравнения.','Екі нұсқаны сақтап, салыстыру үшін таңда.')}</p>}
   <ol>{shelf.map(s=><li data-practice-snapshot key={s.id}>
    <label><input type="checkbox" checked={selected.includes(s.id)} onChange={()=>setSelected(selected.includes(s.id)?selected.filter(i=>i!==s.id):[...selected.slice(-1),s.id])}/> <strong>{s.title}</strong></label>
    <p>{snapshotHint(s.draft,t,lang)} · <time dateTime={s.date}>{when(s.date)}</time></p>
    <p data-practice-recorded={s.schema===2?'measurement':'conditions-only'}>{snapshotResult(s,t,lang)}</p>
    <button type="button" data-practice-resume onClick={()=>{if(changePage({...page,draft:decodePractice(s.draft)})||invalidFields.length){clearInvalid();setInputsRevision(n=>n+1)}setChecked(false);setStatus('');}}>{t('Продолжить копию','Көшірмені жалғастыру')}</button>
   </li>)}</ol>
   {!!compared.length&&<div className="kp-compare" data-practice-compare>
    {compared.map(s=><article key={s.id}><h3>{s.title}</h3><p>{snapshotHint(s.draft,t,lang)} · <time dateTime={s.date}>{when(s.date)}</time></p><p data-practice-recorded={s.schema===2?'measurement':'conditions-only'}>{snapshotResult(s,t,lang)}</p>
    {s.draft.prediction&&<p>{t('Прогноз: ','Болжам: ')}{s.draft.prediction}</p>}<p>{s.draft.note||'—'}</p></article>)}
   </div>}
  </details>
 </section>
}

