import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {insertionTrace,lowerBound,newAlgorithm,newStudy,sampleStudy} from './intelligence-experiments';
import type {AlgorithmSettings,Study,StudySnapshot} from './intelligence-experiments';
import type {DataRow} from './intelligence-domain';
type Locale='ru'|'kk';
const fmt=(n:number,lang:Locale)=>new Intl.NumberFormat(lang==='ru'?'ru-RU':'kk-KZ',
 n!==0&&Math.abs(n)<.001?{notation:'scientific',maximumSignificantDigits:4}:{maximumFractionDigits:3}).format(n);

type StudyField='seed'|'size'|'hypothesis'|'threshold';
type StudyBounds=readonly [min:number,max:number,integer?:boolean];
function StudyNumber({language,id,label,value,draft,bounds,input,revert}:{language:Locale;id:StudyField;label:string;value:number;
 draft?:string;bounds:StudyBounds;input:(text:string,n:number)=>void;revert:()=>void}){
 const details=useId(),field=useRef<HTMLInputElement>(null),[min,max,integer]=bounds,invalid=draft!==undefined;
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk;
 return <div className="int-study-number">
  <label>{label}<input data-int-study-field={id} ref={field} type="number" value={draft??value} min={min} max={max} step={integer?1:'any'}
   aria-invalid={invalid||undefined} aria-describedby={invalid?details:undefined}
   onChange={e=>input(e.currentTarget.value,e.currentTarget.valueAsNumber)}/></label>
  {invalid&&<div className="studio-feedback" data-studio-state="error" data-int-study-invalid={id}>
   <p id={details} role="status">{integer?t('Введи целое число.','Бүтін сан енгіз.'):t('Введи число.','Сан енгіз.')} {fmt(min,language)}…{fmt(max,language)}.
    {' '}{t('В расчёте:','Есепте:')} {fmt(value,language)}.</p>
   <button type="button" onClick={()=>{revert();field.current?.focus();}}>{t('Вернуть значение','Мәнді қайтару')}</button>
  </div>}
 </div>;
}
function boundaryFormat(values:number[],language:Locale){
 const regular=(v:number)=>fmt(v,language);
 if(new Set(values.map(regular)).size===values.length)return regular;
 const scientific=new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{notation:'scientific',maximumSignificantDigits:17});
 return (n:number)=>n===0?'0':scientific.format(n);
}
type StudyBin=NonNullable<ReturnType<typeof sampleStudy>>['bins'][number];
function SampleDistribution({bins,column,count,size,language}:{bins:StudyBin[];column:'x'|'y';count:number;size:number;language:Locale}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk;
 const label=boundaryFormat([...new Set(bins.flatMap(r=>[r.begin,r.end]))],language);
 const percent=new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{style:'percent',maximumFractionDigits:1});
 const groups=[
  {key:'all',name:t('Весь набор','Толық жинақ'),total:count},
  {key:'sample',name:t('Выборка','Іріктеме'),total:size},
 ] as const;
 return <figure className="int-distribution" data-int-distribution>
  <figcaption>{t('Распределение','Үлестірім')} · {column}</figcaption>
  <p>{t('Доля внутри каждой группы. Шкала: 0–100%.','Әр топтың ішіндегі үлес. Шкала: 0–100%.')}</p>
  {bins.length===1&&bins[0]!.begin===bins[0]!.end&&<p data-int-distribution-equal>{t('Все значения одинаковы.','Барлық мән бірдей.')}</p>}
  <div className="int-bin-head" aria-hidden="true"><span>{t('Интервал','Аралық')}</span>{groups.map(g=><span key={g.key}>{g.name}</span>)}</div>
  <ol aria-label={t('Интервалы и доли','Аралықтар мен үлестер')}>{bins.map((r,i)=><li key={i} data-int-bin>
   <bdi className="int-bin-range" data-int-bin-range>{r.begin===r.end?label(r.begin):<>
    <span className={label(r.begin).length<=12?'int-bin-edge':undefined}>[{label(r.begin)};</span>{' '}<wbr/>
    <span className={label(r.end).length<=12?'int-bin-edge':undefined}>{label(r.end)}{i===bins.length-1?']':')'}</span>
   </>}</bdi>
   {groups.map(({key,name,total})=>{
    const hits=r[key],fraction=hits/total;
    return <div key={key} className="int-bin-series" data-int-bin-group={key} data-hits={hits} data-total={total}>
     <div><span className="int-bin-key">{name}</span><span className="int-bin-number">{hits}/{total} · {percent.format(fraction)}</span></div>
     <span className="int-bin-track" aria-hidden="true"><span data-empty={hits===0} style={{inlineSize:(100*fraction)+'%'}}/></span>
    </div>;
   })}
  </li>)}</ol>
 </figure>;
}
export function IntelligenceStudy({language,rows,settings,snapshots,change,archive,openData}:{language:Locale;rows:DataRow[];settings?:Study;snapshots:StudySnapshot[];
 change:(s:Study)=>void;archive:(s:StudySnapshot)=>void;openData:()=>void}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk, s=settings??newStudy();
 const [invalid,setInvalid]=useState<Partial<Record<StudyField,string>>>({});
 const [forecastReset,setForecastReset]=useState(false);
 const values=useMemo(()=>rows.map(r=>r[s.column]),[rows,s.column]);
 const results=useMemo(()=>sampleStudy(values,s),[values,s]);
 const amend=(patch:Partial<Study>)=>change({...s,...patch});
 const f=(x:number)=>fmt(x,language);
 const fields:ReadonlyArray<readonly [StudyField,string,StudyBounds]> = [
  ['seed',t('Ключ выборки','Іріктеме кілті'),[0,2147483647,true]],
  ['size',t('Размер выборки','Іріктеме көлемі'),[2,180,true]],
  ['hypothesis',s.kind==='mean'?t('Мой прогноз среднего','Орташа мән болжамым'):t('Мой прогноз доли (0–1)','Үлес болжамым (0–1)'),
   s.kind==='rate'?[0,1]:[-1e6,1e6]],
  ['threshold',t('Порог','Шек'),[-1e6,1e6]],
 ] as const;
 const clear=(...ids:StudyField[])=>setInvalid(old=>{const next={...old};ids.forEach(id=>delete next[id]);return next;});
 const canArchive=Object.keys(invalid).length===0;
 return <div className="int-grid int-study-grid">
  <div className="int-stage" data-int-study>
   <h2>{t('Один набор, разные выборки','Бір жинақ, әртүрлі іріктемелер')}</h2>
   <p>{t('Предскажи результат. Измени только ключ случайности и сравни с другой выборкой из твоего набора.','Нәтижені болжа. Кездейсоқтық кілтін ғана өзгертіп, өз жинағыңнан алынған басқа іріктемемен салыстыр.')}</p>
   {results?<>
    <dl className="int-metrics"><div><dt>{t('Выборка','Іріктеме')} (n={results.sample.length})</dt><dd data-int-study-point>{f(results.point)}</dd></div><div><dt>{t('Весь набор','Толық жинақ')} (n={values.length})</dt><dd data-int-study-full={results.full}>{f(results.full)}</dd></div><div><dt>{t('Прибл. 95% интервал','Шамамен 95% аралық')}</dt><dd data-int-study-interval>{f(results.lo)} – {f(results.hi)}</dd></div></dl>
    <p>{t('Прогноз','Болжам')}: {f(s.hypothesis)} · {t('Разница с выборкой','Іріктемеден айырма')}: {f(results.point-s.hypothesis)}</p>
    <details><summary>{t('Значения выборки','Іріктеме мәндері')}</summary><p data-int-study-values>{results.sample.map(f).join(' · ')}</p></details>
    <SampleDistribution bins={results.bins} count={values.length} size={results.sample.length} column={s.column} language={language}/>
    <p className="int-muted">{t('Данные без единиц. Строки выбираются без возвращения. Для 95% интервала — 300 повторных выборок с возвращением из выбранных строк.',
     'Деректер өлшемсіз. Жолдар қайтарылмай іріктеледі. 95% аралық үшін таңдалған жолдардан қайтарумен 300 іріктеме алынады.')}</p>
    <p className="int-muted">{t('Малая или смещённая выборка, зависимые строки и крайние доли делают интервал ненадёжным. Он не доказывает прогноз и не описывает реальных людей. Последний интервал включает правую границу.',
     'Шағын не біржақты іріктеме, тәуелді жолдар және шеткі үлестер аралықты сенімсіз етуі мүмкін. Ол болжамды дәлелдемейді және нақты адамдарды сипаттамайды. Соңғы аралық оң жақ шекті қамтиды.')}</p>
    {!canArchive&&<p className="int-error" data-int-study-hold>{t('Исправь отмеченные поля, чтобы записать сравнение.','Салыстыруды жазу үшін белгіленген өрістерді түзет.')}</p>}
    <button type="button" data-int-study-snapshot disabled={!canArchive||snapshots.length>=4} onClick={()=>archive({settings:s,values})}>{t('Записать сравнение','Салыстыруды жазу')} ({snapshots.length}/4)</button>
   </>:<div className="studio-feedback" data-int-study-empty>
    <p role="status">{t('Для выборки нужны хотя бы две синтетические строки.','Іріктемеге кемінде екі синтетикалық жол керек.')}</p>
    <button type="button" onClick={openData}>{t('К данным','Деректерге өту')}</button>
   </div>}
  </div>
  <aside className="int-panel" aria-label={t('Условия выборки','Іріктеме шарттары')}>
   <h2>{t('Условия выборки','Іріктеме шарттары')}</h2>
   <label>{t('Столбец','Баған')} <select data-int-study-column value={s.column} onChange={e=>amend({column:e.target.value==='y'?'y':'x'})}><option value="x">x</option><option value="y">y</option></select></label>
   <label>{t('Что оцениваем','Нені бағалаймыз')} <select data-int-study-kind value={s.kind} onChange={e=>{
    const kind=e.target.value==='rate'?'rate':'mean';
    setForecastReset(s.hypothesis!==0||invalid.hypothesis!==undefined);
    clear('hypothesis','threshold');amend({kind,hypothesis:0});
   }}><option value="mean">{t('Среднее','Орташа мән')}</option><option value="rate">{t('Доля значений не ниже порога','Шектен кем емес мәндердің үлесі')}</option></select></label>
   <p className="int-muted">{forecastReset?t('Оценка изменилась. Введи новый прогноз.','Бағалау өзгерді. Жаңа болжам енгіз.'):
    t('Для другой оценки нужен новый прогноз.','Басқа бағалауға жаңа болжам керек.')}</p>
   <div className="int-fields int-study-fields">
    {fields.filter(([id])=>id!=='threshold'||s.kind==='rate').map(([id,label,bounds])=>
     <StudyNumber key={id} language={language} id={id} label={label} bounds={bounds} value={s[id]} draft={invalid[id]} revert={()=>clear(id)}
      input={(text,n)=>{const [min,max,integer]=bounds;
       if(Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n))){
        if(id==='hypothesis')setForecastReset(false);
        clear(id);amend({[id]:n});
       }
       else setInvalid(old=>({...old,[id]:text}));
      }}/>)}
   </div>
   {values.length>=2&&s.size>values.length&&<p className="int-muted">{t('Запрошено '+s.size+', в наборе '+values.length+'. Использован весь набор.',
    'Сұралғаны '+s.size+', жинақта '+values.length+'. Толық жинақ алынды.')}</p>}
   {snapshots.length>0&&<h2>{t('Записанные сравнения','Жазылған салыстырулар')}</h2>}
   {snapshots.map((snapshot,i)=>{const r=sampleStudy(snapshot.values,snapshot.settings);return r&&<p key={i} data-int-study-saved><strong>#{i+1}</strong> · {snapshot.settings.column} · n={r.sample.length} · {t('ключ','кілт')} {snapshot.settings.seed} · {f(r.point)} [{f(r.lo)}; {f(r.hi)}]</p>})}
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
