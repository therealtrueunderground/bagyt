import {guideRecords} from './guide-observations'
import {decodeProject} from '@bagyt/project-domain'
import {useEffect,useRef,useState} from 'react'
import type {StudioToolProps} from './research-workspace-contract'
import {StudioChrome} from './studio-chrome'
import {StudioRecovery} from './studio-recovery'
import {ProjectTransfer} from './project-transfer'
import {useStudioDocument} from './studio-document'
import {KnowledgeActivity} from './knowledge-activity-view'
import {copyPreviousNotebook,isKnowledgeNotebook,notebookActivities,readPreviousNotebook,type KnowledgeNotebook} from './knowledge-notebook'
import {knowledgeNeighbors} from './knowledge-network'
import {StudioContextStudy} from './studio-context-study'
import type {NotebookStudyContext} from './studio-notebook-study'
import './knowledge-path.css'

export default function KnowledgeNotebookWorkspace(props:StudioToolProps<KnowledgeNotebook>){
 const lang=props.language,t=(ru:string,kk:string)=>lang==='ru'?ru:kk
 const work=useStudioDocument(props.initial,isKnowledgeNotebook,{persist:props.save,dirty:props.setDirty,recovery:{slot:props.slot,tool:'knowledge-notebook'}})
 const [transfer,setTransfer]=useState<string|null>(null)
 const [notice,setNotice]=useState('')
 const [previous]=useState(()=>Object.fromEntries(notebookActivities.map(id=>[id,readPreviousNotebook(id,{getItem:key=>localStorage.getItem(key)})])) as
  Record<KnowledgeNotebook['active'],ReturnType<typeof readPreviousNotebook>>)
 const [entry,setEntry]=useState(()=>notebookActivities.find(key=>key===props.entryTab))
 const fileActions=useRef<HTMLDetailsElement>(null),careerTrigger=useRef<HTMLButtonElement>(null)
 // Opened from a topic: start at the exercise itself, after the page has moved focus to its main area.
 const fromTopic=useRef(entry!==undefined)
 useEffect(()=>{
  if(!fromTopic.current)return
  const task=requestAnimationFrame(()=>document.getElementById('kp-title')?.focus())
  return ()=>cancelAnimationFrame(task)
 },[])
 const [careerStudy,setCareerStudy]=useState<NotebookStudyContext>()
 const {value,dirty}=work.state,id=entry??value.active,page=value.pages[id],old=previous[id]
 const [invalidInput,setInvalidInput]=useState<{exercise:KnowledgeNotebook['active'];fields:string[]}|null>(null)
 const invalidFields=invalidInput?.exercise===id?invalidInput.fields:[]
 const invalid=invalidFields.length>0
 useEffect(()=>{props.onContext?.({localSlot:props.slot,research:{tool:id,records:guideRecords(page.snapshots.length),invalidField:invalid}})},
  [props.onContext,props.slot,id,page.snapshots.length,invalid])
 function onValidity(field:string,valid:boolean){
  setInvalidInput(previous=>{
   const names=previous?.exercise===id?previous.fields:[]
   const fields=valid?names.filter(key=>key!==field):names.includes(field)?names:[...names,field]
   return fields.length?{exercise:id,fields}:null
  })
 }
 const occupation=knowledgeNeighbors(id).find(node=>node.kind==='profession')
 const current=()=>({...work.value(),active:id})
 const labels={'source-trace':t('Свидетельства','Дереккөздер'),'fair-route':t('Доступный маршрут','Қолжетімді бағыт'),'poster-lab':t('Контраст плаката','Плакат контрасты')}
 const change=(patch:typeof page,intent?:string)=>{
  const updated=work.write({...current(),pages:{...work.value().pages,[id]:patch}},intent)
  if(updated)setEntry(undefined)
  return updated
 }
 const commit=()=>{
  if(invalid)return
  setNotice('')
  if(!work.save(current(),()=>{setEntry(undefined);setNotice(work.current().dirty?t('Сохранена предыдущая версия.','Алдыңғы нұсқа сақталды.'):t('Проект сохранён.','Жоба сақталды.'))}))
   setNotice(t('Не удалось сохранить. Правки остаются в тетради.','Сақтау мүмкін болмады. Өзгерістер дәптерде қалды.'))
 }
 const download=(copy:KnowledgeNotebook)=>{
  const raw=props.onExport(copy)
  if(raw)setTransfer(raw);else setNotice(t('Не удалось подготовить копию.','Көшірме дайындалмады.'))
 }
 const migration=copyPreviousNotebook(id,page,old)
 const hasOld=!!old.draft||old.snapshots.length>0
 const status=invalid?t('Исправь неверное условие перед сохранением.','Сақтамас бұрын жарамсыз шартты түзет.'):notice||(props.saveBusy?t('Сохранение…','Сақталып жатыр…'):dirty?t('Не сохранено','Сақталмаған'):props.saveStatus)
 const undo=work.state.old.length&&!work.pending?()=>work.undo():undefined
 const redo=work.state.next.length&&!work.pending?()=>work.undo(true):undefined
 const file=(action:()=>void)=>()=>{if(fileActions.current)fileActions.current.open=false;action()}
 return <div data-knowledge-workspace>
  {props.chrome&&<StudioChrome {...props.chrome} title={props.title} status={status} actions={{...props.chrome.actions,new:props.newProject,open:props.openProjects,
   save:!invalid&&!work.pending&&!props.saveBusy?commit:undefined,export:()=>download(current()),import:props.onImport,undo,redo}}/>}
  <section className="knowledge-page kp-workspace" aria-labelledby="kp-project-title">
   <header className="kp-workspace-header">
    <div><button type="button" data-knowledge-return onClick={props.openLegacy}><span aria-hidden="true">←</span> {t('Атлас знаний','Білім атласы')}</button>
     <h1 id="kp-project-title">{props.title}</h1></div>
    <div className="kp-document-actions">
     <div className="kp-document-buttons">
      <button type="button" data-knowledge-save aria-label={t('Сохранить проект','Жобаны сақтау')} disabled={invalid||props.saveBusy||work.pending} onClick={commit}>{t('Сохранить','Сақтау')}</button>
      <details data-knowledge-actions ref={fileActions}>
       <summary>{t('Файл тетради','Дәптер файлы')}</summary>
       <div className="kp-file-actions">
        <button type="button" data-knowledge-projects onClick={file(props.openProjects)}>{t('Мои работы','Менің жұмыстарым')}</button>
        <button type="button" data-knowledge-export onClick={file(()=>download(current()))}>{t('Экспорт проекта','Жобаны экспорттау')}</button>
        <button type="button" data-knowledge-import onClick={file(props.onImport)}>{t('Импорт проекта','Жобаны импорттау')}</button>
        {undo&&<button type="button" onClick={file(undo)}>{t('Отменить правку','Өзгерісті болдырмау')}</button>}
        {redo&&<button type="button" onClick={file(redo)}>{t('Повторить правку','Өзгерісті қайталау')}</button>}
       </div>
      </details>
     </div>
     <p role="status" data-knowledge-save-status>{status}</p>
    </div>
   </header>
   <StudioRecovery language={lang} source={work.recovery} copy={download}/>
   <nav className="kp-notebook-tabs" aria-label={t('Упражнения тетради','Дәптер жаттығулары')}>
    {notebookActivities.map(key=><button type="button" key={key} data-knowledge-exercise={key} aria-pressed={key===id}
     disabled={work.pending} onClick={()=>{work.write({...work.value(),active:key});setEntry(undefined);setInvalidInput(null);setNotice('')}}>{labels[key]}</button>)}
   </nav>
   {(old.damaged||hasOld)&&<aside className="kp-migration">
    {old.damaged&&<p data-practice-storage-error role="status">{t('Часть старой тетради не читается. Исходные записи оставлены без изменений.','Ескі дәптердің бір бөлігі оқылмайды. Бастапқы жазбалар өзгеріссіз қалды.')}</p>}
    {migration&&<button type="button" data-knowledge-migrate disabled={work.pending} onClick={()=>{if(change(migration))setNotice(t('Прежняя тетрадь скопирована. Сохрани проект.','Бұрынғы дәптер көшірілді. Жобаны сақта.'))}}>{t('Скопировать прежнюю тетрадь в проект','Бұрынғы дәптерді жобаға көшіру')}</button>}
    {hasOld&&!migration&&!page.copiedLegacy&&<p>{t('Копирование заменило бы правки или переполнило журнал. Открой новый проект для прежней тетради.','Көшіру өзгерістерді алмастырар еді немесе журналды толтырар еді. Бұрынғы дәптер үшін жаңа жоба аш.')}</p>}
    {page.copiedLegacy&&<p>{t('Старые записи сохранены на месте.','Бұрынғы жазбалар өз орнында сақталды.')}</p>}
   </aside>}
   <div inert={work.pending} onBlur={work.finishGroup}><KnowledgeActivity key={id} id={id} lang={lang} page={page} changePage={change} invalidFields={invalidFields} onValidity={onValidity} clearInvalid={()=>setInvalidInput(null)}/></div>
   {occupation&&<aside className="kp-next-work"><h2>{t('Кто так работает','Бұл әдісті кім қолданады')}</h2>
    <a data-knowledge-career={occupation.id} href={'#knowledge/'+occupation.id}>{occupation.title[lang]}</a>
    <p>{occupation.summary[lang]}</p>
    <button type="button" ref={careerTrigger} data-knowledge-explain aria-haspopup="dialog"
     onClick={()=>setCareerStudy({kind:'notebook',name:props.title,draft:structuredClone(page.draft)})}>
     {t('Разобрать условия и примерить профессию','Шарттарды талдап, мамандықты байқап көру')}
    </button></aside>}
  </section>
  {careerStudy&&<StudioContextStudy language={lang} context={careerStudy} paused={false} onClose={()=>{
   setCareerStudy(undefined);requestAnimationFrame(()=>careerTrigger.current?.focus())
  }}/> }
  {transfer&&<ProjectTransfer decode={decodeProject} fileName="bagyt-knowledge-notebook.json" document={transfer} lang={lang} close={()=>setTransfer(null)} onImport={props.onImport}/>}
 </div>
}
