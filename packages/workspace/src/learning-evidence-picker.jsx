import React,{useState} from 'react'
import {photometryOutcome} from './learning-evidence.mjs'

const labels={
 ru:{list:'Выбрать опыт из открытого проекта',loading:'Читаем сохранённые версии…',
 empty:'Нет сохранённых сравнений в открытом локальном проекте. Запиши сравнение и нажми «Сохранить проект» в фотометрии.',
 version:'Сохранённая версия проекта',pickVersion:'Выбери версию',record:'Запись опыта',pickRecord:'Выбери запись',submit:'Записать попытку из выбранной записи',
 stale:'Эта запись больше недоступна или относится к другой работе. Открой нужный проект и повтори выбор. Попытка не записана.',
 history:'История подтверждённых попыток',rev:'Ревизия проекта',good:'Условия подтверждены',bad:'Условия не подтверждены',
 controlled:'Условия выполнены: одинаковая светимость, двойное расстояние и фон исключён.',
 distance:'Для ответа расстояние B должно быть ровно вдвое больше A.',
 luminosity:'Разная светимость мешает отделить влияние расстояния.',
 background:'Из показаний не исключён ненулевой фон.',
 measurement:'Записанные показания не подтверждают ожидаемое отношение.'},
 kk:{list:'Ашық жобадан тәжірибе таңдау',loading:'Сақталған нұсқалар оқылып жатыр…',
 empty:'Ашық жергілікті жобада сақталған салыстыру жоқ. Фотометрияда салыстыруды жазып, «Жобаны сақтау» түймесін бас.',
 version:'Жобаның сақталған нұсқасы',pickVersion:'Нұсқаны таңда',record:'Тәжірибе жазбасы',pickRecord:'Жазбаны таңда',submit:'Таңдалған жазбамен талпынысты сақтау',
 stale:'Бұл жазба қолжетімсіз не басқа жұмысқа тиесілі. Дұрыс жобаны ашып, қайта таңда. Талпыныс сақталмады.',
 history:'Расталған талпыныстар',rev:'Жоба нұсқасы',good:'Шарттар расталды',bad:'Шарттар расталмады',
 controlled:'Шарттар орындалды: қуат бірдей, қашықтық екі есе, фон шегерілген.',
 distance:'Жауап үшін B қашықтығы A-дан дәл екі есе үлкен болуға тиіс.',
 luminosity:'Қуаттар әртүрлі болса, қашықтықтың әсерін жеке анықтай алмаймыз.',
 background:'Көрсеткіштен нөлден өзге фон шегерілмеген.',
 measurement:'Жазылған көрсеткіштер күтілген қатынасты растамайды.'}
}
export function LearningEvidencePicker({locale,load,submit,attempts}){
 const t=labels[locale],fmt=new Intl.NumberFormat(locale==='kk'?'kk-KZ':'ru-RU',{maximumFractionDigits:5})
 const [rows,setRows]=useState(undefined),[revision,setRevision]=useState(''),[record,setRecord]=useState(''),[busy,setBusy]=useState(false)
 const [failed,setFailed]=useState(false)
 const versions=[...new Set(rows?.map(value=>value.revision)??[])]
 const choices=rows?.filter(row=>String(row.revision)===revision)??[]
 const picked=choices.find(row=>row.record===record)
 const saved=attempts.filter(a=>a.evidence)
 const latest=saved.at(-1)
 const outcome=latest?photometryOutcome(latest.evidence):undefined
 return <section className="learning-evidence-picker" aria-label={t.record}>
   <button type="button" data-learning-list-evidence disabled={busy||!load} onClick={async()=>{
    if(!load||busy)return
    setBusy(true);setFailed(false);setRevision('');setRecord('');
    try{setRows(await load())}catch{setRows([])}finally{setBusy(false)}
   }}>{busy?t.loading:t.list}</button>
   {rows?.length===0&&<p role="status" data-learning-evidence-empty>{t.empty}</p>}
   {!!versions.length&&<>
     <label>{t.version}<select data-learning-evidence-version value={revision} disabled={busy}
       onChange={e=>{setRevision(e.currentTarget.value);setRecord('');setFailed(false)}}>
       <option value="">{t.pickVersion}</option>
       {versions.map(v=><option key={v} value={v}>{t.rev} {v}</option>)}
     </select></label>
     <label>{t.record}<select data-learning-evidence-record value={record} disabled={busy||!revision}
       onChange={e=>{setRecord(e.currentTarget.value);setFailed(false)}}>
       <option value="">{t.pickRecord}</option>
       {choices.map(row=><option key={row.record} value={row.record}>{row.label}</option>)}
     </select></label>
     <button type="button" data-learning-submit-evidence disabled={busy||!picked||!submit} onClick={async()=>{
       if(!picked||!submit||busy)return;
       setBusy(true);setFailed(false);
       try{if(!await submit(picked))setFailed(true);}catch{setFailed(true)}finally{setBusy(false);}
     }}>{t.submit}</button>
   </>}
   {failed&&<p role="alert" data-learning-evidence-stale>{t.stale}</p>}
   {latest&&<p role="status" data-learning-evidence-outcome={outcome}>{t[outcome]??t.stale}</p>}
   {!!saved.length&&<details open><summary>{t.history}</summary><ol>
     {saved.map(({evidence:e,status},i)=><li key={i} data-learning-evidence-receipt data-revision={e.revision} data-version={e.version}>
      {t.rev} {e.revision} · {status==='correct'?t.good:t.bad} · {fmt.format(e.distanceA)} → {fmt.format(e.distanceB)} r/r₀
      {' · A/B = '}{fmt.format(e.signalA/e.signalB)} <time dateTime={e.at}>{new Date(e.at).toLocaleDateString(locale==='kk'?'kk-KZ':'ru-RU')}</time>
     </li>)}
   </ol></details>}
 </section>
}
