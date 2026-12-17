import {useState} from 'react'
import {StudioMeasurement} from './studio-inspector'
import type {ComponentPort} from './studio-components'
import type {StudioLengthUnit} from './studio-properties'

type Axis=readonly [number,number,number]
export type StudioMountDescriptor=Readonly<{
 id:string;owner:string;title:readonly [string,string];profile:'support'|'edge';role:'pin'|'seat';
 outward:Axis;localMetres:Axis
}>
export function StudioPortPassport({language,signals=[],mounts=[],lengthUnit='metre'}:{
 language:'ru'|'kk';signals?:readonly ComponentPort[];mounts?:readonly StudioMountDescriptor[];lengthUnit?:StudioLengthUnit
}){
 const i=language==='ru'?0:1,t=(ru:string,kk:string)=>i===0?ru:kk
 const [limit,setLimit]=useState(12)
 if(!signals.length&&!mounts.length)return <p data-studio-port-scope="none">
  {t('Порты для этого определения не используются.','Бұл анықтамада порттар қолданылмайды.')}
 </p>
 return <section data-studio-port-scope aria-label={t('Соединения компонента','Компонент қосылыстары')}>
  {mounts.length>0&&<>
   <p><strong>{t('Точки геометрической привязки','Геометриялық бекіту нүктелері')}</strong></p>
   <p>{t('Совмещаются штифт и гнездо одного профиля с противоположными направлениями. Это привязка формы, не силовое соединение.',
    'Бір профильдегі қарама-қарсы бағытталған сұққыш пен ұя қабыстырылады. Бұл күштік қосылыс емес, пішінді сәйкестендіру.')}</p>
   <ul>
    {mounts.slice(0,limit).map(m=><li key={m.owner+':'+m.id} data-studio-mount={m.id} data-studio-mount-profile={m.profile} data-studio-mount-role={m.role}>
     <strong>{m.title[i]}</strong> · <code>{m.id}</code>
     <dl>
      <dt>{t('Роль и профиль','Рөл және профиль')}</dt><dd>
       {m.role==='pin'?t('Штифт','Сұққыш'):t('Гнездо','Ұя')} · {m.profile==='support'?t('Опора','Тірек'):t('Торец','Бүйір')}</dd>
      <dt>{t('Точка XYZ относительно центра детали, до преобразований','Бөлшек орталығына қатысты XYZ нүктесі, түрлендіруге дейін')}</dt>
      <dd><StudioMeasurement language={language} source="metre" display={lengthUnit} values={m.localMetres}/></dd>
      <dt>{t('Направление наружу','Сыртқа бағыт')}</dt><dd>[{m.outward.join('; ')}]</dd>
     </dl>
    </li>)}
   </ul>
   {limit<mounts.length&&<button type="button" onClick={()=>setLimit(n=>n+12)}>{t('Показать больше точек','Басқа нүктелерді көрсету')} · {limit}/{mounts.length}</button>}
  </>}
  {signals.length>0&&<>
   <p><strong>{t('Порты виртуальной логики','Виртуалды логика порттары')}</strong></p>
   <ul>{signals.map(s=><li key={s.direction+':'+s.id} data-studio-signal={s.id} data-studio-signal-direction={s.direction}>
    <code>{s.id}</code> · {s.direction==='input'?t('Вход','Кіріс'):t('Выход','Шығыс')} · {t('Логическое значение 0/1','0/1 логикалық мәні')}
    {s.description&&' · '+s.description}
   </li>)}</ul>
  </>}
 </section>
}
