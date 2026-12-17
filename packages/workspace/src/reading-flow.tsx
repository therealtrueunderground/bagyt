import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {readingWindow} from './reading-flow-window'
type Props={
 total:number;index:number;jump:number;locked:boolean;locale:'ru'|'kk';
 renderPage:(index:number)=>ReactNode;onVisible:(index:number)=>void;onNavigate:(index:number)=>void
}
type Pending={index:number;offset:number;seek:boolean}

/** Native, continuous scrolling with a small bounded DOM window. Replacing
 * the buffer retains the same visible page at the same offset; it never
 * scales the document or switches notes to the nearest guessed index. */
export function ReadingFlow(props:Props){
 const root=useRef<HTMLDivElement>(null),latest=useRef(props)
 latest.current=props
 const [range,setRange]=useState(()=>readingWindow(props.total,props.index))
 const pending=useRef<Pending|null>(null),request=useRef<number|null>(null)
 const animation=useRef<number|null>(null),settle=useRef<number|null>(null),candidate=useRef(props.index)
 function page(index:number){return root.current?.querySelector<HTMLElement>('[data-reading-flow-page="'+index+'"]')}
 function cancelSettled(){
  if(settle.current!==null)window.clearTimeout(settle.current)
  settle.current=null
 }
 useLayoutEffect(()=>{
  if(request.current!==props.jump){
   request.current=props.jump;cancelSettled();candidate.current=props.index
   pending.current={index:props.index,offset:0,seek:true}
   const target=readingWindow(props.total,props.index)
   if(target.start!==range.start){setRange(target);return}
  }
  const placement=pending.current,container=root.current
  if(!placement||!container)return
  const active=page(placement.index)
  if(!active)return
  pending.current=null
  const preferred=placement.seek?active.querySelector('mark')??active:active
  const offset=preferred.getBoundingClientRect().top-container.getBoundingClientRect().top-container.clientTop
  container.scrollTop+=offset-placement.offset
  if(placement.seek&&document.activeElement===document.body)container.focus({preventScroll:true})
 },[range,props.jump,props.total])
 useEffect(()=>{
  if(!props.locked)return
  cancelSettled()
 },[props.locked])
 useEffect(()=>()=>{
  cancelSettled()
  if(animation.current!==null)window.cancelAnimationFrame(animation.current)
 },[])
 function readViewport(){
  if(animation.current!==null)return
  animation.current=window.requestAnimationFrame(()=>{
   animation.current=null
   const container=root.current,{total,locked,index,onVisible}=latest.current
   if(!container||locked||pending.current||window.getSelection()?.isCollapsed===false)return
   const top=container.getBoundingClientRect().top+container.clientTop
   const line=top+Math.min(28,container.clientHeight*.15)
   const pages=Array.from(container.querySelectorAll<HTMLElement>('[data-reading-flow-page]'))
   const first=pages[0],last=pages.at(-1)
   if(!first||!last)return
   const active=pages.find(node=>node.getBoundingClientRect().bottom>line)??last
   const here=Number(active.dataset.readingFlowPage)
   const start=Number(first.dataset.readingFlowPage),end=Number(last.dataset.readingFlowPage)+1
   candidate.current=here
   // On short pages the viewport can hold several pages. Observe the
   // actual scroll edge as well as the active index so the buffer never
   // traps the reader before the true start or end of the document.
   const threshold=Math.min(96,container.clientHeight/5)
   const atBottom=container.scrollHeight-container.scrollTop-container.clientHeight<threshold
   const atTop=container.scrollTop<threshold
   let next=start
   const size=end-start
   if(end<total&&(atBottom||here>=end-2)){
    next=Math.min(total-size,here,Math.max(start+1,here-2))
   }else if(start>0&&(atTop||here<=start+1)){
    next=Math.max(0,Math.min(start-1,here-4))
   }
   if(next!==start){
    pending.current={index:here,offset:active.getBoundingClientRect().top-top,seek:false}
    setRange({start:next,end:next+size})
   }
   cancelSettled()
   if(here===index)return
   settle.current=window.setTimeout(()=>{
    settle.current=null
    if(!latest.current.locked&&latest.current.index!==candidate.current)onVisible(candidate.current)
   },140)
  })
 }
 const t=(ru:string,kk:string)=>props.locale==='ru'?ru:kk
 return <div ref={root} className="bgr-flow" role="region" tabIndex={0}
  aria-label={t('Непрерывный текст книги','Кітаптың үздіксіз мәтіні')}
  data-reading-flow data-flow-start={range.start} data-flow-end={range.end} onScroll={readViewport}
  onKeyDown={e=>{
   if(props.locked||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||window.getSelection()?.isCollapsed===false)return
   const next=props.index+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)
   if(next===props.index||next<0||next>=props.total)return
   e.preventDefault()
   e.currentTarget.focus({preventScroll:true})
   props.onNavigate(next)
  }}>
  {Array.from({length:range.end-range.start},(_,i)=>range.start+i).map(i=>
   <div data-reading-flow-page={i} key={i}>{props.renderPage(i)}</div>)}
  {range.end===props.total&&props.total>1&&<p className="bgr-flow-end">{t('Конец текста','Мәтіннің соңы')}</p>}
 </div>
}
