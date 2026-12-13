import {initialEarth, isEarthState, type EarthState} from '@bagyt/journeys/earth-model'

export const earthLaunchTopic = 'concept:space-seasons'
export const earthLaunchQuery = 'earth'

// Only the public controls of the Site's seasons model cross into the Atlas.
// No state from project work, device coordinates, or computed values is sent.
export function encodeEarthLaunch(state: EarthState): string | undefined {
  if (!isEarthState(state) || state.mode !== 'motion') return
  return ['v1', Number(state.latitude.toFixed(4)), Number(state.longitude.toFixed(4)),
    state.day, state.hour, state.tilt].join(':')
}

export function readEarthLaunch(url: URL): EarthState | undefined {
  if (url.hash !== '#atlas' || url.searchParams.getAll('topic').length !== 1 ||
      url.searchParams.get('topic') !== earthLaunchTopic) return
  const [value, ...extra] = url.searchParams.getAll(earthLaunchQuery)
  if (!value || value.length > 54 || extra.length) return
  const [version, ...fields] = value.split(':')
  if (version !== 'v1' || fields.length !== 5 ||
      fields.some(field => !/^-?[0-9]{1,3}(?:\.[0-9]{1,4})?$/.test(field))) return
  const [latitude, longitude, day, hour, tilt] = fields.map(Number)
  const state = {...initialEarth('motion'), latitude:latitude!, longitude:longitude!, day:day!, hour:hour!, tilt:tilt!}
  return isEarthState(state) ? state : undefined
}
