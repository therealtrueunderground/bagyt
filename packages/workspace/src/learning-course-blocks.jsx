import React, { useState } from 'react';
import { sampleStudy,newStudy } from './intelligence-experiments';
import { textFor } from './learning-model.mjs';
export function SourceComparison({step,locale}) {
 const tr=(ru,kk)=>locale==='kk'?kk:ru,l=x=>textFor(x,locale);
 const [index,setIndex]=useState(0);
 const selected=step.items[index]??step.items[0];
 return <div className="learning-source-compare" aria-labelledby={'compare-'+step.id}>
   <h3 id={'compare-'+step.id}>{l(step.title)}</h3>
   <p>{l(step.prompt)}</p>
   <label>{tr('Карточка источника','Дереккөз карточкасы')}
     <select data-learning-source-select value={index} onChange={e=>setIndex(Number(e.target.value))}>
       {step.items.map((it,i)=><option key={i} value={i}>{l(it.label)}</option>)}
     </select>
   </label>
   <dl data-learning-source-result aria-live="polite">
     <dt>{tr('Что подтверждает','Нені растайды')}</dt><dd>{l(selected.observed)}</dd>
     <dt>{tr('Чего не доказывает','Нені дәлелдемейді')}</dt><dd>{l(selected.limit)}</dd>
   </dl>
   <a href={selected.href} referrerPolicy="no-referrer">{tr('Проверить запись в архиве','Мұрағат жазбасын тексеру')}</a>
 </div>;
}
function savedChoices(input){
 try {const a=JSON.parse(input);return Array.isArray(a)?a.filter(v=>typeof v==='string'):[];} catch {return [];}
}
export function CompoundAnswer({task,id,value,onChange,locale}){
 const l=x=>textFor(x,locale),state=savedChoices(value);
 if(task.kind==='multiple')return task.options.map(o=><label key={o.id}>
   <input type="checkbox" name={id} value={o.id} checked={state.includes(o.id)}
     onChange={e=>onChange(JSON.stringify(e.target.checked?[...state,o.id]:state.filter(s=>s!==o.id)))}/>{l(o.label)}
 </label>);
 return task.pairs.map((pair,i)=><label className="lesson-match-row" key={pair.id}>{l(pair.label)}
   <select value={state[i]??''} onChange={e=>onChange(JSON.stringify(task.pairs.map((_,j)=>j===i?e.target.value:state[j]??'')))}>
    <option value="">{task.id==='source-match'?(locale==='kk'?'Дереккөзді таңда':'Выбери источник'):
     (locale==='kk'?'Нұсқаны таңда':'Выбери вариант')}</option>
    {task.options.map(o=><option key={o.id} value={o.id}>{l(o.label)}</option>)}
   </select>
 </label>);
}

export function SampleStudy({step,locale}){
 const t=(ru,kk)=>locale==='kk'?kk:ru;
 const [seed,setSeed]=useState(7);
 const result=sampleStudy(step.values,{...newStudy(),size:4,seed});
 const fmt=n=>new Intl.NumberFormat(locale==='kk'?'kk-KZ':'ru-RU',{maximumFractionDigits:2}).format(n);
 return <div className="learning-source-compare">
  <h3>{textFor(step.title,locale)}</h3><p>{textFor(step.prompt,locale)}</p>
  <p>{t('Весь набор','Толық жинақ')}: {step.values.map(fmt).join(' · ')}</p>
  <button type="button" data-learning-sample-repeat onClick={()=>setSeed(n=>(n+1)%101)}>{t('Другая выборка','Басқа іріктеме')}</button>
  <p aria-live="polite" data-learning-sample-result>{t('Выборка','Іріктеме')}: {result.sample.map(fmt).join(' · ')} · {t('среднее','орташа мән')} {fmt(result.point)} · seed {seed}</p>
  <p>{t('Среднее полного набора','Толық жинақтың орташа мәні')}: {fmt(result.full)}</p>
  <a href={step.href} referrerPolicy="no-referrer">{t('Источник метода (NIST)','Әдіс дереккөзі (NIST)')}</a>
 </div>;
}
