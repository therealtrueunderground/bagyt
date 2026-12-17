import {useEffect,useRef,useState,type RefObject} from 'react'
import {admittedFrame,frameAfter} from './media-timeline-model.ts'

const preference='(prefers-reduced-motion: reduce)'

/** No autoplay and no storage. Leaving the viewport or hiding the page keeps
 * the last shown frame and stops playback; returning does not restart it. */
export function useMediaTimeline(last:number,duration:number,host:RefObject<HTMLElement|null>,initial=0){
 const [frame,setFrame]=useState(()=>admittedFrame(initial,last)??0),[playing,run]=useState(false)
 const [reduced,setReduced]=useState(()=>globalThis.matchMedia?.(preference).matches??false)
 const automatic=!reduced&&typeof globalThis.IntersectionObserver==='function'
 const at=useRef(frame)
 function show(next:number){
  at.current=next
  setFrame(next)
 }
 function seek(input:unknown){
  const next=admittedFrame(input,last)
  if(next===null)return false
  run(false);show(next)
  return true
 }
 function play(){
  if(playing){run(false);return}
  if(!automatic||document.hidden)return
  if(at.current===last)show(0)
  run(true)
 }
 useEffect(()=>{
  const query=window.matchMedia(preference)
  const change=()=>{setReduced(query.matches);if(query.matches)run(false)}
  const visibility=()=>{if(document.hidden)run(false)}
  query.addEventListener('change',change)
  document.addEventListener('visibilitychange',visibility)
  return ()=>{
   query.removeEventListener('change',change)
   document.removeEventListener('visibilitychange',visibility)
  }
 },[])
 useEffect(()=>{
  if(!playing)return
  const start=at.current,began=performance.now()
  const timer=window.setInterval(()=>{
   const next=frameAfter(start,performance.now()-began,last,duration)
   if(at.current!==next)show(next)
   if(next===last)run(false)
  },1000/24)
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
   if(entries[0]?.isIntersecting===false)run(false)
  }):undefined
  if(host.current)observer?.observe(host.current)
  return ()=>{window.clearInterval(timer);observer?.disconnect()}
 },[playing,last,duration,host])
 return {frame,playing,automatic,seek,play}
}
