import {useId,useState} from 'react'
import {isSpatialCue,supportsSpatialCue,type CueState,type SpatialCue} from './spatial-component-behavior'
import type {SpatialNode} from './spatial-envelope'

type Lang='ru'|'kk'
const labels={
 ru:{title:'Учебный отклик',input:'Вход модели',output:'Выход программы',editing:'В редакторе исходный цвет.',waiting:'Выполни такт, чтобы прочитать сигнал.',
  missing:'Сигнал не найден. Исходный цвет, не значение 0.',active:'Условие выполнено: цвет условного отклика.',inactive:'Условие не выполнено: исходный цвет.'},
 kk:{title:'Оқу жауабы',input:'Модель кірісі',output:'Бағдарлама шығысы',editing:'Редакторда бастапқы түс қалады.',waiting:'Сигналды оқу үшін бір такт орында.',
  missing:'Сигнал табылмады. Бастапқы түс 0 мәнін білдірмейді.',active:'Шарт орындалды: жауап түсі көрсетілген.',inactive:'Шарт орындалмады: бастапқы түс.'},
} as const
export function SpatialCueFacts({language,cue}:{language:Lang;cue:SpatialCue}){
 const t=labels[language]
 return <p data-sp-cue-facts><strong>{t.title}:</strong> {t[cue.source]} <code>{cue.signal} = {cue.when}</code> · <span>{cue.colour}</span><br/>{cue.question}</p>
}
export function SpatialCuePanel({language,node,state,editable,inputs,outputs,onChange,onLearn}:{
 language:Lang;node:SpatialNode;state:CueState|undefined;editable:boolean;
 inputs:readonly string[];outputs:readonly string[];onChange:(cue:SpatialCue|undefined)=>boolean;onLearn:(trigger:HTMLButtonElement)=>void;
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk,l=labels[language],id=useId()
 const [draft,setDraft]=useState<SpatialCue>(),[confirmRemove,setConfirmRemove]=useState(false),[invalid,setInvalid]=useState(false)
 const cue=node.behavior
 const edit=(change:Partial<SpatialCue>)=>{if(draft)setDraft({...draft,...change});setInvalid(false)}
 if(!supportsSpatialCue(node.kind))return null
 return <details data-sp-cue-panel className="sp-block sp-mates">
  <summary>{l.title}</summary>
  <p>{t('Один виртуальный сигнал меняет только цвет. Геометрия, физические свойства и выходы программы не меняются.',
   'Бір виртуалды сигнал тек түсті өзгертеді. Геометрия, физикалық қасиеттер және бағдарлама шығыстары өзгермейді.')}</p>
  {cue&&<><SpatialCueFacts language={language} cue={cue}/>
   {state&&<p data-sp-cue-state={state.state} data-sp-cue-bit={state.bit}>
    <span className="sp-cue-sample" aria-hidden="true" style={{backgroundColor:state.colour??node.color}}/>{l[state.state]}
   </p>}
   <button type="button" data-sp-cue-learn aria-haspopup="dialog" onClick={e=>onLearn(e.currentTarget)}>{t('Почему меняется цвет?','Түс неге өзгереді?')}</button>
  </>}
  {!draft&&<button type="button" data-sp-cue-edit disabled={!editable} onClick={()=>{
   setDraft(cue??{version:1,kind:'appearance',source:'output',signal:'',when:1,colour:'#38c993',question:''});setInvalid(false)
  }}>{cue?t('Изменить условие','Шартты өзгерту'):t('Задать условие','Шартты белгілеу')}</button>}
  {draft&&<form noValidate onSubmit={e=>{
   e.preventDefault();const next={...draft,question:draft.question.trim()}
   if(!isSpatialCue(next)||!onChange(next)){setInvalid(true);return}
   setDraft(undefined);setConfirmRemove(false);setInvalid(false)
  }}><fieldset disabled={!editable}>
   <legend>{t('Условие отклика','Жауап шарты')}</legend>
   <label>{t('Источник','Дереккөзі')}<select data-sp-cue-source value={draft.source} onChange={e=>edit({source:e.currentTarget.value==='input'?'input':'output'})}>
    <option value="input">{l.input}</option><option value="output">{l.output}</option>
   </select></label>
   <label>{t('Сигнал','Сигнал')}<input data-sp-cue-signal list={id+'cue-list'} value={draft.signal} maxLength={24} autoCapitalize="characters" spellCheck={false}
    onChange={e=>edit({signal:e.currentTarget.value.toUpperCase()})}/>
    <datalist id={id+'cue-list'}>{(draft.source==='input'?inputs:outputs).map(s=><option value={s} key={s}/>)}</datalist>
   </label>
   <label>{t('Когда равен','Мәні мынаған тең болса')}<select data-sp-cue-when value={draft.when} onChange={e=>edit({when:e.currentTarget.value==='1'?1:0})}><option value="0">0</option><option value="1">1</option></select></label>
   <label>{t('Цвет отклика','Жауап түсі')}<input data-sp-cue-colour type="color" value={draft.colour} onChange={e=>edit({colour:e.currentTarget.value})}/></label>
   <label>{t('Что проверяем этим откликом?','Бұл жауап нені тексереді?')}<textarea data-sp-cue-question value={draft.question} maxLength={240}
    onChange={e=>edit({question:e.currentTarget.value.replace(/[\r\n]/g,' ')})}/></label>
   <div className="sp-port-actions">
    <button type="submit" data-sp-cue-apply>{t('Применить условие','Шартты қолдану')}</button>
    <button type="button" onClick={()=>{setDraft(undefined);setConfirmRemove(false);setInvalid(false)}}>{t('Отмена','Бас тарту')}</button>
    {cue&&!confirmRemove&&<button type="button" data-sp-cue-remove onClick={()=>setConfirmRemove(true)}>{t('Удалить…','Жою…')}</button>}
    {cue&&confirmRemove&&<button type="button" data-sp-cue-delete onClick={()=>{
     if(onChange(undefined)){setDraft(undefined);setConfirmRemove(false);setInvalid(false)}
    }}>{t('Удалить условие','Шартты жою')}</button>}
   </div>
  </fieldset></form>}
  {invalid&&<p role="alert" data-sp-cue-invalid>{t('Условие не изменено. Нужен двоичный сигнал A–Z, 0–9, _ и описание проверяемого вопроса.',
   'Шарт өзгерген жоқ. A–Z, 0–9, _ таңбаларынан тұратын екілік сигнал мен тексерілетін сұрақ қажет.')}</p>}
 </details>
}
