import {guideRecords} from './guide-observations'
import {StudioComponentShelf} from './studio-component-shelf'
import {applyMathComponents,intelligenceLibraryKey,mathPlacementIssue,mathRegistry,selectedMath,stockMath,
 type MathComponent,type MathPlacementIssue} from './intelligence-components'
import {componentRef,type LibrarySelection} from './studio-components'
import {StudioNotebook,type StudioNotebookEntry} from './studio-notebook'
import {StudioRecovery} from './studio-recovery'
import {useResearchStudy} from './studio-context-study'
import {StudioCommandStrip,type StudioToolCommand} from './studio-commands'
import type {StudioActions} from './studio-command-contract'
import {useStudioDocument} from './studio-document'
import {useStudioPlayback} from './studio-playback'
import {LessonClips} from './lesson-clips'
import type {StudioWriteIntent} from './studio-document-core'
import {ProjectTransfer} from './project-transfer'
import {useEffect,useId,useRef,useState,useMemo} from 'react';
import type {FormEvent,ReactNode} from 'react';
import {StudioChrome} from './studio-chrome';
import type {ResearchWorkspaceProps} from './research-workspace-contract';
import {newIntelligenceProject,decodeIntelligenceProject,isIntelligence,evaluatePlot,evaluateMatrix,identityMatrix,parseSyntheticCSV,syntheticRows,createTraining,snapshotAttempt,compareAttempts,calibrationRows} from './intelligence-domain';
import type {IntelligenceProject,DataRow,PlotSettings,DataSettings,Metric,Attempt,MatrixState,IntelligenceComponentKind} from './intelligence-domain';
import {circleProperties,trainingProperties} from './studio-properties';
import {StudioMeasurement} from './studio-inspector';
import './intelligence-workspace.css';
import {IntelligenceCircle} from './intelligence-trigonometry';
import {evaluateCircle,insertionTrace,lowerBound,newCircle,sampleStudy} from './intelligence-experiments';
import {IntelligenceStudy,IntelligenceAlgorithms} from './intelligence-study';
type P=ResearchWorkspaceProps<IntelligenceProject>&{entryTab?:string};
type PlotMarker='circle'|'square'|'triangle';
type Dot={x:number;y:number;color?:string;breakBefore?:boolean;marker?:PlotMarker};
type Series={points:Dot[];color:string;line:boolean;label?:string};
const linePatterns=[[],[8,4],[2,4],[8,3,2,3]];
const axisNumber=(v:number)=>Number(v.toPrecision(4)).toString();
type Training=ReturnType<typeof createTraining>;
type Progress=ReturnType<Training['step']>;
const locale=(l:P['language'])=>l==='ru'?'ru-RU':'kk-KZ';
const color={train:'#155ec2',validation:'#8c4700',test:'#722c84',model:'#00775c',axis:'#566675'};
const fmt=(v:number|null|undefined,l:P['language'])=>v===null||v===undefined||!Number.isFinite(v)?'—':new Intl.NumberFormat(locale(l),{maximumFractionDigits:4}).format(v);
function Plot({series,desc,axis,select,drag=false,shade,mark,finish}:{series:Series[];desc:string;axis:[string,string];select?:(x:number,y:number)=>void;drag?:boolean;shade?:[number,number];mark?:[number,number];finish?:()=>void}){
 const ref=useRef<HTMLCanvasElement>(null), bounds=useRef({left:-1,right:1,lo:-1,hi:1,width:1,height:1});
 const dragBounds=useRef<typeof bounds.current|null>(null),id=useId();
 const domain=useMemo(()=>{
  const points=series.flatMap(s=>s.points).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y).sort((a,b)=>a-b);
  const low=ys[Math.floor(ys.length*.025)]??-1, high=ys[Math.floor((ys.length-1)*.975)]??1;
  const margin=Math.max(.2,(high-low)*.05);
  return {left:Math.min(...xs,0),right:Math.max(...xs,1),lo:Math.min(0,low)-margin,hi:Math.max(0,high)+margin};
 },[series]);
 const lines=series.filter(s=>s.line);
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return;
  const forced=matchMedia('(forced-colors: active)');
  function draw(){
   const el=ref.current;if(!el)return;
   const rect=el.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),width=rect.width,height=rect.height;
   if(width<1||height<1)return;el.width=Math.round(width*dpr);el.height=Math.round(height*dpr);
   const g=el.getContext('2d');if(!g)return;
   const cs=getComputedStyle(el),ink=cs.color,heavyText=parseFloat(getComputedStyle(document.documentElement).fontSize)>=25;
   g.scale(dpr,dpr);g.fillStyle=cs.backgroundColor;g.fillRect(0,0,width,height);
   const {left,right,lo,hi}=domain;
   const x=(v:number)=>50+(v-left)/(right-left||1)*(width-68),y=(v:number)=>20+(hi-v)/(hi-lo||1)*(height-58);
   bounds.current={left,right,lo,hi,width,height};
   g.font='12px system-ui';g.lineWidth=1;g.strokeStyle=ink;g.fillStyle=ink;
   const steps=width<=390?3:5;
   for(let i=0;i<=steps;i++){
    const a=left+(right-left)*i/steps,b=lo+(hi-lo)*i/steps;
    g.globalAlpha=.25;g.beginPath();g.moveTo(x(a),20);g.lineTo(x(a),height-38);g.moveTo(50,y(b));g.lineTo(width-18,y(b));g.stroke();g.globalAlpha=1;
    // At large text, range labels appear as reflowable HTML below instead
    // of writing pixel-sized labels over the drawing.
    if(!heavyText){g.fillText(axisNumber(a),x(a)-8,height-24,44);g.fillText(axisNumber(b),4,y(b)+4,43);}
   }
   g.beginPath();g.moveTo(x(0),20);g.lineTo(x(0),height-38);g.moveTo(50,y(0));g.lineTo(width-18,y(0));g.stroke();
   if(!heavyText){g.fillText(axis[0],width-84,height-7,66);g.fillText(axis[1],4,11,170);}
   g.save();g.beginPath();g.rect(50,20,width-68,height-58);g.clip();
   if(shade){
    const l=x(shade[0]),r=x(shade[1]),w=Math.max(0,r-l);
    if(forced.matches){g.setLineDash([3,3]);g.strokeRect(l,20,w,height-58);}
    else{g.fillStyle='#e1f3ee';g.fillRect(l,20,w,height-58);}
   }
   let line=0;
   for(const s of series){
    g.strokeStyle=forced.matches?ink:s.color;g.fillStyle=g.strokeStyle;g.lineWidth=2;
    g.setLineDash(s.line?linePatterns[line++]??[]:[]);
    let previous:Dot|undefined;
    if(s.line)g.beginPath();
    for(const p of s.points){
     if(!Number.isFinite(p.x)||!Number.isFinite(p.y)){previous=undefined;continue;}
     const dx=x(p.x),dy=y(p.y);
     if(s.line){
      if(previous&&!p.breakBefore&&Math.abs(dy-y(previous.y))<height*1.4)g.lineTo(dx,dy);
      else g.moveTo(dx,dy);
      previous=p;
     }else{
      g.fillStyle=forced.matches?ink:p.color??s.color;
      g.beginPath();
      if(p.marker==='square')g.rect(dx-4,dy-4,8,8);
      else if(p.marker==='triangle'){g.moveTo(dx,dy-5);g.lineTo(dx+5,dy+4);g.lineTo(dx-5,dy+4);g.closePath();}
      else g.arc(dx,dy,3.6,0,Math.PI*2);
      g.fill();
     }
    }
    if(s.line)g.stroke();
   }
   if(mark&&mark.every(Number.isFinite)){
    g.setLineDash([]);g.strokeStyle=forced.matches?ink:'#b13d27';
    g.beginPath();g.arc(x(mark[0]),y(mark[1]),5,0,Math.PI*2);g.stroke();
   }
   g.restore();
  }
  const ob=new ResizeObserver(draw);ob.observe(canvas);forced.addEventListener('change',draw);draw();
  return()=>{forced.removeEventListener('change',draw);ob.disconnect();};
 },[series,axis,mark,shade,domain]);
 function point(event:React.PointerEvent<HTMLCanvasElement>,outside=false){
  if(!select)return;const rect=event.currentTarget.getBoundingClientRect(),px=event.clientX-rect.left,py=event.clientY-rect.top;
  const {left,right,lo,hi,width,height}=dragBounds.current??bounds.current;
  if(!outside&&(px<50||px>width-18||py<20||py>height-38))return;
  select(left+(Math.max(50,Math.min(width-18,px))-50)/(width-68)*(right-left),hi-(Math.max(20,Math.min(height-38,py))-20)/(height-58)*(hi-lo));
 }
 return <figure className="int-plot" data-int-plot>
  <canvas className="int-chart" data-int-draggable={drag||undefined} ref={ref} role="img" aria-label={desc} aria-describedby={id}
   onPointerDown={e=>{if(drag){dragBounds.current=bounds.current;e.currentTarget.setPointerCapture(e.pointerId);}point(e);}}
   onPointerMove={e=>{if(drag&&e.currentTarget.hasPointerCapture(e.pointerId))point(e,true);}}
   onLostPointerCapture={()=>{dragBounds.current=null;finish?.();}}
  />
  <dl className="int-plot-range" id={id}>
   <div><dt>{axis[0]}</dt><dd>{axisNumber(domain.left)} … {axisNumber(domain.right)}</dd></div>
   <div><dt>{axis[1]}</dt><dd>{axisNumber(domain.lo)} … {axisNumber(domain.hi)}</dd></div>
  </dl>
  {lines.some(s=>s.label)&&<ul className="int-plot-key">{lines.map((s,i)=>s.label&&<li key={i}>
   <svg viewBox="0 0 32 12" aria-hidden="true" style={{color:s.color}}>
    <path d="M1 6H31" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray={linePatterns[i]?.join(' ')}/>
   </svg><span>{s.label}</span>
  </li>)}</ul>}
 </figure>;
}
const sampleValues=[-6,-5,4,-5,1,3,-2,0,9,-1,2,-3];
function MathPreview({component,language}:{component:MathComponent;language:P['language']}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk, f=(value:number|null)=>fmt(value,language)
 switch(component.kind){
  case 'function':{
   const r=evaluatePlot(component.settings);
   return <div data-math-preview="function"><Plot series={[{points:r.samples,color:color.train,line:true}]} axis={['x','f(x)']}
    desc={t('График точного выражения компонента','Компоненттің нақты өрнек графигі')}/>
    <p>f(x) = {component.settings.formula} · a = {f(component.settings.a)} · b = {f(component.settings.b)}</p>
    <p>[{f(component.settings.from)}; {f(component.settings.to)}] · f({f(component.settings.point)}) = <strong>{f(r.value)}</strong> · ∫ ≈ {f(r.integral)}</p>
    {!!r.gaps&&<p>{t('Обнаружены неопределённые точки; график не соединяет разрыв.','Анықталмаған нүктелер бар; график үзілісті қоспайды.')}</p>}
   </div>;
  }
  case 'matrix':{
   const {before,after,determinant}=evaluateMatrix(component.settings)
   return <div data-math-preview="matrix"><Plot series={[
     {points:[{x:0,y:0},before],color:color.train,line:true},{points:[{x:0,y:0},after],color:color.model,line:true},
    ]} axis={['x','y']} desc={t('Векторы до и после записанной матрицы','Жазылған матрицадан бұрынғы және кейінгі векторлар')}/>
    <p>Mv = ({f(after.x)}; {f(after.y)}) · det M = {f(determinant)}</p></div>;
  }
  case 'circle':{
   const c=evaluateCircle(component.settings),x=110+68*c.cos,y=110-68*c.sin
   return <div data-math-preview="circle"><svg viewBox="0 0 220 220" role="img" aria-label={t('Вектор сохраняемой окружности','Сақталатын шеңбердің векторы')}>
    <circle cx="110" cy="110" r="68" stroke="#647786" fill="none"/>
    <path d="M24 110H196 M110 24V196" stroke="#647786" fill="none"/>
    <path d={['M',110,110,'L',x,y].join(' ')} stroke="#155ec2" strokeWidth="3" fill="none"/>
    <circle cx={x} cy={y} r="5" fill="#155ec2"/>
   </svg><p>θ = <StudioMeasurement language={language} values={[component.settings.angle]} source={circleProperties.angle.unit}
    display={component.settings.unit==='rad'?'radian':'degree'}/> · r = <StudioMeasurement language={language} values={[component.settings.radius]} source={circleProperties.radius.unit}/>
    {' · ('}{f(c.x)}; {f(c.y)}) · tan θ = {f(c.tan)}</p></div>;
  }
  case 'sample':{
   const s=component.settings, result=sampleStudy(sampleValues,s)!
   return <div data-math-preview="sample"><p>{t('Учебный предпросмотр на 12 вымышленных значениях, не на данных проекта.','Оқу алдын ала көрінісі 12 ойдан алынған мәнге негізделген, жоба деректеріне емес.')}</p>
    <p>{s.column} · seed {s.seed} · n {result.sample.length} · {s.kind==='mean'?t('среднее','орташа мән'):t('доля от порога','шектен жоғары үлес')}: <strong>{f(result.point)}</strong></p>
    <p>{t('Выбранные значения','Таңдалған мәндер')}: {result.sample.map(f).join(' · ')}</p></div>;
  }
  case 'algorithm':{
   const {key,column}=component.settings, trace=insertionTrace(sampleValues), sorted=trace.at(-1)!.values, search=lowerBound(sorted,key)
   return <div data-math-preview="algorithm"><p>{t('Пример выполнения на вымышленных числах.','Ойдан алынған сандармен орындау үлгісі.')}</p>
    <p>{column} · {t('Сравнений','Салыстыру саны')}: {trace.length} · {t('Ключ','Кілт')}: {f(key)} · {t('Первый индекс','Бірінші индекс')}: {search.index<0?'—':search.index}</p>
    <ol className="int-sort-values">{sorted.map((v,i)=><li key={i} data-compared={i===search.index?true:undefined}>{f(v)}</li>)}</ol></div>;
  }
  case 'training':{
   const s=component.settings, ex=createTraining({...s,rows:syntheticRows(s.kind)}), parts=ex.sets.map(set=>set.length)
   return <div data-math-preview="training"><p>{s.architecture?'1–3–1':s.kind==='regression'?'y = wx + b':'P(y = 1)'}</p>
    <p>{t('Ключ разбиения','Бөлу кілті')}: {s.seed} · {t('Эпохи','Дәуірлер')}: {s.epochs} · η = {f(s.rate)}</p>
    <p>{t('Учебный пример разбиения 30 строк (обучение / валидация / тест)','30 жолдық оқу үлгісін бөлу (үйрету / валидация / тест)')}: {parts.join(' / ')}</p>
    <p>{t('Предпросмотр не запускает обучение. Данные, веса и метрики не входят в компонент.','Алдын ала көрініс үйретуді бастамайды. Деректер, салмақтар және метрикалар компонентке кірмейді.')}</p></div>;
  }
 }
}
function N({label,v,change,min,max,step=.1,id}:{label:ReactNode;v:number;change:(v:number)=>void;min:number;max:number;step?:number;id?:string}){
 const [draft,setDraft]=useState<string|null>(null);
 return <label className="int-number">{label}<input type="number" data-int-field={id} min={min} max={max} step={step} value={draft??v} onChange={e=>{
  const value=e.target.value;setDraft(value); const n=Number(value);if(value!==''&&n>=min&&n<=max&&(step!==1||Number.isInteger(n)))change(n);
 }} onBlur={()=>setDraft(null)}/></label>;
}
export function IntelligenceWorkspace(props:P){
 const {initial,language}=props, adv=props.complexity==='advanced';
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk;
 const work=useStudioDocument(initial,isIntelligence,{persist:props.save,dirty:props.setDirty,...(props.slot?{recovery:{slot:props.slot,tool:'int-research'}}:{}),
  carry:(old,live)=>({...old,attempts:live.attempts,...(live.studySnapshots?{studySnapshots:live.studySnapshots}:{})})});
 const project=work.state.value;
 const [tab,setTab]=useState<'plot'|'circle'|'data'|'study'|'algorithms'|'journal'>(()=>props.entryTab==='study'?'study':'plot');
 const [plotFamily,setPlotFamily]=useState<'function'|'matrix'>('function');
 const family=({plot:plotFamily,circle:'circle',data:'training',study:'sample',algorithms:'algorithm',journal:null} as const)[tab];
 const component=useMemo(()=>family?selectedMath(project,family):null,[project,family]);
 const [componentIssue,setComponentIssue]=useState<MathPlacementIssue|null>(null);
 const [csv,setCSV]=useState(''),[csvOpen,setCSVOpen]=useState(false),[transfer,setTransfer]=useState<string|null>(null);
 const [error,setError]=useState(''),[archived,setArchived]=useState<Training|null>(null);
 const forecast=useRef('');
 const playback=useStudioPlayback<Training,Progress>({
  prepare:()=>{const doc=work.value();forecast.current=doc.predicted;return createTraining(doc.data);},
  advance:r=>({frame:r.step(),done:r.done}),interval:18,
 });
 const {phase,frames:history}=playback.state,busy=phase==='running',locked=phase==='running'||phase==='paused';
 const train=playback.current(),completed=phase==='complete'&&train!==archived;
 const [selected,setSelected]=useState<string[]>([]);
 const study=useResearchStudy(language);
 const anchor=useRef<HTMLElement>(null);
 const [calCenter,setCalCenter]=useState(0),[calSpan,setCalSpan]=useState(3);
 const [saveRejected,setSaveRejected]=useState(false),[writeRejected,setWriteRejected]=useState(false);
 function invalidate(){playback.stop();setArchived(null);}
 function put(p:IntelligenceProject,intent?:StudioWriteIntent){
  try{work.write(p,intent);setWriteRejected(false);setSaveRejected(false);}
  catch{setWriteRejected(true);}
 }
 const plot=(patch:Partial<PlotSettings>,intent?:StudioWriteIntent)=>put({...work.value(),plot:{...work.value().plot,...patch}},intent);
 const data=(patch:Partial<DataSettings>)=>{if(playback.locked())return;invalidate();setError('');put({...work.value(),data:{...work.value().data,...patch}});};
 function editHistory(redo=false){
  if(playback.locked()||!work.undo(redo))return;
  invalidate();setError('');setWriteRejected(false);setSaveRejected(false);
 }
 const results=useMemo(()=>evaluatePlot(project.plot),[project.plot]);
 const rows=project.data.rows;
 const stats=useMemo(()=>{
  const n=rows.length;if(!n)return null;
  const mean=rows.reduce((s,r)=>s+r.x,0)/n;
  return {mean,sd:Math.sqrt(rows.reduce((s,r)=>s+(r.x-mean)**2,0)/n),frequency:rows.reduce((s,r)=>s+Number(r.y===1),0)/n};
 },[rows]);
 function start(){setTab('data');setError('');playback.play();}
 function nextEpoch(){setTab('data');setError('');playback.step();}
 function reset(){setTab('data');setError('');setArchived(null);playback.reset();}
 function stop(){invalidate();setError('CANCEL');}
 function save(){
  if(!props.saveBusy)setSaveRejected(!work.save());
 }
 function archive(){
  const p=work.value(),r=playback.current();if(!r?.done||r===archived||p.attempts.length>=8)return;
  try{put({...p,attempts:[...p.attempts,snapshotAttempt({...p,predicted:forecast.current},r,globalThis.crypto?.randomUUID?.()??'i'+Date.now(),new Date().toISOString())]},false);setArchived(r);}catch(e){setError((e as Error).message);}
 }
 function loadCSV(e:FormEvent){e.preventDefault();if(playback.locked())return;try{const imported=parseSyntheticCSV(csv);data({rows:imported});setCSVOpen(false);}catch(e){setError((e as Error).message);}}
 const reasons:Record<MathPlacementIssue,string>={
  invalid:t('Настройки не прошли проверку. Работа не менялась.','Баптаулар тексерістен өтпеді. Жұмыс өзгермеді.'),
  overlap:t('Два компонента меняют один инструмент. Ничего не применено.','Екі компонент бір құралды өзгертеді. Ештеңе қолданылмады.'),
  rows:t('Нужно не менее 8 строк. Импортируй учебный набор отдельно.','Кемінде 8 жол керек. Оқу жинағын бөлек импортта.'),
  labels:t('Для классификации в текущих данных допустимы только метки 0 и 1.','Жіктеу үшін ағымдағы деректерде тек 0 және 1 белгілері қабылданады.'),
  classes:t('В части обучения нужны обе метки. Проверь данные или ключ разбиения.','Үйрету бөлігінде екі белгі де қажет. Деректерді не бөлу кілтін тексер.'),
  constant:t('В учебном наборе входные значения не различаются.','Оқу жинағындағы кіріс мәндері бірдей.'),
 };
 const target:Record<IntelligenceComponentKind,typeof tab>={function:'plot',matrix:'plot',circle:'circle',sample:'study',algorithm:'algorithms',training:'data'};
 function placeMath(parts:readonly LibrarySelection<MathComponent>[]){
  if(playback.locked()||work.pending)return false;
  const result=applyMathComponents(work.value(),parts);
  if(result.issue){setComponentIssue(result.issue);return false;}
  if(parts.some(p=>p.payload.kind==='training')){invalidate();setError('');}
  put(result.next);setComponentIssue(null);
  if(result.focus==='function'||result.focus==='matrix')setPlotFamily(result.focus);
  setTab(target[result.focus]);return true;
 }
 const latest=history.at(-1),report=phase==='complete'&&train?.done?train.evaluation():null;
 const lesson=props.lesson;
 const splitStyle=new Map<number,{color:string;marker:PlotMarker}>();
 const shapes=[{color:color.train,marker:'circle'},{color:color.validation,marker:'square'},{color:color.test,marker:'triangle'}] as const;
 train?.sets.forEach((s,i)=>s.forEach(j=>splitStyle.set(j,shapes[i]!)));
 const cells=rows.map((r,i)=>({...r,...splitStyle.get(i)}));
 const x0=rows.length?Math.min(...rows.map(r=>r.x)):-1,x1=rows.length?Math.max(...rows.map(r=>r.x)):1;
 const prediction=train&&history.length?Array.from({length:65},(_,i)=>{const x=x0+(x1-x0)*i/64;return {x,y:train.predict(x)};}):[];
 const sets=train?train.sets.map(s=>s.length):[];
 const scores=(metric:Metric|undefined)=>metric?fmt(metric.loss,language)+(metric.accuracy===null?'':' · '+fmt(metric.accuracy*100,language)+'%'):'—';
 const errorText:Record<string,string>={
  FORMAT:t('Неподдерживаемый формат опыта.','Тәжірибе пішімі қолдау таппайды.'), LIMIT:t('Не больше 180 строк и 12 000 символов.','180 жолдан және 12 000 таңбадан аспауы керек.'),
  MIN_ROWS:t('Для трёх частей набора нужно не менее 8 строк.','Жинақтың үш бөлігі үшін кемінде 8 жол қажет.'),
  LABELS:t('В классификации y должен быть 0 или 1.','Жіктеуде y тек 0 немесе 1 болады.'),
  TRAIN_LABELS:t('В обучающей части нужен каждый из двух классов. Измени набор или ключ разбиения.','Оқу бөлігінде екі класс та керек. Жинақты не бөлу кілтін өзгертіңіз.'),
  CONSTANT:t('Все значения x в обучении одинаковы: наклон определить нельзя.','Оқу бөлігіндегі барлық x бірдей: көлбеуді анықтау мүмкін емес.'),
  PLAYBACK:t('Расчёт прервался. Исходный проект не изменён.','Есептеу үзілді. Бастапқы жоба өзгерген жоқ.'),
  CANCEL:t('Опыт остановлен. Промежуточный результат не сохранён.','Тәжірибе тоқтады. Аралық нәтиже сақталмады.'),
 };
 const code=playback.state.error||error,err=code.startsWith('ROW:')?t('Проверь числовые значения, строка ','Сандарды тексеріңіз, жол ')+code.slice(4):errorText[code]??(code?errorText.PLAYBACK:'');
 useEffect(()=>{
  const latest=project.attempts.at(-1)
  const records=tab==='study'?guideRecords(project.studySnapshots?.length??0):
   tab==='data'||tab==='journal'?guideRecords(project.attempts.length,latest?.evidence):undefined
  const csvRow=tab==='data'&&/^ROW:\d+$/.test(code)?Number(code.slice(4)):undefined
  props.onContext?.({localSlot:props.slot,research:{tool:tab,records,csvRow},issue:csvRow?'CSV':undefined})
 },[tab,props.onContext,props.slot,project.attempts,project.studySnapshots?.length,code])
 function explainData(entry:'inspector'|'diagnostic',trigger:HTMLButtonElement){
  if(busy||entry==='diagnostic'&&!err)return;
  study.open({kind:'data-model',name:props.title,entry,task:project.data.kind,count:rows.length,seed:project.data.seed,
   contextLabel:project.data.kind==='regression'?t('Линейная регрессия','Сызықтық регрессия'):
    project.data.architecture?'1–3–1':t('Классификация 0/1','0/1 жіктеу'),splits:[...sets],...(entry==='diagnostic'?{note:err,issue:code}:{})},trigger);
 }

 const exportProject=()=>setTransfer(props.onExport(work.value()));
 const compare=project.attempts.filter(a=>selected.includes(a.id));
 const notebook:StudioNotebookEntry[]=project.attempts.map((attempt,i)=>({
  id:attempt.id,at:attempt.date,evidence:attempt.evidence,title:t('Опыт ','Тәжірибе ')+(i+1)+' · '+(attempt.data.kind==='regression'?'MSE':'Log loss'),
  prediction:attempt.predicted,conclusion:attempt.conclusion,
  measures:[{label:t('Ключ разбиения','Бөлу кілті'),value:attempt.data.seed,unit:''},
   {label:t('Эпохи','Дәуірлер'),value:attempt.data.epochs,unit:''},
   ...Object.entries(attempt.score).flatMap(([split,measure])=>[
    {label:split+' · n',value:measure.n,unit:''},
    ...(measure.loss!==null?[{label:split+' · loss',value:measure.loss,unit:''}]:[]),
    ...(measure.accuracy!==null?[{label:split+' · accuracy',value:100*measure.accuracy,unit:'%'}]:[]),
   ])],
 }));
 const condition=compare.length===2?compareAttempts(compare[0]!,compare[1]!):null;
 const incompatibility=condition&&!condition.ok?{
   TASK:t('Это разные задачи и шкалы потерь.','Тапсырмалар мен шығын шкалалары әртүрлі.'),
   SEED:t('Ключи разбиения разные: часть проверки могла попасть в обучение.','Бөлу кілттері әртүрлі: тексеру жолдары үйретуге түсуі мүмкін.'),
   ROWS:t('Строки или их порядок различаются: те же индексы не гарантируют тот же набор проверки.','Жолдар не олардың реті әртүрлі: бірдей индекстер бірдей тексеру жинағына кепіл емес.'),
   METRIC:t('Для сопоставления не хватает метрик.','Салыстыруға метрика жетіспейді.'),
   SPLIT:t('Сохранённое разбиение не может быть повторено.','Сақталған бөлуді қайталау мүмкін емес.'),
 }[condition.reason]:null;
 const transform:MatrixState=project.matrix??identityMatrix();
 const [m00,m01,m10,m11,vx,vy]=transform;
 const {after:{x:tx,y:ty},determinant:det}=evaluateMatrix(transform);
 const writeRow=(i:number,p:Partial<DataRow>)=>data({rows:work.value().data.rows.map((r,j)=>j===i?{...r,...p}:r)});
 function copyAttempt(a:Attempt){
  if(playback.locked())return;
  const {componentOrigins:oldOrigins,...p}=work.value(),componentOrigins={...oldOrigins}
  // The copied experiment may predate components; do not infer a source.
  delete componentOrigins.function;delete componentOrigins.training;
  if(a.matrix)delete componentOrigins.matrix;
  Object.assign(componentOrigins,a.componentOrigins??{});
  const clean=decodeIntelligenceProject({...p,...(Object.keys(componentOrigins).length?{componentOrigins}:{}),plot:a.plot,...(a.matrix?{matrix:a.matrix}:{}),data:a.data,predicted:a.predicted,conclusion:a.conclusion});
  invalidate();put(clean);setTab('data');
 }
 const tabs=[
  ['plot',['График','График'],['Функция, производная и интеграл','Функция, туынды және интеграл']],
  ['circle',['Окружность','Шеңбер'],['Тригонометрия, радианы и градусы','Тригонометрия, радиан мен градус']],
  ['data',['Данные и модель','Деректер мен үлгі'],['Строки CSV, обучение и проверка','CSV жолдары, үйрету және тексеру']],
  ['study',['Вероятность','Ықтималдық'],['Случайная выборка и распределение','Кездейсоқ іріктеме мен үлестірім']],
  ['algorithms',['Алгоритмы','Алгоритмдер'],['Сравнение шагов работы','Жұмыс қадамдарын салыстыру']],
  ['journal',['Журнал экспериментов','Тәжірибелер журналы'],['Снимки и разница метрик','Көшірмелер мен метрика айырмасы']],
 ] as const;
 const tools:StudioToolCommand[]=tabs.map(([id,label,detail])=>({id,label,detail,active:tab===id,run:()=>{
  const before=document.activeElement
  setTab(id)
  requestAnimationFrame(()=>{
   // A later keyboard action (e.g. opening Guide) owns focus now.
   if(document.activeElement===before||document.activeElement===document.body)
    anchor.current?.querySelector<HTMLButtonElement>('[data-int-tab='+id+']')?.focus()
  })
 }}));
 const actions:StudioActions={...props.chrome?.actions,new:props.newProject,open:props.openProjects,save:props.saveBusy||work.pending?undefined:save,
  import:props.onImport,export:exportProject,preferences:props.settings,tutorials:lesson,run:busy?undefined:start,pause:busy?playback.pause:undefined,
  step:!busy&&phase!=='complete'?nextEpoch:undefined,stop:phase!=='edit'?stop:undefined,reset:phase!=='edit'?reset:undefined,
  undo:!locked&&work.state.old.length?()=>editHistory():undefined,redo:!locked&&work.state.next.length?()=>editHistory(true):undefined};
 return <section ref={anchor} className="int-workspace" data-int-workspace data-mode={props.complexity} lang={language}>
  {study.overlay}
  {props.chrome&&<StudioChrome {...props.chrome} workspace="intelligence" title={props.title} status={props.saveStatus} actions={actions}/>}
  <header className="int-top"><div><small>INTELLIGENCE LAB</small><h1>{props.title}</h1></div><div className="int-tools">
   <StudioCommandStrip language={language} actions={actions} tools={tools}/>
   <button data-int-save type="button" disabled={props.saveBusy||work.pending} onClick={save}>{t('Сохранить','Сақтау')}</button><button type="button" onClick={props.openLegacy}>{t('Учебные алгоритмы','Оқу алгоритмдері')}</button>{lesson&&<button data-int-open-lesson type="button" onClick={lesson}>{t('Урок','Сабақ')}</button>}</div></header>
  <StudioRecovery language={language} source={work.recovery} copy={value=>{const raw=props.onExport(value);if(raw)setTransfer(raw);else setWriteRejected(true);}}/>
  <nav className="int-tabs" aria-label={t('Разделы лаборатории','Зертхана бөлімдері')}>
   {tools.map(command=><button data-int-tab={command.id} type="button" key={command.id} aria-pressed={command.active} onClick={command.run}>{command.label[language==='ru'?0:1]}</button>)}</nav>
  <div className="int-component-workbench">
   {tab==='plot'&&<label className="int-component-kind">{t('Что сохранить в библиотеку','Кітапханаға нені сақтау')} <select data-int-component-family
    value={plotFamily} onChange={e=>setPlotFamily(e.target.value==='matrix'?'matrix':'function')}>
     <option value="function">{t('Функцию и условия графика','Функция және график шарттары')}</option>
     <option value="matrix">{t('Матрицу и исходный вектор','Матрица және бастапқы вектор')}</option>
   </select></label>}
   {family&&project.componentOrigins?.[family]&&<p data-int-component-origin className="int-muted">
    {t('Основа условий','Шарттардың негізі')}: {componentRef(project.componentOrigins[family]!)}</p>}
   <StudioComponentShelf language={language} scope="intelligence" storageKey={intelligenceLibraryKey} registry={mathRegistry}
    stock={stockMath} selection={component} onInsert={placeMath} locked={locked||work.pending} destination={project}
    mayRevise={(old,next)=>old.kind===next.kind} mayRequire={(part,other)=>part.kind!==other.kind}
    placementReason={part=>{const reason=mathPlacementIssue(project,part);return reason?reasons[reason]:null}}
    compatibility={t('Intelligence · локальные настройки учебного опыта','Intelligence · оқу тәжірибесінің жергілікті баптауы')}
    insertLabel={t('Применить копию условий','Шарттар көшірмесін қолдану')}
    insertedMessage={t('Условия изменены в черновике. Данные и сохранённые опыты не заменены.','Нобайдағы шарттар өзгерді. Деректер мен сақталған тәжірибелер ауыстырылмады.')}
    preview={payload=><MathPreview component={payload} language={language}/>}
    facts={()=> <p>{t('Действие заменяет условия инструмента в черновике. Отмени его через историю, если нужно. Пакет не меняет данные или журнал.',
     'Әрекет нобайдағы құрал шарттарын ауыстырады. Қажет болса, тарих арқылы болдырма. Пакет деректерге не журналға әсер етпейді.')}</p>}
    noSelection={t('Открой инструмент с допустимыми законченными настройками, чтобы сохранить компонент.',
     'Компонентті сақтау үшін жарамды баптаулары бар құралды аш.')}/>
   {componentIssue&&<p role="alert" data-int-component-error>{reasons[componentIssue]}</p>}
  </div>
  {tab==='plot'&&<div className="int-grid" inert={work.pending}>
   <div className="int-stage">
    {results.error?<div className="studio-feedback" data-studio-state="error" data-int-expression-error role="status">
     <strong>{t('График не построен','График салынбады')}</strong>
     <p>{results.error==='RANGE'?t('Правая граница должна быть больше левой.','Оң жақ шек сол жақтан үлкен болуы керек.'):t('Ошибка выражения, символ ','Өрнек қатесі, таңба ')+String((results.offset??0)+1)}</p>
     <button type="button" data-int-fix-plot onClick={()=>anchor.current?.querySelector<HTMLInputElement>(results.error==='RANGE'?'[data-int-field=to]':'[data-int-expression]')?.focus()}>{results.error==='RANGE'?t('Исправить границу','Шекті түзету'):t('Исправить выражение','Өрнекті түзету')}</button>
    </div>:
<Plot series={[{points:results.samples,color:color.train,line:true}]} axis={['x','f(x)']} desc={t('График выражения с осями x и f(x); значения ниже','x және f(x) осьтері бар өрнек графигі; мәндер төменде')} drag shade={project.plot.integralFrom!==undefined&&project.plot.integralTo!==undefined?[project.plot.integralFrom,project.plot.integralTo]:undefined} mark={results.value===null?undefined:[project.plot.point,results.value]} finish={work.finishGroup} select={x=>plot({point:Math.round(Math.min(project.plot.to,Math.max(project.plot.from,x))*100)/100},'int-handle')}/>}
    <dl className="int-metrics"><div><dt>f(x₀)</dt><dd data-int-value>{fmt(results.value,language)}</dd></div><div><dt>f′(x₀) ≈</dt><dd data-int-derivative>{fmt(results.derivative,language)}</dd></div><div><dt>∫ f(x) dx ≈</dt><dd data-int-integral>{fmt(results.integral,language)}</dd></div></dl>
    {!!results.gaps&&<p className="int-error">{t('На графике обнаружен разрыв или неопределённое значение.','Графикте үзіліс не анықталмаған мән табылды.')}</p>}
    {results.integralValid===false&&<p className="int-error">{t('Пределы интеграла должны возрастать и быть в видимой области.','Интеграл шектері өсуі және көрінетін аралықта болуы керек.')}</p>}
    {!!results.integralGaps&&<p className="int-error">{t('В интервале интеграла есть пропуск: итог не рассчитан.','Интеграл аралығында үзіліс бар: нәтиже есептелмеді.')}</p>}
    <p className="int-muted">{t('Безразмерные x и y. Перетащи точку x₀ или задай её числом. Пределы численного метода: пропущенные разрывы и сильные колебания возможны.','x пен y өлшемсіз. x₀ нүктесін сүйре немесе санмен енгіз. Сандық әдіс кей үзілістер мен жиі тербелістерді өткізіп алуы мүмкін.')}</p>
   </div>
   <aside className="int-panel">
    <h2>{t('Твоя функция','Өзіңіздің функцияңыз')}</h2><label>f(x) <input data-int-expression value={project.plot.formula} onBlur={work.finishGroup} onChange={e=>plot({formula:e.target.value},'int-expression')} maxLength={256} spellCheck={false} autoCapitalize="off"/></label>
    <p className="int-muted">x, a, b, pi, e · + − * / ^ · sin, cos, tan, sqrt, log, exp, abs</p>
    <div className="int-tools">{['a*x^2+b','a*sin(x)+b','sqrt(x)+b'].map(s=><button type="button" key={s} onClick={()=>plot({formula:s})}>{s}</button>)}</div>
    <div className="int-fields">
     {([['a',-1000,1000],['b',-1000,1000],['from',-10000,10000],['to',-10000,10000],['point',-10000,10000]] as const).map(([key,min,max])=><N key={key} id={key} label={{a:'a',b:'b',from:t('Область от','Аралық басы'),to:t('Область до','Аралық соңы'),point:'x₀'}[key]} v={project.plot[key]} min={min} max={max} change={v=>plot({[key]:v})}/>)}
    </div>
    <fieldset className="int-extra int-fields">
     <legend>{t('Пределы интеграла','Интеграл шектері')}</legend>
     <N id="integral-from" label={t('От','Басынан')} v={project.plot.integralFrom??project.plot.from} min={-10000} max={10000} change={integralFrom=>plot({integralFrom,integralTo:project.plot.integralTo??project.plot.to})}/>
     <N id="integral-to" label={t('До','Аяғына дейін')} v={project.plot.integralTo??project.plot.to} min={-10000} max={10000} change={integralTo=>plot({integralFrom:project.plot.integralFrom??project.plot.from,integralTo})}/>
     <button type="button" onClick={()=>plot({integralFrom:undefined,integralTo:undefined})}>{t('Вся видимая область','Толық көрінетін аралық')}</button>
    </fieldset>
    {<details className="int-extra"><summary>{t('Вектор и матрица 2×2','Вектор және 2×2 матрица')}</summary><LessonClips place="intelligence-matrix" locale={language}/><div className="int-fields">
     {transform.map((v,i)=><N key={i} id={'matrix-'+i} label={['m₁₁','m₁₂','m₂₁','m₂₂','vₓ','vᵧ'][i]} v={v} min={-20} max={20} change={next=>{const matrix:MatrixState=[...transform];matrix[i]=next;put({...work.value(),matrix});}}/>)}
     </div><p data-int-matrix-result>Mv = ({fmt(tx,language)}; {fmt(ty,language)})</p><Plot series={[{points:[{x:0,y:0},{x:vx,y:vy}],color:color.train,line:true,label:t('Исходный вектор','Бастапқы вектор')},{points:[{x:0,y:0},{x:tx,y:ty}],color:color.model,line:true,label:t('Результат матрицы','Матрица нәтижесі')}]} axis={['x','y']} desc={t('Исходный и преобразованный вектор','Бастапқы және түрленген вектор')} drag select={(x,y)=>{const limit=(v:number)=>Math.max(-20,Math.min(20,Math.round(v*10)/10));put({...work.value(),matrix:[m00,m01,m10,m11,limit(x),limit(y)]});}}/>
     <p data-int-matrix-det>det M = {fmt(det,language)} · {Math.abs(det)<1e-9?t('Площадь сжимается до нуля','Аудан нөлге дейін сығылады'):t('Множитель площади','Аудан көбейткіші')+' '+fmt(Math.abs(det),language)}</p>
     <p className="int-muted">{t('Перетащи конец сплошного вектора или введи его координаты; пунктир показывает результат матрицы.','Тұтас вектордың ұшын сүйре немесе координаттарын енгіз; үзік сызық матрица нәтижесін көрсетеді.')}</p></details>}
   </aside>
  </div>}
  {tab==='circle'&&!work.pending&&<IntelligenceCircle language={language} value={project.circle??newCircle()} change={circle=>put({...work.value(),circle})}/>}
  {tab==='data'&&<div className="int-grid" inert={work.pending}>
   <div className="int-stage">
    <Plot series={[{points:cells,color:'#35495a',line:false},{points:prediction,color:color.model,line:true}]} axis={['x',project.data.kind==='classification'?'P(y=1)':'y']} desc={t('Точки синтетических данных и прогноз модели','Синтетикалық деректер нүктелері және үлгі болжамы')}/>
    {sets.length?<p className="int-legend">
     <span style={{color:color.train}}>● {t('Обучение','Үйрету')} {sets[0]}</span>
     <span style={{color:color.validation}}>■ {t('Проверка','Валидация')} {sets[1]}</span>
     <span style={{color:color.test}}>▲ {t('Тест','Тест')} {sets[2]}</span>
     {!!prediction.length&&<span style={{color:color.model}}>━ {t('Модель','Үлгі')}</span>}
    </p>:<p className="int-muted">{t('● Исходные точки до разбиения набора.','● Жинақ бөлінгенге дейінгі бастапқы нүктелер.')}</p>}
    <div className="int-tools" role="group" aria-label={t('Ход обучения','Үйрету барысы')} data-int-training={phase}>
     <button type="button" data-int-run onClick={start} disabled={busy}>{phase==='paused'?t('Продолжить','Жалғастыру'):t('Обучить модель','Үлгіні үйрету')}</button>
     <button type="button" data-int-pause disabled={!busy} onClick={playback.pause}>{t('Пауза','Кідірту')}</button>
     <button type="button" data-int-step disabled={busy||phase==='complete'} onClick={nextEpoch}>{t('Одна эпоха','Бір дәуір')}</button>
     <button type="button" data-int-cancel disabled={phase==='edit'} onClick={stop}>{t('Остановить','Тоқтату')}</button>
     <button type="button" data-int-reset disabled={phase==='edit'} onClick={reset}>{t('Сбросить','Бастапқы күйге қайтару')}</button>
     <output data-int-epoch aria-live="off">{latest?.epoch??0} / {project.data.epochs}</output>
    </div>
    <p className="int-muted" role="status" data-int-training-policy>
     {locked?t('Данные, модель и прогноз зафиксированы до остановки или окончания. Вывод можно записывать; сброс возвращает эпоху 0.',
      'Тоқтағанға не аяқталғанға дейін деректер, үлгі және болжам өзгермейді. Қорытындыны жазуға болады; қалпына келтіру 0-дәуірге қайтарады.'):
      phase==='complete'?t('Обучение закончено. Сохрани снимок, чтобы оставить метрики этого опыта.','Үйрету аяқталды. Осы тәжірибенің метрикаларын сақтау үшін көшірмесін жаз.'):
       t('Редактирование исходных данных. Один шаг выполняет ровно одну эпоху.','Бастапқы деректерді өңдеу. Бір қадам дәл бір дәуірді орындайды.')}
    </p>
    {err&&<div><p className="int-error" data-int-error role="status">{err}</p>
     <button type="button" data-int-study-error aria-haspopup="dialog" disabled={busy} onClick={e=>explainData('diagnostic',e.currentTarget)}>
      {t('Почему опыт не продолжается?','Тәжірибе неліктен жалғаспайды?')}</button></div>}
    {!!latest&&<><dl data-int-results className="int-metrics">
     <div><dt>{t('Обучение','Үйрету')}</dt><dd>{scores(latest.train)}</dd></div><div><dt>{t('Проверка','Валидация')}</dt><dd>{scores(latest.validation)}</dd></div><div><dt>{t('Тест (в конце)','Тест (соңында)')}</dt><dd data-int-test>{scores(report?.test)}</dd></div>
     </dl><Plot series={[{points:history.map(p=>({x:p.epoch,y:p.train.loss??NaN})),color:color.train,line:true,label:t('Обучение','Үйрету')},{points:history.map(p=>({x:p.epoch,y:p.validation.loss??NaN})),color:color.validation,line:true,label:t('Проверка','Валидация')}]} axis={[t('эпоха','дәуір'),'loss']} desc={t('Динамика ошибки обучения и проверки','Үйрету және валидация қателерінің өзгерісі')}/></>}
    <p className="int-muted">{project.data.kind==='regression'?t('Ошибка — средний квадрат отклонения (MSE).','Қате — ауытқу квадратының орташа мәні (MSE).'):project.data.architecture?t('Три скрытых tanh-нейрона и сигмоидальный выход; log loss и точность при пороге 0,5. Малый учебный пример, не прогноз для реальных людей.','Үш жасырын tanh нейроны және сигмоидалы шығыс; log loss және дәлдік шегі 0,5. Шағын оқу мысалы, нақты адамдарға болжам емес.'):t('Потери — log loss; точность при пороге 0,5. Логистическая регрессия — один обучаемый нейрон с сигмоидой, не глубокая сеть.','Шығын — log loss; дәлдік шегі 0,5. Логистикалық регрессия — сигмоидалы бір үйретілетін нейрон, терең желі емес.')}</p>
    <p className="int-muted">{t('Фиксированная перестановка по ключу, примерно 65/20/15. Нормировка x только по обучению. Итоговые метрики теста до окончания скрыты. Если ошибка обучения падает, а проверки растёт — обсуди обобщение, это ещё не доказательство переобучения.','Кілт бойынша тұрақты араластыру, шамамен 65/20/15. x тек оқу бөлігімен қалыптанады. Тестің қорытынды метрикалары соңына дейін жасырын. Үйрету қатесі азайып, валидация өссе, жалпылауды талқылаңыз: бұл артық үйретудің дәлелі емес.')}</p>
    {adv&&train&&<p className="int-muted" data-int-weights>{train.network?'1–3–1: '+train.network.map(v=>fmt(v,language)).join(' · '):'w = '+fmt(train.weights[0],language)+' · b = '+fmt(train.weights[1],language)} · μ = {fmt(train.normalize[0],language)} · σ = {fmt(train.normalize[1],language)}</p>}
    <label>{t('Прогноз до опыта','Тәжірибеге дейінгі болжам')}<textarea data-int-prediction disabled={phase!=='edit'} maxLength={480} value={project.predicted} onBlur={work.finishGroup} onChange={e=>put({...work.value(),predicted:e.target.value},'int-predicted')}/></label>
    <label>{t('Вывод опыта','Тәжірибе қорытындысы')}<textarea data-int-conclusion maxLength={480} value={project.conclusion} onBlur={work.finishGroup} onChange={e=>put({...work.value(),conclusion:e.target.value},'int-conclusion')}/></label>
    <button type="button" data-int-snapshot onClick={archive} disabled={!completed||project.attempts.length>=8}>{t('Записать снимок опыта','Тәжірибе көшірмесін жазу')} ({project.attempts.length}/8)</button>
   </div>
   <aside className="int-panel">
    <h2>{t('Синтетический набор','Синтетикалық жинақ')}</h2>
    <button type="button" data-int-study-data aria-haspopup="dialog" disabled={busy} onClick={e=>explainData('inspector',e.currentTarget)}>
     {t('Как читать результат на этих данных?','Осы деректердегі нәтижені қалай түсінуге болады?')}</button>
    <fieldset className="int-data-fields" disabled={locked} aria-label={t('Условия обучения','Үйрету шарттары')}>
    <label>{t('Задача','Тапсырма')} <select data-int-model value={project.data.architecture??project.data.kind} onChange={e=>data({kind:e.target.value==='regression'?'regression':'classification',architecture:e.target.value==='hidden3'?'hidden3':undefined})}><option value="regression">{t('Линейная регрессия','Сызықтық регрессия')}</option><option value="classification">{t('Классификация 0/1','0/1 жіктеу')}</option><option value="hidden3">{t('Учебная сеть 1–3–1 (0/1)','Оқу желісі 1–3–1 (0/1)')}</option></select></label>
    <p className="int-muted">{t('Только вымышленные числовые точки; без данных о людях.','Тек ойдан шығарылған сандық нүктелер; адам деректері жоқ.')}</p>
    <div className="int-tools"><button type="button" data-int-example onClick={()=>data({rows:syntheticRows(project.data.kind)})}>{t('Заменить примером','Мысалмен ауыстыру')}</button><button type="button" aria-expanded={csvOpen} data-int-import onClick={()=>setCSVOpen(!csvOpen)}>{t('Вставить CSV','CSV қою')}</button><button type="button" data-int-add-row disabled={rows.length>=180} onClick={()=>data({rows:[...rows,{x:0,y:0}]})}>{t('Добавить строку','Жол қосу')}</button></div>
    <details className="int-extra"><summary>{t('Синтетический допуск: дай собственные границы','Синтетикалық рұқсат: өз шекараларыңды бер')}</summary>
     <p className="int-muted">{t('Условный прибор контролирует безразмерный сигнал x. За пределами полосы |x − центр| ≤ ширина метка становится 1. Это вымышленное правило, не данные измерений.','Шартты аспап өлшемсіз x сигналын бақылайды. |x − орта| ≤ ен жолағынан тыс белгі 1 болады. Бұл ойдан шығарылған ереже, өлшеу деректері емес.')}</p>
     <div className="int-fields"><N id="cal-center" label={t('Центр','Орта')} v={calCenter} min={-20} max={20} change={setCalCenter}/>
     <N id="cal-span" label={t('Полуширина','Жарты ен')} v={calSpan} min={1} max={6} change={setCalSpan}/></div>
     <button type="button" data-int-generate-band onClick={()=>data({kind:'classification',rows:calibrationRows(calCenter,calSpan)})}>{t('Заменить данные этими точками','Деректерді осы нүктелермен ауыстыру')}</button>
    </details>
    {csvOpen&&<form onSubmit={loadCSV}><label>{t('Локальный CSV','Жергілікті CSV')} <input data-int-csv-file type="file" accept=".csv,text/csv,text/plain" onChange={async event=>{
     const file=event.target.files?.[0];if(!file||playback.locked())return;if(file.size>12000){setError('LIMIT');return;}
     try{const text=await file.text();if(playback.locked())return;setCSV(text.replace(/^\uFEFF/,''));setError('');}catch{setError('FORMAT');}
    }}/></label><label>{t('CSV x,y; десятичная точка','CSV x,y; ондық нүкте')}<textarea data-int-csv maxLength={12000} value={csv} onChange={e=>setCSV(e.target.value)}/></label><button data-int-parse type="submit">{t('Заменить набор','Жинақты ауыстыру')}</button></form>}
    <div className="int-table"><table><thead><tr><th>#</th><th>x</th><th>y</th><th>{t('Часть','Бөлік')}</th>{adv&&<th>{t('Прогноз / Δ','Болжам / Δ')}</th>}<th><span className="int-sr">{t('Удалить','Жою')}</span></th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><th scope="row">{i+1}</th><td><N label={<span className="int-sr">x {i+1}</span>} v={r.x} min={-1e6} max={1e6} change={x=>writeRow(i,{x})}/></td><td><N label={<span className="int-sr">y {i+1}</span>} v={r.y} min={-1e6} max={1e6} change={y=>writeRow(i,{y})}/></td><td>{train?(train.sets[0].includes(i)?'train':train.sets[1].includes(i)?'val':'test'):'—'}</td>{adv&&<td>{train&&latest&&(train.done||!train.sets[2].includes(i))?fmt(train.predict(r.x),language)+' / '+fmt(train.predict(r.x)-r.y,language):'—'}</td>}<td><button type="button" aria-label={t('Удалить строку ','Жолды жою ')+(i+1)} onClick={()=>data({rows:rows.filter((_,j)=>j!==i)})}>×</button></td></tr>)}</tbody></table></div>
    {stats&&<p className="int-muted">{t('Среднее x','x орташа мәні')} {fmt(stats.mean,language)} · σ {fmt(stats.sd,language)}{project.data.kind==='classification'?' · '+t('Доля класса 1','1 класс үлесі')+' '+fmt(stats.frequency*100,language)+'%':''}</p>}
    <div className="int-fields"><N id="seed" label={t('Ключ разбиения','Бөлу кілті')} v={project.data.seed} {...trainingProperties.seed} change={seed=>data({seed})}/>
    <N id="epochs" label={t('Эпохи','Дәуірлер')} v={project.data.epochs} {...trainingProperties.epochs} change={epochs=>data({epochs})}/>{adv&&<N id="rate" label={t('Шаг обучения','Үйрету қадамы')} v={project.data.rate} {...trainingProperties.rate} change={rate=>data({rate})}/>}</div>
    </fieldset>
   </aside>
  </div>}
  {tab==='study'&&!work.pending&&<IntelligenceStudy language={language} rows={rows} settings={project.study} snapshots={project.studySnapshots??[]} openData={()=>{
   // Move focus before removing the button that initiated this transition.
   anchor.current?.querySelector<HTMLButtonElement>('[data-int-tab=data]')?.focus();setTab('data');
  }} change={study=>put({...work.value(),study})} archive={item=>put({...work.value(),studySnapshots:[...(work.value().studySnapshots??[]),item]},false)}/>}
  {tab==='algorithms'&&!work.pending&&<IntelligenceAlgorithms language={language} rows={rows} settings={project.algorithm} change={algorithm=>put({...work.value(),algorithm})}/>}
  {tab==='journal'&&<div className="int-journal" inert={work.pending}>
   <h2>{t('Снимки экспериментов','Тәжірибе көшірмелері')}</h2>
   {!project.attempts.length&&<p>{t('Выполни опыт в разделе данных и сохрани снимок.','Деректер бөлімінде тәжірибе жүргізіп, көшірмені сақтаңыз.')}</p>}
   <ul>{project.attempts.map((a,i)=><li data-int-attempt key={a.id}><label><input type="checkbox" checked={selected.includes(a.id)} onChange={()=>setSelected(selected.includes(a.id)?selected.filter(v=>v!==a.id):[...selected.slice(-1),a.id])}/> #{i+1} · {a.data.kind==='regression'?t('Регрессия','Регрессия'):t('Классификация','Жіктеу')} · {new Intl.DateTimeFormat(locale(language),{dateStyle:'short',timeStyle:'short'}).format(new Date(a.date))}</label><span>{a.data.rows.length} · seed {a.data.seed} · test {scores(a.score.test)}</span><button type="button" disabled={locked} onClick={()=>copyAttempt(a)}>{t('Продолжить копию','Көшірмені жалғастыру')}</button></li>)}</ul>
   {condition&&<section className="int-controlled" data-int-controlled={condition.ok?'matched':'rejected'}>
    <h3>{t('Сравнение с одинаковым разбиением','Бірдей бөлумен салыстыру')}</h3>
    {condition.ok?<><p>{t('Задача, строки в том же порядке и seed совпадают. Сравнивай прежде всего проверочную часть.','Тапсырма, жолдар реті және seed бірдей. Алдымен валидация бөлігін салыстыр.')}</p>
    <p>{t('Настройки: эпохи','Баптаулар: дәуірлер')} {compare[0]?.data.epochs} → {compare[1]?.data.epochs} · {t('Шаг','Қадам')} {compare[0]?.data.rate} → {compare[1]?.data.rate}</p>
    <dl className="int-metrics"><div><dt>Δ train</dt><dd data-int-delta-train>{fmt(condition.deltaTrain,language)}</dd></div><div><dt>Δ validation</dt><dd data-int-delta-validation>{fmt(condition.deltaValidation,language)}</dd></div></dl>
    {condition.overfitSignal&&<p role="status" data-int-overfit>{t('Сигнал возможного переобучения: там, где ошибка обучения меньше, ошибка проверки больше. Это не доказательство на малой выборке.','Артық үйретілу белгісі болуы мүмкін: үйрету қатесі азайған жерде валидация қатесі жоғары. Шағын іріктемеде бұл дәлел емес.')}</p>}
    {!condition.differentConfig&&<p>{t('Настройки одинаковые: это проверка воспроизводимости, не эффект изменения модели.','Баптаулар бірдей: бұл қайталануды тексеру, үлгінің өзгеріс әсері емес.')}</p>}
    {condition.shared>0&&<p className="int-error" data-int-split-duplicates>{t('Одинаковые x встречаются в обучении и проверочных частях. Если это повторы одной величины, оценки разделения могут быть завышены.','Бірдей x мәндері үйрету және тексеру бөліктерінде кездеседі. Бұл бір өлшемнің қайталануы болса, бағалар негізсіз жоғары болуы мүмкін.')} ({condition.shared})</p>}
    {compare.every(a=>a.curve?.length)?<>
    <Plot series={compare.flatMap((a,i)=>[{points:a.curve!.map(r=>({x:r.epoch,y:r.train})),color:i?color.model:color.train,line:true,label:(i?'B':'A')+' · '+t('обучение','үйрету')},{points:a.curve!.map(r=>({x:r.epoch,y:r.validation})),color:i?color.test:color.validation,line:true,label:(i?'B':'A')+' · '+t('проверка','валидация')}])}
      axis={[t('Эпоха','Дәуір'),'loss']} desc={t('Четыре кривые ошибок на общей шкале','Қателердің төрт қисығы ортақ шкалада')}/>
    </>:<p>{t('В старом снимке может не быть кривой. Итоговые метрики сохранены.','Ескі көшірмеде қисық болмауы мүмкін. Қорытынды метрикалар сақталған.')}</p>}
    </>:<p role="status" data-int-compare-incompatible>{incompatibility} {t('Общий вывод из разницы метрик не рассчитан.','Метрикалар айырмасынан ортақ қорытынды есептелмеді.')}</p>}
    <p className="int-muted">{t('MSE — средний квадрат ошибки; log loss штрафует уверенный неверный прогноз; accuracy — доля верных решений при пороге 0,5. Меньше loss лучше на том же наборе; отбор конфигурации веди по validation. Test оставь для последней проверки, не тренируй и не подбирай по нему.','MSE — қате квадратының орташа мәні; log loss қате әрі сенімді болжамға үлкен жаза береді; accuracy — 0,5 шегіндегі дұрыс шешімдер үлесі. Бірдей жинақта loss төмен болғаны жақсы; параметрді validation арқылы таңда. Test-ті соңғы тексеруге қалдыр, онымен үйретпе және параметр таңдама.')}</p>
   </section>}
   {!!notebook.length&&<details><summary>{t('Метрики сохранённых опытов и CSV','Сақталған тәжірибе метрикалары және CSV')}</summary>
    <StudioNotebook language={language} entries={notebook} title={t('Таблица наблюдений без смешивания выборок','Іріктемелерді араластырмай бақылау кестесі')} downloadName="bagyt-ml-observations.csv"/>
   </details>}
   {compare.length>0&&<div className="int-compare">{compare.map(a=><article key={a.id}><h3>{a.data.kind==='regression'?'MSE':a.data.architecture?'1–3–1 · Log loss':'Log loss'}</h3><p>train {scores(a.score.train)} · val {scores(a.score.validation)} · test {scores(a.score.test)}</p><p>f(x) = {a.plot.formula} · a = {a.plot.a} · b = {a.plot.b}</p><p>{a.predicted}</p><p>{a.conclusion}</p></article>)}</div>}
  </div>}
  {transfer!==null&&<ProjectTransfer lang={language} document={transfer} close={()=>setTransfer(null)} onImport={()=>{}} decode={v=>v} fileName="bagyt-intelligence.json"/>}
  {writeRejected&&<p role="alert" className="int-error">{t('Изменение не прошло проверку. Предыдущая версия черновика осталась.','Өзгеріс тексерістен өтпеді. Нобайдың алдыңғы нұсқасы қалды.')}</p>}
  <footer role="status" data-int-save-status>{saveRejected?t('Не удалось начать сохранение. Черновик не изменён.','Сақтау басталмады. Нобай өзгермеді.'):props.saveStatus}</footer>
 </section>;
}
export default IntelligenceWorkspace;
