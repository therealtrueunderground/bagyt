import {useMemo,useState} from 'react'
import {v1Node} from '@bagyt/journeys'
import {getStudyPath} from './knowledge-core'
import {knowledgeNode} from './knowledge-network'
import {exactKnowledgeTarget,knowledgeRevision,readStudioKnowledgeLinks,type KnowledgeRef,type StudioRunDocuments,type KnowledgeTargetState} from './studio-knowledge-links'
import type {ModuleManifest} from './research-workspace-contract'
import type {SpatialNode} from './spatial-envelope'
import {engineeringComponents as registry} from './spatial-component-library'
import {componentRef,type ComponentCatalog} from './studio-components'

type Language='ru'|'kk'
type Registration=Pick<ModuleManifest,'id'|'version'>
const interestId='interest:robot' as const
const curriculumId='motion-workshop'
const actionId='compare-belt-trials'
const skillId='test-one-condition'
type Target={state:KnowledgeTargetState;name:string;open?:()=>void;href?:string}

export function spatialRunKnowledge(registration:Registration|undefined,nodes:readonly SpatialNode[],physicalIds:ReadonlySet<string>):StudioRunDocuments|null{
 const curriculum=getStudyPath(curriculumId),action=knowledgeNode(actionId),skill=knowledgeNode(skillId)
 if(!registration||!curriculum||action?.kind!=='work-action'||skill?.kind!=='skill'||!v1Node(interestId,'ru'))return null
 return {
  module:{kind:'Module',id:registration.id,revision:registration.version},
  components:nodes.flatMap(node=>physicalIds.has(node.id)&&node.component?[{kind:'Component' as const,
   id:node.component.id,revision:node.component.revision}]:[]),
  interest:{kind:'Interest',id:interestId,revision:1}, // v1 Atlas inventory
  curriculum:{kind:'CurriculumLink',id:curriculum.id,revision:curriculum.revision},
  action:{kind:'WorkAction',id:action.id,revision:action.revision},skill:{kind:'Skill',id:skill.id,revision:skill.revision},
 }
}
export function SpatialKnowledgeEvidence({language,trial,raw,registration,catalog,openComponent}:{
 language:Language;trial:string;raw:unknown;registration?:Registration;catalog:ComponentCatalog<SpatialNode[]>|null
 openComponent:(key:string)=>void
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const [open,setOpen]=useState(false)
 const evidence=useMemo(()=>readStudioKnowledgeLinks(raw,trial),[raw,trial])
 const local=(hash:string,topic?:string)=>{
  const query=new URLSearchParams({lang:language})
  if(topic)query.set('topic',topic)
  return location.pathname+'?'+query+hash
 }
 const by=useMemo(()=>new Map(catalog?.entries.map(e=>[componentRef(e),e])??[]),[catalog])
 const ids=useMemo(()=>new Set(catalog?.entries.map(e=>e.id)??[]),[catalog])
 function resolve(ref:KnowledgeRef):Target{
  if(ref.kind==='Module'){
   const mounted=exactKnowledgeTarget(registration?[{id:registration.id,revision:registration.version}]:[],ref)
   return {state:mounted.state,name:mounted.entry?t('Инженерная сцена','Инженерлік көрініс'):ref.id}
  }
  if(ref.kind==='Component'){
   const id=componentRef(ref),entry=by.get(id)
   if(!entry)return {state:ids.has(ref.id)?'other-version':'missing',name:ref.id}
   const state=registry.state(entry,catalog!)
   return {state,name:entry.title,open:()=>openComponent(id)}
  }
  if(ref.kind==='Interest'){
   const found=ref.id===interestId?v1Node(interestId,language):undefined
   if(!found)return {state:'missing',name:ref.id}
   return ref.revision===1?{state:'ready',name:found.title,href:local('#atlas',interestId)}:{state:'other-version',name:ref.id}
  }
  if(ref.kind==='CurriculumLink'){
   const found=getStudyPath(ref.id)
   if(!found)return {state:'missing',name:ref.id}
   return ref.revision===found.revision?{state:'ready',name:found.title[language],href:local('#knowledge/'+ref.id)}:
    {state:'other-version',name:ref.id}
  }
  const n=knowledgeNode(ref.id)
  if(!n||ref.kind==='WorkAction'&&n.kind!=='work-action'||ref.kind==='Skill'&&n.kind!=='skill')return {state:'missing',name:ref.id}
  return ref.revision===n.revision?{state:'ready',name:n.title[language],href:local('#knowledge/'+ref.id)}:{state:'other-version',name:ref.id}
 }
 const captions={
  'ran-with':t('Модуль, выполнивший расчёт','Есепті орындаған модуль'),
  'observed-component':t('Компонент в исходном опыте','Бастапқы тәжірибедегі компонент'),
  practised:t('Рабочее действие','Жұмыс әрекеті'),
  develops:t('Связанный навык','Байланысты дағды'),
  'continued-in':t('Учебное продолжение BAĞYT','BAĞYT оқу жалғасы'),
  'opens-study':t('Интерес и учебный маршрут','Қызығушылық пен оқу бағыты'),
 }
 const states={
  ready:t('Найдена именно эта версия','Дәл осы нұсқа табылды'),
  missing:t('Точная версия отсутствует; другая не подставлена.','Дәл нұсқа жоқ; басқа нұсқа қойылмады.'),
  'other-version':t('Есть другая версия; исходная недоступна.','Басқа нұсқа бар; бастапқы нұсқа қолжетімсіз.'),
  disabled:t('Эта версия отключена в библиотеке.','Бұл нұсқа кітапханада өшірілген.'),
 }
 return <details className="spatial-knowledge-evidence" data-trial-knowledge={evidence.state} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>{t('Связи и версии этого опыта','Осы тәжірибенің байланыстары мен нұсқалары')}</summary>
  {open&&(evidence.state!=='exact'?<p role="status">{evidence.state==='legacy'?
   t('Раньше связи не записывались. Они не восстановлены задним числом.','Бұрын байланыстар жазылмаған. Олар кейіннен қосылған жоқ.'):
   evidence.state==='future'?t('Эта версия связей пока не поддерживается. Снимок сохранён без изменений.','Бұл байланыс нұсқасына әлі қолдау жоқ. Көшірме өзгеріссіз сақталды.'):
    t('Связи не читаются. Снимок опыта сохранён без изменений.','Байланыстар оқылмады. Тәжірибе көшірмесі өзгеріссіз сақталды.')}</p>:<>
   <p>{t('Записаны точные версии при запуске опыта. Это не команды изменения сцены.','Тәжірибе басталғандағы дәл нұсқалар жазылған. Бұл көріністі өзгерту пәрмендері емес.')}</p>
   <ul>{evidence.value.edges.map(edge=>{
    // The interest-to-curriculum label renders the actual interest; the
    // curriculum target is already listed as the work action continuation.
    const reference=edge.type==='opens-study'?edge.from:edge.to,target=resolve(reference)
    const version=t('версия','нұсқа')+' '+reference.revision
    return <li key={edge.type+':'+knowledgeRevision(reference)} data-trial-edge={edge.type} data-trial-target={reference.id}
     data-trial-version={reference.revision} data-trial-resolution={target.state}>
     <p>{captions[edge.type]}: <strong>{target.name}</strong> · {version}</p>
     <small>{states[target.state]}</small>{' '}
     {target.open&&<button type="button" data-trial-open-component onClick={target.open}>{t('Паспорт этой версии','Осы нұсқаның паспорты')}</button>}
     {target.href&&<a href={target.href} rel="noopener noreferrer" target="_blank">{t('Открыть отдельно','Бөлек ашу')}</a>}
    </li>
   })}</ul>
  </>)}
 </details>
}
