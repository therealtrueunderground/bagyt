import React,{useState} from 'react';
import {textFor} from './learning-model.mjs';

function MaterialImage({step,locale}){
 const [missing,setMissing]=useState(false),t=(ru,kk)=>locale==='kk'?kk:ru;
 const {image}=step,alt=textFor(step.alt,locale);
 return <figure className="learning-material-figure">
  {missing?<p role="status" data-learning-image-unavailable>
   {t('Изображение не загрузилось. Описание доступно:','Сурет жүктелмеді. Сипаттамасы қолжетімді:')} {alt}</p>:
   <img src={image.asset} width={image.width} height={image.height} alt={alt} loading="lazy" onError={()=>setMissing(true)}/>}
  <figcaption data-learning-artwork-rights>{image.author} · <a href={image.terms} referrerPolicy="no-referrer">{image.rights}</a></figcaption>
 </figure>;
}

function MaterialChart({step,locale}){
 const t=(ru,kk)=>locale==='kk'?kk:ru;
 const xy=(value,i)=>[40+i*356/(step.points.length-1),132-value*1.1];
 return <figure className="learning-material-points">
  <svg viewBox="0 0 420 164" role="img" aria-label={textFor(step.title,locale)} className="learning-material-chart">
   {[0,25,50,75,100].map(v=><g key={v}>
    <line x1="40" x2="402" y1={xy(v,0)[1]} y2={xy(v,0)[1]}/>
    <text x="35" textAnchor="end" y={xy(v,0)[1]+4}>{v}%</text>
   </g>)}
   <polyline points={step.points.map((p,i)=>xy(p.value,i).join(',')).join(' ')} />
   {step.points.map((p,i)=>{
    const [x,y]=xy(p.value,i);
    return <g key={i}><circle cx={x} cy={y} r="4"/><text x={x} textAnchor="middle" y="154">{i+1}</text></g>;
   })}
  </svg>
  <table className="learning-material-table">
   <caption>{t('Значения на графике','Графиктегі мәндер')}</caption>
   <thead><tr><th scope="col">{t('Положение','Қалып')}</th><th scope="col">{t('Светлая доля диска','Дискінің жарық бөлігі')}</th></tr></thead>
   <tbody>{step.points.map((p,i)=><tr key={i}><th scope="row">{i+1}. {textFor(p.label,locale)}</th><td data-learning-chart-value={p.value}>{p.value}%</td></tr>)}</tbody>
  </table>
 </figure>;
}

export function MaterialBlock({step,locale}){
 const t=(ru,kk)=>locale==='kk'?kk:ru,l=x=>textFor(x,locale);
 return <div className="learning-material-block" data-learning-material-block={step.kind}>
  <h3>{l(step.title)}</h3><p>{l(step.prompt)}</p>
  {step.kind==='figure'?<MaterialImage step={step} locale={locale}/>:
   step.kind==='chart'?<MaterialChart step={step} locale={locale}/>:
   step.kind==='sequence'?<ol className="learning-material-sequence">
    {step.items.map((item,i)=><li key={i}><strong>{l(item.label)}</strong><p>{l(item.detail)}</p></li>)}
   </ol>:
   <table className="learning-material-table">
    <caption>{l(step.title)}</caption>
    <thead><tr>{step.columns.map((column,i)=><th key={i} scope="col">{l(column)}</th>)}</tr></thead>
    <tbody>{step.rows.map((row,i)=><tr key={i}><th scope="row">{l(row[0])}</th>{row.slice(1).map((cell,j)=><td key={j}>{l(cell)}</td>)}</tr>)}</tbody>
   </table>}
  <p><a href={step.href} referrerPolicy="no-referrer" data-learning-material-source>
   {t('Открыть источник','Дереккөзді ашу')}: {l(step.credit)}</a></p>
 </div>;
}
