/** Which city every shift belongs to. The lights of a city come on when one of its shifts is done. */
import { w, type Both } from './shift-list.ts'
import { shiftIds, type ShiftId } from './shift-model.ts'

export const cityIds = ['almaty', 'talgar', 'astana', 'karaganda', 'baikonur', 'oskemen', 'atyrau', 'shymkent'] as const
export type City = typeof cityIds[number]
/** The Moon has no city, so its shift starts where rockets do. */
export const cityOf: Readonly<Record<ShiftId, City>> = { line: 'almaty', moon: 'baikonur', apples: 'talgar', news: 'astana', robot: 'karaganda', lamps: 'oskemen', sumo: 'atyrau', leak: 'shymkent', bug: 'astana', cut: 'atyrau' }
export const cityNames: Readonly<Record<City, Both>> = {
  almaty: w('Алматы', 'Алматы'), talgar: w('Талгар', 'Талғар'), astana: w('Астана', 'Астана'), karaganda: w('Караганда', 'Қарағанды'),
  baikonur: w('Байконур', 'Байқоңыр'), oskemen: w('Усть-Каменогорск', 'Өскемен'), atyrau: w('Атырау', 'Атырау'), shymkent: w('Шымкент', 'Шымкент'),
}
/** Almaty and Talgar are 20 km apart: on a phone it is one point for a finger, so they are chosen together. */
export const stops: readonly { id: City; cities: readonly City[]; name: Both; side: 'n' | 'e' | 's' | 'w'; /** Per cent of the name to the left of the city, when the usual share would reach another one. */ hang?: number }[] = [
  { id: 'astana', cities: ['astana'], name: cityNames.astana, side: 'n' }, { id: 'karaganda', cities: ['karaganda'], name: cityNames.karaganda, side: 's' },
  { id: 'oskemen', cities: ['oskemen'], name: cityNames.oskemen, side: 'n', hang: 60 }, { id: 'almaty', cities: ['almaty', 'talgar'], name: w('Алматы и Талгар', 'Алматы мен Талғар'), side: 'n', hang: 60 },
  { id: 'shymkent', cities: ['shymkent'], name: cityNames.shymkent, side: 'w' }, { id: 'baikonur', cities: ['baikonur'], name: cityNames.baikonur, side: 'n' },
  { id: 'atyrau', cities: ['atyrau'], name: cityNames.atyrau, side: 'e' },
]
export type Stop = typeof stops[number]
export const stopOf = (id: ShiftId): Stop => stops.find(stop => stop.cities.includes(cityOf[id]))!
export const shiftsAt = (stop: Stop) => shiftIds.filter(id => stop.cities.includes(cityOf[id]))
export const litCities = (done: (id: ShiftId) => boolean) => cityIds.filter(city => shiftIds.some(id => cityOf[id] === city && done(id)))

/** Street lights around a point, always the same for one city. Two random numbers added make the middle denser. */
export function streets(city: City, count = 34, reach = 26): readonly (readonly [number, number, number])[] {
  let s = 7 + cityIds.indexOf(city) * 7919
  const next = () => { s = s * 48271 % 0x7fffffff; return s / 0x7fffffff }
  for (let i = 0; i < 5; i++) next()
  return Array.from({ length: count }, () => { const turn = next() * Math.PI * 2, far = Math.abs(next() + next() - 1) * reach; return [Math.cos(turn) * far, Math.sin(turn) * far * .8, .7 + next() * 1.3] as const })
}
