import wave from './media/bars/wave.webp'
import point from './media/bars/point.webp'
import engineer from './media/bars/engineer.webp'
import think from './media/bars/think.webp'
import joy from './media/bars/joy.webp'
import oops from './media/bars/oops.webp'
import read from './media/bars/read.webp'
import astronaut from './media/bars/astronaut.webp'
import programmer from './media/bars/programmer.webp'
import geographer from './media/bars/geographer.webp'
import head from './media/bars/head.webp'
import './bars.css'

const poses = { wave, point, engineer, think, joy, oops, read, astronaut, programmer, geographer, head }
export type BarsPose = keyof typeof poses

/** Барс, the snow leopard of BAĞYT. The words beside him already say what he shows, so he has no text of his own. */
export function Bars({ pose, size = 96, className }: { pose: BarsPose; size?: number; className?: string }) {
  // A new pose is a new element: the little hop plays again when the result changes.
  return <img key={pose} className={className ? 'bars ' + className : 'bars'} data-bars={pose} src={poses[pose]} alt="" width={size} height={size}
    decoding="async" draggable={false}/>
}

const trades: Record<string, BarsPose> = {
  space: 'astronaut', 'stellar-photometry': 'astronaut', engineering: 'engineer', programming: 'programmer', 'sampling-data': 'programmer',
  'city-geography': 'geographer', 'water-changes': 'geographer', 'season-signals': 'geographer',
  russian: 'read', 'clear-writing': 'read', 'history-evidence': 'read',
}
/** Who does this for a living: Барс puts on the clothes of the course. */
export const tradeOf = (course: string): BarsPose => trades[course] ?? 'point'
