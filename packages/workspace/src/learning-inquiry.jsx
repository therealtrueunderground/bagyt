import React,{useState} from 'react';
import {knowledgeNode} from './knowledge-network';
import {inquiryValues,inquiryOption,inquiryResult} from './learning-inquiry.mjs';

export function InquiryComparison({lesson,step,locale,store,onUpdate}){
 const t=(ru,kk)=>locale==='kk'?kk:ru,m=step.inquiry;
 const values=inquiryValues(m);
 const [saved,setSaved]=useState(()=>store.savedInquiry(lesson.id));
 const [a,setA]=useState(()=>saved?.a??values[0]),[b,setB]=useState(()=>saved?.b??values.at(-1));
 const [error,setError]=useState(null);
 const left=inquiryResult(m,a,locale),right=inquiryResult(m,b,locale);
 if(!left||!right)return <p role="status">{t('Условия этой модели не поддерживаются.','Бұл үлгінің шарттарына қолдау көрсетілмейді.')}</p>;
 const current=saved?.a===a&&saved?.b===b;
 const unsupported=saved==='unsupported';
 const select=(name,value,change)=><label>{name} · {m.label[locale]}
   <select value={value} data-inquiry-input={name} onChange={e=>{change(Number(e.target.value));setError(null)}}>
    {values.map(v=><option value={v} key={v}>{inquiryOption(m,v)}</option>)}
   </select>
 </label>;
 function save(){
  const item={schema:1,edition:lesson.editorialVersion,step:step.id,kind:m.kind,a,b};
  const status=store.saveInquiry(lesson.id,item,saved);
  if(status==='saved'){setSaved(item);setError(null)}else setError(status);
  onUpdate(status==='saved');
 }
 return <div data-learning-inquiry={m.kind} className="learning-inquiry">
  <h4>{t('Сравни два варианта','Екі нұсқаны салыстыр')}</h4>
  <p>{m.question[locale]}</p>
  {select('A',a,setA)}{select('B',b,setB)}
  <div aria-live="polite" aria-atomic="true">
   <table className="learning-material-table" data-inquiry-results>
    <caption>{t('Результат учебной модели','Оқу үлгісінің нәтижесі')}</caption>
    <thead><tr><th scope="col">{t('Признак','Белгі')}</th>
     <th scope="col">A · {inquiryOption(m,a)}</th><th scope="col">B · {inquiryOption(m,b)}</th></tr></thead>
    <tbody>{left.map(([label,value],i)=><tr key={i} lang={m.kind==='notice'&&i<2?(i?'kk':'ru'):locale}>
     <th scope="row">{label}</th><td>{value}</td><td>{right[i][1]}</td>
    </tr>)}</tbody>
   </table>
  </div>
  <p role="status" data-inquiry-status={unsupported?'unsupported':error??(current?'saved':a===b?'same':'draft')}>
   {unsupported?t('Сохранено сравнение из другой редакции. Оно не перезаписано.','Басқа нұсқадағы салыстыру сақталған. Ол өзгертілмеді.'):
    error==='changed'?t('Сравнение уже изменено в другой вкладке. Открой урок снова.','Салыстыру басқа қойындыда өзгерген. Сабақты қайта аш.'):
    error?t('Не удалось сохранить сравнение.','Салыстыруды сақтау мүмкін болмады.'):
    current?t('Сравнение сохранено на этом устройстве. Это не оценка ответа.','Салыстыру осы құрылғыда сақталды. Бұл жауапқа қойылған баға емес.'):
    a===b?t('Выбери разные условия A и B.','A және B үшін әртүрлі шарт таңда.'):
    t('Прогноз и вывод запиши своими словами.','Болжам мен қорытындыны өз сөзіңмен жаз.')}
  </p>
  <button type="button" data-inquiry-save disabled={unsupported||current||a===b||error==='changed'} onClick={save}>
   {saved?t('Заменить сохранённое сравнение','Сақталған салыстыруды ауыстыру'):t('Сохранить сравнение','Салыстыруды сақтау')}
  </button>
  {saved&&!unsupported&&!current&&<button type="button" data-inquiry-restore onClick={()=>{setA(saved.a);setB(saved.b);setError(null)}}>
   {t('Вернуть сохранённые условия','Сақталған шарттарды қайтару')}
  </button>}
 </div>;
}

export function LearningProjectLink({link,locale}){
 const node=knowledgeNode(link.activity),t=(ru,kk)=>locale==='kk'?kk:ru;
 if(!node||node.activity!==link.activity)return <p role="status">{t('Связанный материал недоступен.','Байланысты материал қолжетімсіз.')}</p>;
 return <section className="lesson-project" data-learning-continuation={node.id} aria-labelledby="lesson-project">
  <h2 data-learning-point="project" id="lesson-project" tabIndex={-1}>{link.label[locale]}</h2><p>{link.transfer[locale]}</p>
  <p>{t('На странице задания выбери «Открыть рабочую тетрадь». Ответы урока не переносятся в проект автоматически.',
   'Тапсырма бетінде «Жұмыс дәптерін ашу» пәрменін таңда. Сабақтағы жауаптар жобаға автоматты түрде көшірілмейді.')}</p>
  <a data-learning-notebook-link href={'#knowledge/'+node.id}>{node.title[locale]}</a>
 </section>;
}
