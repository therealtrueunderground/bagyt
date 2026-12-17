import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import {readStudy,readSnapshots,readCircle,readAlgorithm,rng} from './intelligence-experiments.ts';
import type {Study,StudySnapshot,CircleSettings,AlgorithmSettings} from './intelligence-experiments.ts';
import {isLibraryOrigin,type LibraryOrigin} from './studio-components.ts';
import {trainingProperties,studioAmount} from './studio-properties.ts'
/** Bounded numeric teaching model. No evaluation of JavaScript or user code. */
export type DataRow={x:number;y:number};
export type ModelKind='regression'|'classification';
export type PlotSettings={formula:string;a:number;b:number;from:number;to:number;point:number;integralFrom?:number;integralTo?:number};
export type TrainingParameters={kind:ModelKind;seed:number;epochs:number;rate:number;architecture?:'hidden3'};
export type DataSettings=TrainingParameters & {rows:DataRow[]};
export type Metric={n:number;loss:number|null;accuracy:number|null};
export type MatrixState=[number,number,number,number,number,number];
export const identityMatrix=():MatrixState=>[1,0,0,1,2,1];
export function evaluateMatrix([a,b,c,d,x,y]:MatrixState){
 return {before:{x,y},after:{x:a*x+b*y,y:c*x+d*y},determinant:a*d-b*c}
}
export const intelligenceComponentKinds=['function','matrix','circle','sample','algorithm','training'] as const;
export type IntelligenceComponentKind=typeof intelligenceComponentKinds[number];
export type IntelligenceOrigins=Partial<Record<IntelligenceComponentKind,LibraryOrigin>>;
type TrialOrigins=Pick<IntelligenceOrigins,'function'|'matrix'|'training'>;
export type LossPoint={epoch:number;train:number;validation:number};
export type Attempt={evidence?:ObservationSheet;id:string;date:string;version:1;plot:PlotSettings;matrix?:MatrixState;data:DataSettings;predicted:string;conclusion:string;score:{train:Metric;validation:Metric;test:Metric};weights:[number,number];normalization:[number,number];network?:number[];curve?:LossPoint[];componentOrigins?:TrialOrigins};
export type IntelligenceProject={version:1;plot:PlotSettings;matrix?:MatrixState;data:DataSettings;attempts:Attempt[];predicted:string;conclusion:string;study?:Study;studySnapshots?:StudySnapshot[];circle?:CircleSettings;algorithm?:AlgorithmSettings;componentOrigins?:IntelligenceOrigins};
type Fn=(x:number,a:number,b:number)=>number;
const f:Record<string,(x:number)=>number>={sin:Math.sin,cos:Math.cos,tan:Math.tan,abs:Math.abs,sqrt:Math.sqrt,exp:Math.exp,log:Math.log};
const MAX_ROWS=180;
export const syntheticRows=(kind:ModelKind):DataRow[]=>Array.from({length:30},(_,i)=>{
 const x=(i-15)/3;return {x,y:kind==='regression'?2*x+1+Math.sin(i*4)/2:Number(x+Math.sin(i*7)*1.3>0)};
});
// A fabricated symmetric acceptance band, not measurements from equipment.
export function calibrationRows(center:number,span:number):DataRow[]{
 if(!Number.isFinite(center)||Math.abs(center)>20||!Number.isFinite(span)||span<1||span>6)throw Error('RANGE');
 return Array.from({length:14},(_,i)=>{const x=i-7;return {x,y:Number(Math.abs(x-center)>span)};});
}
export function newIntelligenceProject():IntelligenceProject{return {version:1,plot:{formula:'a*sin(x)+b',a:2,b:0,from:-6,to:6,point:1},matrix:identityMatrix(),data:{kind:'regression',rows:syntheticRows('regression'),seed:13,epochs:80,rate:.08},attempts:[],predicted:'',conclusion:''};}
type Tok={v:string;at:number};
export class ExpressionError extends Error{readonly offset:number;constructor(offset:number){super('EXPRESSION');this.offset=offset;}}
export function compileExpression(raw:string):Fn {
 if(raw.length>256)throw new ExpressionError(256);
 const expr=raw.toLowerCase();
 const t:Tok[]=[];
 for(const match of expr.matchAll(/(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?\d+)?|[a-z][a-z0-9]*|[^\s]/g)){
  t.push({v:match[0],at:match.index!});if(t.length>100)throw new ExpressionError(match.index!);
 }
 t.push({v:'',at:expr.length});let i=0;
 const peek=()=>t[i]!;
 const take=(v:string)=>{if(peek().v!==v)return false;i++;return true;};
 const need=(v:string)=>{if(!take(v))throw new ExpressionError(peek().at);};
 function atom(d:number):Fn{
  if(d>24)throw new ExpressionError(peek().at);
  if(take('+'))return parse(2,d+1);
  if(take('-')){const r=parse(2,d+1);return (x,a,b)=>-r(x,a,b);}
  if(take('(')){const r=parse(0,d+1);need(')');return r;}
  const {v,at}=peek();
  if(!v)throw new ExpressionError(at);
  i++;
  if(v==='x')return x=>x;if(v==='a')return (_,a)=>a;if(v==='b')return (_,__,b)=>b;
  if(v==='pi')return ()=>Math.PI;if(v==='e')return ()=>Math.E;
  if(Object.hasOwn(f,v)){need('(');const r=parse(0,d+1);need(')');return (x,a,b)=>f[v]!(r(x,a,b));}
  if(/^\d|^\.\d/.test(v)){const n=Number(v);if(Number.isFinite(n)&&Math.abs(n)<=1e12)return ()=>n;}
  throw new ExpressionError(at);
 }
 const ops:Record<string,number>={'+':1,'-':1,'*':2,'/':2,'^':3};
 function parse(min:number,d:number):Fn{
  let l=atom(d);
  while((ops[peek().v]??0)>min){const op=peek().v;i++;const r=parse(ops[op]!-(op==='^'?1:0),d+1), old=l;
   l=(x,a,b)=>{const v=old(x,a,b),w=r(x,a,b);return op==='+'?v+w:op==='-'?v-w:op==='*'?v*w:op==='/'?v/w:Math.pow(v,w);};
  }return l;
 }
 const out=parse(0,0);if(peek().v)throw new ExpressionError(peek().at);
 return (x,a,b)=>{const result=out(x,a,b);return Number.isFinite(result)&&Math.abs(result)<=1e12?result:NaN;};
}
export function evaluatePlot(p:PlotSettings){
 if(p.to<=p.from)return {error:'RANGE' as const, samples:[], integral:null, derivative:null, value:null, gaps:0};
 let f:Fn;
 try{f=compileExpression(p.formula);}catch(e){return {error:'EXPRESSION' as const,offset:(e as ExpressionError).offset,samples:[],integral:null,derivative:null,value:null,gaps:0};}
 const y=(x:number)=>f(x,p.a,p.b), span=p.to-p.from, step=span/320;
 const jump=(u:number,v:number,mid:number)=>![u,v,mid].every(Number.isFinite)||Math.abs(mid-(u+v)/2)>10*(1+Math.min(Math.abs(u),Math.abs(v)));
 const samples=Array.from({length:321},(_,i)=>{const x=p.from+step*i;
  return {x,y:y(x),breakBefore:i>0&&jump(y(x-step),y(x),y(x-step/2))};
 });
 const gaps=samples.filter(v=>v.breakBefore).length;
 const lo=p.integralFrom??p.from,hi=p.integralTo??p.to, delta=(hi-lo)/640;
 const integralValid=hi>lo&&lo>=p.from&&hi<=p.to;
 let sum=0,integralGaps=0;
 if(integralValid)for(let i=0;i<640;i++){
  const x=lo+i*delta,u=y(x),v=y(x+delta),mid=y(x+delta/2);
  if(jump(u,v,mid))integralGaps++;
  else sum+=(u+4*mid+v)*delta/6;
 }
 const h=Math.max(1e-6,Math.min(.001,span/10000)), inside=p.point>=p.from&&p.point<=p.to;
 const value=inside?y(p.point):NaN;
 const left=(value-y(p.point-h))/h,right=(y(p.point+h)-value)/h;
 const derivative=(left+right)/2;
 return {samples,error:null,integral:!integralValid||integralGaps?null:sum,integralValid,integralGaps,value:Number.isFinite(value)?value:null,derivative:Number.isFinite(derivative)&&Math.abs(left-right)<=.025*(1+Math.abs(derivative))?derivative:null,gaps};
}
const number=(v:unknown,min=-1e6,max=1e6):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const str=(v:unknown,max=480):v is string=>typeof v==='string'&&v.length<=max;
export function readPlot(p:unknown):PlotSettings{
 if(!obj(p)||!str(p.formula,256)||!number(p.a,-1000,1000)||!number(p.b,-1000,1000)||!number(p.from,-10000,10000)||!number(p.to,-10000,10000)||!number(p.point,-10000,10000))throw Error('FORMAT');
 if((p.integralFrom!==undefined&&!number(p.integralFrom,-10000,10000))||(p.integralTo!==undefined&&!number(p.integralTo,-10000,10000)))throw Error('FORMAT');
 return {formula:p.formula,a:p.a,b:p.b,from:p.from,to:p.to,point:p.point,
 ...(p.integralFrom===undefined?{}:{integralFrom:p.integralFrom}),...(p.integralTo===undefined?{}:{integralTo:p.integralTo})};
}
export function readTrainingParameters(d:unknown):TrainingParameters{
 if(!obj(d)||!(d.kind==='regression'||d.kind==='classification')||
 !studioAmount(d.seed,trainingProperties.seed)||!Number.isInteger(d.seed)||!studioAmount(d.epochs,trainingProperties.epochs)||!Number.isInteger(d.epochs)||!studioAmount(d.rate,trainingProperties.rate))throw Error('FORMAT');
 if(d.architecture!==undefined&&(d.architecture!=='hidden3'||d.kind!=='classification'))throw Error('FORMAT');
 return {kind:d.kind,seed:d.seed,epochs:d.epochs,rate:d.rate,...(d.architecture==='hidden3'?{architecture:d.architecture}:{})};
}
function readData(d:unknown):DataSettings{
 const params=readTrainingParameters(d);
 if(!obj(d)||!Array.isArray(d.rows)||d.rows.length>MAX_ROWS)throw Error('FORMAT');
 const rows=d.rows.map((r:unknown)=>{if(!obj(r)||!number(r.x)||!number(r.y))throw Error('FORMAT');return {x:r.x,y:r.y};});
 return {kind:params.kind,seed:params.seed,epochs:params.epochs,rate:params.rate,rows,...(params.architecture?{architecture:params.architecture}:{})};
}
function readMetric(m:unknown):Metric{
 if(!obj(m)||!number(m.n,0,MAX_ROWS)||!Number.isInteger(m.n)||!(m.loss===null||number(m.loss,0,1e18))||!(m.accuracy===null||number(m.accuracy,0,1)))throw Error('FORMAT');
 return {n:m.n,loss:m.loss,accuracy:m.accuracy};
}
function readPair(v:unknown):[number,number]{
 if(!Array.isArray(v)||v.length!==2||!number(v[0],-1e14,1e14)||!number(v[1],-1e14,1e14))throw Error('FORMAT');return [v[0],v[1]];
}
function readCurve(v:unknown,epochs:number):LossPoint[]{
 if(!Array.isArray(v)||v.length!==epochs||v.length>500)throw Error('FORMAT');
 return v.map((sample:unknown,i)=>{
  if(!obj(sample)||sample.epoch!==i+1||!number(sample.train,0,1e18)||!number(sample.validation,0,1e18))throw Error('FORMAT');
  return {epoch:i+1,train:sample.train,validation:sample.validation};
 });
}
function readNetwork(v:unknown):number[]{
 if(!Array.isArray(v)||v.length!==10||!v.every(x=>number(x,-1e12,1e12)))throw Error('FORMAT');
 return [...v];
}
export function readMatrix(v:unknown):MatrixState{
 if(!Array.isArray(v)||v.length!==6||v.some(x=>!number(x,-20,20)))throw Error('FORMAT');
 return [v[0],v[1],v[2],v[3],v[4],v[5]];
}
const trialKinds=['function','matrix','training'] as const;
function readOrigins<K extends IntelligenceComponentKind>(v:unknown,allowed:readonly K[]):Partial<Record<K,LibraryOrigin>>{
 if(!obj(v)||Object.getPrototypeOf(v)!==Object.prototype)throw Error('FORMAT');
 const origins:Partial<Record<K,LibraryOrigin>>={};
 for(const [kind,origin] of Object.entries(v)){
  if(!allowed.includes(kind as K)||!isLibraryOrigin(origin))throw Error('FORMAT');
  origins[kind as K]={...origin};
 }
 return origins;
}
function trialOrigins(v:IntelligenceOrigins|undefined):TrialOrigins|undefined{
 if(!v)return;
 const selected=Object.fromEntries(trialKinds.flatMap(kind=>v[kind]?[[kind,v[kind]]]:[]));
 return Object.keys(selected).length?readOrigins(selected,trialKinds):undefined;
}
function attemptSheet(e:Attempt){
 const d=e.data,model=d.kind==='regression'?'linear-regression-v1':d.architecture==='hidden3'?'classifier-1-3-1-v1':'logistic-regression-v1'
 return observationSheet('int-research',model,e.id,e.date,[
  ['rows',d.rows.length,'count'],['seed',d.seed,''],['rate',d.rate,'×'],['epochs',d.epochs,'epoch'],
 ],(['train','validation','test'] as const).flatMap(split=>{
  const {n,loss,accuracy}=e.score[split]
  return [[split+'.n',n,'count'] as const,
   ...(loss===null?[]:[[split+'.loss',loss,d.kind==='regression'?'y²':'nat'] as const]),
   ...(accuracy===null?[]:[[split+'.accuracy',accuracy*100,'%'] as const])]
 }))
}
export function decodeIntelligenceProject(p:unknown):IntelligenceProject{
 if(!obj(p)||p.version!==1||!str(p.predicted)||!str(p.conclusion)||!Array.isArray(p.attempts)||p.attempts.length>8)throw Error('FORMAT');
 const ids=new Set<string>();
 const attempts=p.attempts.map((v:unknown):Attempt=>{
  if(!obj(v)||v.version!==1||!str(v.id,64)||!v.id||ids.has(v.id)||!str(v.date,30)||!Number.isFinite(Date.parse(v.date))||!str(v.predicted)||!str(v.conclusion)||!obj(v.score))throw Error('FORMAT');
  ids.add(v.id);const normalization=readPair(v.normalization);if(normalization[1]<=0)throw Error('FORMAT');
  const attempt:Attempt={id:v.id,date:v.date,version:1,plot:readPlot(v.plot),...(v.matrix===undefined?{}:{matrix:readMatrix(v.matrix)}),data:readData(v.data),...(v.curve===undefined?{}:{curve:readCurve(v.curve,readData(v.data).epochs)}),predicted:v.predicted,conclusion:v.conclusion,weights:readPair(v.weights),normalization,...(v.network===undefined?{}:{network:readNetwork(v.network)}),score:{train:readMetric(v.score.train),validation:readMetric(v.score.validation),test:readMetric(v.score.test)},...(v.componentOrigins===undefined?{}:{componentOrigins:readOrigins(v.componentOrigins,trialKinds)})};
  if(v.evidence===undefined)return attempt;
  const evidence=attemptSheet(attempt);
  if(!matchesObservation(v.evidence,evidence))throw Error('FORMAT');
  return {...attempt,evidence};
 });
 return {version:1,plot:readPlot(p.plot),...(p.matrix===undefined?{}:{matrix:readMatrix(p.matrix)}),data:readData(p.data),attempts,predicted:p.predicted,conclusion:p.conclusion,...(p.study===undefined?{}:{study:readStudy(p.study)}),...(p.studySnapshots===undefined?{}:{studySnapshots:readSnapshots(p.studySnapshots)}),...(p.circle===undefined?{}:{circle:readCircle(p.circle)}),...(p.algorithm===undefined?{}:{algorithm:readAlgorithm(p.algorithm)}),...(p.componentOrigins===undefined?{}:{componentOrigins:readOrigins(p.componentOrigins,intelligenceComponentKinds)})};
}
export function parseSyntheticCSV(raw:string):DataRow[]{
 if(raw.length>12000)throw Error('LIMIT');
 const lines=raw.trim().split(/\r?\n/);
 if(/^\s*x\s*[,;\t]\s*y\s*$/i.test(lines[0]??''))lines.shift();
 if(!lines.length)throw Error("ROW:1");
 if(lines.length>MAX_ROWS)throw Error('LIMIT');
 const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
 return lines.map((line,i)=>{
  const [x,y,...extra]=line.trim().split(/[,;\t]/).map(x=>x.trim());
  if(!x||!y||extra.length||!numeric.test(x)||!numeric.test(y)||!number(+x)||!number(+y))throw Error('ROW:'+String(i+1));
  return {x:+x,y:+y};
 });
}
const sigmoid=(x:number)=>1/(1+Math.exp(-Math.max(-35,Math.min(35,x))));
const metric=(rows:DataRow[],kind:ModelKind,pred:(x:number)=>number):Metric=>{
 if(!rows.length)return {n:0,loss:null,accuracy:null};
 let loss=0,right=0;
 for(const {x,y} of rows){const p=pred(x);
  if(kind==='classification'){loss-=y?Math.log(p):Math.log(1-p);right+=Number((p>=.5)===(y===1));}
  else loss+=(p-y)**2;
 }
 return {n:rows.length,loss:loss/rows.length,accuracy:kind==='classification'?right/rows.length:null};
};
export function createTraining(d:DataSettings){
 d=readData(d);
 if(d.rows.length<8)throw Error('MIN_ROWS');
 if(d.kind==='classification'&&d.rows.some(r=>r.y!==0&&r.y!==1))throw Error('LABELS');
 let state=d.seed>>>0;
 const order=d.rows.map((_,i)=>i);
 for(let k=order.length-1;k>0;k--){state=(Math.imul(1664525,state)+1013904223)>>>0;const j=state%(k+1);[order[k],order[j]]=[order[j]!,order[k]!];}
 const cut=Math.floor(order.length*.65), end=cut+Math.max(1,Math.floor(order.length*.2));
 const sets=[order.slice(0,cut),order.slice(cut,end),order.slice(end)] as const;
 const [train,val,test]=sets.map(set=>set.map(i=>d.rows[i]!)) as [DataRow[],DataRow[],DataRow[]];
 if(d.kind==='classification'&&!train.some(r=>r.y===1)||d.kind==='classification'&&!train.some(r=>r.y===0))throw Error('TRAIN_LABELS');
 const mean=train.reduce((sum,r)=>sum+r.x,0)/train.length;
 const stdev=Math.sqrt(train.reduce((s,r)=>s+(r.x-mean)**2,0)/train.length);
 if(stdev<1e-10)throw Error('CONSTANT');
 const z=(x:number)=>(x-mean)/stdev;
 let w=0,b=0,epoch=0;
 const random=rng(d.seed ^ 0x6d2b79f5);
 const net=d.architecture==='hidden3'?Array.from({length:10},()=> (random()-.5)*1.2):undefined;
 const layers=(x:number)=>{
  const z0=z(x), hidden=[0,1,2].map(i=>Math.tanh(net![i]! * z0 + net![i+3]!));
  const out=sigmoid(hidden.reduce((v,h,i)=>v+h*net![i+6]!,net![9]!));
  return {z0,hidden,out};
 };
 const predict=(x:number)=>net?layers(x).out:d.kind==='classification'?sigmoid(w*z(x)+b):w*z(x)+b;
 const curve:LossPoint[]=[];
 const evaluation=()=>({train:metric(train,d.kind,predict),validation:metric(val,d.kind,predict),test:metric(test,d.kind,predict)});
 return {sets,normalize:[mean,stdev] as [number,number],predict,
  get epoch(){return epoch;},get done(){return epoch>=d.epochs;},
  get weights():[number,number]{return [w,b];},
  get network(){return net?[...net]:undefined;},
  get curve(){return curve.map(p=>({...p}));},
  step(){
   if(epoch<d.epochs){let dw=0,db=0;for(const r of train){const err=predict(r.x)-r.y;dw+=z(r.x)*err;db+=err;}
    if(net){
     const gradient=Array(10).fill(0) as number[];
     for(const row of train){
      const {z0,hidden,out}=layers(row.x), error=out-row.y;
      for(let i=0;i<3;i++){
       const h=hidden[i]!, sign=error*net[i+6]!*(1-h*h);
       gradient[i]=gradient[i]!+sign*z0;gradient[i+3]=gradient[i+3]!+sign;gradient[i+6]=gradient[i+6]!+error*h;
      }
      gradient[9]=gradient[9]!+error;
     }
     for(let i=0;i<net.length;i++)net[i]=net[i]!-Math.max(-5,Math.min(5,gradient[i]!/train.length))*d.rate;
    }else{w-=d.rate*dw/train.length;b-=d.rate*db/train.length;}
    epoch++;
   }
   const readout={epoch,train:metric(train,d.kind,predict),validation:metric(val,d.kind,predict)};
   if(curve.length<epoch&&readout.train.loss!==null&&readout.validation.loss!==null)curve.push({epoch,train:readout.train.loss,validation:readout.validation.loss});
   return readout;
  },evaluation};
}
export function snapshotAttempt(p:IntelligenceProject,t:ReturnType<typeof createTraining>,id:string,date:string):Attempt{
 if(!t.done)throw Error('INCOMPLETE');
 const components=trialOrigins(p.componentOrigins);
 const snapshot={id,date,version:1,plot:p.plot,...(p.matrix===undefined?{}:{matrix:p.matrix}),data:p.data,predicted:p.predicted,conclusion:p.conclusion,score:t.evaluation(),weights:t.weights,normalization:t.normalize,curve:t.curve,...(t.network?{network:t.network}:{}),...(components?{componentOrigins:components}:{})} as const;
 const attempt=decodeIntelligenceProject({...p,attempts:[snapshot]}).attempts[0]!;
 return {...attempt,evidence:attemptSheet(attempt)};
}

export const emptyIntelligence=newIntelligenceProject;
export function isIntelligence(v:unknown):v is IntelligenceProject {
 try{decodeIntelligenceProject(v);return true;}catch{return false;}
}


// Only a matched pair with the exact user-entered order and seed can
// attribute a split-compatible difference to configuration, not to new data.
export function compareAttempts(a:Attempt,b:Attempt){
 if(a.data.kind!==b.data.kind)return {ok:false as const,reason:'TASK'};
 if(a.data.seed!==b.data.seed)return {ok:false as const,reason:'SEED'};
 if(a.data.rows.length!==b.data.rows.length||a.data.rows.some((r,i)=>r.x!==b.data.rows[i]?.x||r.y!==b.data.rows[i]?.y))return {ok:false as const,reason:'ROWS'};
 const x=a.score.train.loss,y=b.score.train.loss,u=a.score.validation.loss,v=b.score.validation.loss;
 if(x===null||y===null||u===null||v===null)return {ok:false as const,reason:'METRIC'};
 const deltaTrain=y-x,deltaValidation=v-u;
 let run:ReturnType<typeof createTraining>;
 try{run=createTraining(a.data);}catch{return {ok:false as const,reason:'SPLIT'};}
 const features=run.sets.map(set=>new Set(set.map(i=>a.data.rows[i]!.x)));
 const shared=[...features[0]!].filter(x=>features[1]!.has(x)||features[2]!.has(x)).length;
 return {ok:true as const,deltaTrain,deltaValidation,shared,overfitSignal:(deltaTrain<-1e-9&&deltaValidation>1e-9)||(deltaTrain>1e-9&&deltaValidation<-1e-9),
  differentConfig:a.data.epochs!==b.data.epochs||a.data.rate!==b.data.rate||a.data.architecture!==b.data.architecture};
}
