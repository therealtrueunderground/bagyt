import {useState} from 'react'
import {engineeringProperties} from './studio-properties'
import {canAuthorMounts,isMechanicalMounts,maximumAuthoredMounts,mountAxes,mountFaces,mountProfiles,mountRoles,
 type AuthoredMount,type MechanicalMounts} from './mechanical-port-definition'
import type {SpatialNode} from './spatial-envelope'

type Draft=Omit<AuthoredMount,'u'|'v'>&{u:string;v:string}
type Props={language:'ru'|'kk';node:SpatialNode;editable:boolean;onChange:(ports:MechanicalMounts)=>boolean}
const axis=['X','Y','Z'] as const
const blank=():Draft=>({id:'mount-'+crypto.randomUUID(),name:'',face:'+Y',profile:'support',role:'pin',u:'0',v:'0'})
const showPercent=(fraction:number)=>String(Number((fraction*100).toFixed(10)))
const percent=(s:string)=>/^-?(?:[0-9]{1,2}(?:[.,][0-9]{1,10})?|[.,][0-9]{1,10})$/.test(s.trim())?Number(s.trim().replace(',','.'))/100:NaN
export function SpatialPortAuthor({language,node,editable,onChange}:Props){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const ports=node.mechanical?.ports??[]
 const [draft,setDraft]=useState<Draft>(),[error,setError]=useState(false)
 const [remove,setRemove]=useState<string>()
 if(!canAuthorMounts(node.kind))return null
 const [min,max]=[engineeringProperties.mountOffset.min*100,engineeringProperties.mountOffset.max*100]
 const patch=(change:Partial<Draft>)=>{if(draft)setDraft({...draft,...change});setError(false)}
 const tangent=draft&&mountAxes(draft.face).tangent
 const apply=(next:readonly AuthoredMount[])=>{
  const value={version:1,ports:next} as const
  if(!isMechanicalMounts(value)||!onChange(value)){setError(true);return false}
  setDraft(undefined);setRemove(undefined);setError(false);return true
 }
 return <details className="sp-block sp-mates" data-sp-port-author>
  <summary>{t('Свои точки крепления','Өз бекіту нүктелерің')}{ports.length?` · ${ports.length}`:''}</summary>
  <p>{t('Порт задаётся на номинальной грани. Смещение — доля размера детали от центра; изменение порта не меняет уже сохранённые версии компонента.',
   'Порт номинал қырда белгіленеді. Ығысу — центрден бөлшек өлшемінің үлесі; портты өзгерту компоненттің сақталған нұсқаларына әсер етпейді.')}</p>
  {ports.length>0&&<ul className="sp-port-list">{ports.map(port=><li key={port.id}>
   <button type="button" data-sp-port-edit={port.id} disabled={!editable} onClick={()=>{
    setDraft({...port,u:showPercent(port.u),v:showPercent(port.v)});setRemove(undefined);setError(false)
   }}>{port.name} · {port.face}</button>
  </li>)}</ul>}
  {!draft&&<button type="button" data-sp-port-new disabled={!editable||ports.length>=maximumAuthoredMounts}
   onClick={()=>{setDraft(blank());setError(false)}}>{t('Добавить точку','Нүкте қосу')}</button>}
  {draft&&tangent&&<form noValidate onSubmit={event=>{
   event.preventDefault()
   const current=ports.find(port=>port.id===draft.id)
   // Editing another property must not round a precise imported coordinate.
   const value=(key:'u'|'v')=>current&&draft[key]===showPercent(current[key])?current[key]:percent(draft[key])
   const entry:AuthoredMount={...draft,name:draft.name.trim(),u:value('u'),v:value('v')}
   const next=ports.some(p=>p.id===entry.id)?ports.map(p=>p.id===entry.id?entry:p):[...ports,entry]
   apply(next)
  }}><fieldset disabled={!editable}>
   <legend>{t('Параметры точки','Нүкте параметрлері')}</legend>
   <label>{t('Название','Атауы')} <input data-sp-port-name maxLength={42} value={draft.name} onChange={e=>patch({name:e.target.value})}/></label>
   <label>{t('Грань детали','Бөлшек қыры')} <select data-sp-port-face value={draft.face} onChange={e=>{
    const face=mountFaces.find(f=>f===e.currentTarget.value);if(face)patch({face})
   }}>{mountFaces.map(f=><option key={f}>{f}</option>)}</select></label>
   <label>{t('Профиль','Профиль')} <select data-sp-port-profile value={draft.profile} onChange={e=>{
    const profile=mountProfiles.find(p=>p===e.currentTarget.value);if(profile)patch({profile})
   }}><option value="support">{t('Опора','Тірек')}</option><option value="edge">{t('Торец','Бүйір')}</option></select></label>
   <label>{t('Тип крепления','Бекітпе түрі')} <select data-sp-port-role value={draft.role} onChange={e=>{
    const role=mountRoles.find(r=>r===e.currentTarget.value);if(role)patch({role})
   }}><option value="pin">{t('Штифт','Сұққыш')}</option><option value="seat">{t('Гнездо','Ұя')}</option></select></label>
   {(['u','v'] as const).map((key,i)=><label key={key}>
    {t('От центра по','Центрден')} {axis[tangent[i]!]} · % ({min} … {max})
    <input type="text" inputMode="decimal" maxLength={15} data-sp-port-offset={key} value={draft[key]} onChange={e=>patch({[key]:e.target.value})}/>
   </label>)}
   <div className="sp-port-actions">
    <button type="submit" data-sp-port-confirm>{t('Применить точку','Нүктені қолдану')}</button>
    <button type="button" onClick={()=>{setDraft(undefined);setRemove(undefined);setError(false)}}>{t('Отмена','Бас тарту')}</button>
    {ports.some(p=>p.id===draft.id)&&remove!==draft.id&&<button type="button" data-sp-port-remove onClick={()=>setRemove(draft.id)}>{t('Удалить…','Жою…')}</button>}
    {remove===draft.id&&<button type="button" data-sp-port-delete onClick={()=>apply(ports.filter(p=>p.id!==remove))}>{t('Удалить точку','Нүктені жою')}</button>}
   </div>
  </fieldset></form>}
  {error&&<p role="alert" data-sp-port-invalid>{t('Точка не изменена. Проверь уникальное название и смещения от −50 до 50%.',
   'Нүкте өзгерген жоқ. Бірегей атауды және −50–50% аралығындағы ығысуды тексер.')}</p>}
 </details>
}
