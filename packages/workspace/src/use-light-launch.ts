import {readLightLaunch,type LightDistance} from '@bagyt/journeys/light-launch'

const slot='bagytLightLaunchV1'

// Only a valid public preset belongs to this history entry. Reading it never
// restores a user's draft or a private project, and a malformed query wins
// over any previous hint (it is rejected instead of silently falling back).
export function currentLightLaunch(address:URL,state:unknown):LightDistance|undefined{
  if(address.searchParams.has('depth'))return readLightLaunch(address)
  if(!state||typeof state!=='object')return
  const depth=(state as Record<string,unknown>)[slot]
  if(depth!==40&&depth!==60)return
  const published=new URL(address)
  published.searchParams.set('depth',String(depth))
  return readLightLaunch(published)
}

export function consumeLightLaunch(address:URL,history:History):LightDistance|undefined{
  const value=currentLightLaunch(address,history.state)
  if(address.searchParams.has('depth')){
    address.searchParams.delete('depth')
    history.replaceState({...history.state,[slot]:value},'',address)
  }
  return value
}
