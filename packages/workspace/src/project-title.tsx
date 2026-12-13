import {useEffect,useRef} from 'react'
import type {ReactNode} from 'react'
import {useLocalDraft} from './local-draft'
import {isTitleField,titleSlot} from './local-draft-store'

type Props = {
  slot:string; tool:string; lang:'ru'|'kk'
  title:string; label:string; action:ReactNode
  hidden?:boolean; reveal?:()=>void
  setDirty:(dirty:boolean)=>void
  onApply:(title:string,ack:()=>void)=>boolean
}

export function ProjectTitle({slot,tool,lang,title,label,action,hidden,reveal,setDirty,onApply}:Props) {
  const form=useRef<HTMLFormElement>(null)
  const journal=useLocalDraft(titleSlot(slot,tool),'title',title,isTitleField)
  const value=journal.draft?.value??title
  const id=tool==='plan'?'project-title':'tool-project-title'
  useEffect(()=>{
    const details=form.current?.closest('details')
    if (details && journal.pending) details.open=true
  },[journal.pending])
  const fields=<>
    <input id={id} maxLength={120} value={value} disabled={journal.pending}
      onChange={e=>setDirty(journal.edit(e.target.value))}/>
    <button type="submit" className="btn secondary" disabled={journal.conflict||!journal.draft||!value.trim()||value===title}>{action}</button>
  </>
  return <>
    {journal.notice(lang,()=>{setDirty(true); reveal?.()})}
    <form ref={form} hidden={hidden} onSubmit={e=>{
      e.preventDefault()
      if (value.trim() && journal.draft && journal.submit(ack=>onApply(value,ack))) setDirty(false)
    }}>
      <label htmlFor={id}>{label}</label>
      {tool==='plan'?<div>{fields}</div>:fields}
    </form>
    {journal.conflict && <div role="alert" data-title-conflict data-i18n-status={lang==='kk'?'kk_review_pending':undefined}>
      {lang==='ru'?'Название уже изменилось. Скопируй нужный текст перед отменой правки.':'Атау өзгерді. Өзгерісті қайтармас бұрын қажет мәтінді көшіріп ал.'}
      <button type="button" className="btn secondary" data-title-discard onClick={()=>{if(journal.discard())setDirty(false)}}>
        {lang==='ru'?'Отменить правку':'Өзгерісті қайтару'}
      </button>
    </div>}
  </>
}
