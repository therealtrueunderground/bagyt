// Baseline pure TypeScript domain computation; browser and rendering excluded.
import { performance } from 'node:perf_hooks';
import { analyze } from '../../packages/project-domain/src/index.ts';
const quantile=(v,p)=>v[Math.min(v.length-1,Math.ceil(v.length*p)-1)];
const cases=[];
for(const n of [2,60,256])for(const congested of [false,true]){
 const project={v:1,id:'synthetic-plan',title:'Plan analysis',room:{width:640,depth:420},items:Array.from({length:n},(_,i)=>({id:'id-'+i,label:'item',kind:'plant',x:congested?50:(i%16)*18,y:congested?50:Math.floor(i/16)*18,width:12,depth:12}))};
 const expected=congested?n*(n-1)/2:0;
 for(let warmup=0;warmup<30;warmup++)if(analyze(project).overlaps.length!==expected)throw Error('oracle mismatch');
 const timings=[];
 for(let i=0;i<120;i++){
  const time=performance.now();const actual=analyze(project);timings.push(performance.now()-time);
  if(actual.overlaps.length!==expected)throw Error('oracle mismatch');
 }
 timings.sort((a,b)=>a-b);
 cases.push({objects:n,congested,intersections:expected,samples:timings.length,p50Ms:+quantile(timings,.5).toFixed(4),p95Ms:+quantile(timings,.95).toFixed(4)});
}
console.log(JSON.stringify({node:process.version,architecture:process.arch,kind:'CPU pure domain on synthetic room; no synchronization or rendering',cases},null,2));
