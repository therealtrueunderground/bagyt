import {useId,useState} from 'react'
import type {StudioDraftPrompt} from './studio-document'
import './local-draft.css'

export function StudioRecovery<T>({language,source,copy,historyAttrs}:{
 language:'ru'|'kk';source:StudioDraftPrompt<T>;copy:(value:T)=>void
 historyAttrs?:readonly [`data-${string}`,`data-${string}`]
}){
 const [id,setId]=useState(''),title=useId()
 const candidate=source.entries.find(entry=>entry.key===id)??source.entries[0]
 if(!candidate&&!source.failed&&!source.issue)return null
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const direct=!!candidate&&source.matches(candidate)
 return <aside className="studio-recovery local-draft" data-studio-recovery aria-labelledby={title}>
  <h2 id={title}>{t('Восстановление работы','Жұмысты қалпына келтіру')}</h2>
  {candidate&&<>
   <strong>{t('Есть несохранённые правки на этом устройстве.','Осы құрылғыда сақталмаған өзгерістер бар.')}</strong>
   <p>{direct?t('Верни правки в редактор или открой сохранённую версию без них. Старая версия изменится только после сохранения.','Өзгерістерді редакторға қайтар немесе сақталған нұсқаны оларсыз аш. Ескі нұсқа тек сақтағаннан кейін өзгереді.'):
    t('После черновика сохранена другая версия. Не заменяй её. Получи черновик как отдельный файл для сравнения.','Нобайдан кейін басқа нұсқа сақталды. Оны ауыстырма. Салыстыру үшін нобайды бөлек файл ретінде ал.')}</p>
   {source.entries.length>1&&<label>{t('Версия черновика','Нобай нұсқасы')}<select aria-label={t('Версия черновика','Нобай нұсқасы')} value={candidate.key} onChange={e=>setId(e.currentTarget.value)}>
    {source.entries.map((entry,i)=><option key={entry.key} value={entry.key}>{i+1} · {new Date(entry.at).toLocaleString(language==='ru'?'ru-KZ':'kk-KZ')}</option>)}
   </select></label>}
   <div className="local-draft-actions">
    <button type="button" className="btn solid" {...(historyAttrs?{[historyAttrs[0]]:''}:{})} data-studio-recover-edit={direct?'restore':'copy'} onClick={()=>{
     const value=source.resolve(candidate,direct?'restore':'copy')
     if(value!==undefined&&!direct)copy(value)
    }}>{direct?t('Восстановить правки','Өзгерістерді қалпына келтіру'):t('Скачать отдельную копию','Бөлек көшірмені жүктеу')}</button>
    <button type="button" className="btn secondary" {...(historyAttrs?{[historyAttrs[1]]:''}:{})} data-studio-recover-discard
     onClick={()=>source.resolve(candidate,'discard')}>{t('Отбросить этот черновик','Осы нобайды алып тастау')}</button>
   </div>
  </>}
  {source.failed&&<p role="alert">{t('Черновик не обновился. Сохрани работу или экспортируй копию перед закрытием.','Нобай жаңартылмады. Жабар алдында жұмысты сақта немесе көшірмені экспортта.')}</p>}
  {source.issue&&<p role="alert">{t('Часть локальных черновиков недоступна. Эти данные оставлены без изменений.','Кей жергілікті нобайлар қолжетімсіз. Бұл деректер өзгертілмеді.')}</p>}
 </aside>
}
