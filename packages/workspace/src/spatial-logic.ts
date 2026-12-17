import {studioVirtualSignal as symbol} from './studio-properties.ts';
import {isLibraryOrigin,type LibraryOrigin} from './studio-component-origin.ts';
export type LogicLanguage = 'ST'|'IL'|'LD'|'FBD'|'SFC'|'GATES';
export type LogicKind = 'INPUT'|'OUTPUT'|'SWITCH'|'TRUE'|'FALSE'|'AND'|'OR'|'NOT'|'NAND'|'NOR'|'XOR'|'XNOR'|'DFF'|'SR'|'TON'|'CTU'|'CONTACT'|'NC'|'STEP'|'INITIAL'|'TRANSITION';
export type LogicNode = { id:string; kind:LogicKind; x:number; y:number; name?:string; label?:string; value?:boolean; preset?:number };
export type LogicEdge = { from:string; to:string; port:number };
export type LogicGroup = {id:string;name:string;members:string[];origin?:LibraryOrigin};
export type SpatialProgram = { groups?:LogicGroup[]; language:LogicLanguage; text:string; nodes:LogicNode[]; edges:LogicEdge[] };
export type LogicDiagnostic = { message:string; line?:number; column?:number; node?:string };
export type LogicBits = Record<string,boolean>;
type Bits = Record<string,boolean>;
export type LogicRuntime = { step:(inputs:Bits)=>Bits; readonly signals:Bits };
const kinds: readonly LogicKind[]=['INPUT','OUTPUT','SWITCH','TRUE','FALSE','AND','OR','NOT','NAND','NOR','XOR','XNOR','DFF','SR','TON','CTU','CONTACT','NC','STEP','INITIAL','TRANSITION'];
export const logicLanguages: readonly LogicLanguage[]=['ST','IL','LD','FBD','SFC','GATES'];
const humanLabel=(x:unknown):x is string=>typeof x==='string'&&x.length<=48&&!/[\u0000-\u001f\uD800-\uDFFF]/u.test(x);
const nodeId=/^[A-Za-z0-9_-]{1,40}$/;
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export const createSpatialProgram=():SpatialProgram=>({language:'ST',text:'MOTOR := FALSE;',nodes:[],edges:[]});
export function decodeSpatialProgram(value:unknown):SpatialProgram {
 if(!object(value)||!logicLanguages.includes(value.language as LogicLanguage)||typeof value.text!=='string'||value.text.length>8192||!Array.isArray(value.nodes)||value.nodes.length>80||!Array.isArray(value.edges)||value.edges.length>160) throw Error('Invalid program envelope');
 const ids=new Set<string>();
 const nodes=value.nodes.map((n:unknown):LogicNode=>{
  if(!object(n)||typeof n.id!=='string'||!nodeId.test(n.id)||ids.has(n.id)||!kinds.includes(n.kind as LogicKind)||!integer(n.x,-5000,5000)||!integer(n.y,-5000,5000)||(n.name!==undefined&&(typeof n.name!=='string'||(n.name!==''&&!symbol.test(n.name))))||(n.label!==undefined&&!humanLabel(n.label))||(n.value!==undefined&&typeof n.value!=='boolean')||(n.preset!==undefined&&!integer(n.preset,1,600))) throw Error('Invalid logic node');
  ids.add(n.id); return {id:n.id,kind:n.kind as LogicKind,x:n.x,y:n.y,...(typeof n.name==='string'?{name:n.name}:{}),...(typeof n.label==='string'?{label:n.label}:{}),...(typeof n.value==='boolean'?{value:n.value}:{}),...(typeof n.preset==='number'?{preset:n.preset}:{})};
 });
 const edges=value.edges.map((e:unknown):LogicEdge=>{
  if(!object(e)||typeof e.from!=='string'||typeof e.to!=='string'||!ids.has(e.from)||!ids.has(e.to)||!integer(e.port,0,1)) throw Error('Invalid logic edge');
  return {from:e.from,to:e.to,port:e.port};
 });
 const groups:LogicGroup[]=[];const grouped=new Set<string>(), groupIDs=new Set<string>();
 if(value.groups!==undefined){
  if(!Array.isArray(value.groups)||value.groups.length>40)throw Error('Invalid logic groups');
  for(const g of value.groups){
   if(!object(g)||typeof g.id!=='string'||!nodeId.test(g.id)||groupIDs.has(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>48||/[\uD800-\uDFFF]/u.test(g.name)||!Array.isArray(g.members)||g.members.length<2||g.members.length>80||g.origin!==undefined&&!isLibraryOrigin(g.origin))throw Error('Invalid logic groups');
   const members=g.members.map((id:unknown)=>{
    if(typeof id!=='string'||!ids.has(id)||grouped.has(id))throw Error('Invalid logic groups');
    grouped.add(id);return id;
   });
   groups.push({id:g.id,name:g.name,members,...(g.origin?{origin:{...g.origin}}:{})});groupIDs.add(g.id);
  }
 }
 return {language:value.language as LogicLanguage,text:value.text,nodes,edges,...(value.groups===undefined?{}:{groups})};
}
export function logicPorts(kind:LogicKind):number {
 return ['INPUT','SWITCH','TRUE','FALSE','INITIAL','STEP'].includes(kind)?0:['NOT','OUTPUT','TON','CONTACT','NC','TRANSITION'].includes(kind)?1:2;
}
export function logicPalette(language:LogicLanguage):readonly LogicKind[] {
 if(language==='LD')return ['TRUE','INPUT','CONTACT','NC','AND','OR','OUTPUT','SR','TON','CTU','SWITCH'];
 if(language==='SFC')return ['INITIAL','STEP','TRANSITION'];
 return kinds.filter(k=>!['STEP','INITIAL','TRANSITION','CONTACT','NC'].includes(k));
}
export function logicSample(language:LogicLanguage,input='SENSOR',output='MOTOR'):SpatialProgram {
 if(language==='ST')return {language,text:output+' := '+input+';',nodes:[],edges:[]};
 if(language==='IL')return {language,text:'LD '+input+'\nST '+output,nodes:[],edges:[]};
 const node=(id:string,kind:LogicKind,x:number,name?:string,y=120):LogicNode=>({id,kind,x,y,...(name===undefined?{}:{name})});
 if(language==='SFC')return {language,text:'',nodes:[node('a','INITIAL',50),node('b','TRANSITION',230,input),node('c','STEP',410,output)],edges:[{from:'a',to:'b',port:0},{from:'b',to:'c',port:0}]};
 const nodes=language==='LD'?[node('a','TRUE',50),node('b','CONTACT',230,input),node('c','OUTPUT',410,output)]:[node('b','INPUT',70,input),node('c','OUTPUT',280,output)];
 return {language,text:'',nodes,edges:[...(language==='LD'?[{from:'a',to:'b',port:0}]:[]),{from:'b',to:'c',port:0}]};
}
function bits():Bits {return Object.create(null) as Bits;}
const get=(o:Bits,key:string)=>Object.hasOwn(o,key)&&o[key]===true;
type Expr=(scope:Bits)=>boolean;
type Assignment={key:string;read:Expr;refs:Token[];at:number};
type Token={k:string;at:number};
class Syntax extends Error {readonly at:number; constructor(message:string,at:number){super(message);this.at=at;}}
function location(text:string,at:number){const lines=text.slice(0,at).split('\n');return {line:lines.length,column:lines.at(-1)!.length+1};}
const reserved=new Set(['TRUE','FALSE','NOT','AND','OR','XOR']);
function parseST(text:string):Assignment[] {
 const ts:Token[]=[];
 for(const m of text.matchAll(/\(\*[\s\S]*?\*\)|\/\/[^\n]*|\s+|:=|[();]|[A-Za-z][A-Za-z0-9_]*|./g)){
  if(m[0].startsWith('(*')||m[0].startsWith('//')||/^\s/.test(m[0]))continue;
  ts.push({k:m[0].toUpperCase(),at:m.index!}); if(ts.length>512)throw new Syntax('Token limit (512)',m.index!);
 }
 ts.push({k:'',at:text.length});
 let i=0; let refs:Token[]=[]; const read=()=>ts[i]!;const take=(k:string)=>read().k===k?(i++,true):false;
 const need=(k:string)=>{if(!take(k))throw new Syntax('Expected '+k,read().at);};
 function atom(depth:number):Expr {
  if(depth>24)throw new Syntax('Expression nesting limit (24)',read().at);
  if(take('NOT')){const p=atom(depth+1);return s=>!p(s);}
  if(take('(')){const p=expr(0,depth+1);need(')');return p;}
  if(take('TRUE'))return ()=>true;if(take('FALSE'))return ()=>false;
  const t=read();if(!symbol.test(t.k)||reserved.has(t.k))throw new Syntax('Expected a Boolean value',t.at);
  i++;refs.push(t);return s=>get(s,t.k);
 }
 const precedence:Record<string,number>={OR:1,XOR:2,AND:3};
 function expr(min:number,depth:number):Expr {
  let a=atom(depth);
  while((precedence[read().k]??0)>min){const op=read().k;i++;const b=expr(precedence[op]!,depth+1), left=a;a=s=>op==='AND'?left(s)&&b(s):op==='OR'?left(s)||b(s):left(s)!==b(s);}
  return a;
 }
 const statements:Assignment[]=[];
 while(read().k){const t=read();if(!symbol.test(t.k)||reserved.has(t.k))throw new Syntax('Expected a destination signal',t.at);i++;need(':=');refs=[];const result=expr(0,0);need(';');statements.push({key:t.k,read:result,refs,at:t.at});}
 return statements;
}
const ops=['LD','LDN','ST','AND','ANDN','OR','ORN','XOR','NOT'] as const;
type IL={op:typeof ops[number];arg?:string;at:number};
function parseIL(text:string):IL[]{
 const out:IL[]=[];let at=0,loaded=false;
 for(const raw of text.split('\n')){
  const line=raw.split('//')[0]!.trim().toUpperCase(); const start=at+raw.search(/\S/);at+=raw.length+1;
  if(!line)continue;
  const [op,arg,...rest]=line.split(/\s+/);
  if(rest.length||!ops.includes(op as IL['op']))throw new Syntax('Unsupported IL instruction',start);
  if(op==='NOT'&&arg)throw new Syntax('NOT has no operand',start+line.indexOf(arg));
  if(op!=='NOT'&&(!arg||!symbol.test(arg)||(reserved.has(arg)&&!(op!=='ST'&&['TRUE','FALSE'].includes(arg)))))throw new Syntax('Expected a valid Boolean signal',start+(arg?line.indexOf(arg):line.length));
  if(op==='LD'||op==='LDN')loaded=true; else if(!loaded)throw new Syntax('Use LD or LDN before '+op,start);
  out.push({op:op as IL['op'],arg,at:start+(arg?line.indexOf(arg,op!.length):0)}); if(out.length>256)throw new Syntax('Instruction limit (256)',start);
 }return out;
}
export function compileSpatialProgram(raw:SpatialProgram):{diagnostics:LogicDiagnostic[];createRuntime:()=>LogicRuntime}{
 const diagnostics:LogicDiagnostic[]=[];type Execute=(input:Bits)=>Bits;
 const bounded=(p:Bits)=>{const copy=bits();for(const k of Object.keys(p).slice(0,256))if(symbol.test(k))copy[k]=get(p,k);return copy;};
 const disabled=()=>bits();
 let factory:()=>Execute=()=>disabled;
 let p:SpatialProgram;try{p=decodeSpatialProgram(raw);}catch(e){return {diagnostics:[{message:(e as Error).message}],createRuntime:()=>({step:disabled,signals:bits()})};}
 if(p.language==='ST'||p.language==='IL'){
  try {
   const st=p.language==='ST'?parseST(p.text):null, il=p.language==='IL'?parseIL(p.text):null;
   factory=()=>{
    const register=bits();
    const dests=new Set((st?st.map(c=>c.key):il!.filter(c=>c.op==='ST').map(c=>c.arg!)).filter(key=>key.startsWith('M_')));
    for(const key of dests)register[key]=false;
    return input=>{
     const scope=Object.assign(bounded(input),register), out=bits();
     const store=(key:string,v:boolean)=>{scope[key]=out[key]=v;};
     for(const c of st??[])store(c.key,c.read(scope));
     let a=false;
     for(const {op,arg} of il??[]){const v=arg==='TRUE'||(arg!=='FALSE'&&arg!==undefined&&get(scope,arg));
      switch(op){case 'LD':a=v;break;case 'LDN':a=!v;break;case 'ST':store(arg!,a);break;case 'AND':a=a&&v;break;case 'ANDN':a=a&&!v;break;case 'OR':a=a||v;break;case 'ORN':a=a||!v;break;case 'XOR':a=a!==v;break;case 'NOT':a=!a;break;}
     }
     for(const key of dests)register[key]=get(out,key);
     return out;
    };
   };
  }catch(e){if(!(e instanceof Syntax))throw e;diagnostics.push({message:e.message,...location(p.text,e.at)});}
 }else{
  const m=new Map(p.nodes.map(n=>[n.id,n]));const incoming=new Map<string,Map<number,string>>();
  const descendants=new Map<string,string[]>();const outNames=new Set<string>();
  for(const n of p.nodes){
   if(!logicPalette(p.language).includes(n.kind))diagnostics.push({node:n.id,message:'Unsupported block in '+p.language});
   if((['INPUT','OUTPUT','CONTACT','NC','TRANSITION'].includes(n.kind)&&!n.name)||(n.name&&!symbol.test(n.name)))diagnostics.push({node:n.id,message:'Signal name required'});
   if(n.kind==='OUTPUT'&&n.name){if(outNames.has(n.name))diagnostics.push({node:n.id,message:'Duplicate output '+n.name});outNames.add(n.name);}
  }
  for(const e of p.edges){
   const a=m.get(e.from)!,b=m.get(e.to)!;const inc=incoming.get(b.id)??new Map<number,string>(); incoming.set(b.id,inc);
   const sfc=p.language==='SFC',aStep=['INITIAL','STEP'].includes(a.kind);
   if(sfc){if(aStep===['INITIAL','STEP'].includes(b.kind)||e.port!==0)diagnostics.push({node:b.id,message:'Expected step → transition → step'});}
   else if(a.kind==='OUTPUT'||e.port>=logicPorts(b.kind)||inc.has(e.port))diagnostics.push({node:b.id,message:'Invalid or occupied port'});
   const linked=descendants.get(a.id)??[];if(!linked.includes(b.id))linked.push(b.id);descendants.set(a.id,linked);inc.set(e.port,a.id);
  }
  if(p.language==='SFC'){
   const initial=p.nodes.filter(n=>n.kind==='INITIAL');
   if(initial.length!==1)diagnostics.push({message:'SFC needs one initial step'});
   const reachable=new Set<string>(),todo=initial.map(n=>n.id);
   while(todo.length){const id=todo.pop()!;if(reachable.has(id))continue;reachable.add(id);todo.push(...(descendants.get(id)??[]));}
   if(initial.length===1)for(const n of p.nodes)if(!reachable.has(n.id))diagnostics.push({node:n.id,message:'Unreachable SFC node'});
   for(const n of p.nodes)if(n.kind==='TRANSITION'){
    if(incoming.get(n.id)?.size!==1||p.edges.filter(e=>e.to===n.id).length!==1||descendants.get(n.id)?.length!==1)diagnostics.push({node:n.id,message:'A transition needs one previous and one next step'});
   }
   factory=()=>{let active=p.nodes.find(n=>n.kind==='INITIAL')?.id;
    return (input)=>{const out=bits();const tr=(descendants.get(active??'')??[]).find(id=>get(input,m.get(id)!.name??''));if(tr)active=descendants.get(tr)?.[0]??active;
     for(const n of p.nodes)if((n.kind==='STEP'||n.kind==='INITIAL')&&n.name)out[n.name]=out[n.name]===true||active===n.id;
     for(const n of p.nodes)out['$'+n.id]=active===n.id||tr===n.id;
     return out;};
   };
  }else{
   const order:LogicNode[]=[], done=new Set<string>(), pending=new Set<string>();
   for(const n of p.nodes)for(let port=0;port<logicPorts(n.kind);port++)if(!incoming.get(n.id)?.has(port))diagnostics.push({node:n.id,message:'Missing connection at port '+(port+1)});
   function visit(n:LogicNode){
    if(done.has(n.id))return;if(pending.has(n.id)){diagnostics.push({node:n.id,message:'Combinational cycle'});return;}
    pending.add(n.id);if(n.kind!=='DFF')for(const from of incoming.get(n.id)?.values()??[])visit(m.get(from)!);
    pending.delete(n.id);done.add(n.id);order.push(n);
   }for(const n of p.nodes)visit(n);
   factory=()=>{const memory=new Map<string,{q:boolean;prev:boolean;n:number}>();
    return input=>{
     const out=bits(), values=bits(), parts=(n:LogicNode,port:number)=>get(values,incoming.get(n.id)?.get(port)??'');
     const sample=(n:LogicNode)=>{const old=memory.get(n.id)??{q:false,prev:false,n:0};memory.set(n.id,old);return old;};
     for(const n of order){const a=parts(n,0),b=parts(n,1);let v=false;
      switch(n.kind){
       case 'TRUE':v=true;break;case 'SWITCH':v=n.value===true;break;case 'INPUT':v=get(input,n.name!);break;
       case 'OUTPUT':out[n.name!]=v=a;break;
       case 'CONTACT':case 'NC':v=a&&(get(input,n.name!)===(n.kind==='CONTACT'));break;
       case 'AND':v=a&&b;break;case 'OR':v=a||b;break;case 'NOT':v=!a;break;case 'NAND':v=!(a&&b);break;case 'NOR':v=!(a||b);break;case 'XOR':v=a!==b;break;case 'XNOR':v=a===b;break;
       case 'DFF':v=sample(n).q;break;case 'SR':{const s=sample(n);s.q=b?false:a?true:s.q;v=s.q;break;}
       case 'TON':{const s=sample(n);s.n=a?Math.min(600,s.n+1):0;v=s.n>=(n.preset??2);break;}
       case 'CTU':{const s=sample(n);s.n=b?0:a&&!s.prev?Math.min(600,s.n+1):s.n;s.prev=a;v=s.n>=(n.preset??2);break;}
      }values[n.id]=v;out['$'+n.id]=v;
     }
     for(const n of order)if(n.kind==='DFF'){const s=sample(n),clock=parts(n,1);if(clock&&!s.prev)s.q=parts(n,0);s.prev=clock;}
     return out;
    };};
  }
 }
 return {diagnostics,createRuntime(){
  const execute=diagnostics.length?disabled:factory();let current=bits();
  return { get signals(){return {...current};},step(input){current=execute(input);return Object.fromEntries(Object.entries(current).filter(([key])=>!key.startsWith('$')&&!((p.language==='ST'||p.language==='IL')&&key.startsWith('M_'))));}};
 }};
}


export const logicTruth=(kind:LogicKind):readonly (readonly [boolean,boolean|null,boolean])[]=>{
 const formula:Partial<Record<LogicKind,(a:boolean,b:boolean)=>boolean>>={AND:(a,b)=>a&&b,OR:(a,b)=>a||b,NOT:a=>!a,NAND:(a,b)=>!(a&&b),NOR:(a,b)=>!(a||b),XOR:(a,b)=>a!==b,XNOR:(a,b)=>a===b};
 const fn=formula[kind];if(!fn)return [];
 return kind==='NOT'?[[false,null,true],[true,null,false]]:[false,true].flatMap(a=>[false,true].map(b=>[a,b,fn(a,b)] as const));
};
export type LogicComponent={schema:1;id:string;name:string;program:SpatialProgram};
export function decodeLogicComponent(input:unknown):LogicComponent{
 if(!object(input)||input.schema!==1||typeof input.id!=='string'||!nodeId.test(input.id)||typeof input.name!=='string'||!input.name.trim()||input.name.length>48||/[\uD800-\uDFFF]/u.test(input.name))throw Error('Invalid logic component');
 const program=decodeSpatialProgram(input.program);
 if(['ST','IL','SFC'].includes(program.language)||program.nodes.length<2||program.nodes.length>30||program.text!==''||compileSpatialProgram(program).diagnostics.length)throw Error('Invalid logic component');
 return {schema:1,id:input.id,name:input.name,program};
}
export function captureLogicComponent(program:SpatialProgram,ids:string[],name:string,id:string){
 const selected=new Set(ids),nodes=program.nodes.filter(n=>selected.has(n.id));
 if(program.edges.some(e=>selected.has(e.from)!==selected.has(e.to)))throw Error('COMPONENT_BOUNDARY');
 const edges=program.edges.filter(e=>selected.has(e.from)&&selected.has(e.to));
 return decodeLogicComponent({schema:1,id,name,program:{language:program.language,text:'',nodes,edges}});
}
export function insertLogicComponent(program:SpatialProgram,template:LogicComponent,point:{x:number;y:number}):SpatialProgram{
 const c=decodeLogicComponent(template);
 return copyLogicDiagram(program,c.program,c.name,point);
}
/** Copy a shape into the current validated graph; the caller supplies its catalogue metadata. */
export function copyLogicDiagram(program:SpatialProgram,shape:SpatialProgram,title:string,point:{x:number;y:number},origin?:LibraryOrigin):SpatialProgram{
 const c=decodeSpatialProgram(shape);
 if(!c.nodes.length||c.language!==program.language)throw Error('COMPONENT_LANGUAGE');
 const used=new Set(program.nodes.map(n=>n.id)),remap=new Map<string,string>();
 let i=1;
 const x=Math.min(...c.nodes.map(n=>n.x)),y=Math.min(...c.nodes.map(n=>n.y));
 const clamp=(v:number)=>Math.max(-5000,Math.min(5000,Math.round(v)));
 const nodes=c.nodes.map(n=>{while(used.has('n'+i))i++;const id='n'+i++;used.add(id);remap.set(n.id,id);
  return {...n,id,x:clamp(point.x+n.x-x),y:clamp(point.y+n.y-y)};
 });
 const edges=c.edges.map(e=>({...e,from:remap.get(e.from)!,to:remap.get(e.to)!}));
 const groups=[...(program.groups??[]),{id:nodes[0]!.id+'-component',name:title,members:nodes.map(n=>n.id),...(origin?{origin}:{})}];
 return decodeSpatialProgram({...program,nodes:[...program.nodes,...nodes],edges:[...program.edges,...edges],groups});
}


export type LogicWarning=LogicDiagnostic & {signal:string; kind:'input'|'output'};
export function logicBindingWarnings(program:SpatialProgram,inputNames:readonly string[],outputNames:readonly string[]):LogicWarning[]{
 const input=new Set(inputNames),output=new Set(outputNames), warnings:LogicWarning[]=[];
 const pending=new Set<string>();
 function mark(kind:LogicWarning['kind'],signal:string,loc:Omit<LogicDiagnostic,'message'>){
  if(pending.has(kind+':'+signal))return;
  pending.add(kind+':'+signal);warnings.push({signal,kind,message:kind==='input'?'Unmapped input':'Unmapped output',...loc});
 }
 try{
  if(program.language==='ST'||program.language==='IL'){
   // A text name written in the same scan is a local value for subsequent operations.
   // M_ names written anywhere in this program are initialized scan memory.
   const source=program.language==='ST'
    ?parseST(program.text).map(c=>({assign:c.key,refs:c.refs,at:c.at}))
    :parseIL(program.text).map(c=>({assign:c.op==='ST'?c.arg:undefined,refs:c.op==='ST'||!c.arg||reserved.has(c.arg)?[]:[{k:c.arg,at:c.at}],at:c.at}));
   const known=new Set([...input,...source.map(c=>c.assign).filter((k):k is string=>!!k&&k.startsWith('M_'))]);
   for(const c of source){
    for(const r of c.refs)if(!known.has(r.k))mark('input',r.k,location(program.text,r.at));
    // Text assignments may intentionally define local variables; only reads before
    // assignment need a warning in this language.
    if(c.assign)known.add(c.assign);
   }
  }else for(const n of program.nodes){
   if(!n.name)continue;
   if(['INPUT','CONTACT','NC','TRANSITION'].includes(n.kind)&&!input.has(n.name))mark('input',n.name,{node:n.id});
   if(['OUTPUT','STEP','INITIAL'].includes(n.kind)&&!output.has(n.name))mark('output',n.name,{node:n.id});
  }
 }catch{/* syntax is already reported separately */}
 return warnings.slice(0,24);
}

export function parseLogicComponentJSON(raw:string):LogicComponent{
 if(raw.length>32000)throw Error('COMPONENT_SIZE');
 let value:unknown;try{value=JSON.parse(raw);}catch{throw Error('COMPONENT_JSON');}
 return decodeLogicComponent(value);
}
