// Only public controls that were used to open a real Web action are remembered,
// on that browser history entry. This does not store user work or query text.
import {editorPath} from './links.ts'

const key='bagytSiteActionV1'
type SiteAction={href:string;scope:string;view:string;choice:string}
function read():SiteAction|undefined{
  const stored=history.state?.[key]
  if(!stored||typeof stored.href!=='string'||stored.href.length>512||
    ![stored.scope,stored.view,stored.choice].every(v=>typeof v==='string'&&/^[a-z0-9–-]{0,24}$/.test(v)))return
  try {
    const url=new URL(stored.href)
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!editorPath.test(url.pathname))return
  }catch{return}
  return stored
}
export function siteActionFor(scope:string){
  const action=read()
  return action?.scope===scope?action:undefined
}
export function rememberSiteAction(link:HTMLAnchorElement){
  const area=link.closest<HTMLElement>('[data-site-action-scope]')
  const data=area?.dataset
  const action:SiteAction={href:link.href,scope:data?.siteActionScope??'',view:data?.siteActionView??'',choice:data?.siteActionChoice??''}
  try { history.replaceState({...history.state,[key]:action},'') } catch { /* The normal link still works. */ }
}
export function focusSiteReturn(){
  const remembered=read()
  if(!remembered)return ()=>{}
  let task=0,timeout=0
  const stop=()=>{
    cancelAnimationFrame(task);clearTimeout(timeout);changes.disconnect()
    document.removeEventListener('keydown',stop,true);document.removeEventListener('pointerdown',stop,true)
  }
  const focus=()=>{
    const matches=Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-site-web-action]'))
      .filter(link=>link.href===remembered.href&&link.getClientRects().length)
    const owned=remembered.scope&&matches.find(link=>link.closest<HTMLElement>('[data-site-action-scope]')?.dataset.siteActionScope===remembered.scope)
    const target=owned||matches[0]
    if(target){target.focus();stop()}
  }
  const changes=new MutationObserver(focus)
  changes.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['href','hidden','data-expanded']})
  document.addEventListener('keydown',stop,true);document.addEventListener('pointerdown',stop,true)
  task=requestAnimationFrame(focus)
  timeout=window.setTimeout(()=>{
    document.getElementById('content')?.focus({preventScroll:true});stop()
  },1000)
  return stop
}
