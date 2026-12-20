import {useEffect,useId,useRef,useState,type KeyboardEvent as ReactKey} from 'react'
import {commands,shortcuts,type Command,type StudioActions} from './studio-command-contract'
import './studio-commands.css'

type Localized=readonly [ru:string,kk:string]
type Language='ru'|'kk'
type Category='tools'|'edit'|'file'
export type StudioToolCommand={
 id:string;label:Localized;run:(()=>void)|undefined; detail?:Localized; reason?:Localized; active?:boolean
}
type StripProps={
 language:Language; actions:StudioActions; tools:readonly StudioToolCommand[]
 historyAttrs?:readonly [`data-${string}`,`data-${string}`]
}
const groups:Record<Category,Localized>={
 tools:['Инструменты этой работы','Осы жұмыстың құралдары'],
 edit:['Изменения','Өзгерістер'],file:['Файл проекта','Жоба файлы'],
}
const historyNames=['undo','redo'] as const
const fileNames=['save','saveAs','export','import','new','open'] as const
const currentField='input,textarea,select,[contenteditable],[role=textbox],[role=combobox],[role=slider], dialog, [role=dialog], .bg-guide'
const modal=typeof CSS!=='undefined'&&CSS.supports('selector(dialog:modal)')?'dialog:modal':'dialog[open]'

/** Commands belong to the current document. Modules supply their operations;
 * the main window never needs to know what a particular tool edits. */
export function StudioCommandStrip({language,actions,tools,historyAttrs}:StripProps){
 const idx=language==='ru'?0:1,t=(ru:string,kk:string)=>idx===0?ru:kk
 const [query,setQuery]=useState('')
 const [focused,setFocused]=useState<string|null>(null)
 const dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 const returnFocus=useRef<HTMLElement|null>(null)
 const name=useId(),visibleTip=useId()
 function core(id:Command):StudioToolCommand{
  const reason:Localized=id==='undo'?['Нет действий для отмены','Болдырмайтын әрекет жоқ']:
   id==='redo'?['Нет действий для повтора','Қайталайтын әрекет жоқ']:
   ['Сейчас недоступно','Қазір қолжетімсіз']
  return {id,label:commands[id],run:actions[id],reason}
 }
 const terms=query.trim().normalize('NFKC').toLowerCase().split(/\s+/u)
 const sections:readonly [Category,readonly StudioToolCommand[]][]=[
  ['tools',tools],['edit',historyNames.map(core)],['file',fileNames.filter(id=>id!=='saveAs'||!!actions[id]).map(core)],
 ]
 const visible=sections.map(([group,items])=>[group,items.filter(item=>{
  const haystack=[...item.label,...(item.detail??[])].join(' ').normalize('NFKC').toLowerCase()
  return terms.every(word=>haystack.includes(word))
 })] as const).filter(([,items])=>items.length)
 const enabled=visible.flatMap(([,items])=>items.filter(item=>!!item.run))
 const chosen=enabled.find(item=>item.id===focused)??enabled[0]
 function show(){
  if(!dialog.current||dialog.current.open||document.querySelector(modal))return
  returnFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null
  setQuery('');setFocused(null)
  dialog.current.showModal();input.current?.focus()
 }
 function run(item:StudioToolCommand){
  if(!item.run)return
  dialog.current?.close()
  item.run()
 }
 useEffect(()=>{
  const open=(event:KeyboardEvent)=>{
   if(event.defaultPrevented||event.repeat||event.isComposing||event.altKey||
      !(event.ctrlKey||event.metaKey)||!event.shiftKey||event.code!=='KeyK'||
      (event.target instanceof Element&&event.target.closest(currentField))||document.querySelector(modal))return
   event.preventDefault()
   show()
  }
  window.addEventListener('keydown',open)
  return ()=>window.removeEventListener('keydown',open)
 },[])
 function key(event:ReactKey<HTMLDialogElement>){
  if(event.nativeEvent.isComposing||event.altKey||event.ctrlKey||event.metaKey)return
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dialog.current?.close();return}
  if(event.key==='Enter'&&event.target===input.current){
   event.preventDefault();if(chosen)run(chosen)
  }
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return
  if(!enabled.length)return
  const index=event.target===input.current?-1:enabled.findIndex(item=>item.id===focused)
  const next=enabled[index===-1?(event.key==='ArrowDown'?0:enabled.length-1):
   (index+(event.key==='ArrowDown'?1:-1)+enabled.length)%enabled.length]
  if(!next)return
  event.preventDefault()
  const button=Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('[data-studio-command-pick]')??[])
   .find(node=>node.dataset.studioCommandPick===next.id)
  setFocused(next.id);button?.focus()
 }
 return <div className="studio-command-strip" aria-label={t('Команды работы','Жұмыс пәрмендері')} role="group" data-studio-command-strip>
  {historyNames.map((id,i)=><button key={id} type="button" {...(historyAttrs?{[historyAttrs[i]!]:''}:{})}
   data-studio-history-action={id} disabled={!actions[id]} title={commands[id][idx]} aria-label={commands[id][idx]} onClick={actions[id]}>
   <span aria-hidden="true">{id==='undo'?'↶':'↷'}</span></button>)}
  <button ref={trigger} type="button" data-studio-palette-open aria-haspopup="dialog" aria-keyshortcuts="Control+Shift+K Meta+Shift+K" onClick={show}>
   {t('Команды','Пәрмендер')}
  </button>
  <dialog ref={dialog} className="studio-palette" aria-labelledby={name} aria-describedby={visibleTip} data-studio-palette
   onClose={()=>{
    // The browser restores focus before an action runs. Only fix a lost
    // focus, e.g. Escape from a temporary menu; do not steal a tool's focus.
    if(document.activeElement===document.body)
     (returnFocus.current?.isConnected?returnFocus.current:trigger.current)?.focus()
   }} onKeyDown={key}>
   <header>
    <div><p>BAĞYT STUDIO</p><h2 id={name}>{t('Команды работы','Жұмыс пәрмендері')}</h2></div>
    <button type="button" aria-label={t('Закрыть команды','Пәрмендерді жабу')} onClick={()=>dialog.current?.close()}>×</button>
   </header>
   <label className="studio-palette-search">
    <span>{t('Найти инструмент или действие','Құралды не әрекетті іздеу')}</span>
    <input ref={input} type="search" data-studio-palette-search value={query} spellCheck={false} autoComplete="off"
     onChange={event=>{setQuery(event.currentTarget.value);setFocused(null)}}/>
   </label>
   <div className="studio-palette-results">
    {visible.map(([group,items])=><section key={group}>
     <h3>{groups[group][idx]}</h3>
     <ul>{items.map(item=><li key={item.id}>
      <button type="button" data-studio-command-pick={item.id} data-studio-command-current={item.active||undefined}
       onFocus={()=>setFocused(item.id)} disabled={!item.run} onClick={()=>run(item)}>
       <span><strong>{item.label[idx]}</strong>{(!item.run?item.reason:item.detail)?.[idx]&&
        <small>{(!item.run?item.reason:item.detail)?.[idx]}</small>}</span>
       {Object.hasOwn(shortcuts,item.id)&&item.run?<kbd>{shortcuts[item.id as Command]}</kbd>:item.active?<span aria-hidden="true">✓</span>:null}
      </button>
     </li>)}</ul>
    </section>)}
    {!visible.length&&<p role="status">{t('Нет совпадений. Попробуй другое слово.','Сәйкес пәрмен жоқ. Басқа сөзді қолданып көр.')}</p>}
   </div>
   <footer id={visibleTip}>{t('↑ ↓ выбрать · Enter открыть · Esc закрыть','↑ ↓ таңдау · Enter ашу · Esc жабу')}</footer>
  </dialog>
 </div>
}

