/** Stable graph edges carried by an observation, not a second catalogue.
 * They identify immutable revisions, never loading code or authorizing edits. */
const relationTypes={
 'ran-with':['Experiment','Module'],
 'observed-component':['Experiment','Component'],
 'practised':['Experiment','WorkAction'],
 'develops':['WorkAction','Skill'],
 'continued-in':['WorkAction','CurriculumLink'],
 'opens-study':['Interest','CurriculumLink'],
} as const
type Relation=keyof typeof relationTypes
type Kind=(typeof relationTypes)[Relation][number]
export type KnowledgeRef<K extends Kind=Kind>=Readonly<{kind:K;id:string;revision:number}>
type Link<R extends Relation=Relation>=Readonly<{
 type:R;from:KnowledgeRef<(typeof relationTypes)[R][0]>;to:KnowledgeRef<(typeof relationTypes)[R][1]>
}>
type KnowledgeLink={ [R in Relation]: Link<R> }[Relation]
export type StudioKnowledgeLinks=Readonly<{schema:1;edges:readonly KnowledgeLink[]}>
type ReadResult={state:'legacy'|'future'|'invalid'}|{state:'exact';value:StudioKnowledgeLinks}
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const key=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,96}$/.test(x)
export const knowledgeRevision=(ref:KnowledgeRef)=>ref.kind+':'+ref.id+'@'+ref.revision
const maximumEdges=125 // One per existing scene object plus the fixed five other links.

function reference<K extends Kind>(x:unknown,kind:K):KnowledgeRef<K>|null{
 if(!object(x)||Object.keys(x).length!==3||x.kind!==kind||!key(x.id)||typeof x.revision!=='number'||
  !Number.isSafeInteger(x.revision)||x.revision<1||x.revision>10000)return null
 return Object.freeze({kind,id:x.id,revision:x.revision})
}
function edge<R extends Relation>(type:R,from:Link<R>['from'],to:Link<R>['to']):Link<R>{
 return Object.freeze({type,from,to})
}
export function readStudioKnowledgeLinks(raw:unknown,experiment:string):ReadResult{
 if(raw===undefined)return {state:'legacy'}
 if(!object(raw))return {state:'invalid'}
 if(typeof raw.schema==='number'&&Number.isSafeInteger(raw.schema)&&raw.schema>1)return {state:'future'}
 if(raw.schema!==1||Object.keys(raw).length!==2||!Array.isArray(raw.edges)||raw.edges.length<5||raw.edges.length>maximumEdges)return {state:'invalid'}
 const seen=new Set<string>(),edges:KnowledgeLink[]=[]
 for(const row of raw.edges){
  if(!object(row)||Object.keys(row).length!==3||typeof row.type!=='string'||!Object.hasOwn(relationTypes,row.type))return {state:'invalid'}
  const type=row.type as Relation,[a,b]=relationTypes[type],from=reference(row.from,a),to=reference(row.to,b)
  if(!from||!to||from.kind==='Experiment'&&(from.id!==experiment||from.revision!==1))return {state:'invalid'}
  const sign=type+' '+knowledgeRevision(from)+' '+knowledgeRevision(to)
  if(seen.has(sign))return {state:'invalid'}
  seen.add(sign);edges.push(Object.freeze({type,from,to}) as KnowledgeLink)
 }
 const of=(type:Relation)=>edges.filter(e=>e.type===type)
 if((Object.keys(relationTypes) as Relation[]).some(t=>t!=='observed-component'&&of(t).length!==1))return {state:'invalid'}
 const action=of('practised')[0]!.to,curriculum=of('continued-in')[0]!
 if([of('develops')[0]!.from,curriculum.from].some(ref=>knowledgeRevision(ref)!==knowledgeRevision(action))||
    knowledgeRevision(of('opens-study')[0]!.to)!==knowledgeRevision(curriculum.to))return {state:'invalid'}
 return {state:'exact',value:Object.freeze({schema:1,edges:Object.freeze(edges)})}
}
type RunDocuments=Readonly<{
 module:KnowledgeRef<'Module'>;components:readonly KnowledgeRef<'Component'>[];
 interest:KnowledgeRef<'Interest'>;curriculum:KnowledgeRef<'CurriculumLink'>;
 action:KnowledgeRef<'WorkAction'>;skill:KnowledgeRef<'Skill'>
}>
export function linkStudioExperiment(id:string,run:RunDocuments):StudioKnowledgeLinks|null{
 const subject={kind:'Experiment',id,revision:1} as const,unique=new Map(run.components.map(c=>[knowledgeRevision(c),c]))
 const raw={schema:1,edges:[
  edge('ran-with',subject,run.module), ...Array.from(unique.values(),target=>edge('observed-component',subject,target)),
  edge('practised',subject,run.action),edge('develops',run.action,run.skill),edge('continued-in',run.action,run.curriculum),
  edge('opens-study',run.interest,run.curriculum),
 ]}
 const decoded=readStudioKnowledgeLinks(raw,id)
 return decoded.state==='exact'?decoded.value:null
}
export type KnowledgeTargetState='ready'|'other-version'|'disabled'|'missing'
export function exactKnowledgeTarget<T extends {id:string;revision:number}>(rows:readonly T[],target:KnowledgeRef):{
 state:Exclude<KnowledgeTargetState,'disabled'>;entry?:T
}{
 const exact=rows.find(row=>row.id===target.id&&row.revision===target.revision)
 if(exact)return {state:'ready',entry:exact}
 return {state:rows.some(row=>row.id===target.id)?'other-version':'missing'}
}
export type StudioRunDocuments=RunDocuments
