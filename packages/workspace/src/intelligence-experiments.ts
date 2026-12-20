import {circleProperties,studioAmount} from './studio-properties.ts'
/** Deterministic, bounded classroom statistics and algorithm traces. */
export type Study={column:'x'|'y';kind:'mean'|'rate';seed:number;size:number;threshold:number;hypothesis:number};
export type StudySnapshot={settings:Study;values:number[]};
export const newStudy=():Study=>({column:'x',kind:'mean',seed:17,size:12,threshold:0,hypothesis:0});
const finite=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function readStudy(v:unknown):Study{
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('FORMAT');
 const s=v as Record<string,unknown>;
 if((s.column!=='x'&&s.column!=='y')||(s.kind!=='mean'&&s.kind!=='rate')||!finite(s.seed,0,2147483647)||!Number.isInteger(s.seed)||
 !finite(s.size,2,180)||!Number.isInteger(s.size)||!finite(s.threshold,-1e6,1e6)||!finite(s.hypothesis,-1e6,1e6))throw Error('FORMAT');
 if(s.kind==='rate'&&(s.hypothesis<0||s.hypothesis>1))throw Error('FORMAT');
 return {column:s.column,kind:s.kind,seed:s.seed,size:s.size,threshold:s.threshold,hypothesis:s.hypothesis};
}
export function readSnapshots(v:unknown):StudySnapshot[]{
 if(!Array.isArray(v)||v.length>4)throw Error('FORMAT');
 return v.map((item:unknown)=>{
  if(!item||typeof item!=='object')throw Error('FORMAT');
  const {settings,values}=item as Record<string,unknown>;
  if(!Array.isArray(values)||values.length>180||values.length<2||!values.every(x=>finite(x,-1e6,1e6)))throw Error('FORMAT');
  return {settings:readStudy(settings),values:[...values]};
 });
}
export function rng(seed:number){
 let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/2**32;};
}
const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
const estimate=(v:number[],s:Study)=>s.kind==='rate'?mean(v.map(n=>Number(n>=s.threshold))):mean(v);
export function sampleStudy(values:number[],settings:Study){
 const s=readStudy(settings);
 if(values.length<2||values.length>180||!values.every(n=>finite(n,-1e6,1e6)))return null;
 const random=rng(s.seed),order=values.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j]!,order[i]!];}
 const sample=order.slice(0,Math.min(s.size,values.length)).map(i=>values[i]!);
 const bootstrap=Array.from({length:300},()=>estimate(sample.map(()=>sample[Math.floor(random()*sample.length)]!),s)).sort((a,b)=>a-b);
 const lo=bootstrap[Math.floor(bootstrap.length*.025)]!,hi=bootstrap[Math.ceil(bootstrap.length*.975)-1]!;
 const min=Math.min(...values),max=Math.max(...values);
 // Drop duplicated boundaries when the interval is narrower than eight representable spans.
 const interior=Array.from({length:7},(_,i)=>min+(max-min)*((i+1)/8)).filter(v=>v>min&&v<max);
 const boundaries=[min,...new Set(interior),max];
 const bins=boundaries.slice(0,-1).map((begin,i)=>({begin,end:boundaries[i+1]!,all:0,sample:0}));
 const bucket=(v:number)=>{const i=bins.findIndex(bin=>v<bin.end);return i<0?bins.length-1:i;};
 values.forEach(v=>bins[bucket(v)]!.all++);sample.forEach(v=>bins[bucket(v)]!.sample++);
 return {sample,bins,point:estimate(sample,s),full:estimate(values,s),lo,hi};
}
export type AlgorithmSettings={column:'x'|'y';key:number};
export const newAlgorithm=():AlgorithmSettings=>({column:'x',key:0});
export function readAlgorithm(value:unknown):AlgorithmSettings{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('FORMAT');
 const v=value as Record<string,unknown>;
 if((v.column!=='x'&&v.column!=='y')||!finite(v.key,-1e6,1e6))throw Error('FORMAT');
 return {column:v.column,key:v.key};
}
export function insertionTrace(values:number[]){
 if(values.length>24||!values.every(n=>finite(n,-1e6,1e6)))throw Error('LIMIT');
 const a=[...values],steps:Array<{values:number[];left:number;right:number;move:boolean}>=[];
 for(let i=1;i<a.length;i++){
  let j=i;
  while(j>0){
   const move=a[j-1]!>a[j]!;
   if(move)[a[j-1],a[j]]=[a[j]!,a[j-1]!];
   steps.push({values:[...a],left:j-1,right:j,move});
   if(!move)break;j--;
  }
 }
 return steps;
}
export function lowerBound(a:number[],key:number){
 let l=0,r=a.length;const steps:Array<[number,number,number]>=[];
 while(l<r){const m=(l+r)>>>1;steps.push([l,m,r]);if(a[m]!<key)l=m+1;else r=m;}
 return {index:a[l]===key?l:-1,steps};
}

export type CircleSettings={angle:number;radius:number;unit:'deg'|'rad'};
export const newCircle=():CircleSettings=>({angle:30,radius:1,unit:'deg'});
export function readCircle(input:unknown):CircleSettings{
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('FORMAT');
 const {angle,radius,unit}=input as Record<string,unknown>;
 if(!studioAmount(angle,circleProperties.angle)||!studioAmount(radius,circleProperties.radius)||(unit!=='deg'&&unit!=='rad'))throw Error('FORMAT');
 return {angle,radius,unit};
}
export function evaluateCircle(s:CircleSettings){
 const {angle,radius}=readCircle(s), r=(angle%360)*Math.PI/180;
 const zero=(n:number)=>Math.abs(n)<1e-12?0:n;
 const sin=zero(Math.sin(r)),cos=zero(Math.cos(r));
 return {sin,cos,tan:Math.abs(cos)<1e-10?null:zero(sin/cos),x:radius*cos,y:radius*sin};
}
