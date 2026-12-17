import React,{useState} from 'react';
import {labTracks,trackStatus} from './learning-lab-tracks.mjs';
import {textFor} from './learning-model.mjs';

export function LearningLabTrack({id,locale,lesson,catalog,progress,store,select,openWork,readReport,onUpdate}){
 const spec=labTracks[id],state=trackStatus(id,catalog,progress),ru=locale==='ru';
 const t=(a,b)=>ru?a:b,format=new Intl.NumberFormat(ru?'ru-RU':'kk-KZ',{maximumFractionDigits:6});
 const [conclusion,setConclusion]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const reports=store.labReports(id);
 const messages={
  prerequisites:t('Сначала проверь оба задания в маршруте. Результат пока не прикреплён.',
   'Алдымен бағыттағы екі тапсырманы да тексер. Нәтиже әлі тіркелген жоқ.'),
  missing:t('Подходящего опыта нет в сохранённой версии открытой работы. Проверь условия выше и явно сохрани проект.',
   'Ашық жұмыстың сақталған нұсқасында сәйкес тәжірибе жоқ. Жоғарыдағы шарттарды қарап, жобаны сақта.'),
  invalid:t('Напиши свой вывод, прежде чем прикрепить результат.','Нәтижені тіркемес бұрын өз қорытындыңды жаз.'),
  saved:t('Сохранено в учебном маршруте. Проект не изменён.','Оқу бағытына сақталды. Жоба өзгерген жоқ.'),
  already:t('Результат этой редакции уже сохранён. Прежний вывод не переписан.',
   'Бұл нұсқаның нәтижесі бұрын сақталған. Алдыңғы қорытынды өзгерген жоқ.'),
  unsupported:t('Формат прежних отчётов не поддерживается. Они не изменены.',
   'Алдыңғы есептердің пішіміне қолдау жоқ. Олар өзгерген жоқ.'),
  full:t('Достигнут предел отчётов. Прежние записи сохранены.','Есептер саны шегіне жетті. Алдыңғы жазбалар сақталды.'),
  storage:t('Результат не записан. Проверь место и открытую вкладку.','Нәтиже жазылмады. Бос орынды және ашық қойындыны тексер.'),
  unavailable:t('Работа недоступна, относится к другому проекту или пока не открылась. Отчёт остался на месте.',
   'Жұмыс қолжетімсіз, басқа жобаға тиесілі не әлі ашылмады. Есеп сол күйінде қалды.'),
 };
 const final=lesson===spec.final;
 if(!state)return null;
 async function save(){
  if(busy)return;
  if(!state.ready){setNotice('prerequisites');return;}
  const note=conclusion.trim();
  if(note.length<4){setNotice('invalid');return;}
  if(!readReport){setNotice('unavailable');return;}
  setBusy(true);
  try{
   const evidence=await readReport(id,note);
   setNotice(evidence?store.saveLabReport(id,evidence):'missing');onUpdate();
  }catch{setNotice('storage');}finally{setBusy(false);}
 }
 async function launch(report){
  if(!openWork||busy)return;
  setBusy(true);setNotice('');
  try{if(!await openWork(id,report))setNotice('unavailable');}
  catch{setNotice('unavailable');}finally{setBusy(false);}
 }
 return <section className="lesson-lab-track" aria-labelledby="lab-track-title" data-lab-track={id}>
  <header><p>{t('Лабораторный маршрут','Зертхана бағыты')}</p><h2 id="lab-track-title" tabIndex={-1}>{textFor(spec.title,locale)}</h2></header>
  <p>{textFor(spec.question,locale)}</p>
  <ol className="lab-track-steps">
   {state.steps.map((step,i)=><li key={step.lesson} data-track-step={step.lesson} data-track-step-state={step.available?(step.completed?'checked':'todo'):'unavailable'}>
    <b>{i===0?t('Наблюдение','Бақылау'):t('Проверка теории','Теорияны тексеру')}</b>
    {step.available?<a href={'#learn/'+step.lesson} aria-current={lesson===step.lesson?'page':undefined}
      onClick={e=>{e.preventDefault();select(step.lesson);}}>{textFor(step.title,locale)}</a>:
     <span>{t('Учебный шаг недоступен','Оқу қадамы қолжетімсіз')}</span>}
    <small>{step.completed?t('Ответ проверен','Жауап тексерілді'):t('Нужен проверенный ответ','Жауапты тексеру керек')}</small>
   </li>)}
   <li><b>{t('Своя работа','Өз жұмысың')}</b>
    <p>{textFor(spec.work,locale)}</p>
    {final&&openWork?<button type="button" data-track-open-work disabled={busy} onClick={()=>void launch()}>
     {t('Открыть или начать работу в Studio','Studio-да жұмысты ашу не бастау')}</button>:
     state.steps[1]?.available&&<a href={'#learn/'+spec.final} onClick={e=>{e.preventDefault();select(spec.final);}}>
      {t('К практическому шагу','Тәжірибе қадамына')}</a>}
   </li>
  </ol>
  {final&&<>
   <h3>{t('Вывод и сохранённый результат','Қорытынды мен сақталған нәтиже')}</h3>
   <label>{textFor(spec.questionForConclusion,locale)}
    <textarea data-track-conclusion rows={3} maxLength={320} value={conclusion} onChange={e=>setConclusion(e.currentTarget.value)}/></label>
   <button type="button" data-track-save-result disabled={busy} onClick={()=>void save()}>
    {t('Прикрепить результат сохранённого проекта','Сақталған жобаның нәтижесін тіркеу')}
   </button>
   <p className="lab-track-hint">{t('Нужны оба проверенных задания и последняя сохранённая версия открытого проекта. Текст вывода не оценивается автоматически.',
     'Екі тапсырманы да тексеріп, ашық жобаның соңғы нұсқасын сақтау керек. Қорытынды мәтіні автоматты бағаланбайды.')}</p>
  </>}
  {notice&&<p role={['prerequisites','invalid','missing','unsupported','storage','unavailable','full'].includes(notice)?'alert':'status'}
   data-track-notice={notice}>{messages[notice]}</p>}
  {reports==='unsupported'?<p role="status" data-track-history-unavailable>{messages.unsupported}</p>:reports.length>0&&
   <ol className="lab-track-reports">{reports.map(result=><li data-track-result data-track-revision={result.revision} key={result.slot+'/'+result.revision}>
    <h3>{t('Сохранённый результат · версия','Сақталған нәтиже · нұсқа')} {result.revision}</h3>
    <dl>{result.values.map((value,i)=><div key={i}><dt>{textFor(spec.measures[i],locale)}</dt>
     <dd data-track-value={value}>{format.format(value)}</dd></div>)}</dl>
    <p className="lab-track-conclusion">{result.conclusion}</p>
    {openWork&&<button type="button" data-track-open-saved disabled={busy} onClick={()=>void launch(result)}>
     {t('Открыть ту же работу','Сол жұмысты ашу')}</button>}
   </li>)}</ol>}
 </section>;
}
