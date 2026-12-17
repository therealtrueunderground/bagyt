import type {StudioWriteIntent} from './studio-document-core'
import {useRef,useState} from 'react'
import type {Station} from "./astronomy-station-domain"
import {bindMissionStation,missionStationStatus,bands,emptyMission,exampleMission,finishMission,matchingPatterns,patterns,repeatMission,sources,spectralTemplates,spent,summarizeSpectrum,takeSpectrum,
 type Band,type Pattern,type Source,type SpectralMission} from './astronomy-mission-domain'
import {StudioNotebook} from './studio-notebook'
import './astronomy-mission.css'

const colors={blue:'#246b9c',green:'#347964',red:'#a94d43'}
const copy={
 bands:{blue:['Синяя','Көк'],green:['Зелёная','Жасыл'],red:['Красная','Қызыл']},
 patterns:{blue:['Синий образец','Көк үлгі'],mixed:['Смешанный образец','Аралас үлгі'],red:['Красный образец','Қызыл үлгі'],undecided:['Пока не различаю','Әзір ажырата алмаймын']},
} as const
export function AstronomyMission({value,station,onChange,finishEdit,language,advanced,locked:recoveryOpen=false}:{value?:SpectralMission|undefined;station?:Station|undefined;onChange:(value:SpectralMission,intent?:StudioWriteIntent)=>void;finishEdit:()=>void;language:'ru'|'kk';advanced:boolean;locked?:boolean}){
 const empty=useRef(emptyMission()),m=value??empty.current
 const ru=language==='ru',t=(a:string,b:string)=>ru?a:b
 const [source,setSource]=useState<Source|''>(''),[band,setBand]=useState<Band>('blue'),[exposure,setExposure]=useState(3),[notice,setNotice]=useState('')
 const [shown,setShown]=useState<string[]>([]),[openMethod,setOpenMethod]=useState(false)
 const stationState=missionStationStatus(m.plan)
 const stateName=(state:ReturnType<typeof missionStationStatus>)=>({clear:t('сигнал различим','сигнал анық'),shade:t('образец в тени','үлгі көлеңкеде'),unpowered:t('нет условного питания','шартты қорек жоқ'),empty:t('нет блока или образца','блок немесе үлгі жоқ'),distance:t('образец вне зоны макета','үлгі макет аймағынан тыс'),weak:t('сигнал слишком слабый','сигнал тым әлсіз')})[state??'empty']
 const groups=summarizeSpectrum(m.data),left=m.plan.budget-spent(m),locked=m.data.length>0
 const selected=m.plan.sources.includes(source as Source)?source:m.plan.sources[0]??''
 const ass=m.plan.sources.includes(m.assessment as Source)?m.assessment:m.plan.sources[0]??''
 const matches=ass?matchingPatterns(m,ass):[]
 const label=(b:Band)=>copy.bands[b][ru?0:1]
 const pattern=(p:Pattern)=>copy.patterns[p][ru?0:1]
 const unit=(n:number)=>new Intl.NumberFormat(ru?'ru-RU':'kk-KZ',{maximumFractionDigits:1}).format(n)
 function edit(v:SpectralMission,intent?:StudioWriteIntent){onChange(v,intent);setNotice('')}
 function startExample(){if(!locked||window.confirm(t('Начать новый незавершённый опыт? Сохранённые решения останутся.','Жаңа аяқталмаған тәжірибені бастау керек пе? Сақталған шешімдер қалады.')))edit({...exampleMission(ru),history:m.history})}
 function restart(id?:string){
  if(locked&&!window.confirm(t('Заменить рабочую серию пустой, не удаляя журнал?','Журналды жоймай, жұмыс сериясын жаңадан бастау керек пе?')))return
  edit(repeatMission(m,id))
 }
 function measure(){
  if(!selected){setNotice(t('Добавь источник в план.','Жоспарға дереккөз қос.'));return}
  try{edit(takeSpectrum({...m,assessment:ass},selected,band,exposure))}catch(e){setNotice((e as Error).message==='budget'?
   t('Ресурса не хватает. Уменьши выдержку или закончи серию.','Ресурс жетпейді. Экспозицияны азайт немесе серияны аяқта.'):
   (e as Error).message.startsWith('station-')?t('Измерение не выполнено; ресурс не потрачен. Снимок макета: ','Өлшеу орындалмады; ресурс жұмсалмады. Макет көшірмесі: ')+stateName(stationState):
   t('Сначала запиши цель и прогноз.','Алдымен мақсат пен болжамды жаз.'))}
 }
 function record(){
  try{
   const next=finishMission({...m,assessment:ass})
   edit(next,false);setShown(ids=>[next.history[0]!.id,...ids].slice(0,2))
   setNotice(t('Решение в журнале. Сохрани проект, чтобы открыть его позже.','Шешім журналға қосылды. Кейін ашу үшін жобаны сақта.'))
  }catch{setNotice(t('Сравни хотя бы два условия, выбери объект классификации и запиши вывод. В журнале до 16 серий.','Кемінде екі шартты салыстыр, жіктейтін нысанды таңда және қорытынды жаз. Журналда 16 серияға дейін.'))}
 }
 return <section className="astro-mission" data-testid="mission-workspace" inert={recoveryOpen}>
  <header className="mission-top">
   <div><h2>{t('Спектральная миссия','Спектрлік зерттеу')}</h2><p>{t('На неподвижной станции различи вымышленные источники по трём цветовым полосам. Ресурс на серию ограничен: выбери, что измерять и что можно заключить из результата.',
    'Қозғалмайтын станцияда ойдан шығарылған жарық көздерін үш түс жолағы бойынша ажырат. Серия ресурсы шектеулі: нені өлшеуді және қандай қорытынды жасауға болатынын таңда.')}</p></div>
   <div className="astro-tool-actions"><button type="button" data-testid="mission-example" onClick={startExample}>{t('Открыть пример','Үлгіні ашу')}</button>
    <button type="button" data-testid="mission-new" onClick={()=>restart()}>{t('Новая серия','Жаңа серия')}</button></div>
  </header>
  <div className="mission-grid">
   <section className="mission-panel">
    <h3>{t('1. Исследовательский план','1. Зерттеу жоспары')}</h3>
    <label>{t('Научная цель','Ғылыми мақсат')}<input data-testid="mission-goal" maxLength={240} value={m.plan.goal}
     readOnly={locked} onBlur={finishEdit} onChange={e=>edit({...m,plan:{...m.plan,goal:e.currentTarget.value}},'mission-goal')}/></label>
    <label>{t('Прогноз','Болжам')}<textarea data-testid="mission-prediction" maxLength={400} rows={2} value={m.plan.prediction}
     readOnly={locked} onBlur={finishEdit} onChange={e=>edit({...m,plan:{...m.plan,prediction:e.currentTarget.value}},'mission-prediction')}/></label>
    <fieldset disabled={locked}><legend>{t('Источники каталога · до трёх','Каталогтағы көздер · үшке дейін')}</legend>
     <div className="mission-source-list">{sources.map(k=><label key={k}><input type="checkbox" data-testid={'mission-source-'+k}
      checked={m.plan.sources.includes(k)} disabled={!m.plan.sources.includes(k)&&m.plan.sources.length>=3}
      onChange={e=>edit({...m,assessment:'',plan:{...m.plan,sources:e.currentTarget.checked?[...m.plan.sources,k]:m.plan.sources.filter(s=>s!==k)}})}/> {k}</label>)}</div>
    </fieldset>
    <label>{t('Бюджет условных единиц','Шартты бірліктер бюджеті')} <output>{m.plan.budget}</output>
     <input type="range" data-testid="mission-budget" min={6} max={18} step={1} value={m.plan.budget} disabled={locked}
      onBlur={finishEdit} onPointerUp={finishEdit} onKeyUp={finishEdit} onChange={e=>edit({...m,plan:{...m.plan,budget:e.currentTarget.valueAsNumber}},'mission-budget')}/></label>
    <div className="mission-station" data-testid="mission-station" data-state={stationState??'standalone'}>
     <p><strong>{m.plan.station?t('Снимок моего макета: ','Менің макетімнің көшірмесі: ')+stateName(stationState):t('Автономная серия, без макета','Макетсіз дербес серия')}</strong></p>
     <p>{t('Серия хранит копию. Правки станции применяются только по кнопке ниже до первого измерения.','Серия көшірмені сақтайды. Алғашқы өлшеуге дейін станция өзгерісін төмендегі түйме ғана қолданады.')}</p>
     <button type="button" data-testid="mission-bind-station" disabled={locked||!station} onClick={()=>station&&edit(bindMissionStation(m,station))}>
      {m.plan.station?t('Обновить снимок макета','Макет көшірмесін жаңарту'):t('Использовать мой станционный макет','Менің станция макетімді пайдалану')}</button>
     {m.plan.station&&<button type="button" data-testid="mission-detach-station" disabled={locked} onClick={()=>edit(bindMissionStation(m))}>{t('Продолжить автономно','Дербес жалғастыру')}</button>}
    </div>
    {locked&&<p>{t('План зафиксирован для этой серии. Для других источников начни новую серию.','Бұл серияның жоспары бекітілді. Басқа көздер үшін жаңа серия баста.')}</p>}
   </section>
   <section className="mission-panel mission-observe">
    <h3>{t('2. Измерения','2. Өлшеулер')}</h3>
    <p className="mission-meter">{t('Остаток ресурса','Қалған ресурс')} <strong data-testid="mission-remaining" data-value={left}>{left} / {m.plan.budget}</strong></p>
    <div className="mission-fields">
     <label>{t('Источник','Жарық көзі')}<select data-testid="mission-target" value={selected} onChange={e=>setSource(e.currentTarget.value as Source)}>
      {!selected&&<option value="">—</option>}{m.plan.sources.map(k=><option key={k}>{k}</option>)}</select></label>
     <label>{t('Полоса','Жолақ')}<select data-testid="mission-band" value={band} onChange={e=>setBand(e.currentTarget.value as Band)}>
      {bands.map(k=><option value={k} key={k}>{label(k)}</option>)}</select></label>
     <label>{t('Выдержка · расход','Экспозиция · шығын')} <output>{exposure}</output><input data-testid="mission-exposure" type="range" min={1} max={5} step={1}
      value={exposure} onChange={e=>setExposure(e.currentTarget.valueAsNumber)}/></label>
    </div>
    <button type="button" className="astro-primary" data-testid="mission-measure" onClick={measure}>{t('Измерить','Өлшеу')}</button>
    {groups.length>0?<div className="mission-spectrum" aria-label={t('Сводка результатов','Нәтижелер түйіні')}>
     {groups.map(r=><div key={r.source+r.band} className="mission-row" data-testid="mission-reading" data-band={r.band}>
      <div><b>{r.source} · {label(r.band)}</b> <output data-value={r.value} data-error={r.error}>{unit(r.value)} ± {unit(r.error)} {advanced&&'· n='+r.n}</output></div>
      <div className="mission-bar" aria-hidden="true">
       <span style={{background:colors[r.band],width:r.value+'%'}}/>
       <i style={{insetInlineStart:Math.max(0,r.value-r.error)+'%',inlineSize:Math.min(100,r.value+r.error)-Math.max(0,r.value-r.error)+'%'}}/>
      </div>
     </div>)}
    </div>:<p>{t('Здесь появятся сигнал и граница неопределённости.','Мұнда сигнал мен белгісіздік шегі шығады.')}</p>}
    {advanced&&m.data.length>0&&<details><summary>{t('Сырые измерения','Бастапқы өлшеулер')}</summary>
     <ol className="mission-raw">{m.data.map((r,i)=><li key={i}>{r.source} / {label(r.band)}: {unit(r.value)} ± {unit(r.error)} · {r.exposure}×</li>)}</ol>
    </details>}
   </section>
  </div>
  <div className="mission-grid">
   <section className="mission-panel">
    <h3>{t('3. Сопоставление и решение','3. Салыстыру және шешім')}</h3>
    <p>{t('Сравни интервалы с эталонами. Если подходят несколько классов или ни одного, зафиксируй неопределённость.','Аралықтарды эталондармен салыстыр. Бірнеше класс немесе бірде-бірі сәйкес келмесе, белгісіздікті жаз.')}</p>
    <table><thead><tr><th scope="col">{t('Шаблон','Үлгі')}</th>{bands.map(b=><th key={b} scope="col">{label(b)}</th>)}</tr></thead>
     <tbody>{Object.entries(spectralTemplates).map(([p,values])=><tr key={p}><th scope="row">{pattern(p as Pattern)}</th>{values.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table>
    <div className="mission-fields"><label>{t('Для какого источника?','Қай көз үшін?')}<select data-testid="mission-assessment" value={ass}
      onChange={e=>edit({...m,assessment:e.currentTarget.value as Source})}>{!ass&&<option value="">—</option>}
      {m.plan.sources.map(k=><option key={k}>{k}</option>)}</select></label>
     <label>{t('Твоё решение','Сенің шешімің')}<select data-testid="mission-classify" value={m.classify} onChange={e=>edit({...m,classify:e.currentTarget.value as Pattern})}>
      {patterns.map(p=><option value={p} key={p}>{pattern(p)}</option>)}</select></label></div>
    {ass&&groups.some(r=>r.source===ass)&&<p data-testid="mission-matches">{t('В пределах измеренных интервалов: ','Өлшенген аралықтарға сай: ')}
     {matches.length?matches.map(pattern).join(' · '):t('ни одного эталона','эталон жоқ')}</p>}
    <label>{t('Вывод · наблюдения и оговорки','Қорытынды · бақылаулар мен шектеулер')}<textarea data-testid="mission-conclusion" maxLength={640} rows={3}
     value={m.conclusion} onBlur={finishEdit} onChange={e=>edit({...m,conclusion:e.currentTarget.value},'mission-conclusion')}/></label>
    <button type="button" data-testid="mission-record" className="astro-primary" onClick={record}>{t('Записать решение','Шешімді жазу')}</button>
    {notice&&<p role="status" data-testid="mission-status">{notice}</p>}
   </section>
   <section className="mission-panel"><h3>{t('Журнал решений','Шешімдер журналы')} · {m.history.length}/16</h3>
    {m.history.length===0&&<p>{t('Сохранённые решения можно сравнить и повторить с новым бюджетом.','Сақталған шешімдерді салыстыруға және жаңа бюджетпен қайталауға болады.')}</p>}
    <div className="mission-history">{m.history.map((r,i)=><button key={r.id} type="button" data-testid="mission-history" aria-pressed={shown.includes(r.id)}
     onClick={()=>setShown(ids=>ids.includes(r.id)?ids.filter(id=>id!==r.id):[r.id,...ids].slice(0,2))}>№{m.history.length-i} · {r.plan.goal}</button>)}</div>
    {shown.map(id=>{const r=m.history.find(x=>x.id===id);return r&&<article key={id} data-testid="mission-opened">
     <time dateTime={r.at}>{r.at.replace('T',' ').slice(0,16)} UTC</time>
     <h4>{r.plan.goal}</h4>{r.plan.station&&<p>{t('Макет серии: ','Серия макеті: ')+stateName(missionStationStatus(r.plan))}</p>}<p>{r.plan.prediction}</p><p>{r.assessment||'—'}: {pattern(r.classify)} · {spent(r)}/{r.plan.budget}</p>
     <ul>{summarizeSpectrum(r.data).map(v=><li key={v.source+v.band}>{v.source} / {label(v.band)}: {unit(v.value)} ± {unit(v.error)}</li>)}</ul>
     <p>{r.conclusion}</p><button type="button" data-testid="mission-repeat" onClick={()=>restart(r.id)}>{t('Повторить план','Жоспарды қайталау')}</button>
    </article>})}
    {m.history.length>0&&<details><summary>{t('Таблица и CSV','Кесте және CSV')}</summary>
     <StudioNotebook language={language} downloadName="bagyt-spectrum.csv" entries={[...m.history].reverse().map(r=>({
      id:r.id,title:r.plan.goal,at:r.at,evidence:r.evidence,prediction:r.plan.prediction,conclusion:r.conclusion,measures:summarizeSpectrum(r.data).flatMap(v=>[
       {label:v.source+' / '+label(v.band),value:v.value,unit:t('усл. ед.','шартты бірлік')},
       {label:v.source+' / '+label(v.band)+' ±',value:v.error,unit:t('усл. ед.','шартты бірлік')},
      ]),
     }))}/>
    </details>}
   </section>
  </div>
  <section className="mission-panel">
   <button type="button" aria-expanded={openMethod} onClick={()=>setOpenMethod(o=>!o)}>{t('Метод и профессия','Әдіс пен мамандық')}</button>
   {openMethod&&<div><p>{t('Астрономы измеряют свет в разных диапазонах; спектроскопия помогает изучать состав и физические условия источников. Здесь три широкие полосы, вымышленные шаблоны и ограниченный шум, не настоящий спектр и не астрофизический диагноз. Большая выдержка уменьшает диапазон ошибки, но стоит больше.',
     'Астрономдар жарықты бірнеше диапазонда өлшейді; спектроскопия жарық көздерінің құрамы мен физикалық жағдайларын зерттеуге көмектеседі. Мұнда үш кең жолақ, ойдан шығарылған эталондар және шектеулі шу бар. Бұл нақты спектр не астрофизикалық анықтама емес. Ұзақ экспозиция қате шегін азайтады, бірақ көбірек ресурс қажет.')}</p>
    <p><a href="https://science.nasa.gov/mission/webb/science-overview/science-explainers/spectroscopy-101-introduction/" target="_blank" rel="noopener noreferrer">NASA · {t('Как астрономы читают спектры','Астрономдар спектрді қалай оқиды')}</a></p></div>}
  </section>
 </section>
}
