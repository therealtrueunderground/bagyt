import {useEffect,useMemo,useState} from 'react';
import type {ReactNode} from 'react';
import {insertionTrace,lowerBound,newAlgorithm,newStudy,sampleStudy} from './intelligence-experiments';
import type {AlgorithmSettings,Study,StudySnapshot} from './intelligence-experiments';
import type {DataRow} from './intelligence-domain';
type Locale='ru'|'kk';
const fmt=(n:number,lang:Locale)=>new Intl.NumberFormat(lang==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:3}).format(n);
function Field({label,id,value,min,max,integer=false,change}:{label:ReactNode;id:string;value:number;min:number;max:number;integer?:boolean;change:(n:number)=>void}){
 const [draft,setDraft]=useState<string|null>(null);
 return <label>{label}<input data-int-study-field={id} type="number" value={draft??value} min={min} max={max} step={integer?1:'any'} onChange={e=>{
  setDraft(e.currentTarget.value);const v=e.currentTarget.valueAsNumber;if(Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isInteger(v)))change(v);
 }} onBlur={()=>setDraft(null)}/></label>;
}
export function IntelligenceStudy({language,rows,settings,snapshots,change,archive}:{language:Locale;rows:DataRow[];settings?:Study;snapshots:StudySnapshot[];change:(s:Study)=>void;archive:(s:StudySnapshot)=>void}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk, s=settings??newStudy();
 const values=useMemo(()=>rows.map(r=>r[s.column]),[rows,s.column]);
 const results=useMemo(()=>sampleStudy(values,s),[values,s]);
 const amend=(patch:Partial<Study>)=>change({...s,...patch});
 const f=(x:number)=>fmt(x,language);
 return <div className="int-grid">
  <div className="int-stage" data-int-study>
   <h2>{t('Один набор, разные выборки','Бір жинақ, әртүрлі іріктемелер')}</h2>
   <p>{t('Предскажи результат. Измени только ключ случайности и сравни с другой выборкой из твоего набора.','Нәтижені болжа. Кездейсоқтық кілтін ғана өзгертіп, өз жинағыңнан алынған басқа іріктемемен салыстыр.')}</p>
   {results?<>
    <dl className="int-metrics"><div><dt>{t('Выборка','Іріктеме')} (n={results.sample.length})</dt><dd data-int-study-point>{f(results.point)}</dd></div><div><dt>{t('Весь набор','Толық жинақ')}</dt><dd data-int-study-full={results.full}>{f(results.full)}</dd></div><div><dt>{t('Прибл. 95% интервал','Шамамен 95% аралық')}</dt><dd data-int-study-interval>{f(results.lo)} – {f(results.hi)}</dd></div></dl>
    <p>{t('Прогноз','Болжам')}: {f(s.hypothesis)} · {t('Разница с выборкой','Іріктемеден айырма')}: {f(results.point-s.hypothesis)}</p>
    <details><summary>{t('Значения выборки','Іріктеме мәндері')}</summary><p data-int-study-values>{results.sample.map(f).join(' · ')}</p></details>
    <table className="int-hist"><caption>{t('Распределение значений: весь набор и выборка','Мәндер үлестірімі: толық жинақ және іріктеме')}</caption>
     <thead><tr><th>{t('Интервал x/y','x/y аралығы')}</th><th>{t('Весь набор','Толық жинақ')}</th><th>{t('Выборка','Іріктеме')}</th></tr></thead><tbody>
     {results.bins.map((r,i)=><tr key={i}><th scope="row">[{f(r.begin)}; {f(r.end)}{i===results.bins.length-1?' ]':' )'}</th>
      <td><meter min={0} max={values.length} value={r.all} aria-label={t('Количество во всём наборе','Толық жинақтағы саны')}/>{r.all}</td>
      <td><meter min={0} max={results.sample.length} value={r.sample} aria-label={t('Количество в выборке','Іріктемедегі саны')}/>{r.sample}</td></tr>)}
    </tbody></table>
    <p className="int-muted">{t('Данные без единиц. Из набора берутся разные строки без возвращения. Для интервала — 300 повторных выборок с возвращением из выбранных строк. Это учебная оценка: малая или смещённая выборка, зависимые строки и крайние доли могут сделать интервал ненадёжным. Он не доказывает прогноз и не описывает реальных людей. Последняя корзина включает правую границу.','Деректер өлшемсіз. Жинақтан жолдар қайтарылмай таңдалады. Аралық үшін таңдалған жолдардан қайтарумен 300 іріктеме алынады. Бұл оқу бағасы: шағын не біржақты іріктеме, тәуелді жолдар және шеткі үлестер нәтижені сенімсіз етуі мүмкін. Ол болжамды дәлелдемейді және нақты адамдарды сипаттамайды. Соңғы аралық оң жақ шекті қамтиды.')}</p>
    <button type="button" data-int-study-snapshot disabled={snapshots.length>=4} onClick={()=>archive({settings:s,values})}>{t('Записать сравнение','Салыстыруды жазу')} ({snapshots.length}/4)</button>
   </>:<p role="status">{t('Введи минимум две синтетические строки во вкладке данных.','Деректер қойындысына кемінде екі синтетикалық жол енгіз.')}</p>}
  </div>
  <aside className="int-panel">
   <label>{t('Столбец','Баған')} <select data-int-study-column value={s.column} onChange={e=>amend({column:e.target.value==='y'?'y':'x'})}><option value="x">x</option><option value="y">y</option></select></label>
   <label>{t('Оценка','Баға')} <select data-int-study-kind value={s.kind} onChange={e=>amend({kind:e.target.value==='rate'?'rate':'mean',hypothesis:0})}><option value="mean">{t('Среднее','Орташа мән')}</option><option value="rate">{t('Доля значений не ниже порога','Шектен кем емес мәндердің үлесі')}</option></select></label>
   <div className="int-fields">
    <Field id="seed" label={t('Ключ выборки','Іріктеме кілті')} value={s.seed} min={0} max={2147483647} integer change={seed=>amend({seed})}/>
    <Field id="size" label={t('Размер выборки','Іріктеме көлемі')} value={s.size} min={2} max={180} integer change={size=>amend({size})}/>
    <Field id="hypothesis" label={s.kind==='mean'?t('Мой прогноз среднего','Орташа мән болжамым'):t('Мой прогноз доли (0–1)','Үлес болжамым (0–1)')} value={s.hypothesis} min={s.kind==='rate'?0:-1e6} max={s.kind==='rate'?1:1e6} change={hypothesis=>amend({hypothesis})}/>
    {s.kind==='rate'&&<Field id="threshold" label={t('Порог','Шек')} value={s.threshold} min={-1e6} max={1e6} change={threshold=>amend({threshold})}/>}
   </div>
   <p className="int-muted">{t('Если запрошенный размер больше числа строк, берётся весь набор.','Сұралған көлем жол санынан көп болса, толық жинақ алынады.')}</p>
   {snapshots.map((snapshot,i)=>{const r=sampleStudy(snapshot.values,snapshot.settings);return r&&<p key={i} data-int-study-saved><strong>#{i+1}</strong> · {snapshot.settings.column} · n={r.sample.length} · seed {snapshot.settings.seed} · {f(r.point)} [{f(r.lo)}; {f(r.hi)}]</p>})}
  </aside>
 </div>;
}
export function IntelligenceAlgorithms({language,rows,settings,change}:{language:Locale;rows:DataRow[];settings?:AlgorithmSettings;change:(value:AlgorithmSettings)=>void}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk;
 const {column,key}=settings??newAlgorithm(),[position,setPosition]=useState(0),[draft,setDraft]=useState<string|null>(null);
 useEffect(()=>{setPosition(0);setDraft(null)},[rows,column]);
 const values=useMemo(()=>rows.slice(0,24).map(r=>r[column]),[rows,column]);
 const trace=useMemo(()=>insertionTrace(values),[values]),step=trace[Math.min(position,trace.length)-1];
 const sorted=trace.at(-1)?.values??values,search=lowerBound(sorted,key);
 return <div className="int-grid" data-int-algorithms><div className="int-stage">
  <h2>{t('Сортировка вставками','Кірістіру арқылы сұрыптау')}</h2>
  <p>{t('Один шаг сравнивает соседей. Если левое значение больше, элементы меняются местами.','Бір қадам көршілерді салыстырады. Сол жақ мән үлкен болса, элементтер орын ауыстырады.')}</p>
  <ol className="int-sort-values" data-int-sort-values>{(step?.values??values).map((v,i)=><li key={i} data-compared={step&&(i===step.left||i===step.right)?true:undefined}>{fmt(v,language)}</li>)}</ol>
  <output role="status" data-int-sort-step>{Math.min(position,trace.length)} / {trace.length} {step?(step.move?t('обмен','ауысу'):t('без обмена','ауысусыз')):''}</output>
  <div className="int-tools"><button type="button" onClick={()=>setPosition(0)}>{t('С начала','Басынан')}</button><button data-int-sort-next type="button" disabled={position>=trace.length} onClick={()=>setPosition(position+1)}>{t('Следующее сравнение','Келесі салыстыру')}</button></div>
 </div><aside className="int-panel">
  <label>{t('Взять значения из столбца','Баған мәндерін алу')} <select data-int-algorithm-col value={column} onChange={e=>{change({column:e.target.value==='y'?'y':'x',key});setPosition(0)}}><option value="x">x</option><option value="y">y</option></select></label>
  <p className="int-muted">{t('Первые 24 числовые строки из текущего набора. Строки проекта не меняются.','Ағымдағы жинақтың алғашқы 24 сандық жолы. Жоба жолдары өзгермейді.')}</p>
  <label>{t('Искать в отсортированном списке','Сұрыпталған тізімде іздеу')} <input data-int-search-key type="number" min={-1e6} max={1e6} value={draft??key} onBlur={()=>setDraft(null)} onChange={e=>{
   const n=e.target.valueAsNumber;setDraft(e.target.value);if(Number.isFinite(n)&&Math.abs(n)<=1e6)change({column,key:n});}}/></label>
  <details><summary>{t('Трасса двоичного поиска','Екілік іздеу қадамдары')}</summary><ol>{search.steps.map(([l,m,r],i)=><li key={i}>[{l}, {r}) → {m} : {fmt(sorted[m]!,language)}</li>)}</ol><p data-int-search-result>{search.index<0?t('Не найдено','Табылмады'):t('Индекс первого совпадения','Бірінші сәйкестік индексі')+': '+search.index}</p></details>
 </aside></div>;
}
