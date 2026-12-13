import { useEffect, useState } from 'react'
import { lightTopic, readLightLaunch } from '@bagyt/journeys/light-launch'

// Capture only on first Web load. Remove the hint before another view can
// inherit it. The mounted trial owns its edits, never a guest project or URL.
export function useLightLaunch(web: boolean, inAtlas: boolean, topic: string) {
  const [initial, setInitial] = useState(() => web ? readLightLaunch(new URL(window.location.href)) : undefined)
  const active = inAtlas && topic === lightTopic
  useEffect(() => {
    if (!web) return
    const address = new URL(window.location.href)
    if (address.searchParams.has('depth')) {
      address.searchParams.delete('depth')
      window.history.replaceState(window.history.state, '', address)
    }
    if (!active) setInitial(undefined)
  }, [web, active])
  return active ? initial : undefined
}
