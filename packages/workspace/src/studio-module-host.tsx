import {Component,Suspense,createContext,lazy,useContext,useEffect,useRef,useState} from 'react'
import type {ComponentType,ReactNode} from 'react'
import {createStudioLifetime,type StudioPhase,type StudioResource} from './studio-lifetime'
import type {ModuleManifest,StudioToolProps} from './research-workspace-contract'

const Scope=createContext<ReturnType<typeof createStudioLifetime>|null>(null)

export function useStudioResource(resource:StudioResource){
 const scope=useContext(Scope),latest=useRef(resource)
 latest.current=resource
 useEffect(()=>scope?.own({
  suspend:()=>latest.current.suspend?.(),resume:()=>latest.current.resume?.(),dispose:()=>latest.current.dispose(),
 }),[scope])
}

class StudioFailure extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?this.props.fallback:this.props.children}
}

function ActiveScope({id,children}:{id:string;children:ReactNode}){
 const [scope,setScope]=useState<ReturnType<typeof createStudioLifetime>|null>(null)
 const [phase,setPhase]=useState<StudioPhase>('initializing')
 const [warning,setWarning]=useState(false)
 useEffect(()=>{
  const lease=createStudioLifetime(()=>setWarning(true))
  let unfocused=false,away=false
  const sync=()=>{if(lease.visibility(away||unfocused||document.visibilityState==='hidden'))setPhase(lease.phase())}
  const hide=()=>{away=true;sync()}
  const show=()=>{away=false;if(document.hasFocus())unfocused=false;sync()}
  // A visible tab can be in a background window. At that point simulations
  // should pause too, without closing the document or committing a new state.
  const blur=()=>{unfocused=true;sync()}
  const focus=()=>{unfocused=false;sync()}
  setScope(lease);sync()
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('pagehide',hide)
  window.addEventListener('pageshow',show)
  window.addEventListener('blur',blur)
  window.addEventListener('focus',focus)
  return ()=>{
   document.removeEventListener('visibilitychange',sync)
   window.removeEventListener('pagehide',hide)
   window.removeEventListener('pageshow',show)
   window.removeEventListener('blur',blur)
   window.removeEventListener('focus',focus)
   lease.dispose()
  }
 },[id])
 return <Scope.Provider value={scope}>
  <span hidden data-studio-module={id} data-studio-phase={phase} data-studio-resource-warning={warning||undefined}/>
  {children}
 </Scope.Provider>
}

/** Static module selection. A failed import/render cannot replace a committed document.
 * Keep the last good export separate from the unmounted editor's unsaved state. */
export function studioMount<T>(manifest:ModuleManifest,load:()=>Promise<{default:ComponentType<StudioToolProps<T>>}>){
 let ready:Awaited<ReturnType<typeof load>>|undefined
 const component=()=>lazy(()=>ready?Promise.resolve(ready):load().then(next=>(ready=next)))
 const first=component()
 function Mounted(params:StudioToolProps<T>){
  const [attempt,setAttempt]=useState(0)
  const fallbackComponent=useRef(first)
  const t=(ru:string,kk:string)=>params.language==='ru'?ru:kk
  const Screen=fallbackComponent.current
  function retry(){fallbackComponent.current=component();setAttempt(a=>a+1)}
  function exportLast(){
   const value=params.onExportCommitted?params.onExportCommitted():params.onExport(params.initial)
   if(!value)return
   const url=URL.createObjectURL(new Blob([value],{type:'application/json'}))
   const a=document.createElement('a');a.href=url;a.download='bagyt-project.json';a.click()
   window.setTimeout(()=>URL.revokeObjectURL(url),4500)
  }
  const failure=<section className="rail-block studio-module-recovery" role="alert" data-studio-module-error={manifest.id}>
   <h1>{manifest.title[params.language]}</h1>
   <p>{t('Инструмент не открылся. Эта ошибка не перезаписывает сохранённый проект.','Құрал ашылмады. Бұл қате сақталған жобаны қайта жазбайды.')}</p>
   <div className="new-work-options">
    <button type="button" className="btn solid" data-studio-retry onClick={retry}>{t('Повторить открытие','Қайта ашу')}</button>
    <button type="button" className="btn secondary" onClick={params.openProjects}>{t('Все проекты','Барлық жобалар')}</button>
    {!params.saveBusy&&<button type="button" className="btn plain" data-studio-last-copy onClick={exportLast}>{t('Скачать открытую версию без черновика','Ашылған нұсқаны нобайсыз жүктеу')}</button>}
   </div>
  </section>
  return <StudioFailure key={attempt} fallback={failure}>
   <Suspense fallback={<p role="status" data-studio-module={manifest.id} data-studio-phase="loading">{t('Открываю инструмент…','Құрал ашылып жатыр…')}</p>}>
    <ActiveScope id={manifest.id}><Screen {...params} registration={manifest}/></ActiveScope>
   </Suspense>
  </StudioFailure>
 }
 return Mounted
}

