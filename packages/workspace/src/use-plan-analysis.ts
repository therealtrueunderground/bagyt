import {useEffect,useMemo,useRef,useState} from 'react';
import {analyze,type PlanProject} from '@bagyt/project-domain';

export function usePlanAnalysis(project: PlanProject|null) {
 const worker=useRef<Worker|null>(null);
 const version=useRef(0);
 const [state,setState]=useState<{project:PlanProject;result:ReturnType<typeof analyze>|null}|null>(null);
 useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
 useEffect(()=>{
  if(!project||project.items.length<48)return;
  const id=++version.current;
  try {
   const w=worker.current??(worker.current=new Worker(new URL('./analysis.worker.ts',import.meta.url),{type:'module'}));
   const onMessage=(e:MessageEvent<{job:number;result:ReturnType<typeof analyze>}>)=>{
     if(e.data.job===id && version.current===id)setState({project,result:e.data.result});
   };
   const onError=()=>{if(version.current===id)setState({project,result:null});};
   w.addEventListener('message',onMessage);
   w.addEventListener('error',onError);
   w.postMessage({job:id,project});
   return ()=>{w.removeEventListener('message',onMessage);w.removeEventListener('error',onError);++version.current;};
  } catch (_) {setState({project,result:null});}
 },[project]);
 const immediate=useMemo(()=>project&&project.items.length<48 ? analyze(project) : undefined,[project]);
 return immediate ?? (state?.project===project?state?.result:undefined);
}
