import type {GuideTool} from './guide-capabilities'
import type {ObservationSheet} from './studio-observation'
import type {GuideLocale} from './guide-core'

// Only counts and one allow-listed measurement cross the local UI boundary.
// No object graph, identifier, note, row content, code or user-defined unit.
type Reading={name:'projection'|'B.fraction'|'ratio'|'signal'|'contacts'|'test.n'|'bands';value:number;unit:''|'cm'|'grid'|'%'|'×'|'/100'}
type Records={count:number;selected:boolean;reading?:Reading}
export type ResearchFocus={
 tool:GuideTool
 records?:Records|undefined
 csvRow?:number|undefined
 programError?:boolean
 invalidField?:boolean
}
export function guideRecords(count:number,sheet?:ObservationSheet,selected=false):Records|undefined{
 if(!Number.isSafeInteger(count)||count<0)return
 const result:Records={count,selected}
 if(!count||sheet?.schema!==1||sheet.attachment.format!=='measurement-table-v1')return result
 const rows=sheet.attachment.results
 const take=(name:Reading['name'],unit:Reading['unit'],rawUnit:string=unit)=>{
  const row=rows.find(([key])=>key===name)
  if(row?.[2]===rawUnit&&typeof row[1]==='number'&&Number.isFinite(row[1]))result.reading={name,value:row[1],unit}
 }
 switch(sheet.module){
  case 'motion-lab': take('projection','cm');take('projection','grid');break
  case 'astro-research':
   if(sheet.model==='moon-fraction-v1')take('B.fraction','%')
   if(sheet.model==='relative-photometry-v1')take('ratio','×')
   if(sheet.model==='optical-station-v1')take('signal','/100')
   if(sheet.model==='classroom-spectrum-v1'){
    const n=rows.filter(([key,raw,unit])=>/^\d+\.error$/.test(key)&&typeof raw==='number'&&Number.isFinite(raw)&&unit==='a.u.').length
    if(n&&2*n===rows.length)result.reading={name:'bands',value:n,unit:''}
   }
   break
  case 'spatial':take('contacts','','count');break
  case 'int-research':take('test.n','','count')
 }
 return result
}
const labels={
 projection:['проекция','проекция'], 'B.fraction':['доля света B','B жарық үлесі'],
 ratio:['отношение потоков','ағындар қатынасы'],signal:['сигнал','сигнал'],
 bands:['измерений спектра','спектр өлшемдері'],contacts:['контактов на последнем шаге','соңғы қадамдағы жанасулар'],
 'test.n':['точек в тестовой части','тексеру бөлігіндегі нүктелер'],
} as const
export function guideRecordText(records:Records,locale:GuideLocale){
 const {count,selected,reading}=records,ru=locale==='ru'
 if(!count)return ru?'Здесь пока нет записей.':'Мұнда әзірге жазба жоқ.'
 const total=(ru?'Записей: ':'Жазба саны: ')+count+'. '
 const when=selected?(ru?'Выбранная запись':'Таңдалған жазба'):(ru?'Последняя запись':'Соңғы жазба')
 if(!reading)return total+(ru?'Число для сравнения не передано.':'Салыстыратын сан берілмеген.')
 const n=new Intl.NumberFormat(ru?'ru-KZ':'kk-KZ',{maximumSignificantDigits:8}).format(reading.value)
 const unit=reading.unit==='grid'?(ru?' клет':' тор'):reading.unit==='cm'?' см':reading.unit
 return total+when+': '+labels[reading.name][ru?0:1]+' '+n+unit+'.'
}
