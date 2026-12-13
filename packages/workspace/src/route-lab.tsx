import {useEffect,useRef,useState} from 'react';
import type {PlanProject as Project,RouteResult} from '@bagyt/project-domain';

type Lang='ru'|'kk';
type Mode='guided'|'compare'|'studio';
const words={
 ru:{title:'Маршрут посетителя',task:'Проведи посетителя из A в B. Что изменится, если ему понадобится больше места?',width:'Ширина модели, см',run:'Проверить маршрут',loading:'Ищу маршрут…',stale:'План или ширина изменились. Проверь ещё раз.',error:'Расчёт не выполнен. Попробуй ещё раз.',
  found:'Маршрут найден', 'blocked-start':'В точке A не хватает места', 'blocked-end':'В точке B не хватает места', 'blocked-both':'В точках A и B не хватает места', 'too-wide':'Для этой ширины зал слишком мал', 'no-path':'Нет маршрута для этой модели',
  compare:'Сравни две ширины. Можно ли пройти в обоих случаях, если не менять план?',model:'От A внизу слева до B вверху справа. Квадрат движется без поворота, по горизонтали и вертикали. Запас справа измеряется отдельно и сам по себе ничего не говорит о маршруте. Это не строительная норма.',cm:'см',length:'Длина одного найденного пути'},
 kk:{title:'Келушінің бағыты',task:'Келушіні A нүктесінен B нүктесіне жеткіз. Оған көбірек орын керек болса, не өзгереді?',width:'Үлгі ені, см',run:'Бағытты тексеру',loading:'Бағыт ізделіп жатыр…',stale:'Жоспар не ені өзгерді. Қайта тексер.',error:'Есеп жүргізілмеді. Қайта көр.',
  found:'Бағыт табылды', 'blocked-start':'A нүктесінде орын жетпейді', 'blocked-end':'B нүктесінде орын жетпейді', 'blocked-both':'A және B нүктелерінде орын жетпейді', 'too-wide':'Бұл енге зал тым тар', 'no-path':'Бұл үлгі үшін бағыт жоқ',
  compare:'Екі түрлі енді салыстыр. Жоспарды өзгертпей екі жағдайда да өтуге бола ма?',model:'A төменгі сол жақта, B жоғарғы оң жақта. Шаршы бұрылмай, көлденең не тік қозғалады. Оң жақтағы бос орын бөлек есептеледі және бағыттың барын дәлелдемейді. Бұл құрылыс нормасы емес.',cm:'см',length:'Табылған бір жолдың ұзындығы'}
} as const;

type Response={project:Project;clearance:number;result:RouteResult|null};
export function useRouteLab(project:Project|null, active:boolean){
 const [clearance,setClearance]=useState(120);
 const [value,setValue]=useState<Response|null>(null);
 const [running,setRunning]=useState(false);
 const work=useRef<Worker|null>(null);
 const serial=useRef(0);
 useEffect(()=>{
  // A new plan or mode must never display the previous answer as current.
  ++serial.current;work.current?.terminate();work.current=null;setRunning(false);
  if(!active)setValue(null);
  return ()=>{++serial.current;work.current?.terminate();work.current=null;};
 },[project,clearance,active]);
 function run(){
  if(!project||!active||running)return;
  const snapshot=project;
  const job=++serial.current;
  setValue(null);setRunning(true);
  function finish(result:RouteResult|null){
   if(serial.current!==job)return;
   work.current?.terminate();work.current=null;
   setValue({project:snapshot,clearance,result});setRunning(false);
  }
  try {
   const worker=new Worker(new URL('./analysis.worker.ts',import.meta.url),{type:'module'});
   work.current=worker;
   worker.onmessage=(event:MessageEvent<{job:number;result:RouteResult|null}>)=>{
    if(event.data.job===job)finish(event.data.result);
   };
   worker.onerror=()=>finish(null);
   worker.postMessage({job,project,clearance});
  }catch{finish(null);}
 }
 const current=active&&value?.project===project&&value.clearance===clearance?value:null;
 return {clearance,setClearance,run,running,route:current?.result??null,failed:current?.result===null,stale:!!value&&!current};
}

export function RouteLab({lang,mode,state,onToggle}:{lang:Lang;mode:Mode;state:ReturnType<typeof useRouteLab>;onToggle:(open:boolean)=>void}){
 const t=words[lang];
 return <details className="route-lab" onToggle={e=>onToggle(e.currentTarget.open)}>
  <summary>{t.title}</summary>
  <p>{t.task}</p>
  <div className="route-controls">
   <label>{t.width}<select data-route-width value={state.clearance} onChange={e=>state.setClearance(Number(e.target.value))}>
    {(mode==='guided'?[...new Set([60,state.clearance,120])].sort((a,b)=>a-b):[60,80,100,120,140]).map(n=><option key={n} value={n}>{n}</option>)}
   </select></label>
   <button type="button" className="btn solid" data-route-run onClick={state.run} disabled={state.running}>{t.run}</button>
  </div>
  <p role="status" data-route-state={state.route?.status??(state.running?'loading':state.failed?'error':state.stale?'stale':'idle')}>
   {state.running?t.loading:state.route?<>
    {t[state.route.status]}{state.route.status==='found'&&<> · {t.length}: {state.route.lengthCm} {t.cm}</>}
   </>:state.failed?t.error:state.stale?t.stale:null}
  </p>
  {mode!=='guided'&&<p>{t.compare}</p>}
  <p className="route-model">{t.model}</p>
 </details>;
}
