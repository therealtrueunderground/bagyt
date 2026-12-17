import {knowledgeNodes} from './knowledge-network'
import {searchCourses} from './learning-catalog.mjs'
import {studioModules} from './workspace-modules'
import {components,newSpatialNode,type SpatialKind,type SpatialNode} from './spatial-envelope'
import {engineeringComponents,readEngineeringLibrary} from './spatial-component-library'
import {componentRef,type StudioComponent} from './studio-components'

type Lang='ru'|'kk'
export type SearchPart=
 | {kind:'stock';ref:string;part:SpatialKind;title:string;label:string}
 | {kind:'authored';ref:string;entry:StudioComponent<SpatialNode[]>;title:string;label:string}
export const searchText=(s:string,lang:Lang)=>s.normalize('NFKC').toLocaleLowerCase(lang).replace(/ё/g,'е')
function matches(q:string,value:string,lang:Lang){
 const words=searchText(q,lang).trim().split(/\s+/).filter(Boolean)
 return words.length>0&&words.every(w=>searchText(value,lang).includes(w))
}
export type PublicMatch={id:string;title:string;label:string;hash:string;scope:'knowledge'|'roles'|'materials'|'tools'}
const safeTopic=/^[a-z-]{1,50}$/
export function searchPublic(q:string,lang:Lang,platform:'web'|'desktop'|'mobile'):PublicMatch[]{
 if(!q.trim())return []
 const ru=lang==='ru',result:PublicMatch[]=[],seenSources=new Set<string>()
 const label={material:ru?'Материал':'Материал',source:ru?'Источник':'Дереккөз',knowledge:ru?'Понятие и модель':'Ұғым және үлгі',
  role:ru?'Профессия':'Мамандық',course:ru?'Урок':'Сабақ',tool:ru?'Инструмент Studio':'Studio құралы'}
 for(const n of knowledgeNodes){
  if(!safeTopic.test(n.id))continue
  const hash='#knowledge/'+n.id,material=n.kind==='book'||n.kind==='video'||n.kind==='course'||n.kind==='lesson'
  if(matches(q,[n.title.ru,n.title.kk,n.notation??'',n.summary[lang]].join(' '),lang))
   result.push({id:'knowledge:'+n.id,title:n.title[lang],label:n.kind==='profession'?label.role:material?label.material:label.knowledge,
    hash,scope:n.kind==='profession'?'roles':material?'materials':'knowledge'})
  if(n.source&&!seenSources.has(n.source.href)&&matches(q,[n.source.label.ru,n.source.label.kk].join(' '),lang)){
   seenSources.add(n.source.href)
   // Open the local context with attribution. Never fetch/follow a reference from the search itself.
   result.push({id:'source:'+n.id,title:n.source.label[lang],label:label.source,hash,scope:'materials'})
  }
 }
 for(const {lesson} of searchCourses(q,0,16).items)if(safeTopic.test(lesson.id))
  result.push({id:'course:'+lesson.id,title:lesson.title[lang],label:label.course,hash:'#learn/'+lesson.id,scope:'materials'})
 for(const {manifest:m} of Object.values(studioModules)){
  if(m.platforms.includes(platform)&&matches(q,[m.title.ru,m.title.kk,m.id,m.workspace].join(' '),lang))
   result.push({id:'tool:'+m.id,title:m.title[lang],label:label.tool,hash:'#'+m.route,scope:'tools'})
 }
 return result
}
export async function searchParts(q:string,lang:Lang):Promise<SearchPart[]>{
 if(!q.trim())return []
 const idx=lang==='ru'?0:1,results:SearchPart[]=[]
 for(const [kind,o] of Object.entries(components)){
  if(kind==='group'||kind==='mesh'||!matches(q,o.title.join(' ')+' '+kind,lang))continue
  results.push({kind:'stock',part:kind as SpatialKind,ref:'stock:'+kind,title:o.title[idx],label:idx?'Кіріктірілген бөлшек':'Встроенная деталь'})
 }
 try{
  const catalog=await readEngineeringLibrary(),available=new Map<string,StudioComponent<SpatialNode[]>>()
  for(const c of catalog.entries)if(engineeringComponents.state(c,catalog)==='ready'&&c.revision>(available.get(c.id)?.revision??0))available.set(c.id,c)
  for(const c of available.values())if(matches(q,[c.title,c.description,...c.ports.map(p=>p.id)].join(' '),lang))
   results.push({kind:'authored',ref:componentRef(c),entry:c,title:c.title,label:(idx?'Менің компонентім':'Мой компонент')+' · v'+c.revision})
 }catch{ /* Local assets cannot suppress verified public stock. */ }
 return results
}
export async function verifiedPart(result:SearchPart){
 if(result.kind==='stock')return result
 try{
  const catalog=await readEngineeringLibrary(),current=catalog.entries.find(c=>componentRef(c)===result.ref)
  return current&&engineeringComponents.state(current,catalog)==='ready'?{...result,entry:current}:undefined
 }catch{return undefined}
}
export function partPreview(result:SearchPart,lang:Lang){
 return result.kind==='stock'?{nodes:[newSpatialNode(result.part,lang,[0,0,0])],state:'stock' as const,description:result.label}:
  {nodes:result.entry.payload,state:'ready' as const,description:result.entry.description,revision:result.entry.revision,ports:result.entry.ports}
}
