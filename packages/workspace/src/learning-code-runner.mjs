import {boundaryBudget,readBoundaryResult} from './learning-code.mjs';

/** Own a fresh, local worker for each run. Never fall back to execution on the UI thread. */
export function runBoundaryRule(source,signal){
 if(signal?.aborted)return Promise.resolve({status:'cancelled'});
 if(typeof source!=='string'||source.length>boundaryBudget.sourceChars)return Promise.resolve({status:'limit'});
 return new Promise(resolve=>{
  let worker,timer,deadline=null,finished=false;
  const cancel=()=>finish({status:'cancelled'});
  function finish(result){
   if(finished)return;
   finished=true;clearTimeout(timer);worker?.terminate();
   signal?.removeEventListener('abort',cancel);resolve(result);
  }
  try{worker=new Worker(new URL('./learning-code-worker.mjs',import.meta.url),{type:'module',name:'bagyt-lesson-rule'});}
  catch{return finish({status:'unavailable'});}
  signal?.addEventListener('abort',cancel,{once:true});
  worker.onerror=()=>finish({status:'unavailable'});
  worker.onmessageerror=()=>finish({status:'unavailable'});
  timer=setTimeout(()=>finish({status:'unavailable'}),boundaryBudget.startupMs);
  worker.onmessage=({data})=>{
   if(deadline===null&&data?.type==='ready'){
    deadline=performance.now()+boundaryBudget.runMs;
    clearTimeout(timer);timer=setTimeout(()=>finish({status:'timeout'}),boundaryBudget.runMs);
    try{worker.postMessage(source);}catch{finish({status:'unavailable'});}
   }else if(deadline!==null&&data?.type==='result'){
    if(performance.now()>=deadline)finish({status:'timeout'});
    else if(data.result?.status==='limit')finish({status:'limit'});
    else finish(readBoundaryResult(data.result)??{status:'unavailable'});
   }else finish({status:'unavailable'});
  };
 });
}
