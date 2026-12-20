/** Owns work within a mounted Studio document, never a global plugin manager.
 * Registrations are static app code; project bytes cannot attach callbacks. */
export type StudioPhase='initializing'|'active'|'suspended'|'disposed'
export type StudioResource={suspend?:()=>void;resume?:()=>void;dispose:()=>void}
type Notice=(code:'resource-suspend'|'resource-resume'|'resource-dispose')=>void

export function createStudioLifetime(notice:Notice=()=>{}){
 let phase:StudioPhase='initializing'
 const held=new Set<StudioResource>(), signal=new AbortController()
 function call(resource:StudioResource,operation:'suspend'|'resume'|'dispose'){
  try{resource[operation]?.()}catch{notice(`resource-${operation}`)}
 }
 function visibility(hidden:boolean){
  if(phase==='disposed')return false
  const next=hidden?'suspended':'active'
  if(phase===next)return false
  const was=phase
  phase=next
  if(hidden||was==='suspended')for(const r of [...held])if(held.has(r))call(r,hidden?'suspend':'resume')
  return true
 }
 function own(resource:StudioResource){
  if(phase==='disposed'){call(resource,'dispose');return ()=>{}}
  held.add(resource)
  if(phase==='suspended')call(resource,'suspend')
  return ()=>{if(held.delete(resource))call(resource,'dispose')}
 }
 function dispose(){
  if(phase==='disposed')return
  phase='disposed';signal.abort()
  for(const r of [...held].reverse())if(held.delete(r))call(r,'dispose')
 }
 return {visibility,own,dispose,signal:signal.signal,phase:()=>phase}
}

