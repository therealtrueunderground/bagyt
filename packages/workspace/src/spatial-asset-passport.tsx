import {useState} from 'react'
import {checkSourceAddress,isAssetCredit,studioRights,unknownAssetCredit,type AssetCredit,type SpatialAssetRecord} from './spatial-asset-record'
import type {SpatialNode} from './spatial-envelope'

type Lang='ru'|'kk'
type Subject='mesh'|'material'
const copy={
 ru:{mesh:'Модель',material:'Материал',own:'Своё, по заявлению автора',permission:'Разрешение заявлено автором',unverified:'Права не подтверждены',
  missing:'Источник не указан.',invalid:'Ссылка на источник повреждена или имеет неподдерживаемый формат. Она не открывается.',
  unchecked:'Источник не проверялся автоматически.',source:'Открыть указанный источник',
  file:'Локальный оригинал',noFile:'Сведения об исходном файле не сохранились.', snapshot:'Предпросмотр и работа используют сохранённую в проекте геометрию. Исходный файл не запрашивается.',
  author:'Автор или правообладатель',unknown:'не указан',rights:'Права',color:'Цвет',roughness:'Шероховатость',metalness:'Металличность',
  panel:'Происхождение и права',editing:'Изменить сведения',apply:'Применить сведения',cancel:'Отмена',
  input:'Публичная ссылка HTTPS без параметров (необязательно)',bad:'Сведения не изменены. Проверь имя и публичную HTTPS-ссылку без параметров; либо оставь ссылку пустой.',
  local:'Это локальные сведения, а не разрешение на публикацию.'},
 kk:{mesh:'Үлгі',material:'Материал',own:'Автордың айтуынша, өзінікі',permission:'Автор рұқсат барын көрсетті',unverified:'Құқықтар расталмаған',
  missing:'Дереккөз көрсетілмеген.',invalid:'Дереккөз сілтемесі бүлінген немесе пішімі жарамсыз. Сілтеме ашылмайды.',
  unchecked:'Дереккөз автоматты түрде тексерілмеді.',source:'Көрсетілген дереккөзді ашу',
  file:'Жергілікті түпнұсқа',noFile:'Бастапқы файл туралы дерек сақталмаған.', snapshot:'Алдын ала көрініс пен жұмыс жобада сақталған геометрияны пайдаланады. Бастапқы файл сұралмайды.',
  author:'Автор немесе құқық иесі',unknown:'көрсетілмеген',rights:'Құқықтар',color:'Түс',roughness:'Кедір-бұдырлық',metalness:'Металдық',
  panel:'Шығу тегі мен құқықтар',editing:'Деректерді өзгерту',apply:'Деректерді қолдану',cancel:'Бас тарту',
  input:'Параметрсіз ашық HTTPS сілтемесі (міндетті емес)',bad:'Деректер өзгерген жоқ. Атауды және параметрсіз ашық HTTPS сілтемесін тексер немесе сілтемені бос қалдыр.',
  local:'Бұл жариялауға рұқсат емес, жергілікті деректер ғана.'},
} as const
export function SpatialAssetFacts({language,node,subject}:{language:Lang;node:SpatialNode;subject:Subject}){
 const t=copy[language],meta=node.asset?.[subject]??unknownAssetCredit,source=checkSourceAddress(meta.source)
 const file=node.asset?.file,nf=new Intl.NumberFormat(language,{maximumFractionDigits:8})
 return <section data-sp-asset-facts={subject} aria-label={t[subject]}>
  <h4>{t[subject]} · {node.name}</h4>
  {subject==='mesh'&&(file?<p data-sp-mesh-file>{t.file}: {file.name} · {file.format.toUpperCase()} · {nf.format(file.bytes)} B</p>:<p data-sp-mesh-file>{t.noFile}</p>)}
  {file?.sha256&&subject==='mesh'&&<p className="sp-asset-digest">SHA-256 <code data-sp-file-digest>{file.sha256}</code></p>}
  {subject==='material'&&<p data-sp-material-values>{t.color}: {node.color} · {t.roughness}: {nf.format(node.roughness)} · {t.metalness}: {nf.format(node.metalness)}</p>}
  <p data-sp-asset-rights={meta.rights}>{t.rights}: {t[meta.rights]} · {t.author}: {meta.author||t.unknown}</p>
  <p data-sp-asset-source={source.status}>{t[source.status]} {source.status==='unchecked'&&<a href={source.href} rel="noopener noreferrer" target="_blank">{t.source}</a>}</p>
  {subject==='mesh'&&<p>{t.snapshot}</p>}
 </section>
}
export function SpatialAssetPanel({language,node,editable,onApply}:{language:Lang;node:SpatialNode;editable:boolean;onApply:(value:SpatialAssetRecord)=>boolean}){
 const t=copy[language],subjects:Subject[]=node.kind==='mesh'?['mesh','material']:['material']
 const [draft,setDraft]=useState<{subject:Subject;credit:AssetCredit}>(),[error,setError]=useState(false)
 const edit=(patch:Partial<AssetCredit>)=>{if(draft)setDraft({...draft,credit:{...draft.credit,...patch}});setError(false)}
 if(node.kind==='group')return null
 return <details className="sp-block sp-mates" data-sp-asset-panel>
  <summary>{t.panel}</summary>
  {subjects.map(subject=><div key={subject}>
   <SpatialAssetFacts node={node} language={language} subject={subject}/>
   <button type="button" data-sp-asset-edit={subject} disabled={!editable} onClick={()=>{
    setDraft({subject,credit:node.asset?.[subject]??unknownAssetCredit});setError(false)
   }}>{t.editing} · {t[subject]}</button>
  </div>)}
  {draft&&<form noValidate data-sp-asset-edit-form={draft.subject} onSubmit={e=>{
   e.preventDefault()
   const previousSource=node.asset?.[draft.subject]?.source
   const credit={...draft.credit,author:draft.credit.author.trim(),
    source:draft.credit.source===previousSource?draft.credit.source:draft.credit.source.trim()}
   // A previously saved, unusable citation is preserved when only another
   // field changes; it is never silently rewritten or turned into a link.
   if(!isAssetCredit(credit)||(credit.source!==previousSource&&checkSourceAddress(credit.source).status==='invalid')||
      !onApply({...node.asset,version:1,[draft.subject]:credit})){setError(true);return}
   setDraft(undefined);setError(false)
  }}><fieldset disabled={!editable}>
    <legend>{t[draft.subject]}</legend>
    <label>{t.rights}<select data-sp-asset-rights-input value={draft.credit.rights} onChange={e=>{
     const rights=studioRights.find(x=>x===e.currentTarget.value);if(rights)edit({rights})
    }}>{studioRights.map(x=><option value={x} key={x}>{t[x]}</option>)}</select></label>
    <label>{t.author}<input data-sp-asset-author value={draft.credit.author} maxLength={100} onChange={e=>edit({author:e.target.value})}/></label>
    <label>{t.input}<input data-sp-asset-source-input value={draft.credit.source} maxLength={320} inputMode="url" onChange={e=>edit({source:e.target.value})}/></label>
    <div className="sp-port-actions"><button type="submit" data-sp-asset-apply>{t.apply}</button>
     <button type="button" onClick={()=>{setDraft(undefined);setError(false)}}>{t.cancel}</button></div>
   </fieldset></form>}
  {error&&<p role="alert" data-sp-asset-invalid>{t.bad}</p>}
  <p>{t.local}</p>
 </details>
}
