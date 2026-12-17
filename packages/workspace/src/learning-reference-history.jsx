import React from 'react';
import {learningReferenceState} from './learning-reference.mjs';
import {textFor} from './learning-model.mjs';

export function LearningReferenceHistory({lesson,references,locale}){
 const t=(ru,kk)=>locale==='kk'?kk:ru;
 if(references==='unsupported')return <p role="status" data-learning-reference-unsupported>
  {t('Сохранённые сведения об источниках этой версии не читаются. Они не изменены.',
   'Бұл нұсқада дереккөздер туралы сақталған мәлімет оқылмайды. Ол өзгертілген жоқ.')}
 </p>;
 if(!references.length)return null;
 const statusText={
  current:t('Совпадает с нынешним шагом','Қазіргі қадаммен сәйкес'),
  previous:t('Старая редакция: у нынешнего шага другая версия или другой источник','Бұрынғы нұсқа: қазіргі қадамда нұсқа не дереккөз басқа'),
  'source-removed':t('Один из источников убран из текущего шага','Дереккөздердің біреуі қазіргі қадамнан алынды'),
  unavailable:t('Шаг или его источник больше недоступен в текущем курсе','Қадам не оның дереккөзі қазіргі курста қолжетімсіз'),
 };
 return <details className="learning-reference-history" data-learning-reference-history>
  <summary>{t('Сохранённые версии источников','Дереккөздердің сақталған нұсқалары')} · {references.length}</summary>
  <p>{t('Это ссылки, записанные тогда, а не подтверждение доступности сайта сейчас. Новые ссылки не заменяют старые.',
   'Бұлар сол кезде тіркелген сілтемелер. Олар сайттың қазір қолжетімді екенін растамайды. Жаңа сілтемелер бұрынғыларын алмастырмайды.')}</p>
  <ol>{[...references].reverse().map((saved,i)=>{
   const {status,reference}=learningReferenceState(lesson,saved);
   return <li key={i} data-learning-reference={status} data-reference-edition={reference.edition} data-reference-point={reference.point}>
    <p><strong>{t('Редакция','Нұсқа')} {reference.edition}</strong> · {statusText[status]}</p>
    <ul>{reference.links.map(source=><li key={source.id}>
     <a href={source.href} referrerPolicy="no-referrer" data-reference-source={source.id}>{textFor(source.title,locale)}</a>
     {' · '}{textFor(source.credit,locale)}
    </li>)}</ul>
   </li>;
  })}</ol>
 </details>;
}
