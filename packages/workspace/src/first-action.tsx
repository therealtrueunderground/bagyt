import {useId,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import './first-action.css'

// The studio supplies the real controls. Opening or dismissing this disclosure
// never runs an editor command or writes a preference into the project.
export function FirstAction({lang,question,dark=false,children}:{
  lang:'ru'|'kk'; question:string; dark?:boolean; children:ReactNode
}) {
  const [open,setOpen]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  const id=useId()
  function close(){
    setOpen(false)
    trigger.current?.focus()
  }
  return <div className="first-action" data-dark={dark||undefined} onKeyDown={event=>{
    if(open&&event.key==='Escape'&&!event.nativeEvent.isComposing){
      event.stopPropagation()
      close()
    }
  }}>
    <button ref={trigger} type="button" className="first-action-trigger" data-first-open
      aria-expanded={open} aria-controls={id} onClick={()=>setOpen(!open)}>
      {question}
    </button>
    <div id={id} hidden={!open}>
      {open&&<div className="first-action-body">
        {children}
        <button type="button" data-first-skip onClick={close}>{lang==='ru'?'Скрыть подсказку':'Кеңесті жасыру'}</button>
      </div>}
    </div>
  </div>
}
