import {useId,useLayoutEffect,useRef,useState} from 'react'
import type {PointerEvent as ReactPointer,ReactNode} from 'react'
import {studioAmount,studioDisplayNumber,studioExpression,unitName,type StudioUnit} from './studio-properties'
import './studio-inspector.css'

type Lang='ru'|'kk'
export type StudioNumericBinding={
 kind:'number';id:string;label:string;value:number;min:number;max:number;step?:number;unit?:StudioUnit
 disabled?:boolean;apply:(value:number)=>void
}
export type StudioBinding = StudioNumericBinding | {
 kind:'choice';id:string;label:string;value:string;options:readonly {value:string;label:string}[]
 disabled?:boolean;apply:(value:string)=>void
} | {
 kind:'flag';id:string;label:string;value:boolean;disabled?:boolean;apply:(value:boolean)=>void
}
export function StudioMeasurement({language,values,source,display=source}:{
 language:Lang;values:readonly number[];source:StudioUnit;display?:StudioUnit
}){
 const converted=values.map(value=>studioDisplayNumber(value,source,display))
 const formatted=new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:8,useGrouping:false})
 const label=unitName(display,language)
 if(converted.some(value=>value===undefined))return <span data-studio-measurement="incompatible">—</span>
 return <span data-studio-measurement data-studio-unit={display} data-studio-source-unit={source}
  data-studio-stored={values.join(',')} data-studio-displayed={converted.join(',')}>
  {converted.map(v=>formatted.format(v!)).join(' × ')}{label?' '+label:''}
 </span>
}
type Props = {
 language?:Lang;label:string;code?:string;attribute?:`data-${string}`;value:number;min:number;max:number;step?:number
 disabled?:boolean;onCommit:(value:number,gesture?:string)=>void;onFocus?:()=>void;unit?:StudioUnit;showUnit?:boolean
 // Publish every step of a drag under one gesture name, so one Undo returns the whole drag.
 // Without it the value is published once, when the pointer is released.
 liveDrag?:boolean
}
export function StudioNumberField({language='ru',label,code,attribute='data-studio-field',value,min,max,step=.01,disabled,onCommit,onFocus,unit,showUnit=false,liveDrag=false}:Props){
 const id=useId(),cancel=useRef(false),input=useRef<HTMLInputElement>(null),[draft,setDraft]=useState<string|null>(null)
 const [invalid,setInvalid]=useState(false),latest=useRef<string|null>(null),[formula,setFormula]=useState(false)
 const drag=useRef<{x:number;from:number;to:number;moved:boolean;gesture:string}|null>(null),dragged=useRef(false)
 const editingRange={min,max,step,unit:unit??'ratio'} as const
 const compatibleOnly=!!unit&&!studioAmount(value,editingRange)
 const labelId=compatibleOnly?id+'-compatible':undefined
 const shown=unit?unitName(unit,language):''
 const t=language==='ru'?'Число должно быть от':'Сан мына аралықта болуы керек:'
 const caption=showUnit&&shown?label+' · '+shown:label
 useLayoutEffect(()=>{
  // The browser keeps focus when the type changes, but not the caret.
  if(formula)input.current?.setSelectionRange(input.current.value.length,input.current.value.length)
 },[formula])
 function clear(){latest.current=null;setDraft(null);setInvalid(false);setFormula(false)}
 /** A numeric field refuses operators and, in some locales, the comma. Turn it into a formula at the first one. */
 function startFormula(key:string){
  const typed=latest.current,whole=window.getSelection()?.toString()
  const sign=key==='+'||key==='-',replacing=whole!==undefined&&whole!==''&&whole===(typed??String(value))
  if(!['*','/','(','+','-',','].includes(key)||sign&&(!typed||!/\d$/.test(typed)||replacing))return false
  latest.current=(key==='('||key===','&&replacing?'':typed??String(value))+key
  setDraft(latest.current);setFormula(true);setInvalid(false)
  return true
 }
 function dragTo(e:ReactPointer<HTMLSpanElement>){
  const g=drag.current
  if(!g)return
  const pixels=e.clientX-g.x
  if(!g.moved&&Math.abs(pixels)<4)return
  if(!g.moved){g.moved=true;e.currentTarget.setPointerCapture(e.pointerId)}
  const pace=e.shiftKey?step:unit==='degree'?Math.max(1,step):step*2
  const next=Number((Math.round(Math.min(max,Math.max(min,g.from+pixels*pace))/step)*step).toPrecision(12))
  if(next===g.to||next<min||next>max)return
  g.to=next;setDraft(String(next));setInvalid(false)
  if(liveDrag)onCommit(next,g.gesture)
 }
 function endDrag(){
  const g=drag.current;drag.current=null
  if(!g?.moved)return
  dragged.current=true;clear()
  if(!liveDrag&&g.to!==g.from)onCommit(g.to)
 }
 return <label className="studio-number sp-number"><span className="studio-number-drag" title={language==='ru'?'Тяни влево или вправо. С Shift точнее.':'Солға не оңға сүйре. Shift дәлірек.'}
   onPointerDown={e=>{
    dragged.current=false
    if(e.button===0&&!compatibleOnly&&!input.current?.matches(':disabled'))drag.current={x:e.clientX,from:value,to:value,moved:false,gesture:'drag:'+id+':'+e.timeStamp}
   }} onPointerMove={dragTo} onPointerUp={endDrag} onPointerCancel={endDrag}
   onClick={e=>{if(dragged.current)e.preventDefault()}}>{caption}</span>
  <input ref={input} id={id} aria-label={caption} {...(code?{[attribute]:code}:{})} type={formula?'text':'number'} min={min} max={max} step={step} data-studio-unit={unit}
   value={draft??String(value)} disabled={disabled} aria-invalid={invalid||undefined} aria-describedby={[invalid?id+'-invalid':null,labelId].filter(Boolean).join(' ')||undefined}
   onFocus={onFocus}
   onChange={e=>{latest.current=e.target.value;setDraft(e.target.value);setInvalid(false)}}
   onBlur={e=>{
    if(cancel.current){cancel.current=false;return}
    // Merely visiting a field must not write a rounded rendition into the model.
    if(latest.current===null)return
    const n=formula?studioExpression(latest.current):e.currentTarget.valueAsNumber
    if(!studioAmount(n,editingRange)){setInvalid(true);return}
    clear()
    if(n!==value)onCommit(n)
   }}
   onKeyDown={e=>{
    if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}
    else if(e.key==='Escape'){e.preventDefault();cancel.current=true;clear();e.currentTarget.blur()}
    else if(!formula&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&startFormula(e.key))e.preventDefault()
   }}/>
  {compatibleOnly&&<small id={labelId} data-studio-compatibility>
   {language==='ru'?'Сохранённое значение не изменено. Диапазон ввода:':'Сақталған мән өзгерген жоқ. Енгізу аралығы:'} {min}–{max}{shown?' '+shown:''}
  </small>}
  {invalid&&<small id={id+'-invalid'} role="alert">{formula?(language==='ru'?'Проверь выражение. ':'Өрнекті тексер. '):''}{t} {min}–{max}{shown?' '+shown:''}</small>}
 </label>
}
export function StudioInspector({label,fields,language,children,locked=false}:{
 label:string;fields:readonly StudioBinding[];language:Lang;children?:ReactNode;locked?:boolean
}){
 return <fieldset className="studio-inspector" disabled={locked}>
  <legend>{label}</legend>
  <div className="studio-inspector-fields">
   {fields.map(b=>b.kind==='number'?<StudioNumberField key={b.id} {...b} code={b.id} language={language} onCommit={b.apply}/>:
    b.kind==='choice'?<label key={b.id}>{b.label}<select data-studio-field={b.id} disabled={b.disabled} value={b.value}
     onChange={e=>b.apply(e.target.value)}>{b.options.map(a=><option key={a.value} value={a.value}>{a.label}</option>)}</select></label>:
    <label key={b.id}><input data-studio-field={b.id} type="checkbox" disabled={b.disabled} checked={b.value} onChange={e=>b.apply(e.target.checked)}/>{b.label}</label>)}
  </div>
  {children}
 </fieldset>
}

