import {components,type SpatialNode} from './spatial-envelope'
import {SpatialComponentPreview} from './spatial-component-preview'
import {mechanicalPorts} from './spatial-ports'
import type {ComponentPort} from './studio-components'
import './spatial-component-passport.css'
import {SpatialAssetFacts} from './spatial-asset-passport'
import {SpatialCueFacts} from './spatial-cue-panel'
import {StudioMeasurement} from './studio-inspector'
import {engineeringProperties,type StudioLengthUnit} from './studio-properties'
import {StudioPortPassport,type StudioMountDescriptor} from './studio-port-passport'

type Lang='ru'|'kk'
export type ComponentState='stock'|'ready'|'missing'|'disabled'
type Dependency={ref:string;title?:string;state:ComponentState|'absent'}
export function componentStateName(state:ComponentState,language:Lang){
 const text={
  stock:['Встроен','Кіріктірілген'],ready:['Доступен','Қолжетімді'],
  missing:['Не хватает зависимости','Тәуелділік жетіспейді'],disabled:['Отключён','Өшірулі'],
 }[state]
 return text[language==='ru'?0:1]
}
export function SpatialComponentPassport({language,nodes,title,description,state,revision,ports=[],dependencies=[],lengthUnit='metre'}:{
 language:Lang;nodes:readonly SpatialNode[];title:string;description:string;state:ComponentState;
 revision?:number;ports?:readonly ComponentPort[];dependencies?:readonly Dependency[];lengthUnit?:StudioLengthUnit;
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk,index=language==='ru'?0:1
 const names=new Map<string,number>()
 const physics=new Set<string>()
 const body={
  static:t('неподвижное','қозғалмайтын'),dynamic:t('динамическое','динамикалық'),
  kinematic:t('кинематическое','кинематикалық'),none:t('без физики','физикасыз'),
 }
 for(const n of nodes){
  const name=components[n.kind].title[index]
  names.set(name,(names.get(name)??0)+1)
  if(n.kind!=='group')physics.add(body[n.body])
 }
 const dimensions=nodes.length===1?nodes[0]!.size:null
 const mounts:StudioMountDescriptor[]=nodes.flatMap(n=>mechanicalPorts(n).map(p=>({
  id:p.id,owner:n.id,title:nodes.length===1?p.title:[n.name+' · '+p.title[0],n.name+' · '+p.title[1]] as const,
  profile:p.profile,role:p.role,outward:p.outward,
  localMetres:[p.offset[0]*n.size[0],p.offset[1]*n.size[1],p.offset[2]*n.size[2]] as const,
 })))
 return <div className="sp-component-passport" data-sp-passport={state}>
  <SpatialComponentPreview nodes={nodes} title={title} language={language}/>
  <div className="sp-component-facts">
   <p>{description}</p>
   <dl>
    <dt>{t('Состав','Құрамы')}</dt><dd>{Array.from(names,([n,count])=>n+' × '+count).join(' · ')||'—'}</dd>
    {dimensions&&<><dt>{t('Размер X × Y × Z','Өлшемі X × Y × Z')}</dt><dd data-sp-nominal-size><StudioMeasurement language={language} source={engineeringProperties.size.unit} display={lengthUnit} values={dimensions}/></dd></>}
    <dt>{t('Физические тела','Физикалық денелер')}</dt><dd>{[...physics].join(' · ')||'—'}</dd>
    <dt>{t('Версия и состояние','Нұсқасы мен күйі')}</dt><dd>{revision?'v'+revision+' · ':''}{componentStateName(state,language)}</dd>
    <dt>{t('Источник','Дереккөзі')}</dt><dd>{state==='stock'?'BAĞYT':t('Локальный пакет, без подтверждённого автора','Авторы расталмаған жергілікті жинақ')}</dd>
    <dt>{t('Лицензия','Лицензиясы')}</dt><dd data-sp-component-license>{state==='stock'?'LicenseRef-BAGYT-Local':t('Не указана. Публикация не разрешена автоматически.','Көрсетілмеген. Жариялауға автоматты түрде рұқсат берілмейді.')}</dd>
    <dt>{t('Совместимость','Үйлесімділігі')}</dt><dd>Engineering Studio · {t('локальный формат v1','v1 жергілікті пішімі')}</dd>
    {nodes.some(n=>n.mate)&&<><dt>{t('Пары креплений','Бекіту жұптары')}</dt><dd>
     {nodes.filter(n=>n.mate).slice(0,12).map(n=>n.name+' → '+(n.mate!.label||'—')+
      (n.mate!.target?'':t(' (без цели)',' (мақсатсыз)'))).join(' · ')}
    </dd></>}
    <dt>{t('Зависимости','Тәуелділіктер')}</dt><dd>{dependencies.length?<ul>{dependencies.map(d=>
     <li key={d.ref} data-sp-dependency={d.ref} data-state={d.state}>{d.title&&d.title+' · '}{d.ref} · {d.state==='absent'?t('Версия не установлена','Нұсқа орнатылмаған'):componentStateName(d.state,language)}</li>)}</ul>:t('Не требуются','Қажет емес')}</dd>
   </dl>
   <StudioPortPassport language={language} mounts={mounts} signals={ports} lengthUnit={lengthUnit}/>
   {nodes.filter(n=>n.asset||n.kind==='mesh').slice(0,6).map(n=><div key={n.id} className="sp-component-asset">
    {n.kind==='mesh'&&<SpatialAssetFacts node={n} language={language} subject="mesh"/>}
    {n.asset?.material&&<SpatialAssetFacts node={n} language={language} subject="material"/>}
   </div>)}
   {nodes.filter(n=>n.asset||n.kind==='mesh').length>6&&<p>{t('Показаны первые шесть объектов. Остальные паспорта доступны в инспекторе проекта.','Алғашқы алты нысан көрсетілді. Қалған паспорттар жоба инспекторында қолжетімді.')}</p>}
   {nodes.filter(n=>n.behavior).slice(0,6).map(n=><SpatialCueFacts key={n.id} cue={n.behavior!} language={language}/>)}
   {nodes.filter(n=>n.behavior).length>6&&<p>{t('Остальные условия доступны в инспекторе проекта.','Қалған шарттар жоба инспекторында қолжетімді.')}</p>}
   <p data-sp-component-instruction>{state==='missing'?
    t('Импортируй перечисленную версию или включи её в каталоге. Сохранённые объекты сцены не меняются.',
      'Көрсетілген нұсқаны импортта не каталогта қос. Көріністегі сақталған нысандар өзгермейді.'):
    state==='disabled'?t('Включи определение, чтобы снова вставлять его. Экземпляры в проектах остаются прежними.',
     'Қайта кірістіру үшін анықтаманы қос. Жобалардағы даналар өзгермейді.'):
    t('Кнопка с названием добавляет новую копию в сцену. Настройки экземпляра доступны в инспекторе.',
     'Атауы бар түйме көрініске жаңа данасын қосады. Дана баптаулары инспекторда бар.')}</p>
  </div>
 </div>
}
