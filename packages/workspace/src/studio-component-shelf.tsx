import {useEffect,useId,useRef,useState,type ReactNode} from 'react'
import {contestStorage} from './contest-storage'
import {componentRef,type ComponentCatalog,type LibraryOrigin,type LibrarySelection,type ComponentPort,type StudioComponent,type studioComponents} from './studio-components'
import {StudioPortPassport} from './studio-port-passport'
import './studio-component-shelf.css'

export type BuiltInPart<T>={
 id:string;revision:number;title:readonly [string,string];description:readonly [string,string];payload:T
}
type Props<T>={
 language:'ru'|'kk';storageKey:string;scope:string;registry:ReturnType<typeof studioComponents<T>>;
 stock:readonly BuiltInPart<T>[];selection:T|null;compatibility:string;locked:boolean;destination:object;
 preview:(payload:T)=>ReactNode;facts:(payload:T)=>ReactNode;
 onInsert:(parts:readonly LibrarySelection<T>[])=>boolean;
 legacyRead?:()=>ComponentCatalog<T>;allowPaste?:boolean;titleLimit?:number;
 ports?:(payload:T)=>readonly ComponentPort[];
 mayRevise?:(before:T,next:T)=>boolean;mayRequire?:(part:T,other:T)=>boolean;
 placementReason?:(payload:T)=>string|null;
 noSelection?:string;insertLabel?:string;insertedMessage?:string;
}
type Issue='read'|'write'|'invalid'|'unsupported-ports'|'placement'|'unavailable'

function exactParts<T>(catalog:ComponentCatalog<T>,selected:StudioComponent<T>):LibrarySelection<T>[]|null{
 const available=new Map(catalog.entries.map(e=>[componentRef(e),e])),found=new Set<string>()
 const items:LibrarySelection<T>[]=[]
 function visit(entry:StudioComponent<T>){
  const ref=componentRef(entry)
  if(found.has(ref))return true
  found.add(ref)
  for(const key of entry.dependencies){
   const dependency=available.get(key)
   if(!dependency||!visit(dependency))return false
  }
  items.push({payload:entry.payload,title:entry.title,origin:{id:entry.id,revision:entry.revision}})
  return true
 }
 return visit(selected)?items:null
}

/** One bounded, transactional catalogue view; each host owns its actual
 * renderer, typed data format and the command that applies a selection. */
export function StudioComponentShelf<T>({language,storageKey,scope,registry,stock,selection,compatibility,locked,destination,preview,facts,onInsert,
 legacyRead,allowPaste=false,titleLimit=80,ports,mayRevise,mayRequire,placementReason,noSelection,insertLabel,insertedMessage}:Props<T>){
 const t=(ru:string,kk:string)=>language==='kk'?kk:ru,locale=language==='kk'?1:0
 const uid=useId(),busyRef=useRef(false)
 const [opened,setOpened]=useState(false),[catalog,setCatalog]=useState<ComponentCatalog<T>|null>(null)
 const [issue,setIssue]=useState<Issue|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState('')
 const [query,setQuery]=useState(''),[scopeFilter,setScopeFilter]=useState<'all'|'stock'|'local'>('all')
 const [chosen,setChosen]=useState(''),[title,setTitle]=useState(''),[description,setDescription]=useState('')
 const [basedOn,setBasedOn]=useState(''),[requires,setRequires]=useState(''),[paste,setPaste]=useState(''),[transfer,setTransfer]=useState(false)
 const catalogGeneration=useRef(0),activeTarget=useRef({destination,locked,onInsert})
 activeTarget.current={destination,locked,onInsert}
 const normal=(text:string)=>text.normalize('NFKC').toLocaleLowerCase(language).replaceAll('ё','е')
 const words=normal(query).trim().split(/\s+/u),matches=(text:string)=>words.every(part=>normal(text).includes(part))
 const entries=catalog?.entries??[]
 const installed=scopeFilter==='stock'?[]:entries.filter(e=>matches([e.title,e.description,componentRef(e)].join(' ')))
 const factory=scopeFilter==='local'?[]:stock.filter(e=>matches([...e.title,...e.description,e.id].join(' ')))
 const source=(e:StudioComponent<T>)=>({id:e.id,revision:e.revision})
 const state=(e:StudioComponent<T>)=>catalog?registry.state(e,catalog):'missing'
 const read=(raw:string|null)=>raw===null&&legacyRead?legacyRead():registry.read(raw)
 const allowedBase=(entry:StudioComponent<T>,planned:T)=>!mayRevise||mayRevise(entry.payload,planned)
 const allowedDependency=(part:T,dependency:StudioComponent<T>)=>!mayRequire||mayRequire(part,dependency.payload)
 const stateLabel=(value:ReturnType<typeof state>)=>value==='ready'?t('Доступна','Қолжетімді'):
  value==='disabled'?t('Отключена','Өшірілген'):t('Зависимость недоступна','Тәуелділік қолжетімсіз')
 const issueLabel=(value:Issue)=>value==='read'?
  t('Каталог не прочитан; его данные не изменены.','Каталог оқылмады, деректері өзгермеді.'):
  value==='write'?t('Не удалось записать каталог. Предыдущие версии сохранены.','Каталог жазылмады. Бұрынғы нұсқалар сақталды.'):
  value==='invalid'?t('Файл или версия не прошли проверку. Ничего не заменено.','Файл не нұсқа тексерістен өтпеді. Ештеңе ауыстырылмады.'):
  value==='unsupported-ports'?t('Этот инструмент не использует виртуальные порты. Файл не добавлен, работы и библиотека не изменены.',
   'Бұл құрал виртуалды порттарды қолданбайды. Файл қосылмады, жұмыстар мен кітапхана өзгерген жоқ.'):
  value==='placement'?t('Не удалось вставить сборку. Проверь совместимость, связи и свободное место.','Құрастырылым қосылмады. Үйлесімділікті, байланыстарды және бос орынды тексер.'):
   t('Эта версия или её точная зависимость сейчас недоступна.','Бұл нұсқа не оның нақты тәуелділігі қазір қолжетімсіз.')

 async function refresh(){
  const next=++catalogGeneration.current
  try{
   const fresh=read(await contestStorage.get(storageKey))
   if(next===catalogGeneration.current){setCatalog(fresh);setIssue(null)}
  }catch{
   if(next===catalogGeneration.current){setCatalog(null);setIssue('read')}
  }
 }
 useEffect(()=>{
  if(!opened)return
  void refresh()
  const revisit=()=>{if(!busyRef.current)void refresh()}
  window.addEventListener('focus',revisit)
  return ()=>{catalogGeneration.current++;window.removeEventListener('focus',revisit)}
 },[opened,storageKey])

 async function write(change:(current:ComponentCatalog<T>)=>ComponentCatalog<T>,message:string){
  if(locked||busyRef.current||!catalog)return false
  busyRef.current=true;setBusy(true);setIssue(null);setStatus('');catalogGeneration.current++
  let applied:ComponentCatalog<T>|undefined
  let invalid=false
  try{
   await contestStorage.update(storageKey,raw=>{
    const current=read(raw)
    try{applied=change(current)}
    catch(error){invalid=true;throw error}
    return registry.write(applied)
   },{durability:'strict'})
   if(applied)setCatalog(applied)
   setStatus(message)
   return true
  }catch{
   setIssue(invalid?'invalid':'write')
   return false
  }finally{busyRef.current=false;setBusy(false)}
 }

 async function insertSaved(reference:string){
  if(locked||busyRef.current)return
  busyRef.current=true;setBusy(true);setIssue(null);setStatus('')
  const destinationAtClick=activeTarget.current.destination
  try{
   const current=read(await contestStorage.get(storageKey))
   setCatalog(current)
   const target=activeTarget.current
   if(target.locked||target.destination!==destinationAtClick){setIssue('unavailable');return}
   const selected=current.entries.find(e=>componentRef(e)===reference)
   const parts=selected&&registry.state(selected,current)==='ready'?exactParts(current,selected):null
   if(!parts){setIssue('unavailable');return}
   if(!target.onInsert(parts)){setIssue('placement');return}
   setStatus(insertedMessage??t('Добавлена отдельная копия. Сохрани работу как обычно.','Бөлек көшірме қосылды. Жұмысты әдеттегідей сақта.'))
  }catch{setIssue('read')}
  finally{busyRef.current=false;setBusy(false)}
 }

 async function saveDefinition(){
  if(!selection||!title.trim())return
  let payload:T
  try{payload=structuredClone(selection)}
  catch{setIssue('invalid');return}
  const confirmed=await write(current=>{
   const parent=basedOn?current.entries.find(e=>componentRef(e)===basedOn):undefined
   if(basedOn&&(!parent||!allowedBase(parent,payload)))throw Error('old-definition')
   const dependency=requires?current.entries.find(e=>componentRef(e)===requires):null
   if(requires&&(!dependency||registry.state(dependency,current)!=='ready'||!allowedDependency(payload,dependency)))throw Error('dependency')
   const id=parent?.id??crypto.randomUUID()
   const edition=parent?Math.max(...current.entries.filter(e=>e.id===id).map(e=>e.revision))+1:1
   return registry.append(current,registry.define(id,edition,title.trim(),payload,{
    description:description.trim(),dependencies:requires?[requires]:[],...(ports?{ports:ports(payload)}:{}),
   }))
  },t('Версия сохранена в библиотеке.','Нұсқа кітапханада сақталды.'))
  if(confirmed){setTitle('');setDescription('');setBasedOn('');setRequires('')}
 }

 async function importText(raw:string){
  let incoming:StudioComponent<T>
  try{incoming=registry.importFile(raw)}catch{setIssue('invalid');return false}
  // A legacy inert field remains exportable. It must not be advertised as
  // a working port here or accepted for new definitions that cannot use it.
  if(!ports&&incoming.ports.length){setIssue('unsupported-ports');return false}
  const done=await write(current=>registry.append(current,incoming),t('Определение проверено. Доступность показана в библиотеке.','Анықтама тексерілді. Күйі кітапханада көрсетілген.'))
  if(done)setChosen(componentRef(incoming))
  return done
 }
 async function importDefinition(selected:File|undefined){
  if(!selected||locked||busyRef.current)return
  try{
   if(selected.size>1_048_576)throw Error('component-budget')
   const bytes=new Uint8Array(await selected.arrayBuffer())
   await importText(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  }catch{setIssue('invalid')}
 }
 function exportDefinition(entry:StudioComponent<T>){
  const url=URL.createObjectURL(new Blob([registry.exportFile(entry)],{type:'application/json'}))
  const link=document.createElement('a');link.href=url;link.download='bagyt-component-'+entry.id+'-v'+entry.revision+'.json'
  document.body.append(link);link.click();link.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 const field=(title:string,value:ReactNode)=><><dt>{title}</dt><dd>{value}</dd></>
 return <section className="studio-component-shelf" data-component-shelf={scope}>
  <button type="button" aria-expanded={opened} aria-controls={uid} data-component-shelf-open
   onClick={()=>setOpened(v=>!v)}>{t('Библиотека компонентов','Компоненттер кітапханасы')}</button>
  {opened&&<div id={uid} className="studio-component-shelf-body">
   <div className="studio-component-controls">
    <label>{t('Найти компонент','Компонент табу')}<input type="search" data-component-query value={query} maxLength={100} onChange={e=>setQuery(e.target.value)}/></label>
    <label>{t('Источник','Дереккөз')}<select data-component-source value={scopeFilter} onChange={e=>setScopeFilter(e.target.value as typeof scopeFilter)}>
     <option value="all">{t('Все','Барлығы')}</option><option value="stock">{t('Встроенные','Кіріктірілген')}</option>
     <option value="local">{t('Свои','Өзімнің')}</option>
    </select></label>
   </div>
   {issue&&<p role="alert" data-component-shelf-issue={issue}>{issueLabel(issue)}</p>}
   {status&&<p role="status">{status}</p>}
   {!catalog&&<button type="button" disabled={busy} onClick={()=>void refresh()}>{t('Проверить локальную библиотеку','Жергілікті кітапхананы тексеру')}</button>}
   <p role="status" data-component-result-count={factory.length+installed.length}>
    {factory.length+installed.length?t('Показано: ','Көрсетілді: ')+(factory.length+installed.length):t('Компоненты не найдены.','Компоненттер табылмады.')}</p>
   <ul>
    {factory.map(part=>{
     const ref='stock:'+part.id+'@'+part.revision,title=part.title[locale],reason=chosen===ref?placementReason?.(part.payload):null
     return <li key={ref} data-component-catalog-ref={ref}>
      <button type="button" aria-expanded={chosen===ref} aria-controls={chosen===ref?uid+'-'+ref:undefined}
       onClick={()=>setChosen(k=>k===ref?'':ref)}>{title} · v{part.revision}</button>
      {chosen===ref&&<div id={uid+'-'+ref}>{preview(part.payload)}<p>{part.description[locale]}</p><dl>
       {field(t('Источник','Дереккөз'),'BAĞYT')}
       {field(t('Лицензия','Лицензия'), 'LicenseRef-BAGYT-Local')}
       {field(t('Совместимость','Үйлесімділік'),compatibility)}
       {field(t('Состояние','Күйі'),t('Встроенная версия','Кіріктірілген нұсқа'))}
       {field(t('Зависимости','Тәуелділіктер'),t('Нет','Жоқ'))}
      </dl>{facts(part.payload)}
       <StudioPortPassport language={language} signals={ports?.(part.payload)}/>
       {!insertLabel&&<p>{t('Добавь копию и настрой её в инспекторе. Исходный компонент остаётся прежним.',
        'Көшірме қосып, оны инспекторда бапта. Бастапқы компонент өзгермейді.')}</p>}
       {reason&&<p data-component-placement-reason>{reason}</p>}
       <button disabled={locked||busy||!!reason} type="button" data-component-insert={ref} onClick={()=>{
        const applied=onInsert([{payload:part.payload,origin:sourceForStock(part),title}]);setIssue(applied?null:'placement')
        setStatus(applied?(insertedMessage??t('Добавлена отдельная копия. Сохрани работу как обычно.','Бөлек көшірме қосылды. Жұмысты әдеттегідей сақта.')):'')
       }}>{insertLabel??t('Добавить копию','Көшірме қосу')}</button>
      </div>}
     </li>
    })}
    {installed.map(entry=>{
     const ref=componentRef(entry),availability=state(entry),reason=chosen===ref?placementReason?.(entry.payload):null
     return <li key={ref} data-component-catalog-ref={ref} data-component-state={availability}>
      <button type="button" aria-expanded={chosen===ref} aria-controls={chosen===ref?uid+'-'+ref:undefined}
       onClick={()=>setChosen(k=>k===ref?'':ref)}>{entry.title} · v{entry.revision} · {stateLabel(availability)}</button>
      {chosen===ref&&<div id={uid+'-'+ref}>{preview(entry.payload)}<p>{entry.description}</p><dl>
       {field(t('Источник','Дереккөз'),t('Локальный авторский компонент','Жергілікті авторлық компонент'))}
       {field(t('Лицензия','Лицензия'),t('Не заявлена. Не публикуется.','Көрсетілмеген. Жарияланбайды.'))}
       {field(t('Совместимость','Үйлесімділік'),compatibility)}
       {field(t('Состояние','Күйі'),stateLabel(availability))}
       {field(t('Зависимости','Тәуелділіктер'),entry.dependencies.length?<ul>{entry.dependencies.map(dep=>{
        const required=entries.find(e=>componentRef(e)===dep)
        return <li key={dep} data-component-required={dep}>{required&&required.title+' · '}<code>{dep}</code> · {required?stateLabel(state(required)):t('Нет точной версии','Нақты нұсқасы жоқ')}</li>
       })}</ul>:t('Нет','Жоқ'))}
      </dl>{facts(entry.payload)}
      <StudioPortPassport language={language} signals={ports?entry.ports:[]}/>
      {!ports&&entry.ports.length>0&&<p data-component-legacy-ports>
       {t('Старое определение содержит неиспользуемые записи о портах. Точный файл доступен без исправлений.',
        'Ескі анықтамада қолданылмайтын порт жазбалары бар. Дәл файл түзетусіз қолжетімді.')}
      </p>}
      <p>{availability==='missing'?t('Восстанови точную версию. Новая редакция её не подменяет.','Нақты нұсқаны қалпына келтір. Жаңа нұсқа оны алмастырмайды.'):
       t('Добавление создаёт отдельную копию. Отключение версии не меняет сохранённый проект.',
        'Қосқан кезде бөлек көшірме жасалады. Нұсқаны өшіру сақталған жобаны өзгертпейді.')}</p>
      {reason&&<p data-component-placement-reason>{reason}</p>}
      <div className="studio-component-controls">
       <button type="button" data-component-insert={ref} disabled={locked||busy||availability!=='ready'||!!reason} onClick={()=>void insertSaved(ref)}>{insertLabel??t('Добавить копию','Көшірме қосу')}</button>
       <button type="button" data-component-enable={ref} disabled={locked||busy}
        onClick={()=>void write(current=>registry.enableRevision(current,ref,availability==='disabled'),
         t('Состояние точной версии изменено.','Нақты нұсқаның күйі өзгерді.'))}>
        {availability==='disabled'?t('Включить версию','Нұсқаны қосу'):t('Отключить версию','Нұсқаны өшіру')}</button>
       <button type="button" data-component-download={ref} onClick={()=>exportDefinition(entry)}>{t('Скачать определение','Анықтаманы жүктеу')}</button>
       {allowPaste&&<button type="button" data-component-paper={ref} onClick={()=>{setTransfer(true);setPaste(registry.exportFile(entry))}}>
        {t('Показать JSON','JSON көрсету')}</button>}
      </div>
      </div>}
     </li>
    })}
   </ul>
   <div className="studio-component-controls">
    <label>{t('Восстановить из файла JSON','JSON файлынан қалпына келтіру')}<input type="file" accept=".json,application/json"
     data-component-import disabled={locked||busy||!catalog} onChange={e=>{
      const selected=e.target.files?.[0];e.target.value='';void importDefinition(selected)
     }}/></label>
   </div>
   {allowPaste&&<details className="sl-transfer" open={transfer} onToggle={e=>setTransfer(e.currentTarget.open)}>
    <summary>{t('Перенос компонента текстом JSON','Компонентті JSON мәтінімен тасымалдау')}</summary>
    <label>{t('Текст определения','Анықтама мәтіні')}<textarea data-component-paste maxLength={160_000} value={paste}
     onChange={e=>setPaste(e.currentTarget.value)}/></label>
    <button type="button" data-component-import-paste disabled={locked||busy||!catalog||!paste.trim()}
     onClick={()=>void importText(paste).then(loaded=>{if(loaded)setPaste('')})}>
     {t('Проверить и добавить','Тексеріп қосу')}</button>
   </details>}
   <fieldset disabled={locked||busy||!catalog||!selection}>
    <legend>{t('Сохранить выбранный компонент','Таңдалған компонентті сақтау')}</legend>
    <label>{t('Название','Атауы')}<input data-component-title maxLength={titleLimit} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>{t('Назначение','Мақсаты')}<input maxLength={350} value={description} onChange={e=>setDescription(e.target.value)}/></label>
    <label>{t('Редакция','Нұсқа')}<select value={basedOn} data-component-base onChange={e=>setBasedOn(e.target.value)}>
     <option value="">{t('Новый компонент','Жаңа компонент')}</option>
     {entries.filter(e=>selection!==null&&allowedBase(e,selection)).map(e=><option key={componentRef(e)} value={componentRef(e)}>{e.title} · v{e.revision}</option>)}
    </select></label>
    <label>{t('Добавлять вместе с точной версией','Нақты нұсқамен бірге қосу')}<select value={requires} data-component-requires onChange={e=>setRequires(e.target.value)}>
     <option value="">{t('Без зависимости','Тәуелділіксіз')}</option>
     {entries.filter(e=>selection!==null&&state(e)==='ready'&&allowedDependency(selection,e)).map(e=><option key={componentRef(e)} value={componentRef(e)}>{e.title} · v{e.revision}</option>)}
    </select></label>
    <button type="button" disabled={!title.trim()} data-component-publish-local onClick={()=>void saveDefinition()}>
     {t('Сохранить в библиотеке','Кітапханада сақтау')}</button>
   </fieldset>
   {!selection&&<p>{noSelection??t('Выбери в работе деталь, чтобы сохранить её копию.','Көшірмені сақтау үшін жұмыста бір бөлшекті таңда.')}</p>}
  </div>}
 </section>
}

function sourceForStock(entry:BuiltInPart<unknown>):LibraryOrigin{
 return {id:'stock:'+entry.id,revision:entry.revision}
}
