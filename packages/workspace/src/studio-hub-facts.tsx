import {useRef,useState} from 'react'
import {registeredModules,type StudioKind} from './workspace-modules'
import {discoverStudioManifest,studioManifestLimit,type ManifestIssue,type ModuleManifest,type ModulePlatform} from './research-workspace-contract'
import {unitName} from './studio-properties'
type Lang='ru'|'kk'
const capabilities={
 'canvas-2d':['Двумерная модель','Екі өлшемді модель'],
 'scene-3d':['Трёхмерная сцена','Үш өлшемді көрініс'],
 physics:['Физическая симуляция','Физикалық симуляция'],
 'virtual-logic':['Виртуальная логика','Виртуалды логика'],
 measurement:['Измерения','Өлшеулер'],comparison:['Сравнение','Салыстыру'],
 journal:['Журнал','Журнал'],data:['Данные','Деректер'],
} as const
const permissions={
 'local-project':['Своя локальная работа','Жергілікті жеке жұмыс'],
 canvas:['Рендеринг модели','Модельді бейнелеу'],
 'local-files':['Явно выбранный файл','Арнайы таңдалған файл'],
} as const
const platforms={desktop:['Компьютер','Компьютер'],web:['Веб','Веб'],mobile:['Мобильный клиент','Мобильді клиент']} as const
function Facts({m,language,platform}:{m:ModuleManifest;language:Lang;platform:ModulePlatform}){
 const ru=language==='ru',l=ru?0:1,t=(a:string,b:string)=>ru?a:b
 const format=new Intl.NumberFormat(language,{maximumFractionDigits:8})
 const builtin=m.verification==='bundled',included=m.platforms.includes(platform)
 return <>
  <dl>
   <dt>{t('Модуль','Модуль')}</dt><dd>{m.title[language]} · {m.id} · v{m.version}</dd>
   <dt>{t('Ядро / формат работы','Өзек / жұмыс пішімі')}</dt><dd data-hub-document-formats>v{m.kernel} / {m.formats.map(v=>'v'+v).join(', ')}</dd>
   <dt>{t('Дополнительные модули','Қосымша модульдер')}</dt><dd data-hub-required>
    {m.dependencies.length?m.dependencies.map(d=>(registeredModules.get(d.id)?.manifest.title[language]??d.id)+' · '+d.id+'@'+d.version).join('; '):
     t('Не требуются для базового проекта','Негізгі жобаға қажет емес')}</dd>
   <dt>{t('Возможности','Мүмкіндіктер')}</dt><dd>{m.capabilities.map(id=>capabilities[id][l]).join(', ')}</dd>
   <dt>{t('Заявленный доступ','Көрсетілген қолжетімділік')}</dt>
   <dd>{m.permissions.map(id=>permissions[id][l]).join(', ')||t('Не указан','Көрсетілмеген')}</dd>
   <dt>{t('Источник и права','Дереккөз және құқықтар')}</dt><dd>{m.source} · {m.license}</dd>
   <dt>{t('Статус проверки','Тексеру күйі')}</dt><dd data-hub-verification={m.verification}>{builtin
    ?t('В составе этой сборки; не означает приёмку всех устройств.','Осы жинақтың құрамында; барлық құрылғыда тексерілгенін білдірмейді.')
    :t('Прочитан только паспорт; сам модуль не проверен и не установлен.','Тек төлқұжат оқылды; модуль тексерілген және орнатылған жоқ.')}</dd>
   <dt>{t('Клиенты','Клиенттер')}</dt><dd>{m.platforms.map(id=>platforms[id][l]).join(', ')}</dd>
   <dt>{t('Этот клиент','Осы клиент')}</dt><dd data-hub-compatible={included}>
    {!builtin?t('Формат паспорта подходит. Запуск по файлу недоступен.','Төлқұжат пішімі сәйкес. Файл арқылы іске қосылмайды.'):
     included?t('Модуль встроен. Проект хранится локально.','Модуль кіріктірілген. Жоба жергілікті сақталады.'):
     t('Редактор модуля недоступен. Скопируй файл для подходящего клиента.','Модуль редакторы қолжетімсіз. Файлды үйлесімді клиентке көшір.')}</dd>
  </dl>
  {Object.keys(m.properties).length>0&&<details className="studio-hub-property">
   <summary>{t('Схема свойств','Сипаттар сұлбасы')}</summary>
   <dl>{Object.entries(m.properties).map(([key,p])=>{
    const descriptions=p.kind==='number'
     ?`${format.format(p.numeric.min)} … ${format.format(p.numeric.max)} ${unitName(p.numeric.unit,language)} · ${t('шаг','қадам')} ${format.format(p.numeric.step)}`
     :p.kind==='choice'?p.choices.join(', '):t('да / нет','иә / жоқ')
    return <div key={key} data-hub-property={key}><dt>{p.label[language]}</dt><dd>{descriptions}</dd></div>
   })}</dl>
  </details>}
 </>
}

export function StudioHubFacts({kind,language,platform,open=false}:{
 kind:StudioKind;language:Lang;platform:ModulePlatform;open?:boolean
}){
 const m=registeredModules.get(kind)?.manifest
 if(!m)return null
 return <details className="studio-hub-facts" data-hub-manifest={kind} open={open||undefined}>
  <summary>{language==='ru'?'Формат и совместимость':'Пішімі мен үйлесімділігі'}</summary>
  <Facts m={m} language={language} platform={platform}/>
 </details>
}
const diagnostics:Record<ManifestIssue,readonly [string,string]>={
 format:['Некорректный JSON или схема паспорта; предел файла 24 КиБ.','JSON немесе төлқұжат сұлбасы қате; файл 24 КиБ-тан аспауға тиіс.'],
 compatibility:['Схема, ядро или клиент не поддерживают этот паспорт.','Төлқұжаттың сұлбасы, өзегі немесе клиенті қолдау таппайды.'],
 policy:['Недопустимый статус проверки или запрошенный доступ.','Тексеру күйіне немесе сұралған қолжетімділікке рұқсат жоқ.'],
 collision:['Паспорт пытается заменить встроенный модуль, его маршрут или ключ работы.','Төлқұжат кіріктірілген модульді, бағытын немесе жұмыс кілтін алмастырмақ.'],
 dependency:['Не найдена точная версия одного из требуемых встроенных модулей.','Қажетті кіріктірілген модульдердің бірінің дәл нұсқасы табылмады.'],
}
export function StudioManifestDiscovery({language,platform}:{language:Lang;platform:ModulePlatform}){
 const l=language==='ru'?0:1,t=(a:string,b:string)=>l===0?a:b
 const [candidate,setCandidate]=useState<ModuleManifest|null>(null),[issue,setIssue]=useState<ManifestIssue|null>(null)
 const job=useRef(0)
 async function read(file:File){
  const expected=++job.current
  const result=await (async()=>{
   if(file.size>studioManifestLimit)return {issue:'format'} as const
   try{return discoverStudioManifest(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()),[...registeredModules.values()].map(x=>x.manifest),platform)}
   catch{return {issue:'format'} as const}
  })()
  if(expected!==job.current)return
  if('manifest' in result&&result.manifest){setCandidate(result.manifest);setIssue(null)}
  else if(result.issue)setIssue(result.issue)
 }
 return <details className="studio-hub-facts studio-hub-discovery" data-hub-discovery>
  <summary>{t('Прочитать паспорт модуля','Модуль төлқұжатын оқу')}</summary>
  <p>{t('Локальный JSON открывается только для просмотра. Он не устанавливает инструмент, не запускает код и не меняет работы.',
   'Жергілікті JSON тек қарау үшін ашылады. Ол құралды орнатпайды, кодты іске қоспайды және жұмыстарды өзгертпейді.')}</p>
  <label>{t('Выбрать паспорт (.json)','Төлқұжатты таңдау (.json)')}<input type="file" accept=".json,application/json" data-hub-discovery-file onChange={e=>{
   const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void read(file)
  }}/></label>
  {issue&&<p role="alert" data-hub-discovery-issue={issue}>{diagnostics[issue][l]}</p>}
  {candidate&&<div data-hub-discovered={candidate.id}>
   <p role="status">{t('Последний прочитанный паспорт:','Соңғы оқылған төлқұжат:')} {candidate.title[language]}</p>
   <Facts m={candidate} language={language} platform={platform}/>
   <button type="button" onClick={()=>{job.current++;setCandidate(null);setIssue(null)}}>
    {t('Очистить предпросмотр','Алдын ала көріністі тазарту')}
   </button>
  </div>}
 </details>
}
