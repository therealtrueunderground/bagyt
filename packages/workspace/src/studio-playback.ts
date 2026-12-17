import {useEffect,useRef,useState} from 'react'
import {useStudioResource} from './studio-module-host'

type Phase='edit'|'running'|'paused'|'complete'
type State<T>={phase:Phase;frames:readonly T[];error:string}
type Model<R,T>={prepare:()=>R;advance:(model:R)=>{frame:T;done:boolean};interval:number}

/** Drives a finite classroom calculation. Nothing in the transport modifies
 * the project or archives a result. Each tick produces one domain step. */
export function useStudioPlayback<R,T>(model:Model<R,T>){
 const [state,setState]=useState<State<T>>({phase:'edit',frames:[],error:''})
 const live=useRef(state),source=useRef(model),run=useRef<R|null>(null),timer=useRef<number|null>(null)
 source.current=model
 function cancelTimer(){
  if(timer.current!==null)window.clearTimeout(timer.current)
  timer.current=null
 }
 function update(next:State<T>){live.current=next;setState(next)}
 function dispose(){cancelTimer();run.current=null}
 function stop(){dispose();update({phase:'edit',frames:[],error:''})}
 function failure(error:unknown){
  dispose();update({phase:'edit',frames:[],error:error instanceof Error?error.message:'PLAYBACK'})
 }
 function prepare(phase:'paused'|'running'){
  dispose()
  try{run.current=source.current.prepare()}
  catch(error){failure(error);return false}
  update({phase,frames:[],error:''});return true
 }
 function advance(){
  if(!run.current)return
  try{
   const {frame,done}=source.current.advance(run.current)
   update({...live.current,phase:done?'complete':live.current.phase,frames:[...live.current.frames,frame]})
  }catch(error){failure(error)}
 }
 function queue(delay:number){
  timer.current=window.setTimeout(()=>{
   timer.current=null
   if(live.current.phase!=='running')return
   advance()
   if(live.current.phase==='running')queue(source.current.interval)
  },delay)
 }
 function play(){
  const phase=live.current.phase
  if(phase==='running')return
  if(phase==='paused')update({...live.current,phase:'running'})
  else if(!prepare('running'))return
  queue(0)
 }
 function pause(){
  if(live.current.phase!=='running')return
  cancelTimer();update({...live.current,phase:'paused'})
 }
 function step(){
  const phase=live.current.phase
  if(phase==='running'||phase==='complete')return
  if(phase==='edit'&&!prepare('paused'))return
  advance()
 }
 function reset(){prepare('paused')}
 useEffect(()=>dispose,[])
 useStudioResource({suspend:pause,dispose})
 return {state,play,pause,step,reset,stop,current:()=>run.current,phase:()=>live.current.phase,
  locked:()=>live.current.phase==='running'||live.current.phase==='paused'}
}
