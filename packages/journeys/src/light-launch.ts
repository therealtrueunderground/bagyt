// The public tour can select a published comparison, never supply a project,
// a calculated result, a free-form scene or an identifier in the guest shelf.
export const lightTopic = 'phenomenon:light'
export const lightDistances = [60, 40] as const
export type LightDistance = typeof lightDistances[number]

export function readLightLaunch(url: URL): LightDistance | undefined {
  const query = url.searchParams
  // The application may also stand in a folder: /app/ or /bagyt/app/.
  if (!/^\/(?:(?:[a-z0-9][a-z0-9-]{0,60}\/)?app\/)?$/.test(url.pathname) || url.hash !== '#atlas' || query.get('topic') !== lightTopic) return
  for (const key of query.keys()) {
    if (key !== 'topic' && key !== 'lang' && key !== 'depth') return
    if (query.getAll(key).length !== 1) return
  }
  const lang = query.get('lang')
  if (lang !== null && lang !== 'ru' && lang !== 'kk') return
  return lightDistances.find(distance => String(distance) === query.get('depth'))
}
